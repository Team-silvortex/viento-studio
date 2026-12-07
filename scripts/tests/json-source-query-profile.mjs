// Reproducible local lookup profile. Timings are observational, never a speed gate.
// VIENTO_JSON_SOURCE_PROFILE=/empty/directory VIENTO_JSON_SOURCE_CORE_BIN=/absolute/viento-core node scripts/tests/json-source-query-profile.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { createHash } from 'node:crypto';
const buildHash = bytes => createHash('sha256').update(bytes).digest('hex');

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_JSON_SOURCE_PROFILE || path.join(os.tmpdir(), `viento-json-source-query-profile-${Date.now()}`));
await fs.mkdir(output, { recursive: true });
if ((await fs.readdir(output)).length) throw Error('Choose a fresh empty output directory; prior attempts are immutable.');
const binary = process.env.VIENTO_JSON_SOURCE_CORE_BIN;
if (!binary || !path.isAbsolute(binary)) throw Error('Set VIENTO_JSON_SOURCE_CORE_BIN to the actual newly built native Rust core binary.');
const iterations = Number(process.env.VIENTO_JSON_SOURCE_PROFILE_ITERATIONS || 80);
if (!Number.isSafeInteger(iterations) || iterations < 10 || iterations > 1000) throw Error('Use 10..1000 profile iterations.');
const sourceNames = ['engine/json-source.mjs', 'engine/json-source-query.mjs', 'engine/studio-core.mjs',
  'scripts/adapters/node-studio-core.mjs', 'scripts/tests/json-source-query-profile.mjs', 'crates/viento-studio-core/src/json_source_query.rs'];
const hashes = async () => Object.fromEntries(await Promise.all(sourceNames.map(async name => [name, buildHash(await fs.readFile(path.join(root, name)))])));
const report = { startedAt: new Date().toISOString(), node: process.version, platform: process.platform, arch: process.arch,
  cpu: os.cpus()[0]?.model, logicalCpus: os.cpus().length, iterations, cases: [], limitations: [
    'One local machine, generated in-memory JSON fixtures, sequential work. No production-project capacity, UI latency, throughput under load, RSS budget, GPU or cross-device performance claim.',
    'Generic JavaScript includes a new parse/index per batch plus all lookups. Warm Rust/WASM includes strict JavaScript admission, request JSON encoding, ABI memory copies, Rust parse/index, response JSON decoding and result validation. It is not isolated Rust execution time.',
    'Native persistent-process round trips include Node JSON encoding/decoding, pipe I/O and scheduling. First-response samples include process startup and parsing one request. WASM child samples include Node startup/import, file read and instantiation, separately reported from inner module-load time.',
    'All timing comparisons require exact result equivalence first. No minimum speedup is asserted; slower paths remain visible in the report.',
  ] };
const summarize = samples => { const sorted = [...samples].sort((a, b) => a - b); return { samples: samples.length,
  totalMs: samples.reduce((sum, value) => sum + value, 0), meanMs: samples.reduce((sum, value) => sum + value, 0) / samples.length,
  minMs: sorted[0], p50Ms: sorted[Math.floor((sorted.length - 1) * .5)], p95Ms: sorted[Math.floor((sorted.length - 1) * .95)], maxMs: sorted.at(-1), rawMs: samples }; };
const generic = (content, queries) => { const parsed = parseJsonSource(content); return queries.map(query => locateJsonSource(parsed, query.propertyPath, { nearest: query.nearest })); };
const segments = pointer => (pointer === '' ? [] : pointer.slice(1).split('/').map(part => part.replaceAll('~1', '/').replaceAll('~0', '~')))
  .map(part => Array.from({ length: part.length }, (_, index) => part.charCodeAt(index)));
const envelope = (content, queries) => ({ protocolVersion: 1, operation: 'jsonSource.locate', content,
  queries: queries.map(query => ({ segments: segments(query.propertyPath), nearest: query.nearest })) });
const decode = result => { assert.equal(result.protocolVersion, 1); assert.equal(result.ok, true, JSON.stringify(result));
  return result.jsonSourceQuery.locations.map(value => value === null ? null : { start: value.start, end: value.end, encoding: 'utf-16',
    propertyPath: String.fromCharCode(...value.propertyPathUnits), exact: value.exact }); };
function specimen(targetBytes, queryCount) {
  const rows = [], row = index => ({ title: `角色😀 · row ${index} · 原文`, value: index, 'a/b~c': { '文字🙂': `保存 ${index}` } });
  while (Buffer.byteLength(JSON.stringify(rows)) < targetBytes - 1000) rows.push(row(rows.length));
  const content = '\uFEFF{\r\n  "title": "来源 😀 / 原文",\r\n  "huge": 18446744073709551616000009999910000123456789,\r\n  "rows": '
    + JSON.stringify(rows) + ',\r\n  "end": null\r\n}\r\n';
  const queries = Array.from({ length: queryCount }, (_, index) => index % 11 === 0 ? { propertyPath: '/huge', nearest: false }
    : index % 7 === 0 ? { propertyPath: '/rows/' + (index * 17 % rows.length) + '/missing/child', nearest: true }
    : { propertyPath: '/rows/' + (index * 17 % rows.length) + (index % 2 ? '/a~1b~0c/文字🙂' : '/value'), nearest: false });
  return { targetBytes, rows: rows.length, content, queries };
}
async function nativeClient() {
  const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = readline.createInterface({ input: child.stdout }), pending = []; let stderr = '';
  child.stderr.on('data', bytes => { stderr += bytes; });
  const fail = error => { while (pending.length) pending.shift().reject(error); };
  child.on('error', fail); child.on('exit', (code, signal) => { if (pending.length) fail(Error(`Native core exited ${code}/${signal}: ${stderr}`)); });
  lines.on('line', line => { const waiter = pending.shift(); if (!waiter) return; try { waiter.resolve(JSON.parse(line)); } catch (error) { waiter.reject(error); } });
  const request = input => new Promise((resolve, reject) => { pending.push({ resolve, reject }); child.stdin.write(JSON.stringify(input) + '\n', error => { if (error) fail(error); }); });
  const close = async () => { const exit = once(child, 'exit'); child.stdin.end(); await exit; lines.close(); };
  return { request, close };
}
let active;
try {
  report.sourceBefore = await hashes(); report.nativeBinarySha256 = buildHash(await fs.readFile(binary));
  report.wasm = { sha256: buildHash(await fs.readFile(path.join(root, 'engine/studio-core.wasm'))), bytes: (await fs.stat(path.join(root, 'engine/studio-core.wasm'))).size };
  const initialized = performance.now(); await import('../adapters/node-studio-core.mjs');
  const { locateJsonSourceBatch } = await import('../../engine/json-source-query.mjs'); report.thisProcessWasmModuleLoadMs = performance.now() - initialized;
  const startupSpecimen = specimen(8192, 16), expectedStartup = generic(startupSpecimen.content, startupSpecimen.queries);
  const childProgram = `import {performance} from 'node:perf_hooks';const begin=performance.now();await import(${JSON.stringify(pathToFileURL(path.join(root, 'scripts/adapters/node-studio-core.mjs')).href)});const {locateJsonSourceBatch}=await import(${JSON.stringify(pathToFileURL(path.join(root, 'engine/json-source-query.mjs')).href)});const ready=performance.now();const locations=locateJsonSourceBatch(${JSON.stringify(startupSpecimen.content)},${JSON.stringify(startupSpecimen.queries)});console.log(JSON.stringify({moduleLoadMs:ready-begin,firstCallMs:performance.now()-ready,locations}));`;
  const wasmStarts = [];
  for (let iteration = 0; iteration < 5; iteration++) {
    const start = performance.now(), child = spawn(process.execPath, ['--input-type=module', '-e', childProgram], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = ''; child.stdout.on('data', bytes => { stdout += bytes; }); child.stderr.on('data', bytes => { stderr += bytes; });
    const [code] = await once(child, 'exit'); assert.equal(code, 0, stderr); const elapsedMs = performance.now() - start, result = JSON.parse(stdout);
    assert.deepEqual(result.locations, expectedStartup); wasmStarts.push({ processThroughFirstCallMs: elapsedMs, moduleLoadMs: result.moduleLoadMs, firstCallMs: result.firstCallMs });
  }
  report.wasmStartup = wasmStarts;
  const nativeStarts = [];
  for (let iteration = 0; iteration < 5; iteration++) {
    const start = performance.now(); const client = await nativeClient();
    const result = await client.request(envelope(startupSpecimen.content, startupSpecimen.queries));
    const elapsedMs = performance.now() - start; assert.deepEqual(decode(result), expectedStartup); nativeStarts.push(elapsedMs); await client.close();
  }
  report.nativeProcessThroughFirstResponse = summarize(nativeStarts);
  active = await nativeClient();
  for (const target of [2048, 8192, 65536, 131072]) for (const queryCount of [1, 16, 64]) {
    const sample = specimen(target, queryCount), expected = generic(sample.content, sample.queries), request = envelope(sample.content, sample.queries);
    assert.ok(Buffer.byteLength(sample.content) <= 128 * 1024); assert.deepEqual(locateJsonSourceBatch(sample.content, sample.queries), expected);
    assert.deepEqual(decode(await active.request(request)), expected);
    for (let count = 0; count < 12; count++) { generic(sample.content, sample.queries); locateJsonSourceBatch(sample.content, sample.queries); await active.request(request); }
    let checksum = 0; const jsTimes = [], wasmTimes = [], nativeTimes = [];
    // Alternate the in-process order to reduce a fixed first/last thermal bias.
    for (let iteration = 0; iteration < iterations; iteration++) {
      const run = (fn, times) => { const start = performance.now(), value = fn(sample.content, sample.queries); times.push(performance.now() - start); checksum += value[0]?.start ?? 0; };
      if (iteration % 2) { run(locateJsonSourceBatch, wasmTimes); run(generic, jsTimes); }
      else { run(generic, jsTimes); run(locateJsonSourceBatch, wasmTimes); }
      const start = performance.now(); const value = decode(await active.request(request)); nativeTimes.push(performance.now() - start); checksum += value[0]?.start ?? 0;
    }
    assert.deepEqual(locateJsonSourceBatch(sample.content, sample.queries), expected); assert.deepEqual(decode(await active.request(request)), expected);
    const js = summarize(jsTimes), wasm = summarize(wasmTimes), native = summarize(nativeTimes);
    report.cases.push({ targetBytes: target, sourceBytes: Buffer.byteLength(sample.content), sourceUtf16: sample.content.length,
      rows: sample.rows, queryCount, pointerUtf8Bytes: Buffer.byteLength(JSON.stringify(sample.queries)), nativeRequestJsonBytes: Buffer.byteLength(JSON.stringify(request)),
      sourceSha256: buildHash(Buffer.from(sample.content)), equivalent: true, checksum, genericJs: js, warmWasmEndToEnd: wasm, nativePersistentRoundTrip: native,
      wasmOverGenericMeanRatio: wasm.meanMs / js.meanMs });
  }
  await active.close(); active = null;
  report.sourceAfter = await hashes(); assert.deepEqual(report.sourceAfter, report.sourceBefore);
  report.observation = { warmWasmFasterCases: report.cases.filter(item => item.wasmOverGenericMeanRatio < 1).length,
    warmWasmSlowerCases: report.cases.filter(item => item.wasmOverGenericMeanRatio >= 1).length, totalCases: report.cases.length,
    interpretation: 'Local measured ratios only. Native ownership and portable semantics are architectural benefits; this profile does not presume JavaScript-to-WASM calls improve latency.' };
  report.ok = true;
} catch (error) { report.ok = false; report.failure = { message: error.message, stack: error.stack }; process.exitCode = 1; }
finally { if (active) await active.close(); report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'profile.json'), JSON.stringify(report, null, 2) + '\n'); }
console.log(JSON.stringify({ ok: report.ok, output, observation: report.observation, failure: report.failure }, null, 2));
