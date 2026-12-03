import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { captureSceneSourceTaskRequest as capture, validateSceneSourceTaskResult as validate } from '../../engine/scene-source-task.mjs';
import { dispatchStudioCoreSource, getStudioCoreMetadata } from '../../engine/studio-core.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const content = '\uFEFF{\r\n"format":"viento-scene2d","schemaVersion":2,"actors":[{"objectId":"' + id(1)
  + '","instanceId":"' + id(2) + '","position":[1.00,1e2],"label":"😀\\u754c"}]}\r\n';
const inspect = value => ({ protocolVersion: 1, operation: 'sceneSource.inspect', content: value ?? content });
const patch = (changes = [{ objectId: id(2), position: [-0, 25] }]) => ({ protocolVersion: 1, operation: 'sceneSource.patch', content, changes });
const reject = (run, code = 'studio_core_request_invalid') => assert.throws(run, { errorCode: code });
const invalidReceipt = run => reject(run, 'studio_core_unavailable');
const after = content.replace('[1.00,1e2]', '[0,25]');
const receipt = () => ({ afterContent: after, changedPaths: ['/actors/0/position/0', '/actors/0/position/1'] });

test('source task accepts only exact existing inspect/patch requests and retains source bytes and numeric identity', () => {
  assert.deepEqual(capture(inspect()), inspect());
  const input = patch(), captured = capture(input);
  assert.equal(captured.content, content); assert.ok(Object.is(captured.changes[0].position[0], -0));
  assert.ok(Object.isFrozen(captured)); assert.ok(Object.isFrozen(captured.changes));
  assert.ok(Object.isFrozen(captured.changes[0])); assert.ok(Object.isFrozen(captured.changes[0].position));
  input.content = 'changed'; input.changes[0].objectId = id(3); input.changes[0].position[0] = 88; input.changes.push({});
  assert.equal(captured.content, content); assert.equal(captured.changes[0].objectId, id(2));
  assert.equal(captured.changes.length, 1); assert.ok(Object.is(captured.changes[0].position[0], -0));
  assert.deepEqual(capture(Object.assign(Object.create(null), inspect())), inspect());
});

test('task carrier refuses extra operations, protocol changes and request authority fields', () => {
  for (const input of [null, [], {}, { ...inspect(), protocolVersion: 2 }, { ...inspect(), protocolVersion: '1' },
    { ...inspect(), operation: 'sceneSource.inspect\n' }, { ...inspect(), operation: 'layoutDraft.create' },
    { ...inspect(), operation: 'scene.update' }, { ...inspect(), changes: [] },
    { ...inspect(), root: '/tmp/author' }, { ...inspect(), sourceToken: 'owner' }, { ...inspect(), signal: null },
    { ...inspect(), content: new String(content) }, { ...patch(), changes: undefined },
    Object.create(inspect())]) reject(() => capture(input));
  const missing = patch(); delete missing.changes; reject(() => capture(missing));
});

test('request accessors and custom serializers never execute, including nested change and position fields', () => {
  let calls = 0;
  for (const key of ['operation', 'content', 'protocolVersion', 'changes']) {
    const input = patch(); Object.defineProperty(input, key, { enumerable: true, get() { calls++; return key === 'changes' ? [] : content; } });
    reject(() => capture(input));
  }
  for (const key of ['objectId', 'position']) {
    const input = patch(); Object.defineProperty(input.changes[0], key, { enumerable: true, get() { calls++; return id(2); } });
    reject(() => capture(input));
  }
  const position = patch(); Object.defineProperty(position.changes[0].position, '0', { enumerable: true, get() { calls++; return 0; } });
  reject(() => capture(position));
  const serializer = inspect(); serializer.toJSON = () => { calls++; return inspect(); }; reject(() => capture(serializer));
  const nested = patch(); nested.changes.toJSON = () => { calls++; return []; }; reject(() => capture(nested));
  const inherited = inspect(); Object.setPrototypeOf(inherited, { toJSON() { calls++; return inspect(); } }); reject(() => capture(inherited));
  assert.equal(calls, 0);
});

test('dense plain arrays and exact records reject symbols, sparse entries and hidden fields before serialization', () => {
  const values = [];
  const symbolic = patch(); symbolic[Symbol('extra')] = 1; values.push(symbolic);
  const hidden = inspect(); Object.defineProperty(hidden, 'private', { value: 1 }); values.push(hidden);
  const sparse = patch(); sparse.changes.length = 2; values.push(sparse);
  const sparsePosition = patch(); delete sparsePosition.changes[0].position[1]; values.push(sparsePosition);
  const symbolChange = patch(); symbolChange.changes[0][Symbol('extra')] = 1; values.push(symbolChange);
  const extraChange = patch(); extraChange.changes[0].value = 3; values.push(extraChange);
  const extraArray = patch(); extraArray.changes.extra = 1; values.push(extraArray);
  const subclass = patch(); subclass.changes = new (class Rows extends Array {})(...subclass.changes); values.push(subclass);
  for (const input of values) reject(() => capture(input));
});

test('transport bounds UTF-8 content and 128 changes without parsing or normalizing author JSON', () => {
  assert.equal(capture(inspect('x'.repeat(131072))).content.length, 131072);
  assert.equal(capture(inspect('中'.repeat(43690) + 'xx')).content.length, 43692);
  for (const source of ['x'.repeat(131073), '中'.repeat(43691)]) reject(() => capture(inspect(source)), 'studio_core_input_limit');
  for (const source of ['\ud800', '\udc00', 'a\ud800b']) reject(() => capture(inspect(source)));
  assert.equal(capture(inspect('{unfinished')).content, '{unfinished', 'Rust alone parses the source');
  assert.equal(capture(inspect('"\\ud800"')).content, '"\\ud800"', 'escaped author bytes are not a literal invalid Unicode scalar');
  assert.equal(capture(patch(Array.from({ length: 128 }, (_, i) => ({ objectId: id(i), position: [0, 0] })))).changes.length, 128);
  reject(() => capture(patch(Array.from({ length: 129 }, (_, i) => ({ objectId: id(i), position: [0, 0] })))), 'studio_core_input_limit');
});

test('change identities and finite position shapes are bounded while scene membership and geometry remain Rust rules', () => {
  for (const objectId of [id(2) + '\n', id(2).toUpperCase().replace('00000000', 'ABCDEFAB'), '', 'opaque', null]) reject(() => capture(patch([{ objectId, position: [0, 0] }])));
  for (const position of [[NaN, 0], [Infinity, 0], [0], [0, 0, 0], ['0', 0], null]) reject(() => capture(patch([{ objectId: id(2), position }])));
  const values = [{ objectId: id(999), position: [Number.MAX_VALUE, -100001] }, { objectId: id(999), position: [0, 0] }];
  assert.deepEqual(capture(patch(values)).changes, values, 'unknown/duplicate UUIDs and finite out-of-range coordinates are not transport semantics');
  assert.deepEqual(capture(patch([])).changes, []);
});

test('inspection receipts are detached immutable shape-only results and reject mixed-domain payloads', () => {
  for (const schemaVersion of [1, 2, 3]) {
    const source = { schemaVersion, actorCount: 128 }, result = validate(source, inspect()); source.actorCount = 0;
    assert.deepEqual(result, { schemaVersion, actorCount: 128 }); assert.ok(Object.isFrozen(result));
  }
  for (const source of [null, [], { schemaVersion: 0, actorCount: 1 }, { schemaVersion: 1, actorCount: 0 },
    { schemaVersion: 1, actorCount: 129 }, { schemaVersion: 1, actorCount: 1.5 }, { schemaVersion: 1, actorCount: 1, sourcePath: '/tmp' },
    { afterContent: content, changedPaths: [] }, { protocolVersion: 1, ok: true, source: { schemaVersion: 1, actorCount: 1 } }]) invalidReceipt(() => validate(source, inspect()));
});

test('patch receipts enforce exact UTF-8 source and complete ordered coordinate paths without semantic reconstruction', () => {
  const source = receipt(), result = validate(source, patch()); source.afterContent = 'changed'; source.changedPaths[0] = '/private';
  assert.deepEqual(result, receipt()); assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.changedPaths));
  assert.deepEqual(validate({ afterContent: content, changedPaths: [] }, patch([])), { afterContent: content, changedPaths: [] });
  assert.equal(validate({ afterContent: after + ' ', changedPaths: ['/actors/127/position/1'] }, patch()).afterContent, after + ' ',
    'the transport does not infer actor membership or repair a trusted Rust result');
  for (const pointer of ['/actors/01/position/0', '/actors/128/position/0', '/actors/0/position/2', '/actors/0/position/0\n', '/private']) invalidReceipt(() => validate({ afterContent: after, changedPaths: [pointer] }, patch()));
  for (const paths of [['/actors/0/position/0', '/actors/0/position/0'], ['/actors/1/position/0', '/actors/0/position/0'],
    ['/actors/0/position/0', '/actors/0/position/1', '/actors/1/position/0']]) invalidReceipt(() => validate({ afterContent: after, changedPaths: paths }, patch()));
  for (const value of [{ afterContent: null, changedPaths: [] }, { afterContent: after, changedPaths: [] },
    { afterContent: content, changedPaths: ['/actors/0/position/0'] }, { ...receipt(), save: true },
    { afterContent: '中'.repeat(43691), changedPaths: ['/actors/0/position/0'] },
    { afterContent: '\ud800', changedPaths: ['/actors/0/position/0'] }]) invalidReceipt(() => validate(value, patch()));
});

test('receipt accessors, custom serializers, sparse arrays and symbolic fields never run or cross the boundary', () => {
  let calls = 0;
  const sources = [];
  const getter = receipt(); Object.defineProperty(getter, 'afterContent', { enumerable: true, get() { calls++; return after; } }); sources.push(getter);
  const pathGetter = receipt(); Object.defineProperty(pathGetter.changedPaths, '0', { enumerable: true, get() { calls++; return '/actors/0/position/0'; } }); sources.push(pathGetter);
  const serial = receipt(); serial.toJSON = () => { calls++; return receipt(); }; sources.push(serial);
  const sparse = receipt(); delete sparse.changedPaths[0]; sources.push(sparse);
  const symbolic = receipt(); symbolic[Symbol('extra')] = 1; sources.push(symbolic);
  for (const source of sources) invalidReceipt(() => validate(source, patch()));
  assert.equal(calls, 0);
  const requestGetter = patch(); Object.defineProperty(requestGetter, 'changes', { enumerable: true, get() { calls++; return []; } });
  reject(() => validate(receipt(), requestGetter)); assert.equal(calls, 0);
});

test('real Rust source patch passes shared receipt validation without changing canonical coordinate tokens', () => {
  const request = capture(patch()), result = validate(dispatchStudioCoreSource(request), request);
  assert.deepEqual(result, receipt());
});

test('valid legacy golden inspect and patch results are unchanged by capture and shared receipt validation', async t => {
  const fixture = JSON.parse(await fs.readFile(new URL('fixtures/studio-core-source/legacy-patches.json', import.meta.url), 'utf8'));
  assert.equal(fixture.cases.length, 82);
  for (const item of fixture.cases) {
    if (!item.expectedInspect.ok || !item.expected.ok) continue;
    await t.test(item.name, () => {
      const inspectRequest = capture(inspect(item.content)), inspectResult = validate(dispatchStudioCoreSource(inspectRequest), inspectRequest);
      const { ok: ignoredInspect, ...expectedInspect } = item.expectedInspect; assert.deepEqual(inspectResult, expectedInspect);
      const request = capture({ protocolVersion: 1, operation: 'sceneSource.patch', content: item.content, changes: item.changes });
      const result = validate(dispatchStudioCoreSource(request), request), { ok, ...expected } = item.expected;
      assert.deepEqual(result, expected);
    });
  }
});

// The task transport is deliberately strict; its carrier restrictions must not
// tighten the existing synchronous bridge after Rust has accepted its request.
test('default synchronous source dispatch retains cross-realm ordinary JSON carriers and array subclasses', () => {
  for (const input of [inspect(), patch()]) {
    const crossRealm = vm.runInNewContext('JSON.parse(raw)', { raw: JSON.stringify(input) });
    reject(() => capture(crossRealm));
    const expected = input.operation === 'sceneSource.inspect' ? { schemaVersion: 2, actorCount: 1 } : receipt();
    assert.deepEqual(dispatchStudioCoreSource(crossRealm), expected);
    assert.equal(getStudioCoreMetadata().ready, true);
  }
  const request = patch();
  request.changes = new (class Changes extends Array {})(...request.changes);
  request.changes[0].position = new (class Position extends Array {})(-0, 25);
  reject(() => capture(request));
  assert.deepEqual(dispatchStudioCoreSource(request), receipt());
  assert.equal(getStudioCoreMetadata().ready, true);
  reject(() => dispatchStudioCoreSource({ ...inspect(), extra: true }), 'scene_source_layout_invalid');
  assert.equal(getStudioCoreMetadata().ready, true, 'Rust request rejection keeps the loaded synchronous core usable');
});
