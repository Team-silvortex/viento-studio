import test from 'node:test';
import assert from 'node:assert/strict';
let sequence = 0;
async function withLoader(fetcher, run) {
  const previous = globalThis.fetch; globalThis.fetch = fetcher;
  try { const { loadBrowserCore } = await import('../../web/modules/studio-core-loader.js?test=' + ++sequence); await run(loadBrowserCore); }
  finally { globalThis.fetch = previous; }
}
function response(chunks, { size = null, ok = true, status = 200 } = {}) {
  let offset = 0, released = 0;
  return { ok, status, headers: { get: () => size }, body: { getReader: () => ({ async read() { return offset < chunks.length ? { done: false, value: chunks[offset++] } : { done: true }; }, releaseLock() { released++; } }) }, get released() { return released; } };
}
test('browser core loader shares one bounded fetch but returns independently owned bytes', async () => {
  let calls = 0, signal; const reply = response([new Uint8Array([0,97]), new Uint8Array([115,109])], { size: '4' });
  await withLoader(async (url, options) => { calls++; signal = options.signal; assert.equal(options.cache, 'no-cache'); assert.ok(url.pathname.endsWith('/engine/studio-core.wasm')); return reply; }, async load => {
    const [a,b] = await Promise.all([load(), load()]); assert.equal(calls, 1); assert.deepEqual(a, new Uint8Array([0,97,115,109])); assert.notEqual(a.buffer, b.buffer);
    structuredClone(a, { transfer: [a.buffer] }); assert.equal(a.byteLength, 0); b[0] = 99;
    assert.deepEqual(await load(), new Uint8Array([0,97,115,109])); assert.equal(calls, 1); assert.equal(signal.aborted, true); assert.equal(reply.released, 1);
  });
});
for (const kind of ['http', 'header-limit', 'stream-limit', 'no-reader', 'read-error']) test('browser loader fails closed and caches failure: ' + kind, async () => {
  let calls = 0;
  const reply = kind === 'http' ? response([], { ok: false, status: 500 }) : kind === 'header-limit' ? response([], { size: String(4 * 1024 * 1024 + 1) })
    : kind === 'stream-limit' ? response([new Uint8Array(4 * 1024 * 1024), new Uint8Array([1])]) : kind === 'no-reader' ? { ok: true, headers: { get: () => null }, body: null }
    : { ok: true, headers: { get: () => null }, body: { getReader: () => ({ read() { throw new Error('read failed'); }, releaseLock() {} }) } };
  await withLoader(async () => { calls++; return reply; }, async load => { await assert.rejects(load()); await assert.rejects(load()); assert.equal(calls, 1); });
});
