import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { createWorldQueryService, readWorldSnapshot } from '../adapters/node-world-projection.mjs';
import { validateWorldQuery } from '../../engine/world-query.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { captureDiagnosticSourceRanges, attachSavedDiagnosticLocations } from '../../engine/diagnostic-source-locations.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { runWorldQuery } from '../world.mjs';
const hash = value => createHash('sha256').update(value).digest('hex');
const sceneId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
async function fixture(t, text) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-world-source-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/scene2d/', import.meta.url), root, { recursive: true });
  const file = path.join(root, 'documents/scenes/demo.json');
  if (text !== undefined) await fs.writeFile(file, text);
  return { root, file, query: createWorldQueryService(root) };
}
async function fingerprints(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (entry.isFile()) {
    const name = path.join(entry.parentPath || entry.path, entry.name); result[path.relative(root, name)] = hash(await fs.readFile(name));
  }
  return result;
}

test('source query rejects malformed pointers and missing fields before reading a workspace', async () => {
  let reads = 0; const query = createWorldQueryService('/not-a-workspace', { readSnapshot() { reads++; assert.fail(); } });
  for (const value of [{}, { objectId: sceneId }, { propertyPath: '' }, { objectId: sceneId, propertyPath: 'root' },
    { objectId: sceneId, propertyPath: '/bad~' }, { objectId: sceneId, propertyPath: '/x', extra: 'x' },
    { objectId: sceneId, propertyPath: '/' + 'x'.repeat(1024) }]) {
    await assert.rejects(query({ command: 'object.locate', ...value }), error => error.errorCode === 'world_query_invalid');
  }
  assert.equal(reads, 0);
  assert.deepEqual(validateWorldQuery({ command: 'object.locate', objectId: sceneId, propertyPath: '' }), { command: 'object.locate', objectId: sceneId, propertyPath: '' });
});

test('saved source and CLI share native UTF16 ranges without changing author files or lexical values', async t => {
  const content = '\uFEFF{\r\n "title":"中英日 🌬", "large":900719925474099312345, "a/b":{"~key":["雪😀"]}\r\n}\r\n';
  const f = await fixture(t, content), before = await fingerprints(f.root), view = await f.query();
  const propertyPath = '/a~1b/~0key/0', input = { command: 'object.locate', objectId: sceneId, propertyPath, expectedRevision: view.revision };
  const result = await f.query(input), object = view.objects.find(row => row.id === sceneId);
  assert.deepEqual(result, { worldId: view.worldId, revision: view.revision, objectId: sceneId, objectRevision: object.revision,
    sourcePath: 'documents/scenes/demo.json', sourceRevision: object.documentRefs[0].sourceRevision, propertyPath,
    location: locateJsonSource(parseJsonSource(content), propertyPath, { nearest: true }) });
  assert.equal(content.slice(result.location.start, result.location.end), '"雪😀"');
  assert.deepEqual(await runWorldQuery(['--root', f.root, '--command', 'object.locate', '--object', sceneId, '--property-path', propertyPath, '--revision', view.revision]), result);
  assert.deepEqual(await fingerprints(f.root), before);
});

test('nearest-container and scalar root semantics agree with the existing source locator', async t => {
  for (const content of ['{"arr":[1],"leaf":0}', '"雪😀"']) {
    const f = await fixture(t, content);
    for (const propertyPath of ['', '/arr/00', '/arr/3/missing', '/leaf/x', '/missing', '/']) {
      const result = await f.query({ command: 'object.locate', objectId: sceneId, propertyPath });
      assert.deepEqual(result.location, locateJsonSource(parseJsonSource(content), propertyPath, { nearest: true }));
    }
  }
});

test('equal-length external edits with restored timestamps invalidate the old World revision', async t => {
  const f = await fixture(t, '{"title":"甲","value":123}'), initial = await f.query(), stat = await fs.stat(f.file);
  await fs.writeFile(f.file, '{"title":"乙","value":123}'); await fs.utimes(f.file, stat.atime, stat.mtime);
  await assert.rejects(f.query({ command: 'object.locate', objectId: sceneId, propertyPath: '/value', expectedRevision: initial.revision }), error => error.errorCode === 'world_revision_conflict');
  const next = await f.query({ command: 'object.locate', objectId: sceneId, propertyPath: '/value' });
  assert.notEqual(next.revision, initial.revision); assert.equal((await fs.readFile(f.file, 'utf8')).slice(next.location.start, next.location.end), '123');
});

test('missing, nonJSON, ambiguous and oversized sources fail explicitly while existing World reads remain available', async t => {
  const f = await fixture(t, '{"v":1,"v":2}');
  await assert.rejects(f.query({ command: 'object.locate', objectId: sceneId, propertyPath: '/v' }), error => error.errorCode === 'json_source_query_invalid');
  const view = await f.query(), markdown = view.objects.find(row => row.id !== sceneId);
  await assert.rejects(f.query({ command: 'object.locate', objectId: markdown.id, propertyPath: '' }), error => error.errorCode === 'world_source_location_unavailable');
  await assert.rejects(f.query({ command: 'object.locate', objectId: 'not-an-object', propertyPath: '' }), error => error.errorCode === 'world_object_not_found');
  await fs.writeFile(f.file, '{"pad":"' + 'x'.repeat(131072) + '"}');
  assert.ok((await f.query()).objects.length);
  await assert.rejects(f.query({ command: 'object.locate', objectId: sceneId, propertyPath: '/pad' }), error => error.errorCode === 'json_source_query_content_limit');
  await fs.rm(f.file);
  await assert.rejects(f.query({ command: 'object.locate', objectId: sceneId, propertyPath: '' }), error => error.errorCode === 'world_source_location_unavailable');
});

test('pending author recovery fence remains mandatory for source observation', async t => {
  const f = await fixture(t, '{"v":1}');
  const active = path.join(f.root, '.viento/world-transactions/active'); await fs.mkdir(active, { recursive: true });
  await assert.rejects(f.query({ command: 'object.locate', objectId: sceneId, propertyPath: '/v' }), error => error.errorCode === 'world_recovery_required');
});

test('diagnostic range enrichment uses native batches, preserves order and keeps large-source compatibility', () => {
  const text = '{"label":"雪😀","n":900719925474099312345}';
  const pointers = Array.from({ length: 130 }, (_, i) => i % 2 ? '/n' : '/missing');
  const result = captureDiagnosticSourceRanges(text, pointers);
  assert.equal(result.backend, 'rust-wasm');
  assert.deepEqual(result.locations, pointers.map(pointer => locateJsonSource(parseJsonSource(text), pointer, { nearest: true })));
  const large = '{"pad":"' + 'x'.repeat(131072) + '","n":900719925474099312345}';
  const compatibility = captureDiagnosticSourceRanges(large, ['/n']);
  assert.equal(compatibility.backend, 'legacy-js');
  assert.equal(large.slice(compatibility.locations[0].start, compatibility.locations[0].end), '900719925474099312345');
  const ambiguous = captureDiagnosticSourceRanges('{"a":1,"a":2}', ['/a']);
  assert.equal(ambiguous.backend, 'rust-wasm'); assert.deepEqual(ambiguous.locations, [null]);
  assert.equal(captureDiagnosticSourceRanges('{"k":1}', ['/bad~']).backend, 'legacy-js');
});

test('diagnostic source identities are not rebound to a mismatched revision or frozen object set', () => {
  const sourceRevision = 'sha256:' + 'a'.repeat(64), sourcePath = 'documents/x.json';
  const doc = { record: { id: sceneId }, sourcePath, sourceRevision, content: '{"v":1}' };
  const items = [{ objectId: sceneId, sourcePath, propertyPath: '/v' }, { objectId: sceneId, sourcePath, propertyPath: '/v', sourceRevision: 'sha256:' + 'b'.repeat(64) }];
  const before = structuredClone(items), result = attachSavedDiagnosticLocations(items, [doc], [sceneId]);
  assert.equal(result[0].sourceRange.exact, true); assert.equal(result[0].sourceRevision, sourceRevision);
  assert.deepEqual(result[1], items[1]); assert.deepEqual(items, before);
  assert.deepEqual(attachSavedDiagnosticLocations(items, [doc], []), items);
});

test('ordinary saved plan diagnostics return the native source range without publishing source', async t => {
  const f = await fixture(t), source = JSON.parse(await fs.readFile(f.file, 'utf8'));
  source.actors[0].speed = 'invalid'; const content = '\uFEFF' + JSON.stringify(source, null, 2).replaceAll('\n', '\r\n') + '\r\n';
  await fs.writeFile(f.file, content); const before = await fingerprints(f.root);
  const result = await captureBuildSnapshot(f.root, sceneId); assert.equal(result.ok, false);
  const issue = result.diagnostics.find(row => row.propertyPath === '/actors/0/speed'); assert.ok(issue, JSON.stringify(result.diagnostics));
  assert.deepEqual(issue.sourceRange, captureDiagnosticSourceRanges(content, [issue.propertyPath]).locations[0]);
  assert.equal(content.slice(issue.sourceRange.start, issue.sourceRange.end), '"invalid"');
  assert.deepEqual(await fingerprints(f.root), before);
});
