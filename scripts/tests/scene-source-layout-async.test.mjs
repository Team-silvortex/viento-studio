import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { dispatchStudioCoreSource } from '../../engine/studio-core.mjs';
import { createSceneSourceLayoutDraft, patchSceneSourcePositions, prepareSceneSourceLayoutApply } from '../../engine/scene-source-layout.mjs';
import { createSceneStructure } from '../../engine/scene-structure.mjs';
import { MAX_SCENE_DRAFT_BYTES } from '../../engine/scene-preview-contract.mjs';

const sceneId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', first = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', second = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const groupId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', sourcePath = 'documents/scenes/async.json', baseSourceRevision = 'sha256:' + '1'.repeat(64);
const hash = content => createHash('sha256').update(content).digest('hex'), digest = async content => hash(content);
const parse = content => JSON.parse(content.replace(/^\uFEFF/, ''));
const conflict = { errorCode: 'scene_source_layout_conflict' }, invalid = { errorCode: 'scene_source_layout_invalid' };
const cancelled = { name: 'AbortError', errorCode: 'scene_source_layout_cancelled' };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const gate = () => ({ entered: deferred(), release: deferred() });
function fixture(version = 3, count = 2) {
  const declaration = { format: 'viento-scene2d', schemaVersion: version, title: '原文 町 😀', viewport: [640, 480], background: '#123456',
    ...(version === 3 ? { groups: [{ groupId, name: 'Group' }] } : {}),
    actors: Array.from({ length: count }, (_, index) => ({ objectId: version === 1 && index ? second : first,
      ...(version >= 2 ? { instanceId: count === 2 ? [first, second][index] : `${index.toString(16).padStart(8, '0')}-2222-4222-8222-222222222222` } : {}),
      ...(version === 3 ? { groupId } : {}), position: index ? [300 + index - 1, 200] : [100, 0],
      useProjectionDefaults: true, speed: 120, imageResourceId: null })), note: { unchanged: 1.2 } };
  const content = '\uFEFF' + JSON.stringify(declaration, null, 2).replace('"position"', '"posit\\u0069on"').replace('100,', '1e2,').replace('120,', '1.2e2,').replaceAll('\n', '\r\n') + '\r\n';
  return sourceFixture(content);
}
function sourceFixture(content) {
  const declaration = parse(content), sourceRevision = 'sha256:' + hash(content);
  return { source: { sourcePath, baseSourceRevision, content }, model: { ok: true, format: 'viento-scene-preview',
    schemaVersion: declaration.schemaVersion === 1 ? 1 : 2, scene: { objectId: sceneId, sourcePath, sourceRevision },
    draft: { baseSourceRevision, sourceRevision }, actors: declaration.actors.map(actor => {
      const result = { ...structuredClone(actor), name: 'Resolved', size: [80, 60], color: '#123456', controls: 'none' };
      delete result.groupId; return result;
    }), ...(declaration.schemaVersion === 3 ? { sceneStructure: createSceneStructure(declaration) } : {}) } };
}
function tasks({ inspectGate, patchGate, inspectFailure, patchFailure, inspectTransform = value => value, patchTransform = value => value } = {}) {
  const calls = [];
  return { calls,
    async inspect(content, options) {
      calls.push({ operation: 'inspect', content, options });
      if (inspectGate) { inspectGate.entered.resolve(); await inspectGate.release.promise; }
      if (inspectFailure) throw inspectFailure;
      return inspectTransform(dispatchStudioCoreSource({ protocolVersion: 1, operation: 'sceneSource.inspect', content }));
    },
    async patch(content, changes, options) {
      calls.push({ operation: 'patch', content, changes, options });
      if (patchGate) { patchGate.entered.resolve(); await patchGate.release.promise; }
      if (patchFailure) throw patchFailure;
      return patchTransform(dispatchStudioCoreSource({ protocolVersion: 1, operation: 'sceneSource.patch', content, changes }));
    },
  };
}
async function open(t, value = fixture(), sourceTasks = tasks(), options = {}) {
  const draft = await createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks, ...options });
  t.after(() => draft.dispose()); return { ...value, draft, sourceTasks };
}

for (const version of [1, 2, 3]) test(`async schema ${version} inspect/review/apply preserve exact Rust results and source bytes`, async t => {
  const { source, draft, sourceTasks } = await open(t, fixture(version));
  assert.deepEqual(sourceTasks.calls.map(call => call.operation), ['inspect']);
  assert.throws(() => draft.propose(), { errorCode: 'scene_source_layout_async_required' });
  const unchanged = await draft.proposeAsync(); assert.equal(unchanged.afterContent, source.content); assert.deepEqual(unchanged.changes, []);
  draft.setPosition(second, [350.5, -0]);
  const proposal = await draft.proposeAsync(), expected = patchSceneSourcePositions(source.content, proposal.changes);
  assert.equal(proposal.afterContent, expected.afterContent);
  assert.ok(proposal.afterContent.startsWith('\uFEFF')); assert.ok(proposal.afterContent.endsWith('\r\n'));
  assert.match(proposal.afterContent, /posit\\u0069on/); assert.match(proposal.afterContent, /1e2,/); assert.match(proposal.afterContent, /1.2e2,/); assert.match(proposal.afterContent, /町 😀/);
  const applied = await prepareSceneSourceLayoutApply(source, proposal, { digest, sourceTasks });
  assert.deepEqual(applied, expected); assert.deepEqual(sourceTasks.calls.map(call => call.operation), ['inspect', 'patch', 'patch', 'patch']);
  for (const name of ['command', 'beginSave', 'saveState', 'draftId']) assert.equal(name in draft, false);
  assert.deepEqual(draft.currentPosition(second), [350.5, 0]);
});

test('default synchronous propose is retained while its additive async proposal has identical semantics', async t => {
  const { model, source } = fixture(), draft = await createSceneSourceLayoutDraft(model, source, { digest }); t.after(() => draft.dispose());
  const unchanged = draft.propose(); assert.equal(typeof unchanged.then, 'undefined');
  assert.deepEqual(await draft.proposeAsync(), unchanged);
  draft.move([first, second], [5, 10]); assert.deepEqual(await draft.proposeAsync(), draft.propose());
  draft.undo(); assert.deepEqual(await draft.proposeAsync(), unchanged);
});

test('factory fixes source/model/provenance and bound task methods before delayed inspection', async t => {
  const value = fixture(), original = value.source.content, wait = gate(), sourceTasks = tasks({ inspectGate: wait });
  const pending = createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks }); await wait.entered.promise;
  value.source.content = '{}'; value.source.sourcePath = 'changed.json'; value.model.scene.objectId = first;
  value.model.actors[0].position[0] = 999; value.model.sceneStructure.groups[0].name = 'Changed';
  sourceTasks.inspect = () => assert.fail('Captured inspect function must remain fixed'); sourceTasks.patch = () => assert.fail('Captured patch function must remain fixed');
  wait.release.resolve(); const draft = await pending; t.after(() => draft.dispose());
  assert.deepEqual(draft.currentPosition(first), [100, 0]);
  const proposal = await draft.proposeAsync(); assert.equal(proposal.sceneId, sceneId); assert.equal(proposal.sourcePath, sourcePath); assert.equal(proposal.afterContent, original);
});

test('invalid model/source/accessor data reject before any asynchronous task is dispatched', async () => {
  for (const alter of [value => { value.model.actors[0].position[0]++; }, value => { value.source.baseSourceRevision = 'old'; },
    value => Object.defineProperty(value.model.scene, 'objectId', { get() { assert.fail('Model getter evaluated'); }, enumerable: true }),
    value => Object.defineProperty(value.source, 'content', { get() { assert.fail('Source getter evaluated'); }, enumerable: true }),
    value => { value.model.actors[0].toJSON = () => assert.fail('Serializer evaluated'); }]) {
    const value = fixture(), sourceTasks = tasks(); alter(value);
    await assert.rejects(createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks }), invalid);
    assert.equal(sourceTasks.calls.length, 0);
  }
});

test('apply fixes proposal, changes, source and expected output before delayed patch and digest', async t => {
  const value = fixture(), initial = await open(t, value); initial.draft.setPosition(second, [321, 222]);
  const proposal = await initial.draft.proposeAsync(), expected = proposal.afterContent, current = { ...value.source }, wait = gate();
  const sourceTasks = tasks({ patchGate: wait }), digestWait = gate();
  const pending = prepareSceneSourceLayoutApply(current, proposal, { sourceTasks, digest: async content => {
    digestWait.entered.resolve(); await digestWait.release.promise; return hash(content);
  } });
  await wait.entered.promise; current.content = '{}'; proposal.afterContent = '{}'; proposal.sourceRevision = baseSourceRevision;
  proposal.changes[0].position[0] = 999; proposal.changes.push({ objectId: first, position: [0, 0] });
  wait.release.resolve(); await digestWait.entered.promise;
  assert.throws(() => { sourceTasks.calls[0].changes[0].position[0] = 777; }, TypeError); digestWait.release.resolve();
  const result = await pending; assert.equal(result.afterContent, expected); assert.deepEqual(parse(result.afterContent).actors[1].position, [321, 222]);
});

test('async proposal rejects changed-then-restored geometry through set/undo/redo/reset generation', async t => {
  for (const mutate of [draft => { draft.setPosition(second, [400, 200]); draft.setPosition(second, [321, 222]); },
    draft => { draft.undo(); draft.redo(); }, draft => { draft.reset(); draft.setPosition(second, [321, 222]); },
    draft => { draft.move([first], [1, 0]); draft.undo(); }, draft => { draft.align([first, second], 'left'); draft.undo(); }]) {
    const wait = gate(), sourceTasks = tasks({ patchGate: wait }), { draft } = await open(t, fixture(), sourceTasks);
    draft.setPosition(second, [321, 222]); const pending = draft.proposeAsync(); await wait.entered.promise;
    mutate(draft); assert.deepEqual(draft.currentPosition(second), [321, 222]); wait.release.resolve();
    await assert.rejects(pending, conflict); assert.deepEqual(draft.currentPosition(second), [321, 222]);
    assert.deepEqual(parse((await draft.proposeAsync()).afterContent).actors[1].position, [321, 222]);
  }
});

test('a failed atomic geometry batch and an exact no-op do not invalidate a pending proposal', async t => {
  const wait = gate(), { draft } = await open(t, fixture(), tasks({ patchGate: wait })); draft.setPosition(second, [321, 222]);
  const pending = draft.proposeAsync(); await wait.entered.promise;
  assert.throws(() => draft.setPositions([{ objectId: first, position: [1, 2] }, { objectId: second, position: [100001, 0] }]));
  assert.equal(draft.setPosition(second, [321, 222]), false); wait.release.resolve(); assert.equal((await pending).changes.length, 1);
});

test('disposal fences late asynchronous proposals and releases the Rust session for another draft', async t => {
  const wait = gate(), { draft } = await open(t, fixture(), tasks({ patchGate: wait })); draft.setPosition(second, [321, 222]);
  const pending = draft.proposeAsync(); await wait.entered.promise; draft.dispose(); wait.release.resolve();
  await assert.rejects(pending, { errorCode: 'scene_layout_draft_invalid' });
  await assert.rejects(draft.proposeAsync(), { errorCode: 'scene_layout_draft_invalid' });
  const fresh = await open(t); assert.deepEqual(fresh.draft.currentPosition(second), [300, 200]);
});

test('configured task failure never falls back to synchronous source operations and remains retryable', async t => {
  const failure = Object.assign(new Error('Worker is unavailable'), { errorCode: 'studio_core_unavailable' });
  const value = fixture(), failed = tasks({ inspectFailure: failure });
  await assert.rejects(createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks: failed }), error => error === failure);
  const sourceTasks = tasks({ patchFailure: failure }), { draft } = await open(t, value, sourceTasks); draft.setPosition(second, [321, 222]);
  await assert.rejects(draft.proposeAsync(), error => error === failure); assert.equal(draft.state().dirty, true);
  const normal = await open(t, value); normal.draft.setPosition(second, [321, 222]); const proposal = await normal.draft.proposeAsync();
  await assert.rejects(prepareSceneSourceLayoutApply(value.source, proposal, { digest, sourceTasks }), error => error === failure);
  assert.equal(value.source.content.includes('321'), false); assert.equal(sourceTasks.calls.filter(call => call.operation === 'patch').length, 2);
});

test('pre-aborted inspect, proposal and apply never dispatch a task', async t => {
  const controller = new AbortController(); controller.abort(); const value = fixture(), sourceTasks = tasks();
  await assert.rejects(createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks, signal: controller.signal }), cancelled);
  assert.equal(sourceTasks.calls.length, 0);
  const { draft, sourceTasks: ready } = await open(t, value); draft.setPosition(second, [321, 222]);
  await assert.rejects(draft.proposeAsync({ signal: controller.signal }), cancelled); assert.equal(ready.calls.length, 1);
  const proposal = await draft.proposeAsync();
  await assert.rejects(prepareSceneSourceLayoutApply(value.source, proposal, { digest, sourceTasks, signal: controller.signal }), cancelled);
  assert.equal(sourceTasks.calls.length, 0);
});

test('aborting an ignored inspect signal retires opening promptly without allocating a geometry session', async t => {
  const value = fixture(), wait = gate(), sourceTasks = tasks({ inspectGate: wait }), controller = new AbortController();
  const pending = createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks, signal: controller.signal });
  await wait.entered.promise; controller.abort(); await assert.rejects(pending, cancelled);
  assert.equal(sourceTasks.calls[0].options.signal, controller.signal); wait.release.resolve();
  const fresh = await open(t); assert.deepEqual(fresh.draft.currentPosition(first), [100, 0]);
});

test('one cancelled proposal cannot cancel a parallel consumer or poison the same geometry draft', async t => {
  const wait = gate(), { draft, sourceTasks } = await open(t, fixture(), tasks({ patchGate: wait })); draft.setPosition(second, [321, 222]);
  const controller = new AbortController(), firstPending = draft.proposeAsync({ signal: controller.signal }), otherPending = draft.proposeAsync();
  await wait.entered.promise; controller.abort(); await assert.rejects(firstPending, cancelled); wait.release.resolve();
  assert.equal((await otherPending).changes.length, 1); assert.equal(sourceTasks.calls[1].options.signal, controller.signal);
  assert.equal((await draft.proposeAsync()).changes.length, 1); assert.equal(draft.state().dirty, true);
});

test('abort during patch or digest prevents returning a prepared editor replacement', async t => {
  const value = fixture(), { draft } = await open(t, value); draft.setPosition(second, [321, 222]); const proposal = await draft.proposeAsync();
  for (const stage of ['patch', 'digest']) {
    const wait = gate(), controller = new AbortController(), sourceTasks = tasks(stage === 'patch' ? { patchGate: wait } : {});
    const pending = prepareSceneSourceLayoutApply(value.source, proposal, { sourceTasks, signal: controller.signal,
      digest: stage === 'digest' ? async content => { wait.entered.resolve(); await wait.release.promise; return hash(content); } : digest });
    await wait.entered.promise; controller.abort(); await assert.rejects(pending, cancelled); wait.release.resolve();
    assert.equal(value.source.content.includes('321'), false);
  }
});

test('opening cancellation during digest leaves no retained Rust geometry session', async t => {
  const value = fixture(), wait = gate(), controller = new AbortController(), sourceTasks = tasks();
  const pending = createSceneSourceLayoutDraft(value.model, value.source, { sourceTasks, signal: controller.signal,
    digest: async content => { wait.entered.resolve(); await wait.release.promise; return hash(content); } });
  await wait.entered.promise; controller.abort(); await assert.rejects(pending, cancelled); wait.release.resolve();
  for (let index = 0; index < 33; index++) { const fresh = await createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks }); fresh.dispose(); }
  const fresh = await open(t); assert.equal(fresh.draft.state().dirty, false);
});

test('async port preserves actor/UTF8 byte/output growth budgets and maps request errors consistently', async t => {
  const value = fixture(), bytes = Buffer.byteLength(value.source.content), exact = sourceFixture(value.source.content + ' '.repeat(MAX_SCENE_DRAFT_BYTES - bytes));
  const { draft } = await open(t, exact); assert.equal((await draft.proposeAsync()).afterContent, exact.source.content);
  draft.setPosition(second, [100000, 200]); await assert.rejects(draft.proposeAsync(), { errorCode: 'scene_source_layout_content_limit' });
  draft.undo(); assert.equal((await draft.proposeAsync()).afterContent, exact.source.content);
  const overflow = { ...exact.source, content: exact.source.content + ' ' }, noCalls = tasks();
  await assert.rejects(createSceneSourceLayoutDraft(exact.model, overflow, { digest, sourceTasks: noCalls }), { errorCode: 'scene_source_layout_content_limit' }); assert.equal(noCalls.calls.length, 0);
  const full = await open(t, fixture(3, 128)); assert.equal(full.draft.actors().length, 128);
  const tooMany = fixture(2, 129); await assert.rejects(createSceneSourceLayoutDraft(tooMany.model, tooMany.source, { digest, sourceTasks: tasks() }), invalid);
  const badPort = tasks({ inspectFailure: Object.assign(new Error('Bad request'), { errorCode: 'studio_core_request_invalid' }) });
  await assert.rejects(createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks: badPort }), invalid);
});

test('incompatible asynchronous receipts and malformed ports fail closed without altering the draft', async t => {
  const value = fixture();
  for (const inspectTransform of [() => ({}), result => ({ ...result, actorCount: 129 }), result => ({ ...result, schemaVersion: 1 }), result => ({ ...result, extra: true })]) {
    await assert.rejects(createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks: tasks({ inspectTransform }) }), { errorCode: 'studio_core_unavailable' });
  }
  for (const patchTransform of [() => ({ afterContent: value.source.content, changedPaths: ['/actors/1/position/0'] }),
    result => ({ ...result, changedPaths: ['/actors/1/position/1', '/actors/1/position/0'] }), result => ({ ...result, extra: true })]) {
    const { draft } = await open(t, value, tasks({ patchTransform })); draft.setPosition(second, [321, 222]);
    await assert.rejects(draft.proposeAsync(), { errorCode: 'studio_core_unavailable' }); assert.deepEqual(draft.currentPosition(second), [321, 222]);
  }
  for (const sourceTasks of [null, {}, { inspect() {} }, { inspect: 1, patch() {} }, Object.defineProperty({ patch() {} }, 'inspect', { get() { assert.fail('Port getter evaluated'); } })]) {
    await assert.rejects(createSceneSourceLayoutDraft(value.model, value.source, { digest, sourceTasks }), invalid);
  }
});
