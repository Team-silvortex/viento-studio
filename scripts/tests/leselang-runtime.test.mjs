import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodeLeselangRuntime, captureLeselangRuntimeDescription } from '../lib/leselang-runtime.mjs';
import { LESELANG_VERSION } from '../lib/leselang-tool.mjs';

const description = { sdkVersion: LESELANG_VERSION, id: 'native-worker', profile: 'lese.operations', available: true, protocolVersion: 4 };
const errorCode = code => error => error.errorCode === code;
const options = () => ({ profile: 'lese.operations', registry: {}, grants() {}, observe() {}, verify() {}, timeoutMs: 3000 });

test('native runtime discovery is zero-execution and exposes no executable or tool configuration', async () => {
  let discoveries = 0, constructions = 0;
  const runtime = createNodeLeselangRuntime({
    resolveTool: async () => { discoveries++; return { available: true, protocolVersion: 4,
      executable: process.execPath, sourceRevision: 'local-private-source', secret: 'host-only' }; },
    createHost() { constructions++; assert.fail('Catalog discovery must not create an execution host.'); },
  });
  assert.deepEqual(await runtime.describe(), description);
  assert.equal(discoveries, 1); assert.equal(constructions, 0);
  assert.ok(Object.isFrozen(await runtime.describe()));
});

test('native runtime rejects malformed or incompatible tool selections before constructing a host', async () => {
  for (const tool of [null, { available: 'true', protocolVersion: 4, executable: process.execPath },
    { available: true, protocolVersion: 3, executable: process.execPath },
    { available: true, protocolVersion: 4, executable: 'relative-worker' },
    { available: true, protocolVersion: 4, executable: `${process.execPath}\0extra` },
    { available: false, protocolVersion: 4, reason: '/private/path/never-expose' }]) {
    let constructions = 0;
    const runtime = createNodeLeselangRuntime({ resolveTool: async () => tool, createHost() { constructions++; } });
    assert.deepEqual(await runtime.describe(), { ...description, available: false, reason: 'invalid_worker' });
    await assert.rejects(runtime.createHost(options()), errorCode('leselang_worker_unavailable'));
    assert.equal(constructions, 0);
  }
  const absent = createNodeLeselangRuntime({ resolveTool: async () => ({ available: false, protocolVersion: 4, reason: 'not_installed' }) });
  assert.deepEqual(await absent.describe(), { ...description, available: false, reason: 'not_installed' });
});

test('native runtime resolves again for execution and never falls back after availability changes', async () => {
  let discoveries = 0, constructions = 0;
  const runtime = createNodeLeselangRuntime({ resolveTool: async () => ++discoveries === 1
    ? { available: true, executable: process.execPath, protocolVersion: 4 }
    : { available: false, protocolVersion: 4, reason: 'not_installed' },
  createHost() { constructions++; } });
  assert.equal((await runtime.describe()).available, true);
  await assert.rejects(runtime.createHost(options()), errorCode('leselang_worker_unavailable'));
  assert.equal(discoveries, 2); assert.equal(constructions, 0);
});

test('native execution binds the trusted executable and forwards the existing host verification ports', async () => {
  const signal = new AbortController().signal, supplied = { ...options(), signal, executable: '/untrusted/replacement', compileDiagnostics: 'v2' };
  const host = { execute() {}, verify() {}, close() {} };
  let received, resolvedSignal;
  const runtime = createNodeLeselangRuntime({ resolveTool: async settings => {
    resolvedSignal = settings.signal; return { available: true, protocolVersion: 4, executable: process.execPath };
  }, createHost(settings) { received = settings; return host; } });
  assert.equal(await runtime.createHost(supplied), host);
  assert.equal(resolvedSignal, signal); assert.equal(received.executable, process.execPath);
  assert.equal(Object.hasOwn(received, 'signal'), false);
  assert.equal(received.compileDiagnostics, undefined);
  for (const key of ['registry', 'grants', 'observe', 'verify']) assert.equal(received[key], supplied[key]);
  await assert.rejects(runtime.createHost({ ...supplied, profile: 'javascript.registered' }), errorCode('leselang_runtime_invalid'));
});

test('cancelled native admission neither discovers nor constructs an execution host', async () => {
  const controller = new AbortController(); controller.abort();
  const runtime = createNodeLeselangRuntime({ resolveTool() { assert.fail('Cancelled admission cannot discover a tool.'); },
    createHost() { assert.fail('Cancelled admission cannot create a host.'); } });
  await assert.rejects(runtime.describe({ signal: controller.signal }), errorCode('leselang_cancelled'));
  await assert.rejects(runtime.createHost({ ...options(), signal: controller.signal }), errorCode('leselang_cancelled'));
  const late = new AbortController(); let creations = 0;
  const cancelling = createNodeLeselangRuntime({ resolveTool: async () => { late.abort(); return { available: true, executable: process.execPath, protocolVersion: 4 }; },
    createHost() { creations++; } });
  await assert.rejects(cancelling.createHost({ ...options(), signal: late.signal }), errorCode('leselang_cancelled'));
  assert.equal(creations, 0);
});

test('runtime descriptions reject false profiles, malformed carrier metadata, paths, extra fields and accessors', () => {
  const raw = { ...description }, captured = captureLeselangRuntimeDescription(raw);
  raw.id = 'changed'; assert.equal(captured.id, 'native-worker');
  const { protocolVersion, ...withoutCarrier } = description;
  assert.deepEqual(captureLeselangRuntimeDescription(withoutCarrier), withoutCarrier);
  assert.equal(captureLeselangRuntimeDescription({ ...withoutCarrier, protocolVersion: 8 }).protocolVersion, 8);
  for (const value of [{ ...description, profile: 'javascript.registered' }, { ...description, protocolVersion: '4' },
    { ...description, protocolVersion: 0 }, { ...description, protocolVersion: Number.MAX_SAFE_INTEGER + 1 },
    { ...description, sdkVersion: '1/2/3' }, { ...description, sdkVersion: `${LESELANG_VERSION}/private/path` },
    { ...description, sdkVersion: 4 }, { ...description, sdkVersion: '1000000.0.0' },
    { ...description, available: 1 }, { ...description, id: '/private/path' },
    { ...description, reason: '/private/path' }, { ...description, executable: process.execPath }, null]) {
    assert.throws(() => captureLeselangRuntimeDescription(value), errorCode('leselang_runtime_invalid'));
  }
  let accessed = false;
  const accessor = { ...description };
  Object.defineProperty(accessor, 'available', { enumerable: true, get() { accessed = true; return true; } });
  assert.throws(() => captureLeselangRuntimeDescription(accessor), errorCode('leselang_runtime_invalid'));
  assert.equal(accessed, false);
});
