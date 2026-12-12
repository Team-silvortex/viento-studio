import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS } from '../../engine/leselang-control.mjs';
import { describeLeselangControl } from '../../engine/leselang-control-manifest.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Requires VIENTO_LESELANG_TEST_WORKER for the actual Rust compiler/VM.' : false };
const operation = 'studio.object.source_location';
const sceneId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const sourcePath = 'documents/scenes/demo.json';
const revision = letter => `sha256:${letter.repeat(64)}`;
const view = () => ({ worldId: 'world:source-location', revision: revision('a'), diagnostics: [], objects: [{
  id: sceneId, revision: revision('b'), name: 'Scene', typeRef: 'scene', properties: {},
  documentRefs: [{ sourcePath, sourceRevision: revision('c') }],
}] });
const receipt = (propertyPath = '/title') => ({ worldId: 'world:source-location', revision: revision('a'),
  objectId: sceneId, objectRevision: revision('b'), sourcePath, sourceRevision: revision('c'), propertyPath,
  location: { start: 12, end: 18, encoding: 'utf-16', propertyPath, exact: true } });
const request = (world, propertyPath = '/title', objectId = sceneId) => ({
  source: 'fn main(object: string, path: string) = studio.object.source_location(object_id: object, property_path: path)',
  arguments: { object: objectId, path: propertyPath }, expectedWorldId: world.worldId, expectedRevision: world.revision,
});
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);
const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
async function controlled(t, { locate = receipt(), current = view(), grants } = {}) {
  const reads = [], writes = [], grantLists = [];
  const service = createLeselangService({
    queryWorld: async query => { reads.push(structuredClone(query));
      return query.command === 'object.locate' ? typeof locate === 'function' ? locate(query) : locate : structuredClone(current); },
    executeWorldCommand: command => { writes.push(command); assert.fail('Source location owns no author command.'); },
    canPropose: () => false,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const granted = grants === undefined ? options.grants() : grants; grantLists.push(granted); return granted;
      } }) }),
  });
  t.after(() => service.dispose());
  return { service, reads, writes, grantLists, input: (pointer, objectId) => request(current, pointer, objectId) };
}
async function fingerprints(root) {
  const values = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (entry.isFile()) {
    const file = path.join(entry.parentPath || entry.path, entry.name);
    values[path.relative(root, file)] = hash(await fs.readFile(file));
  }
  return values;
}
async function saved(t, intercept) {
  const { createWorldQueryService } = await import('../adapters/node-world-projection.mjs');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lese-source-location-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/scene2d/', import.meta.url), root, { recursive: true });
  const file = path.join(root, sourcePath);
  const text = '\uFEFF' + (await fs.readFile(file, 'utf8')).replace('"title": "Viento Scene2D"',
    '"title": "風🦊",\n  "a/b~c": {"日本語": [900719925474099312345, -0, 1e2]}').replaceAll('\n', '\r\n');
  await fs.writeFile(file, text);
  const query = createWorldQueryService(root), current = await query({ command: 'world.inspect' }), reads = [], writes = [];
  const service = createLeselangService({ queryWorld: async input => {
    reads.push(structuredClone(input)); return intercept ? intercept(input, query) : query(input);
  }, executeWorldCommand: command => { writes.push(command); assert.fail('Location must never execute an author command.'); },
  canPropose: () => false,
  runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }) });
  t.after(() => service.dispose());
  return { root, file, text, query, current, reads, writes, service, input: pointer => request(current, pointer) };
}

test('source location appends one read while all 22 old signatures and three task operations remain exact', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(hash(JSON.stringify(LESELANG_OPERATIONS.slice(0, 22))), '0cdda8805d555944acb0305abf44d409711b98e126edbd207bb112ffcd442579');
  assert.equal(hash(JSON.stringify(LESELANG_TASK_OPERATIONS.slice(0, 3))), 'f287f90fc8b14aa224630a2a8d99bdf22da4b2667da7cdc42a19b8ed42f3c0db');
  assert.deepEqual(LESELANG_OPERATIONS[22], { name: operation, parameters: { object_id: 'string', property_path: 'string' },
    result: 'string', capability: 'studio.world.read' });
  const manifest = describeLeselangControl({ runtimeAvailable: true, canPropose: false });
  assert.deepEqual(manifest.operations.find(item => item.name === operation), { name: operation, effect: 'read', available: true, unavailableReasons: [] });
});

test('real Rust VM returns the complete same-port location under only World read, with no proposals or writes', native, async t => {
  const f = await controlled(t);
  const result = await f.service.run(f.input('/title'));
  assert.equal(result.status, 'verified'); assert.equal(result.report.profile, 'lese.operations');
  assert.deepEqual(JSON.parse(result.report.result.value), receipt()); assert.deepEqual(result.proposals, []);
  assert.deepEqual(f.reads, [{ command: 'world.inspect' }, { command: 'object.locate', objectId: sceneId,
    propertyPath: '/title', expectedRevision: revision('a') }, { command: 'world.inspect' }]);
  assert.deepEqual(f.writes, []); assert.ok(f.grantLists.length > 0);
  assert.ok(f.grantLists.every(list => list.length === 1 && list[0] === 'studio.world.read'));
});

test('real Rust VM preserves null and a nearest canonical ancestor rather than inventing an exact field range', native, async t => {
  for (const pointer of ['', '/a~1b~0c/日本語/0/missing']) {
    const value = receipt(pointer); value.location = pointer ? { start: 1, end: 20, encoding: 'utf-16', propertyPath: '/a~1b~0c/日本語/0', exact: false } : null;
    const f = await controlled(t, { locate: value });
    assert.deepEqual(JSON.parse((await f.service.run(f.input(pointer))).report.result.value), value);
  }
});

test('real Rust VM rejects forged location identity, malformed offsets and executable result accessors', native, async t => {
  const cases = [
    value => { value.worldId = 'world:other'; }, value => { value.revision = revision('d'); },
    value => { value.objectId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; }, value => { value.objectRevision = revision('d'); },
    value => { value.sourcePath = 'documents/other.json'; }, value => { value.sourceRevision = revision('d'); },
    value => { value.propertyPath = '/other'; },
    value => { value.location.start = -1; }, value => { value.location.end = 1; },
    value => { value.location.end = value.location.start; },
    value => { value.location.end = 131073; }, value => { value.location.encoding = 'utf-8'; },
    value => { value.location.propertyPath = '/tit'; value.location.exact = false; },
    value => { value.location.propertyPath = '/bad~2'; value.location.exact = false; },
    value => { value.location.exact = false; }, value => { value.location.extra = true; },
  ];
  for (const [index, mutate] of cases.entries()) {
    const value = receipt(); mutate(value); const f = await controlled(t, { locate: value });
    await assert.rejects(f.service.run(f.input('/title')), diagnostic(index < 7 ? 'leselang_world_changed' : 'leselang_source_location_invalid'));
    assert.deepEqual(f.writes, []);
  }
  let invoked = 0;
  const value = receipt(); Object.defineProperty(value.location, 'start', { enumerable: true, get() { invoked++; return 12; } });
  const f = await controlled(t, { locate: value });
  await assert.rejects(f.service.run(f.input('/title')), diagnostic('leselang_source_location_invalid')); assert.equal(invoked, 0);
});

test('real Rust VM rejects an oversized complete JSON scalar instead of shortening identities or location metadata', native, async t => {
  const pointer = '/' + '中'.repeat(600), value = receipt(pointer), current = view();
  // Both request arguments fit 4 KiB, while the receipt repeats the intact
  // source path and pointer and therefore exceeds the result scalar budget.
  value.sourcePath = current.objects[0].documentRefs[0].sourcePath = 'documents/' + '界'.repeat(900) + '.json';
  const f = await controlled(t, { current, locate: value });
  await assert.rejects(f.service.run(f.input(pointer)), diagnostic('leselang_scalar_limit')); assert.deepEqual(f.writes, []);
});

test('real Rust VM denies missing World read grant, unknown objects and malformed JSON Pointers before locate dispatch', native, async t => {
  const denied = await controlled(t, { grants: [] });
  await assert.rejects(denied.service.run(denied.input('/title')), diagnostic('leselang_execution_failed'));
  assert.equal(denied.reads.filter(query => query.command === 'object.locate').length, 0);
  for (const [pointer, objectId, code] of [['/title', 'missing', 'leselang_object_missing'], ['title', sceneId, 'leselang_request_invalid'], ['/bad~2', sceneId, 'leselang_request_invalid'], ['/'.repeat(1000) + '~2', sceneId, 'leselang_request_invalid'], ['/'.repeat(1025), sceneId, 'leselang_request_invalid']]) {
    const f = await controlled(t);
    await assert.rejects(f.service.run(f.input(pointer, objectId)), diagnostic(code));
    assert.equal(f.reads.filter(query => query.command === 'object.locate').length, 0); assert.deepEqual(f.writes, []);
  }
});

test('real Rust VM cancellation retires a held locate result without publication or author dispatch', { ...native, timeout: 15000 }, async t => {
  const entered = gate(), release = gate();
  const f = await controlled(t, { locate: async () => { entered.resolve(); await release.promise; return receipt(); } });
  t.after(() => release.resolve());
  const controller = new AbortController();
  const running = f.service.run(f.input('/title'), { signal: controller.signal });
  const rejected = assert.rejects(running, diagnostic('leselang_cancelled'));
  await entered.promise; controller.abort(); await rejected;
  const count = f.reads.length; release.resolve(); await delay(20);
  assert.equal(f.reads.length, count); assert.deepEqual(f.writes, []);
});

test('real Rust VM locates exact UTF-16 ranges in BOM/CRLF/non-BMP saved JSON through the ordinary World service', native, async t => {
  const f = await saved(t), before = await fingerprints(f.root);
  for (const pointer of ['/title', '/a~1b~0c/日本語/0', '/actors/0/not-present', '']) {
    const ordinary = await f.query({ command: 'object.locate', objectId: sceneId, propertyPath: pointer, expectedRevision: f.current.revision });
    const result = await f.service.run(f.input(pointer));
    assert.equal(result.status, 'verified'); assert.deepEqual(JSON.parse(result.report.result.value), ordinary); assert.deepEqual(result.proposals, []);
    if (pointer === '/title') assert.equal(f.text.slice(ordinary.location.start, ordinary.location.end), '"風🦊"');
    if (pointer === '/a~1b~0c/日本語/0') assert.equal(f.text.slice(ordinary.location.start, ordinary.location.end), '900719925474099312345');
    if (pointer === '/actors/0/not-present') { assert.equal(ordinary.location.exact, false); assert.equal(ordinary.location.propertyPath, '/actors/0'); }
  }
  assert.deepEqual(await fingerprints(f.root), before); assert.deepEqual(f.writes, []);
});

test('real Rust VM refuses equal-byte external edits even with restored timestamps and the old frozen source context', native, async t => {
  let changed = false;
  const f = await saved(t, async (input, query) => {
    if (input.command === 'object.locate' && !changed) {
      changed = true; const file = path.join(rootPath, sourcePath), stat = await fs.stat(file), old = await fs.readFile(file, 'utf8');
      const updated = old.replace('"speed": 160', '"speed": 161'); assert.notEqual(updated, old);
      assert.equal(Buffer.byteLength(updated), Buffer.byteLength(old));
      await fs.writeFile(file, updated); await fs.utimes(file, stat.atime, stat.mtime);
    }
    return query(input);
  });
  const rootPath = f.root, before = await fs.readFile(f.file);
  await assert.rejects(f.service.run(f.input('/title')), diagnostic('world_revision_conflict'));
  assert.equal(changed, true); assert.deepEqual(f.writes, []);
  assert.equal((await fs.readFile(f.file)).length, before.length);
  assert.equal((await fs.readFile(f.file, 'utf8')).replace('"speed": 161', '"speed": 160'), before.toString('utf8'));
});

test('real Rust VM diagnoses missing or unsupported saved sources without author command dispatch', native, async t => {
  const missing = await controlled(t, { locate: () => { throw Object.assign(Error('Source unavailable'), { errorCode: 'world_source_unavailable' }); } });
  await assert.rejects(missing.service.run(missing.input('/title')), diagnostic('world_source_unavailable')); assert.deepEqual(missing.writes, []);
  const f = await saved(t), before = await fingerprints(f.root);
  const markdown = f.current.objects.find(object => object.documentRefs[0].sourcePath.endsWith('.md'));
  assert.ok(markdown);
  await assert.rejects(f.service.run(request(f.current, '', markdown.id)), error => error.errorCode === 'leselang_execution_failed'
    && error.payload?.diagnostics?.some(item => /source|format|supported/.test(item.code)));
  assert.deepEqual(await fingerprints(f.root), before); assert.deepEqual(f.writes, []);
});


test('real Rust VM malformed 1KiB pointer is rejected inside a separately killable process', { ...native, timeout: 15000 }, async () => {
  // The parent watchdog remains live even if a future pointer regex blocks the
  // child event loop. This is a regression guard, not a throughput benchmark.
  const source = `
    import assert from 'node:assert/strict';
    import { createLeselangService } from ${JSON.stringify(new URL('../lib/leselang-service.mjs', import.meta.url).href)};
    import { createNodeLeselangRuntime } from ${JSON.stringify(new URL('../lib/leselang-runtime.mjs', import.meta.url).href)};
    const world = ${JSON.stringify(view())};
    let locates = 0, writes = 0;
    const service = createLeselangService({
      queryWorld: async query => { if (query.command === 'object.locate') { locates++; assert.fail('Invalid pointer reached source reader.'); } return structuredClone(world); },
      executeWorldCommand: () => { writes++; assert.fail('Read-only regression probe wrote author state.'); },
      runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: ${JSON.stringify(worker)}, protocolVersion: 4 }) }),
    });
    try {
      const input = ${JSON.stringify(request(view()))}; input.arguments.path = '/'.repeat(1000) + '~2';
      await assert.rejects(service.run(input), error => error.errorCode === 'leselang_request_invalid'
        || error.payload?.diagnostics?.some(item => item.code === 'leselang_request_invalid'));
      assert.equal(locates, 0); assert.equal(writes, 0);
      console.log(JSON.stringify({ status: 'rejected', locates, writes }));
    } finally { service.dispose(); }
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', source], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', watchdog;
  const completed = new Promise((resolve, reject) => {
    watchdog = setTimeout(() => { child.kill('SIGKILL'); reject(Error('Malformed-pointer child exceeded the 10-second regression guard.')); }, 10000);
    child.on('error', reject);
    child.stdout.on('data', chunk => { stdout += chunk; if (stdout.length > 4096) { child.kill('SIGKILL'); reject(Error('Unexpected probe output budget.')); } });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4096); });
    child.on('close', code => code === 0 ? resolve() : reject(Error(`Malformed-pointer probe exited ${code}: ${stderr}`)));
  });
  try { await completed; }
  finally { clearTimeout(watchdog); if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }
  assert.deepEqual(JSON.parse(stdout), { status: 'rejected', locates: 0, writes: 0 });
});
