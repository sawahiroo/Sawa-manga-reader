const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const path = require('node:path');
const { VISION_MAX_INPUT_BYTES, VISION_MAX_PREVIEW_BYTES } = require('../../packages/contracts/vision.cjs');

async function loadRaster(input, signal) {
  if (input.binary) return Buffer.from(input.binary);
  const handle = await fs.open(input.file, 'r');
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size <= 0 || stats.size > VISION_MAX_INPUT_BYTES) throw new Error('Taille de page non prise en charge.');
    const bytes = Buffer.alloc(stats.size);
    let offset = 0;
    while (offset < bytes.length) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (bytesRead === 0) throw new Error('La page a changé pendant le traitement.');
      offset += bytesRead;
    }
    if ((await handle.stat()).size !== stats.size) throw new Error('La page a changé pendant le traitement.');
    return bytes;
  } finally { await handle.close(); }
}

async function applyModel(bytes, configuration, signal) {
  if (!configuration?.enabled) return { bytes };
  if (!configuration.modelDir) return { bytes, inference: { status: 'fallback', reason: 'model-unavailable' } };
  try {
    const sharp = require('sharp');
    const { runVisionOnnx, createVisionOnnx, VISION_ONNX_LIMITS } = require('./visionOnnx.cjs');
    const input = sharp(bytes, { limitInputPixels: 32_000_000 }).rotate().flatten({ background: '#fff' });
    const { width, height } = await input.metadata();
    if (width > VISION_ONNX_LIMITS.maxDimension || height > VISION_ONNX_LIMITS.maxDimension
      || width * height > VISION_ONNX_LIMITS.maxPixels) {
      return { bytes, inference: { status: 'fallback', reason: 'image-limit' } };
    }
    signal.throwIfAborted();
    const { data: image, info } = await input.toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    let infer = runVisionOnnx;
    if (configuration.runtimeDir) {
      const directory = path.resolve(configuration.runtimeDir);
      const release = JSON.parse(await fs.readFile(path.join(directory, 'package.json'), 'utf8'));
      if (release.name !== 'onnxruntime-node' || release.version !== '1.25.1') {
        return { bytes, inference: { status: 'fallback', reason: 'runtime-unavailable' } };
      }
      infer = createVisionOnnx({ loadRuntime: () => require(directory), resolveRuntime: () => require.resolve(directory) });
    }
    const { pixels, ...inference } = await infer({
      modelDir: configuration.modelDir, width: info.width, height: info.height, image,
      provider: configuration.provider, signal
    });
    if (!pixels) return { bytes, inference };
    const restored = await sharp(Buffer.from(pixels), {
      raw: { width: info.width, height: info.height, channels: 1 }
    }).png().toBuffer();
    return { bytes: restored, inference };
  } catch {
    signal.throwIfAborted();
    return { bytes, inference: { status: 'fallback', reason: 'model-unavailable' } };
  }
}

async function runVisionPage(input, signal) {
  let bytes = await loadRaster(input, signal);
  if (!bytes.length || bytes.length > VISION_MAX_INPUT_BYTES) throw new Error('Taille de page non prise en charge.');
  const { detectPanels, enhancePage } = require('./visionClassic.cjs');
  const sourceHash = crypto.createHash('sha256').update(bytes).digest('hex');
  if (input.operation === 'panels') {
    const result = await detectPanels(bytes, input.options);
    signal.throwIfAborted();
    return { ...result, sourceHash };
  }
  const model = await applyModel(bytes, input.model, signal);
  bytes = model.bytes;
  signal.throwIfAborted();
  const result = await enhancePage(bytes, input.options);
  signal.throwIfAborted();
  if (result.images.reduce((size, image) => size + image.bytes.length, 0) > VISION_MAX_PREVIEW_BYTES) {
    throw new Error('La variante dépasse la taille maximale. Réduis le facteur d’agrandissement.');
  }
  return { ...result, sourceHash, inference: model.inference };
}

module.exports = { runVisionPage };
