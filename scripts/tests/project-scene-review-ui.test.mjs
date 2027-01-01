import test from 'node:test';
import assert from 'node:assert/strict';
import { createObjectActions, createBuildReviewRequest } from '../../engine/object-actions.mjs';
import { prepareReviewedScene } from '../../engine/build-scene-review.mjs';
import { PROJECT_BUILD_API_PATH } from '../../engine/project-build-contract.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';

const id = n => '55555555-1234-4234-8234-' + String(n).padStart(12, '0');
const rev = c => 'sha256:' + c.repeat(64);
const backendId = 'org.viento.godot4';
const backend = { format: 'viento-execution-backend', schemaVersion: 1, id: backendId, version: '0.2.0', label: 'Godot 4',
  platforms: ['linux'], plans: [{ kind: 'project', schemaVersion: 1, runtimeProtocolVersion: 1 }],
  capabilities: ['scene2d', 'project.scenes'], execution: { build: true, headlessLogic: true, windowPreview: true,
    windowCapture: true, offscreenRender: false, embeddedViewport: false, gpuCompute: false }, extensions: [] };
const gate = { worldId: 'fixture', revision: rev('a') };
const actions = (objectId, fields = {}) => createObjectActions({ ...gate, objectId, sourceRevision: rev('b'),
  targetKind: objectId === id(1) ? 'project' : 'scene2d', ...fields }, { share: true, archive: true, build: 'unchecked' });
const target = { id: id(1), kind: 'project', title: 'Walk', sourcePath: 'documents/projects/a.json', entrySceneId: id(3) };
const member = { id: id(2), title: 'New quay', sourcePath: 'documents/scenes/quay.json' };
const receipt = actions(target.id);
const body = createBuildReviewRequest(receipt);
const origin = { receipt, title: target.title, path: target.sourcePath, isCurrent: () => true, leave: () => true, focus() {} };

function current() {
  const sceneChanges = {
    jobId: id(10), previousJobId: id(9), backendId, targetId: target.id, targetKind: 'project',
    assemblyChanged: true, assemblyMoved: true, inputMapChange: 'changed', orderChanged: false,
    previousEntrySceneId: id(2), previousEntryTitle: 'Old docks', entrySceneId: id(3),
    scenes: [
      { sceneId: id(2), title: member.title, change: 'source', previousIndex: 0, changedInputs: ['scene'] },
      { sceneId: id(3), title: 'Square', change: 'inputs', previousIndex: 1, changedInputs: ['behaviors'] },
      { sceneId: id(4), title: 'Left', change: 'removed', previousIndex: 2, changedInputs: [] },
    ],
  };
  return { supported: true, available: true, platform: 'linux', selectionCurrent: true, backend,
    scenes: [target, member, { id: id(3), title: 'Square', sourcePath: 'documents/scenes/square.json' }],
    job: { id: id(10), previousPlanJobId: id(9), backendId, kind: 'plan', phase: 'completed', status: 'succeeded',
      targetKind: 'project', sceneId: id(1), targetId: id(1), selection: body.selection, events: [], logs: '',
      plan: { kind: 'project', title: target.title, sceneCount: 2, actorCount: 1, resourceCount: 0,
        entrySceneId: target.entrySceneId, sceneChanges, snapshotId: rev('d') },
      diagnostics: [{ code: 'build_input_action_unmapped', severity: 'warning', message: 'Not mapped',
        sourcePath: 'documents/behaviors/map.json', sourceRevision: rev('e'), propertyPath: '/bindings' }] } };
}

test('a jump joins only a live, unique member to actions in the reviewed World', () => {
  const review = { body, path: target.sourcePath, kind: 'project', jobId: id(10), backend };
  const jump = prepareReviewedScene(review, current(), member.id);
  assert.deepEqual(jump.query, { command: 'object.actions', objectId: member.id, expectedRevision: gate.revision });
  const captured = jump.bind(actions(member.id));
  assert.equal(captured.member.sourceRevision, rev('b'));
  assert.equal(captured.member.sourcePath, member.sourcePath);
  assert.equal(captured.member.targetId, target.id);
  assert.equal(captured.member.memberId, member.id);
  assert.equal(captured.diagnostic, undefined);
  const descriptor = { id: member.id, sourcePath: member.sourcePath, documentType: 'scene', relations: [], assetBindings: [] };
  const registered = { ...gate, object: { id: member.id, name: member.title, worldId: gate.worldId,
    documentRefs: [{ sourcePath: member.sourcePath, sourceRevision: rev('b') }], provenance: { identity: 'registered', descriptor } } };
  assert.deepEqual(captured.registration(registered), { id: member.id, name: member.title, category: 'scene', sourcePath: member.sourcePath,
    relations: [], assetRefs: [] });
  for (const mutate of [
    reply => reply.revision = rev('c'), reply => reply.object.worldId = 'another', reply => reply.object.id = target.id,
    reply => reply.object.documentRefs.push(...reply.object.documentRefs), reply => reply.object.provenance.identity = 'derived',
    reply => reply.object.documentRefs[0].sourceRevision = rev('d'), reply => reply.object.provenance.descriptor.sourcePath = target.sourcePath,
  ]) {
    const reply = structuredClone(registered);
    mutate(reply);
    assert.equal(captured.registration(reply), null);
  }
  for (const data of [actions(id(3)), actions(member.id, { worldId: 'another' }), actions(member.id, { revision: rev('c') })]) {
    assert.throws(() => jump.bind(data), { errorCode: 'object_actions_invalid' });
  }
  assert.equal(jump.bind(actions(member.id, { targetKind: 'document' })), null);
  assert.equal(prepareReviewedScene(review, current(), id(4)), null);
  assert.equal(prepareReviewedScene(review, current(), id(3), id(8)), null);
  for (const patch of [{ selectionCurrent: false }, { selectionCurrent: undefined }, { catalogDiagnostic: {} },
    { scenes: [target] }, { scenes: [target, member, member] }, { scenes: [target, member, { ...member, id: id(7) }] },
    { scenes: [target, { ...member, frozenOnly: true }] }, { scenes: [target, { ...member, sourcePath: '../bad' }] }]) {
    assert.equal(prepareReviewedScene(review, { ...current(), ...patch }, member.id), null);
  }
});

async function harness({ fromSource = false, status = current() } = {}) {
  const context = { editable: true, dirty: false, creating: false, busy: false };
  const list = [], repairs = [], members = [], diagnostics = [], confirm = deferred(), activate = deferred();
  const h = await dialogHarness('app-project-build', { PROJECT_BUILD_API_PATH,
    async fetchJsonApiRequest(url, options) {
      list.push({ url, options });
      if (url.includes('command=object.actions')) return confirm.promise;
      return { payload: status };
    },
  });
  const controller = h.runtime.setupProjectBuild({ getContext: () => context,
    openSource: (...args) => { diagnostics.push(args); return false; },
    openAuthorSource: (path, options) => { members.push({ path, options }); return activate.promise; },
    connectRepair: () => ({ setAvailable() {}, refresh() {}, begin(item) { repairs.push(item); } }) });
  controller.setAvailable(true);
  assert.equal(controller.openReview({ ...origin, ...(fromSource ? { fromSource, previousJobId: id(8) } : {}) }), true);
  await flushDialogs();
  const section = h.element('projectBuildSceneChanges');
  const click = async elem => { assert.ok(elem); elem.click(); await flushDialogs(); };
  const answer = async value => { confirm.resolve({ payload: value }); await flushDialogs(); };
  return { ...h, context, list, repairs, members, diagnostics, section, click, answer, activate,
    launch: section.querySelector('button'), close: h.element('projectBuildClose'), next: h.element('projectBuildReviewContinue') };
}

function unchangedAssembly() {
  const status = current();
  const changes = status.job.plan.sceneChanges;
  Object.assign(changes, {
    assemblyChanged: false, assemblyMoved: false, inputMapChange: 'unchanged',
    previousEntrySceneId: changes.entrySceneId, previousEntryTitle: 'Square',
    scenes: changes.scenes.slice(0, 2).map(row => ({ ...row, change: 'unchanged', changedInputs: [] })),
  });
  return status;
}

test('moving only the assembly leaves the source and unchanged scenes unflagged', async () => {
  const status = unchangedAssembly();
  status.job.plan.sceneChanges.assemblyMoved = true;
  const h = await harness({ status });
  assert.match(h.section.textContent, /组装文件已移动或重命名/);
  assert.doesNotMatch(h.section.textContent, /组装原文有改动|有变化的场景|入口从/);
  assert.match(h.section.textContent, /输入未变的场景（2）/);
  assert.equal(h.section.querySelectorAll('button').length, 2);
});

test('a member move alone names only the move and opens the current path after verification', async () => {
  const status = unchangedAssembly();
  const moved = { ...member, sourcePath: 'documents/scenes/harbor.json' };
  status.scenes[1] = moved;
  Object.assign(status.job.plan.sceneChanges.scenes[0], { change: 'inputs', changedInputs: ['scenePath'] });
  const h = await harness({ status });
  const row = h.section.querySelector('li');
  assert.equal(row.querySelector('span').textContent, '场景文件已移动或重命名');
  assert.match(h.section.textContent, /有变化的场景（1）/);
  assert.doesNotMatch(h.section.textContent, /组装文件已移动|场景原文有改动|关联输入有改动|场景设置|角色数据/);
  await h.click(row.querySelector('button'));
  assert.equal(h.members.length, 0);
  await h.answer(actions(moved.id, { sourceRevision: rev('c') }));
  assert.equal(h.members.length, 1);
  assert.equal(h.members[0].path, moved.sourcePath);
  assert.equal(h.members[0].options.sourceRevision, rev('c'));
  assert.equal(h.members[0].options.verifyBeforeSelect, true);
  h.activate.resolve({ focus() {} }); await flushDialogs();
  assert.equal(h.repairs[0].member.sourcePath, moved.sourcePath);
  assert.equal(h.repairs[0].member.targetId, target.id);
});

test('a member move keeps simultaneous source and related changes and the entry marker', async () => {
  const status = current();
  const [first, entry] = status.job.plan.sceneChanges.scenes;
  first.changedInputs = ['scenePath', 'scene', 'actors'];
  entry.changedInputs = ['scenePath', 'behaviors'];
  const h = await harness({ status });
  const rows = h.section.querySelectorAll('li');
  assert.equal(rows[0].querySelector('span').textContent, '场景原文有改动 · 场景文件已移动或重命名 · 场景设置 · 角色数据');
  assert.equal(rows[1].querySelector('span').textContent, '关联输入有改动 · 场景文件已移动或重命名 · 脚本与行为绑定 · 入口场景');
});

test('a move with a source-only edit keeps the saved content notice', async () => {
  const status = unchangedAssembly();
  Object.assign(status.job.plan.sceneChanges.scenes[0], { change: 'source', changedInputs: ['scenePath'] });
  const h = await harness({ status });
  assert.equal(h.section.querySelector('li').querySelector('span').textContent, '场景原文有改动 · 场景文件已移动或重命名');
});

test('review preserves old entry names, distinguishes linked scripts and never links a removed member', async () => {
  const h = await harness();
  assert.match(h.section.textContent, /#1 Old docks.*#2 Square/);
  assert.match(h.section.textContent, /脚本与行为绑定/);
  assert.match(h.section.textContent, /输入映射有改动/);
  assert.match(h.section.textContent, /组装原文有改动/);
  assert.match(h.section.textContent, /组装文件已移动或重命名/);
  assert.equal(h.section.querySelectorAll('button').length, 2);
  assert.equal(h.section.querySelectorAll('li').at(-1).querySelector('button'), null);
  await h.click(h.launch);
  assert.ok(h.list.at(-1).url.includes('expectedRevision='));
  assert.equal(h.next.disabled, true);
  await h.answer(actions(member.id));
  assert.equal(h.members.length, 1);
  assert.equal(h.members[0].options.verifyBeforeSelect, true);
  const diagnostic = h.element('projectBuildDiagnostics').querySelector('button');
  assert.equal(diagnostic.disabled, true);
  await h.click(diagnostic);
  assert.equal(h.diagnostics.length, 0);
  h.activate.resolve({ focus() {} }); await flushDialogs();
  assert.equal(h.repairs.length, 1); assert.equal(h.repairs[0].member.memberId, member.id);
  assert.equal(h.element('projectBuildDialog').open, false);
  assert.equal(h.list.filter(call => call.options.method === 'POST').length, 1);
});

test('closing a lookup, starting a draft or receiving foreign actions never opens the member', async () => {
  for (const reason of ['close', 'draft', 'mismatch']) {
    const h = await harness();
    await h.click(h.launch);
    const signal = h.list.at(-1).options.signal;
    if (reason === 'close') { await h.click(h.close); assert.equal(signal.aborted, true); }
    if (reason === 'draft') h.context.dirty = true;
    await h.answer(actions(reason === 'mismatch' ? id(3) : member.id));
    assert.equal(h.members.length, 0); assert.equal(h.repairs.length, 0);
    if (reason === 'mismatch') {
      assert.equal(h.element('projectBuildPlanSummary').hidden, true);
      assert.equal(h.element('projectBuildError').hidden, false);
    }
  }
});

test('an intervening plan hides the wrong comparison both before and after the handoff', async () => {
  const h = await harness({ fromSource: true });
  assert.match(h.section.textContent, /无法与原审查对比/);
  assert.equal(h.launch, null);
  await h.click(h.next);
  assert.equal(h.element('projectBuildDialog').dataset.review, undefined);
  assert.match(h.section.textContent, /无法与原审查对比/);
  assert.doesNotMatch(h.section.textContent, /Old docks/);
});
