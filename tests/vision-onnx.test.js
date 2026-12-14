import { createHash } from 'node:crypto';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import visionOnnx from '../electron/services/visionOnnx.cjs';

const { createVisionOnnx, VISION_ONNX_FORMAT, VISION_ONNX_LIMITS } = visionOnnx;
const require = createRequire(import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
// Original ONNX IR 8/opset 13 fixture: one Relu node, dynamic height/width, no external data.
const model = Buffer.from(
  'CAgSDFNhd2EgZml4dHVyZTqGAQoXCgVpbWFnZRIIcmVzdG9yZWQiBFJlbHUSEHNhd2EtdmlzaW9uLXRlc3RaKgoFaW1hZ2USIQofCAESGwoCCAEKAggBCggSBmhlaWdodAoHEgV3aWR0aGItCghyZXN0b3JlZBIhCh8IARIbCgIIAQoCCAEKCBIGaGVpZ2h0CgcSBXdpZHRoQgIQDQ==',
  'base64',
);
const license = 'Original Sawa regression fixture dedicated to the public domain under CC0-1.0.\n';
const approvedManifest = {
  schemaVersion: 1,
  id: 'sawa-test-relu',
  version: '1.0.0',
  format: VISION_ONNX_FORMAT,
  sha256: digest(model),
  license: 'CC0-1.0',
  licenseSha256: digest(license),
  source: 'tests/vision-onnx.test.js',
};
const input = { image: new Uint8Array([0, 64, 128, 255, 7, 42]), width: 3, height: 2 };
const directories = [];

async function writePackage(manifest = approvedManifest, modelBytes = model, licenseText = license) {
  const directory = await mkdtemp(join(tmpdir(), 'sawa-vision-model-'));
  directories.push(directory);
  await Promise.all([
    writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest)),
    writeFile(join(directory, 'model.onnx'), modelBytes),
    writeFile(join(directory, 'LICENSE.txt'), licenseText),
  ]);
  return directory;
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

function makeTensor(type, data, dims) {
  return { type, data, dims, dispose: vi.fn() };
}

function mockRuntime({
  fail = [], output, outputDimensions = [1, 1, 'height', 'width'], onRun = () => {}, platform = 'win32',
} = {}) {
  const sessions = [];
  const Tensor = vi.fn(function tensor(type, data, dims) { return makeTensor(type, data, dims); });
  const create = vi.fn(async (_bytes, { executionProviders: [provider] }) => {
    if (fail.includes(provider)) throw new Error('test provider failure');
    const meta = { isTensor: true, type: 'float32', shape: [1, 1, 'height', 'width'] };
    const session = {
      inputMetadata: [{ ...meta, name: 'image' }],
      outputMetadata: [{ ...meta, name: 'restored', shape: outputDimensions }],
      run: vi.fn(async ({ image }) => {
        await onRun();
        return { restored: output || makeTensor('float32', image.data, image.dims) };
      }),
      release: vi.fn(),
    };
    sessions.push(session);
    return session;
  });
  const runtime = {
    Tensor,
    InferenceSession: { create },
    listSupportedBackends: vi.fn(() => [{ name: 'cpu', bundled: true }, { name: 'dml', bundled: true }]),
  };
  const loadRuntime = vi.fn(() => runtime);
  const run = createVisionOnnx({
    loadRuntime, resolveRuntime: () => join(tmpdir(), 'sawa-vision-uninstalled-runtime', 'dist', 'index.js'),
    approvedModels: [approvedManifest], platform,
  });
  return { run, loadRuntime, runtime, sessions, create, Tensor };
}

describe('Sawa Vision ONNX', () => {
  it('uses the classic fallback for missing packages or an unapproved graph before loading the native runtime', async () => {
    const { run, loadRuntime } = mockRuntime();
    const modelDir = await writePackage({ ...approvedManifest, version: '1.0.1' });
    await expect(run(input)).resolves.toEqual({ status: 'fallback', reason: 'model-unavailable' });
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'model-unapproved' });
    expect(loadRuntime).not.toHaveBeenCalled();
  });

  it.each([
    ['new schema version', { schemaVersion: 2 }],
    ['unlicensed model', { license: 'Unlicensed' }],
    ['model file override', { filename: '../foreign.onnx' }],
    ['runtime path override', { runtime: 'custom.dll' }],
  ])('rejects invalid manifest data (%s)', async (_label, fields) => {
    const { run, loadRuntime } = mockRuntime();
    const modelDir = await writePackage({ ...approvedManifest, ...fields });
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'model-invalid' });
    expect(loadRuntime).not.toHaveBeenCalled();
  });

  it.each([
    ['model bytes', Buffer.from('another graph'), license],
    ['license text', model, 'another license'],
  ])('rejects a package with altered %s', async (_label, modelBytes, licenseText) => {
    const { run, loadRuntime } = mockRuntime();
    const modelDir = await writePackage(approvedManifest, modelBytes, licenseText);
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'model-integrity' });
    expect(loadRuntime).not.toHaveBeenCalled();
  });

  it('rejects oversized model bytes before hashing or loading the runtime', async () => {
    const { run, loadRuntime } = mockRuntime();
    const modelDir = await writePackage(approvedManifest, Buffer.alloc(VISION_ONNX_LIMITS.maxModelBytes + 1));
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'model-invalid' });
    expect(loadRuntime).not.toHaveBeenCalled();
  });

  it('rejects a directory masquerading as a model manifest', async () => {
    const { run, loadRuntime } = mockRuntime();
    const modelDir = await mkdtemp(join(tmpdir(), 'sawa-vision-model-'));
    directories.push(modelDir);
    await symlink(modelDir, join(modelDir, 'manifest.json'), 'junction');
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'model-invalid' });
    expect(loadRuntime).not.toHaveBeenCalled();
  });

  it.each([
    ['dimension', { width: VISION_ONNX_LIMITS.maxDimension + 1 }],
    ['area', { width: 2000, height: 2001 }],
    ['pixel type', { image: new Uint16Array(input.image) }],
    ['pixel count', { image: new Uint8Array(2) }],
  ])('rejects an input beyond the %s limit', async (_label, fields) => {
    const { run, loadRuntime } = mockRuntime();
    await expect(run({ ...input, ...fields })).resolves.toEqual({ status: 'fallback', reason: 'input-budget' });
    expect(loadRuntime).not.toHaveBeenCalled();
  });

  it('uses one sequential CPU session with normalized grayscale, a bounded tensor, and native cleanup', async () => {
    const { run, create, sessions, runtime, Tensor } = mockRuntime();
    const modelDir = await writePackage();
    const before = Buffer.from(input.image);
    const result = await run({ ...input, modelDir });
    expect(result).toEqual({
      status: 'ok',
      pixels: input.image,
      provider: 'cpu',
      model: { id: approvedManifest.id, version: approvedManifest.version, sha256: approvedManifest.sha256 },
    });
    expect(Buffer.from(input.image)).toEqual(before);
    expect(result.pixels).not.toBe(input.image);
    expect(runtime.listSupportedBackends).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(model, expect.objectContaining({
      executionProviders: ['cpu'],
      executionMode: 'sequential',
      intraOpNumThreads: 1,
      interOpNumThreads: 1,
      enableMemPattern: false,
      enableCpuMemArena: false,
    }));
    expect(Tensor).toHaveBeenCalledWith('float32', Float32Array.from(input.image, (value) => value / 255), [1, 1, 2, 3]);
    expect(sessions[0].release).toHaveBeenCalledOnce();
  });

  it('uses the classic fallback when the native addon is missing', async () => {
    const loadRuntime = vi.fn(() => { throw new Error('addon unavailable'); });
    const run = createVisionOnnx({ loadRuntime, approvedModels: [approvedManifest] });
    const modelDir = await writePackage();
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'runtime-unavailable' });
    expect(loadRuntime).toHaveBeenCalledOnce();
  });

  it('retries CPU when the advertised GPU provider cannot execute the model', async () => {
    const { run, create } = mockRuntime({ fail: ['dml'] });
    const modelDir = await writePackage();
    await expect(run({ ...input, modelDir, provider: 'gpu' })).resolves.toMatchObject({ status: 'ok', provider: 'cpu' });
    expect(create.mock.calls.map(([, options]) => options.executionProviders[0])).toEqual(['dml', 'cpu']);
    expect(create.mock.calls[0][1].extra.session.disable_cpu_ep_fallback).toBe('1');
  });

  it('uses CPU directly when the running platform GPU is absent from the native package', async () => {
    const { run, create, runtime } = mockRuntime();
    runtime.listSupportedBackends.mockReturnValue([{ name: 'cpu' }, { name: 'webgpu' }]);
    const modelDir = await writePackage();
    await expect(run({ ...input, modelDir, provider: 'gpu' })).resolves.toMatchObject({ status: 'ok', provider: 'cpu' });
    expect(create.mock.calls.map(([, options]) => options.executionProviders[0])).toEqual(['cpu']);
  });

  it('uses CPU directly when the Linux runtime advertises CUDA without the optional libraries', async () => {
    const { run, create, runtime } = mockRuntime({ platform: 'linux' });
    runtime.listSupportedBackends.mockReturnValue([{ name: 'cpu', bundled: true }, { name: 'cuda', bundled: false }]);
    const modelDir = await writePackage();
    await expect(run({ ...input, modelDir, provider: 'gpu' })).resolves.toMatchObject({ status: 'ok', provider: 'cpu' });
    expect(create.mock.calls.map(([, options]) => options.executionProviders[0])).toEqual(['cpu']);
  });

  it('uses the classic fallback when both GPU and CPU setup fail', async () => {
    const { run } = mockRuntime({ fail: ['dml', 'cpu'] });
    const modelDir = await writePackage();
    await expect(run({ ...input, modelDir, provider: 'gpu' })).resolves.toEqual({ status: 'fallback', reason: 'inference-failed' });
  });

  it('rejects incompatible native graph metadata before inference and releases the session', async () => {
    const { run, sessions } = mockRuntime({ outputDimensions: [1, 3, 'height', 'width'] });
    const modelDir = await writePackage();
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'model-invalid' });
    expect(sessions[0].run).not.toHaveBeenCalled();
    expect(sessions[0].release).toHaveBeenCalledOnce();
  });

  it.each([
    ['shape', makeTensor('float32', new Float32Array(6), [1, 1, 3, 2])],
    ['type', makeTensor('uint8', new Uint8Array(6), [1, 1, 2, 3])],
    ['length', makeTensor('float32', new Float32Array(8), [1, 1, 2, 3])],
    ['non-finite', makeTensor('float32', new Float32Array([0, 1, NaN, 0, 0, 0]), [1, 1, 2, 3])],
    ['range', makeTensor('float32', new Float32Array([0, 1, 2, 0, 0, 0]), [1, 1, 2, 3])],
  ])('rejects a mismatched model output %s and frees the session', async (_label, output) => {
    const { run, sessions } = mockRuntime({ output });
    const modelDir = await writePackage();
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'output-invalid' });
    expect(output.dispose).toHaveBeenCalledOnce();
    expect(sessions[0].release).toHaveBeenCalledOnce();
  });

  it('serializes native sessions and handles cooperative cancellation before exposing a result', async () => {
    const controller = new AbortController();
    let started;
    let finish;
    const start = new Promise((resolve) => { started = resolve; });
    const end = new Promise((resolve) => { finish = resolve; });
    const { run, sessions } = mockRuntime({ onRun: () => { started(); return end; } });
    const modelDir = await writePackage();
    const active = run({ ...input, modelDir, signal: controller.signal });
    await start;
    await expect(run({ ...input, modelDir })).resolves.toEqual({ status: 'fallback', reason: 'vision-busy' });
    controller.abort();
    finish();
    await expect(active).resolves.toEqual({ status: 'fallback', reason: 'cancelled' });
    expect(sessions[0].release).toHaveBeenCalledOnce();
    await expect(run({ ...input, modelDir })).resolves.toMatchObject({ status: 'ok' });
  });
});

const modulePath = process.env.SAWA_VISION_ONNX_TEST_MODULE || 'onnxruntime-node';
let canLoadNative;
try {
  require.resolve(modulePath);
  canLoadNative = true;
} catch {
  canLoadNative = Boolean(process.env.SAWA_VISION_ONNX_TEST_MODULE);
}

it.skipIf(!canLoadNative).each(['cpu', 'gpu'])('runs the original ONNX fixture with the native %s runtime', async (provider) => {
  const runtime = require(modulePath);
  const run = createVisionOnnx({
    loadRuntime: () => runtime, resolveRuntime: () => require.resolve(modulePath), approvedModels: [approvedManifest],
  });
  const modelDir = await writePackage();
  const result = await run({ ...input, modelDir, provider });
  expect(result).toMatchObject({ status: 'ok', pixels: input.image });
  const expected = provider === 'cpu' ? 'cpu' : process.env.SAWA_VISION_ONNX_TEST_EXPECT_GPU;
  if (expected) expect(result.provider).toBe(expected);
});
