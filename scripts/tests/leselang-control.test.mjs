import test from 'node:test';
import assert from 'node:assert/strict';
import { LESELANG_OPERATIONS, LESELANG_API_PATHS, captureLeselangRun, captureLeselangApply,
  leselangPage, leselangText, leselangObjectSummary, leselangJson, leselangCreationSummary } from '../../engine/leselang-control.mjs';
const revision = `sha256:${'a'.repeat(64)}`;
const request = () => ({ source: 'fn main() = studio.world.valid()', arguments: {}, expectedWorldId: 'world:sample', expectedRevision: revision });

test('Leselang catalog declares twenty-two scalar operations and no publication callback', () => {
  assert.equal(LESELANG_OPERATIONS.length, 22);
  assert.equal(new Set(LESELANG_OPERATIONS.map(item => item.name)).size, 22);
  assert.ok(LESELANG_OPERATIONS.every(item => Object.isFrozen(item) && Object.isFrozen(item.parameters)));
  assert.deepEqual(LESELANG_OPERATIONS.find(item => item.name === 'studio.property.propose_set'), { name: 'studio.property.propose_set',
    parameters: { object_id: 'string', property_path: 'string', value: 'string' }, result: 'string', capability: 'studio.property.propose' });
  assert.deepEqual(LESELANG_API_PATHS, { catalog: '/api/leselang', run: '/api/leselang/run', apply: '/api/leselang/apply' });
});

test('Leselang requests detach exact fields, named UTF-8 strings and saved-world revisions', () => {
  const raw = request(); raw.arguments = { object: '你好🦊' }; raw.allowProposals = true;
  const checked = captureLeselangRun(raw); raw.arguments.object = 'changed';
  assert.equal(checked.arguments.object, '你好🦊'); assert.equal(checked.allowProposals, true);
  assert.ok(Object.isFrozen(checked.arguments));
  for (const mutate of [r => r.root = '/tmp', r => r.actor = 'agent', r => r.executable = '/bin/sh',
    r => r.expectedRevision = 'a'.repeat(64), r => r.allowProposals = 'true', r => delete r.expectedWorldId,
    r => r.source = '\ud800', r => r.source = '中'.repeat(6000), r => r.source = 'fn main() = 0\0',
    r => r.arguments = { x: '中'.repeat(1500) }, r => r.arguments = { x: null },
    r => r.arguments = { body: 'reserved' }, r => r.arguments = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`x${i}`, ''])),
    r => r.arguments = { a: 'a'.repeat(4096), b: 'b'.repeat(4096), c: 'c'.repeat(4096), d: 'd'.repeat(4096), e: 'x' }]) {
    const raw = request(); mutate(raw); assert.throws(() => captureLeselangRun(raw), { errorCode: 'leselang_request_invalid' });
  }
  let called = 0; const rawAccessor = request();
  Object.defineProperty(rawAccessor, 'source', { enumerable: true, get() { called++; return 'unsafe'; } });
  assert.throws(() => captureLeselangRun(rawAccessor)); assert.equal(called, 0);
  const rawRevision = request(); rawRevision.expectedRevision = { toString() { called++; return revision; } };
  assert.throws(() => captureLeselangRun(rawRevision)); assert.equal(called, 0);
});

test('opaque apply accepts only its UUID, never replacement commands or values', () => {
  const proposalId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  assert.deepEqual(captureLeselangApply({ proposalId }), { proposalId });
  for (const value of [{ proposalId, value: 'replaced' }, { proposalId, root: '/tmp' }, { proposalId, expectedRevision: revision },
    { proposalId: 'proposal:guessed' }, { command: 'property.set' }]) assert.throws(() => captureLeselangApply(value));
});

test('pages preserve exact unsigned offsets and both list count and UTF-8 budgets', () => {
  const items = Array.from({ length: 100 }, (_, i) => `object-${i}`);
  assert.equal(leselangPage(items, 0n).length, 64);
  assert.deepEqual(leselangPage(items, 99n), ['object-99']);
  assert.deepEqual(leselangPage(items, 18446744073709551615n), []);
  for (const value of [0, -1n, 18446744073709551616n, '0']) assert.throws(() => leselangPage(items, value));
  const result = leselangPage(Array.from({ length: 64 }, () => '中'.repeat(100)), 0n);
  assert.ok(Buffer.byteLength(result.join('')) <= 4096); assert.equal(result.length, 13);
  assert.throws(() => leselangText('x'.repeat(4097)));
});

test('object summary stays within scalar bounds without leaking arbitrary properties or host paths', () => {
  const view = { objects: [{ id: 'object', name: '中'.repeat(2000), typeRef: 'kind', revision,
    documentRefs: [{ sourcePath: `documents/${'🦊'.repeat(1000)}.txt`, sourceRevision: revision }], properties: { private: { value: 'unrequested secret' } } }] };
  const summary = leselangObjectSummary(view, 'object');
  assert.ok(Buffer.byteLength(summary) <= 4096); assert.doesNotMatch(summary, /unrequested secret/);
  assert.equal(JSON.parse(summary).propertyCount, 1);
});

test('creation summaries and author results reject oversized scalars without shortening content', () => {
  const catalog = { worldId: 'world', baseRevision: revision, documentRoot: 'documents',
    documentTypes: [{ id: 'behavior', label: 'Behavior' }], scene: { objectId: 'scene', instances: [{ instanceId: 'instance' }] }, sources: [] };
  const summary = JSON.parse(leselangCreationSummary(catalog));
  assert.equal(summary.instanceCount, 1); assert.equal(summary.sourceCount, 0); assert.equal(summary.scene.instances, undefined);
  assert.equal(JSON.parse(leselangJson({ content: '完整😀' })).content, '完整😀');
  assert.throws(() => leselangJson({ content: '中'.repeat(1400) }), { errorCode: 'leselang_scalar_limit' });
  assert.throws(() => leselangCreationSummary({ ...catalog, documentTypes: [{ id: 'x'.repeat(5000), label: 'Big' }] }), { errorCode: 'leselang_scalar_limit' });
  const op = LESELANG_OPERATIONS.find(item => item.name === 'studio.behavior.propose_create');
  assert.equal(op.capability, 'studio.behavior.propose');
  assert.deepEqual(Object.keys(op.parameters), ['scene_object_id', 'document_type', 'source_path', 'content']);
  assert.equal(LESELANG_OPERATIONS.find(item => item.name === 'studio.behavior.creation.animation.fill').capability, 'studio.world.read');
});
