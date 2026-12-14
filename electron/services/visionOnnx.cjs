'use strict';

const { createHash } = require('node:crypto');
const { constants, existsSync, promises: fs } = require('node:fs');
const path = require('node:path');

const VISION_ONNX_FORMAT = 'grayscale-f32-nchw-v1';
const VISION_ONNX_LIMITS = Object.freeze({
  maxDimension: 4096,
  maxPixels: 4_000_000,
  maxModelBytes: 1024 * 1024,
});
const MANIFEST_KEYS = ['schemaVersion', 'id', 'version', 'format', 'sha256', 'license', 'licenseSha256', 'source'];
const SHA256 = /^[\da-f]{64}$/;
const MODEL_LICENSES = new Set(['CC0-1.0', 'MIT', 'Apache-2.0', 'BSD-3-Clause']);
const GPU_BY_PLATFORM = { win32: 'dml', linux: 'cuda', darwin: 'coreml' };
// Exact bundle emitted by intelligence/vision_model.py for the qualified local model.
const APPROVED_MODELS = Object.freeze([Object.freeze({
  schemaVersion: 1,
  id: 'sawa-scan-restore',
  version: '1.0.0',
  format: VISION_ONNX_FORMAT,
  sha256: 'd81f52d7d95fed960677137f7ba8336779d1b403d58328d92eb603afd5b29c8f',
  license: 'CC0-1.0',
  licenseSha256: 'a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499',
  source: 'intelligence/vision_model.py',
})]);

class VisionModelError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

function isLocalAbsolutePath(value) {
  return typeof value === 'string' && path.isAbsolute(value) && !value.startsWith('\\\\') && !value.startsWith('//');
}

async function readBoundedFile(directory, name, limit) {
  const filename = path.join(directory, name);
  if (!(await fs.lstat(filename)).isFile()) throw new VisionModelError('model-invalid');
  const file = await fs.open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > limit) throw new VisionModelError('model-invalid');
    const bytes = Buffer.alloc(stat.size + 1);
    let read = 0;
    while (read < bytes.length) {
      const { bytesRead } = await file.read(bytes, read, bytes.length - read, read);
      if (bytesRead === 0) break;
      read += bytesRead;
    }
    if (read !== stat.size) throw new VisionModelError('model-invalid');
    return bytes.subarray(0, read);
  } finally {
    await file.close();
  }
}

function parseManifest(bytes) {
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new VisionModelError('model-invalid');
  }
  if (!manifest || typeof manifest !== 'object' || Object.keys(manifest).length !== MANIFEST_KEYS.length
    || !MANIFEST_KEYS.every((key) => Object.hasOwn(manifest, key))
    || manifest.schemaVersion !== 1 || manifest.format !== VISION_ONNX_FORMAT
    || typeof manifest.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(manifest.id)
    || typeof manifest.version !== 'string' || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(manifest.version)
    || typeof manifest.sha256 !== 'string' || !SHA256.test(manifest.sha256)
    || !MODEL_LICENSES.has(manifest.license)
    || typeof manifest.licenseSha256 !== 'string' || !SHA256.test(manifest.licenseSha256)
    || typeof manifest.source !== 'string' || !manifest.source.trim() || manifest.source.length > 256) {
    throw new VisionModelError('model-invalid');
  }
  return manifest;
}

async function loadModel(modelDir, approvedModels) {
  if (!modelDir) throw new VisionModelError('model-unavailable');
  if (!isLocalAbsolutePath(modelDir)) throw new VisionModelError('model-invalid');
  const directory = await fs.realpath(modelDir);
  if (!isLocalAbsolutePath(directory)) throw new VisionModelError('model-invalid');
  const manifest = parseManifest(await readBoundedFile(directory, 'manifest.json', 8192));
  if (!approvedModels.some((approved) => MANIFEST_KEYS.every((key) => approved[key] === manifest[key]))) {
    throw new VisionModelError('model-unapproved');
  }
  const license = await readBoundedFile(directory, 'LICENSE.txt', 64 * 1024);
  const model = await readBoundedFile(directory, 'model.onnx', VISION_ONNX_LIMITS.maxModelBytes);
  if (createHash('sha256').update(model).digest('hex') !== manifest.sha256
    || createHash('sha256').update(license).digest('hex') !== manifest.licenseSha256) {
    throw new VisionModelError('model-integrity');
  }
  return { model, manifest };
}

function isValidImage(image, width, height) {
  return image instanceof Uint8Array
    && Number.isSafeInteger(width) && width > 0 && width <= VISION_ONNX_LIMITS.maxDimension
    && Number.isSafeInteger(height) && height > 0 && height <= VISION_ONNX_LIMITS.maxDimension
    && width * height <= VISION_ONNX_LIMITS.maxPixels && image.length === width * height;
}

function providersFor(runtime, platform, requestedProvider, resolveRuntime) {
  const gpu = GPU_BY_PLATFORM[platform];
  if (requestedProvider === 'gpu' && gpu && typeof runtime.listSupportedBackends === 'function') {
    try {
      const backend = runtime.listSupportedBackends().find(({ name }) => name === gpu);
      if (backend?.bundled) return [gpu, 'cpu'];
      // The Linux package advertises CUDA even when its optional libraries were skipped.
      if (backend && gpu === 'cuda') {
        const directory = path.resolve(path.dirname(resolveRuntime()), '../bin/napi-v6/linux', process.arch);
        const libraries = ['libonnxruntime_providers_shared.so', 'libonnxruntime_providers_cuda.so'];
        if (libraries.every((name) => existsSync(path.join(directory, name)))) return [gpu, 'cpu'];
      }
    } catch { /* CPU remains available if probing optional providers fails. */ }
  }
  return ['cpu'];
}

function matchesMetadata(metadata, name, shape) {
  if (!Array.isArray(metadata) || metadata.length !== 1) return false;
  const [tensor] = metadata;
  return tensor?.name === name && tensor.isTensor && tensor.type === 'float32'
    && tensor.shape?.length === 4 && tensor.shape[0] === 1 && tensor.shape[1] === 1
    && tensor.shape.slice(2).every((size, index) => typeof size === 'string' || size === shape[index + 2]);
}

function getPixels(tensor, shape) {
  if (tensor?.type !== 'float32' || tensor.dims?.length !== shape.length
    || !shape.every((size, index) => tensor.dims[index] === size)) return null;
  const values = tensor.data;
  if (!(values instanceof Float32Array) || values.length !== shape[2] * shape[3]) return null;
  const pixels = new Uint8Array(values.length);
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (!Number.isFinite(value)) return null;
    // Float operators and drivers can differ by a rounding unit at the range endpoints.
    if (value < -0.000001 || value > 1.000001) return null;
    pixels[index] = Math.round(Math.max(0, Math.min(1, value)) * 255);
  }
  return pixels;
}

async function runSession(runtime, model, input, shape, provider, signal) {
  const extra = {
    session: {
      intra_op: { allow_spinning: '0' },
      inter_op: { allow_spinning: '0' },
    },
  };
  // ORT otherwise inserts a CPU provider automatically, even for GPU-only requests.
  if (provider !== 'cpu') extra.session.disable_cpu_ep_fallback = '1';
  const session = await runtime.InferenceSession.create(model, {
    executionProviders: [provider],
    executionMode: 'sequential',
    graphOptimizationLevel: 'basic',
    interOpNumThreads: 1,
    intraOpNumThreads: 1,
    enableCpuMemArena: false,
    enableMemPattern: false,
    logSeverityLevel: 3,
    extra,
  });
  let restored;
  try {
    if (signal?.aborted) return { status: 'fallback', reason: 'cancelled' };
    if (!matchesMetadata(session.inputMetadata, 'image', shape) || !matchesMetadata(session.outputMetadata, 'restored', shape)) {
      return { status: 'fallback', reason: 'model-invalid' };
    }
    ({ restored } = await session.run({ image: input }, ['restored']));
    if (signal?.aborted) return { status: 'fallback', reason: 'cancelled' };
    const pixels = getPixels(restored, shape);
    return pixels ? { status: 'ok', pixels, provider } : { status: 'fallback', reason: 'output-invalid' };
  } finally {
    try {
      restored?.dispose();
    } finally {
      await session.release();
    }
  }
}

function createVisionOnnx({
  loadRuntime = () => require('onnxruntime-node'),
  resolveRuntime = () => require.resolve('onnxruntime-node'),
  approvedModels = APPROVED_MODELS,
  platform = process.platform,
} = {}) {
  let working = false;
  return async function runVisionOnnx({ modelDir, image, width, height, provider = 'cpu', signal } = {}) {
    if (signal?.aborted) return { status: 'fallback', reason: 'cancelled' };
    if (!isValidImage(image, width, height)) return { status: 'fallback', reason: 'input-budget' };
    if (working) return { status: 'fallback', reason: 'vision-busy' };
    working = true;
    try {
      let verified;
      try {
        verified = await loadModel(modelDir, approvedModels);
      } catch (error) {
        const reason = error instanceof VisionModelError ? error.reason
          : error.code === 'ENOENT' ? 'model-unavailable' : 'model-invalid';
        return { status: 'fallback', reason };
      }
      if (signal?.aborted) return { status: 'fallback', reason: 'cancelled' };

      let runtime;
      try {
        runtime = await loadRuntime();
      } catch {
        return { status: 'fallback', reason: 'runtime-unavailable' };
      }
      if (typeof runtime?.InferenceSession?.create !== 'function' || typeof runtime.Tensor !== 'function') {
        return { status: 'fallback', reason: 'runtime-unavailable' };
      }
      if (signal?.aborted) return { status: 'fallback', reason: 'cancelled' };

      const { model, manifest: { id, version, sha256 } } = verified;
      const shape = [1, 1, height, width];
      let input;
      try {
        const values = new Float32Array(image.length);
        for (let index = 0; index < image.length; index += 1) values[index] = image[index] / 255;
        input = new runtime.Tensor('float32', values, shape);
        for (const candidate of providersFor(runtime, platform, provider, resolveRuntime)) {
          if (signal?.aborted) return { status: 'fallback', reason: 'cancelled' };
          try {
            const result = await runSession(runtime, model, input, shape, candidate, signal);
            if (result.status === 'ok') return { ...result, model: { id, version, sha256 } };
            if (candidate === 'cpu' || result.reason === 'cancelled') return result;
          } catch {
            if (candidate === 'cpu') break;
          }
        }
      } catch {
        // Tensor allocation and inference failures fall back to the classic filters.
      } finally {
        try {
          input?.dispose();
        } catch { /* Native cleanup errors must not prevent use of the fallback. */ }
      }
      return { status: 'fallback', reason: signal?.aborted ? 'cancelled' : 'inference-failed' };
    } finally {
      working = false;
    }
  };
}

const runVisionOnnx = createVisionOnnx();

module.exports = { createVisionOnnx, runVisionOnnx, VISION_ONNX_FORMAT, VISION_ONNX_LIMITS };
