import test from 'node:test';
import { buildPanelSources } from './helpers/build-panel-sources.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gameProgressSnapshot } from '../../engine/game-progress.mjs';
import { createGameProgressTransfer, planGameProgressImport } from '../../engine/game-progress-transfer.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred, editorHarness } from './editor-harness.mjs';
import { createObjectActions, createBuildReviewRequest } from '../../engine/object-actions.mjs';
import { captureBuildDiagnostic } from '../../engine/build-diagnostic.mjs';
import { PROJECT_BUILD_API_PATH } from '../../engine/build-plan.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const scenes = [{ id: 'scene-one', title: 'First scene', sourcePath: 'documents/scenes/first.json' },
  { id: 'scene-two', title: 'Second scene', sourcePath: 'documents/scenes/second.json' }];
const backendId = 'org.viento.godot4';
const backend = () => ({ format: 'viento-execution-backend', schemaVersion: 1, id: backendId, version: '0.2.0', label: 'Godot 4',
  platforms: ['linux'], plans: [{ kind: 'scene2d', schemaVersion: 1, runtimeProtocolVersion: 1 }, { kind: 'scene2d', schemaVersion: 2, runtimeProtocolVersion: 2 }],
  capabilities: ['scene2d', 'input.arrows', 'state.movement', 'image'],
  execution: { build: true, headlessLogic: true, windowPreview: true, windowCapture: true, offscreenRender: false, embeddedViewport: false, gpuCompute: false }, extensions: [] });
const initial = () => ({ supported: true, available: true, reason: null, platform: 'linux', backend: backend(), scenes, job: null, latestBuild: null });
const checkedTool = (status = 'unchecked', reason = null) => ({ format: 'viento-execution-tool-status', schemaVersion: 1, backendId,
  status, reason, identity: status === 'ready' ? { version: '4.7.2.stable', sha256: 'a'.repeat(64), platform: 'linux', arch: 'x64' } : null });
const plan = { snapshotId: 'sha256:frozen', title: 'First scene', actorCount: 1, resourceCount: 1 };
const job = (kind, status = 'running', extra = {}) => ({ id: `job-${kind}`, backendId, kind, status, sceneId: 'scene-one', phase: 'snapshot', diagnostics: [], events: [], logs: '', ...extra });
async function harness(options = {}) {
  const current = { editable: true, dirty: false, creating: false, busy: false, path: scenes[0].sourcePath };
  const calls = [], opened = [];
  let state = options.state || initial();
  const h = await dialogHarness('app-project-build', {
    PROJECT_BUILD_API_PATH,
    fetchJsonApiRequest: async (url, request) => {
      const waiting = deferred(); calls.push({ url, request, body: request.body ? JSON.parse(request.body) : null, ...waiting });
      if (!request.method) waiting.resolve({ payload: await state });
      return waiting.promise;
    }, ...options.overrides,
  });
  const controller = h.runtime.setupProjectBuild({ getContext: () => current, connectRepair: options.connectRepair,
    getSceneDraft: options.getSceneDraft, applySceneDraft: options.applySceneDraft,
    applied: options.applied, setBusy: options.setBusy,
    openSource: (...args) => { opened.push(args); return options.openSource ? options.openSource(...args) : true; } });
  controller.setAvailable(true); h.element('projectBuildBtn').click(); await flushDialogs();
  const setState = value => { state = value; };
  const refresh = async () => { h.element('projectBuildRefresh').click(); await flushDialogs(); };
  const tick = async () => { const [id, callback] = [...h.timers][0] || []; assert.ok(callback, 'a status poll is scheduled'); h.timers.delete(id); callback(); await flushDialogs(); };
  const resolve = async payload => { state = payload; calls.at(-1).resolve({ payload }); await flushDialogs(); };
  const finishPlan = async () => { h.element('projectBuildPlan').click(); await resolve({ ...state, job: job('plan', 'succeeded', { plan }) }); };
  return { ...h, current, calls, opened, controller, setState, refresh, tick, resolve, finishPlan };
}

test('completing a save restores access in an already open scene preview without a new request', async () => {
  const states = [];
  const h = await harness({ overrides: { setupScenePreview: options => ({
    setAvailable() {}, setScene() {}, invalidate: assert.fail,
    setVisible(visible) { if (visible) states.push(options.getContext().canEditScene); },
  }) } });
  h.current.busy = true;
  h.controller.setAvailable(true, ['scene.update'], { scenePreview: true });
  h.element('projectBuildTabPreview').click(); await flushDialogs();
  assert.equal(states.at(-1), false);
  const requests = h.calls.length;
  h.current.busy = false;
  h.controller.refreshEditorAccess();
  assert.equal(states.at(-1), true);
  const count = states.length;
  h.controller.refreshEditorAccess();
  assert.equal(states.length, count);
  h.current.dirty = true;
  h.controller.refreshEditorAccess();
  assert.equal(states.at(-1), false);
  assert.equal(h.calls.length, requests);
  h.element('projectBuildClose').click(); await flushDialogs();
  h.current.dirty = false;
  h.controller.refreshEditorAccess();
  assert.equal(states.at(-1), false);
});

test('an idle build panel points to the plan for the current target', async () => {
  const assembly = { id: 'project', title: 'Demo', kind: 'project', entrySceneId: scenes[0].id, sourcePath: 'documents/projects/demo.json' };
  const h = await harness({ state: { ...initial(), scenes: [assembly, ...scenes] } });
  const picker = h.element('projectBuildScene');
  for (const [target, expected] of [[scenes[0], '构建场景前，请先检查场景计划。'], [assembly, '构建项目前，请先检查组装工程的计划。']]) {
    picker.value = target.id;
    picker.dispatch('change');
    assert.equal(h.element('projectBuildStatus').textContent, expected);
    assert.ok(en[expected] && ja[expected]);
    assert.equal(h.element('projectBuildGenerate').disabled, true);
    assert.equal(h.element('projectBuildPlan').disabled, false);
  }
  const empty = await harness({ state: { ...initial(), scenes: [] } });
  assert.equal(empty.element('projectBuildStatus').textContent, '请选择构建目标。');
});

test('build UI checks a frozen plan, submits that snapshot, and waits for an explicit run', async () => {
  const h = await harness();
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  h.element('projectBuildPlan').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'plan', sceneId: 'scene-one' });
  await h.resolve({ ...initial(), job: job('plan') });
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  h.setState({ ...initial(), job: job('plan', 'succeeded', { plan }) }); await h.tick();
  assert.equal(h.element('projectBuildGenerate').disabled, false);
  assert.match(h.element('projectBuildPlanCounts').textContent, /First scene.*1.*1/);
  h.element('projectBuildGenerate').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'build', sceneId: 'scene-one', expectedSnapshotId: 'sha256:frozen' });
  const built = { ...initial(), job: job('build', 'succeeded'), latestBuild: { id: 'built-one', backendId, sceneId: 'scene-one', snapshotId: plan.snapshotId, title: plan.title } };
  await h.resolve(built);
  assert.equal(h.calls.filter(call => call.body?.action === 'run').length, 0);
  assert.equal(h.element('projectBuildHeadless').disabled, false);
  h.element('projectBuildHeadless').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'run', buildId: 'built-one', mode: 'headless' });
  await h.resolve({ ...built, job: job('run', 'succeeded', { events: [{ event: 'ready' }, { event: 'finished' }] }) });
  assert.match(h.element('projectBuildEvents').textContent, /2/);
  h.element('projectBuildWindow').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'run', buildId: 'built-one', mode: 'window' });
});

test('extended playtest belongs to the selected frozen assembly and shares one cancel action', async () => {
  const room = { ...scenes[0], id: '450250a1-7262-4278-a71b-0631d0d20458' };
  const target = { id: '7ac05536-52bb-487c-b11c-bbf30443ffba', title: 'Level set', kind: 'project', entrySceneId: room.id, sourcePath: 'documents/projects/demo.json' };
  const sessionId = 'dc76f859-f6f0-4bea-8b60-2c90f80b959a', snapshotId = 'sha256:' + 'a'.repeat(64);
  const latestBuild = { id: 'ddb818df-3fa2-4a25-8630-343320a32ebd', backendId, targetKind: 'project', sceneId: target.id, snapshotId,
    scenes: [{ sceneId: room.id, title: 'Frozen <room>' }] };
  const state = { ...initial(), playtest: { timeoutMs: 2700000 }, scenes: [target, room], latestBuild };
  const h = await harness({ state });
  const select = id => { h.element('projectBuildScene').value = id; h.element('projectBuildScene').dispatch('change'); };
  const button = h.element('projectBuildPlaytest'), panel = h.element('projectBuildPlaytestPanel');
  select(room.id);
  assert.equal(button.hidden, true);
  select(target.id);
  assert.equal(button.hidden, false);
  assert.equal(button.disabled, false);
  assert.match(h.element('projectBuildPlaytestHint').textContent, /45/);
  assert.equal(panel.hidden, true);
  button.click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'run', buildId: latestBuild.id, mode: 'playtest' });
  const sample = { assemblyId: target.id, sessionId, sceneId: room.id, wallMs: 61234, gameMs: 45000,
    totals: { sceneVisits: 7, eventPublishes: 345 }, counts: { stateRevision: 1800, handled: 341, skipped: 3, audioApplied: 0, animationApplied: 0 },
    peaks: { event: 1, completion: 0, audio: 1, animation: 0, targets: 0 },
    lastEvent: { label: 'hp.changed' }, lastState: { label: 'health' } };
  const playtest = { assemblyId: target.id, sessionId, phase: 'paused', latest: sample,
    retention: { total: 62, retained: 16 }, pending: { audio: 1, animation: 0, deliveries: 0, completions: 0 } };
  const live = job('run', 'running', { id: 'bb789cf2-a7cd-49b2-bd4d-2e43e4077fef', mode: 'playtest', buildId: latestBuild.id, snapshotId, targetId: target.id,
    targetKind: 'project', sceneId: target.id, playtest });
  await h.resolve({ ...state, job: live });
  assert.equal(button.disabled, true);
  assert.equal(panel.hidden, false);
  assert.match(h.element('projectBuildPlaytestTime').textContent, /01:01.*00:45/);
  assert.match(h.element('projectBuildPlaytestCounts').textContent, /Frozen <room>.*345.*1800/);
  assert.match(h.element('projectBuildPlaytestRecent').textContent, /hp\.changed/);
  h.element('projectBuildCancel').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'cancel', jobId: live.id });
  await h.resolve({ ...state, job: { ...live, status: 'cancelled', playtest: { ...playtest, phase: 'incomplete' } } });
  assert.equal(button.disabled, false);
  assert.equal(panel.hidden, false);
  select(room.id);
  assert.equal(panel.hidden, true);
  assert.equal(h.element('projectBuildPlaytestRecent').textContent, '');
  h.setState({ ...state, playtest: undefined }); await h.refresh();
  select(target.id);
  assert.equal(button.hidden, true);
  assert.equal(button.disabled, true);
  assert.equal(h.element('projectBuildWindow').disabled, false);
});

test('tool identity checks preserve approved plans, author drafts and control input through closing and reopening', async () => {
  const h = await harness({ state: { ...initial(), toolStatus: checkedTool() } });
  await h.finishPlan();
  const input = h.element('projectBuildControlProgram');
  input.value = '{ "unfinished author input"'; input.selectionStart = 3; input.selectionEnd = 8;
  h.current.dirty = true; h.controller.setAvailable(true);
  assert.equal(h.element('projectBuildToolCheck').disabled, false, 'an author draft does not block this read-only check');
  h.element('projectBuildToolCheck').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'tool-check' });
  assert.match(h.element('projectBuildAvailability').textContent, /正在检查工具身份/);
  assert.equal(h.element('projectBuildToolCheck').disabled, true);
  h.element('projectBuildClose').click(); await flushDialogs();
  h.element('projectBuildBtn').click(); await flushDialogs();
  await h.resolve({ ...initial(), toolStatus: checkedTool('ready'), job: job('plan', 'succeeded', { plan }) });
  assert.equal(h.current.dirty, true); assert.equal(input.value, '{ "unfinished author input"');
  assert.equal(input.selectionStart, 3); assert.equal(input.selectionEnd, 8);
  assert.match(h.element('projectBuildAvailability').textContent, /身份已确认.*4.7.2/);
  assert.equal(h.element('projectBuildPlanSummary').hidden, false);
  h.current.dirty = false; h.controller.setAvailable(true);
  assert.equal(h.element('projectBuildGenerate').disabled, false, 'the same approved plan survives the check');
  h.element('projectBuildGenerate').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'build', sceneId: 'scene-one', expectedSnapshotId: plan.snapshotId });
});

test('tool failures disable execution, preserve plan checks and render only safe status text', async () => {
  const h = await harness({ state: { ...initial(), toolStatus: checkedTool() } });
  await h.finishPlan(); h.element('projectBuildToolCheck').click();
  await h.resolve({ ...initial(), available: false, reason: 'tool_version', toolStatus: checkedTool('unavailable', 'tool_version'),
    job: job('plan', 'succeeded', { plan }) });
  assert.match(h.element('projectBuildAvailability').textContent, /版本不受支持/);
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.equal(h.element('projectBuildPlan').disabled, false);
  assert.equal(h.element('projectBuildToolCheck').disabled, false);
  h.element('projectBuildToolCheck').click();
  const ready = checkedTool('ready'); ready.identity.version = '4.7.2 <img onerror=window.bad>';
  await h.resolve({ ...initial(), toolStatus: ready, job: job('plan', 'succeeded', { plan }) });
  assert.match(h.element('projectBuildAvailability').textContent, /<img onerror=window.bad>/);
  assert.equal(h.element('projectBuildAvailability').children.length, 0);
  assert.equal(h.element('projectBuildGenerate').disabled, false);
});

test('external tool checks use read polling and cannot start build jobs or another probe', async () => {
  const h = await harness({ state: { ...initial(), toolStatus: checkedTool('checking') } });
  assert.equal(h.element('projectBuildToolCheck').disabled, true);
  assert.equal(h.element('projectBuildPlan').disabled, true);
  const requests = h.calls.length; h.element('projectBuildToolCheck').click(); h.element('projectBuildPlan').click();
  assert.equal(h.calls.length, requests);
  h.setState({ ...initial(), toolStatus: checkedTool('ready') }); await h.tick();
  assert.equal(h.calls.at(-1).body, null);
  assert.equal(h.element('projectBuildToolCheck').disabled, false);
  assert.equal(h.element('projectBuildPlan').disabled, false);
});

test('legacy hosts hide tool checking and malformed identities cannot replace accepted build state', async () => {
  const h = await harness();
  assert.equal(h.element('projectBuildToolCheck').hidden, true);
  await h.finishPlan();
  h.setState({ ...initial(), toolStatus: { ...checkedTool('ready'), backendId: 'org.viento.bevy' } }); await h.refresh();
  assert.equal(h.element('projectBuildToolCheck').hidden, true);
  assert.equal(h.element('projectBuildGenerate').disabled, true, 'a failed status read cannot authorize execution');
  assert.equal(h.element('projectBuildPlanSummary').hidden, false);
  h.setState({ ...initial(), toolStatus: checkedTool(), job: job('plan', 'succeeded', { plan }) }); await h.refresh();
  assert.equal(h.element('projectBuildToolCheck').hidden, false);
  assert.equal(h.element('projectBuildGenerate').disabled, false);
});

test('a lost tool-check response is reconciled by reading status without repeating the process', async () => {
  const h = await harness({ state: { ...initial(), toolStatus: checkedTool() } });
  h.element('projectBuildToolCheck').click();
  h.calls.at(-1).reject(new Error('Lost response')); await flushDialogs();
  h.setState({ ...initial(), toolStatus: checkedTool('ready') }); await h.tick();
  assert.equal(h.calls.filter(call => call.body?.action === 'tool-check').length, 1);
  assert.equal(h.calls.at(-1).body, null);
  assert.match(h.element('projectBuildAvailability').textContent, /身份已确认/);
});

test('offline author catalog blocks new plans and builds while preserving frozen execution, tools and runtime observations', async () => {
  const state = { ...initial(), toolStatus: checkedTool('ready'), job: job('plan', 'succeeded', { plan }),
    latestBuild: { id: 'built-one', backendId, sceneId: 'scene-one', snapshotId: plan.snapshotId } };
  const h = await harness({ state });
  h.setState({ ...state, catalogDiagnostic: { code: 'build_catalog_unavailable' } }); await h.refresh();
  assert.equal(h.element('projectBuildCatalogDiagnostic').hidden, false);
  assert.equal(h.element('projectBuildPlan').disabled, true);
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.equal(h.element('projectBuildHeadless').disabled, false);
  assert.equal(h.element('projectBuildWindow').disabled, false);
  assert.equal(h.element('projectBuildToolCheck').disabled, false);
  const calls = h.calls.length; h.element('projectBuildPlan').click(); h.element('projectBuildGenerate').click();
  assert.equal(h.calls.length, calls);
  h.element('projectBuildHeadless').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'run', buildId: 'built-one', mode: 'headless' });
  await h.resolve({ ...state, catalogDiagnostic: { code: 'build_catalog_unavailable' }, job: job('run', 'succeeded') });
  h.setState({ ...state, catalogDiagnostic: null }); await h.refresh();
  assert.equal(h.element('projectBuildCatalogDiagnostic').hidden, true);
  assert.equal(h.element('projectBuildPlan').disabled, false);
  assert.equal(h.element('projectBuildGenerate').disabled, false);
});

test('scene switching cannot reuse another scene plan or artifact', async () => {
  const h = await harness(); await h.finishPlan();
  h.setState({ ...initial(), job: job('plan', 'succeeded', { plan }), latestBuild: { id: 'built-one', backendId, sceneId: 'scene-one' } }); await h.refresh();
  h.element('projectBuildScene').value = 'scene-two'; h.element('projectBuildScene').dispatch('change');
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.equal(h.element('projectBuildHeadless').disabled, true);
  await h.refresh();
  assert.equal(h.element('projectBuildScene').value, 'scene-two');
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  h.element('projectBuildPlan').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'plan', sceneId: 'scene-two' });
});

test('saving a layout refreshes preview and invalidates the approved build plan without submitting a job', async () => {
  let layout; const refreshed = [];
  const h = await harness({ overrides: {
    setupSceneLayout: options => { layout = options; return { setAvailable() {}, open() {} }; },
    setupScenePreview: () => ({ setAvailable() {}, setScene() {}, setVisible() {}, invalidate: () => refreshed.push(true) }),
  } });
  h.controller.setAvailable(true, ['scene.update'], { scenePreview: true });
  await h.finishPlan();
  assert.equal(h.element('projectBuildGenerate').disabled, false);
  const writes = h.calls.filter(call => call.body).length;
  await layout.applied({ changes: [{ objectId: 'scene-one', sourcePath: scenes[0].sourcePath }] });
  assert.equal(refreshed.length, 1);
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  await h.refresh();
  assert.equal(h.element('projectBuildGenerate').disabled, true, 'polling cannot re-approve the old snapshot');
  assert.equal(h.calls.filter(call => call.body).length, writes, 'save never launches a plan or build');
});

test('draft, creation, busy and browse guards prevent task submission even when context changed after rendering', async () => {
  const h = await harness(); await h.finishPlan(); const count = h.calls.length;
  for (const key of ['dirty', 'creating', 'busy']) {
    h.current[key] = true; h.element('projectBuildGenerate').click();
    assert.equal(h.calls.length, count, key);
    h.current[key] = false;
    h.controller.setAvailable(true);
  }
  h.current.editable = false; h.element('projectBuildGenerate').click(); assert.equal(h.calls.length, count);
  assert.equal(h.current.dirty, false);
});

test('closing a running task preserves it and polling, while dirty drafts still allow cancellation', async () => {
  const h = await harness({ state: { ...initial(), job: job('run', 'running', { phase: 'running' }) } });
  h.current.dirty = true; h.element('projectBuildClose').click(); await flushDialogs();
  assert.equal(h.element('projectBuildDialog').open, false);
  assert.equal(h.current.dirty, true);
  assert.match(h.element('projectBuildBtn').textContent, /进行中/);
  await h.tick(); assert.equal(h.element('projectBuildDialog').open, false);
  h.element('projectBuildBtn').click(); await flushDialogs();
  assert.equal(h.element('projectBuildCancel').disabled, false);
  h.element('projectBuildCancel').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'cancel', jobId: 'job-run' });
  await h.resolve({ ...initial(), job: job('run', 'cancelled') });
  assert.equal(h.element('projectBuildCancel').hidden, true);
  assert.equal(h.current.dirty, true);
  assert.equal(h.timers.size, 0);
  const key = h.element('projectBuildDialog').dispatch('keydown', { key: 's', ctrlKey: true });
  assert.equal(key.defaultPrevented, true); assert.equal(key.stopped, true);
  h.element('projectBuildDialog').dispatch('cancel'); assert.equal(h.element('projectBuildDialog').open, false);
});

test('cancellation belongs to one job even when a later job replaces it before a terminal poll', async () => {
  const first = { ...initial(), job: job('run', 'running', { id: 'run-first' }) };
  const next = { ...initial(), job: job('run', 'running', { id: 'run-next' }) };
  for (const replacement of ['response', 'poll']) {
    const h = await harness({ state: first }), cancel = h.element('projectBuildCancel');
    const commands = () => h.calls.map(call => call.body).filter(Boolean);
    cancel.click(); cancel.click();
    await h.resolve(replacement === 'response' ? next : first);
    if (replacement === 'poll') {
      assert.equal(cancel.disabled, true);
      cancel.click(); await h.tick();
      assert.equal(cancel.disabled, true);
      h.setState(next); await h.tick();
    }
    assert.deepEqual(commands(), [{ action: 'cancel', jobId: 'run-first' }]);
    assert.equal(cancel.disabled, false, replacement);
    cancel.click();
    assert.deepEqual(commands().at(-1), { action: 'cancel', jobId: 'run-next' });
    await h.resolve({ ...next, job: { ...next.job, status: 'cancelled' } });
    assert.equal(h.timers.size, 0);
  }
});

test('a cancelling phase observed from another client cannot send a second cancellation', async () => {
  const h = await harness({ state: { ...initial(), job: job('run', 'running', { phase: 'cancelling' }) } });
  const cancel = h.element('projectBuildCancel');
  assert.equal(cancel.hidden, false);
  assert.equal(cancel.disabled, true);
  cancel.click();
  assert.equal(h.calls.filter(call => call.body).length, 0);
});

test('a lost cancel waits for confirmed status before another explicit attempt', async () => {
  const state = { ...initial(), job: job('run') };
  const h = await harness({ state }), cancel = h.element('projectBuildCancel');
  cancel.click(); h.calls.at(-1).reject(new Error('lost cancel response')); await flushDialogs();
  assert.match(h.element('projectBuildError').textContent, /刷新状态/);
  assert.equal(cancel.disabled, true);
  cancel.click();
  h.setState({}); await h.tick();
  assert.equal(cancel.disabled, true);
  h.setState(state); await h.tick();
  assert.equal(h.calls.filter(call => call.body).length, 1);
  assert.equal(cancel.disabled, false);
  cancel.click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'cancel', jobId: state.job.id });
  await h.resolve({ ...state, job: job('run', 'cancelled') });
});

test('a lost submission response is reconciled with GET without resubmitting the task', async () => {
  const h = await harness(); h.element('projectBuildPlan').click();
  h.calls.at(-1).reject(new Error('network lost')); await flushDialogs();
  assert.match(h.element('projectBuildError').textContent, /刷新状态/);
  h.setState({ ...initial(), job: job('plan', 'succeeded', { plan }) }); await h.tick();
  assert.equal(h.calls.filter(call => call.body).length, 1);
  assert.equal(h.element('projectBuildGenerate').disabled, false);
  assert.equal(h.element('projectBuildError').hidden, true);
});

test('diagnostics retain exact source coordinates, protect declined navigation, and render details as text', async () => {
  let allow = false;
  const diagnostic = { code: 'build_actor_value', sourcePath: scenes[0].sourcePath, propertyPath: '/actors/0/speed', objectId: 'actor-one', message: '<script>bad()</script>' };
  const h = await harness({ state: { ...initial(), job: job('plan', 'failed', { diagnostics: [diagnostic], logs: '<img src=x onerror=bad()>' }) }, openSource: () => allow });
  const link = h.element('projectBuildDiagnostics').querySelector('button');
  assert.match(link.textContent, /\/actors\/0\/speed/);
  link.click(); await flushDialogs();
  assert.equal(h.element('projectBuildDialog').open, true);
  assert.equal(h.opened[0][0], scenes[0].sourcePath);
  assert.equal(h.opened[0][1].propertyPath, diagnostic.propertyPath);
  assert.deepEqual(JSON.parse(JSON.stringify(h.opened[0][2])), { diagnostic: { code: 'build_actor_value', severity: 'error', messageKey: '角色字段的值不符合要求，请检查标出的位置。', detail: diagnostic.message } });
  assert.equal(h.element('projectBuildLogs').children.length, 0);
  assert.match(h.element('projectBuildLogs').textContent, /<script>/);
  allow = true; link.click(); await flushDialogs();
  assert.equal(h.element('projectBuildDialog').open, false);
});

test('preview and diagnostic navigation focus the source editor after the dialog closes, preserving legacy callbacks', async () => {
  for (const entry of ['preview', 'diagnostic']) {
    let preview; const focusStates = [];
    const diagnostic = { code: 'build_actor_value', sourcePath: scenes[0].sourcePath, propertyPath: '/actors/0/speed' };
    const h = await harness({ state: { ...initial(), job: job('plan', 'failed', { diagnostics: [diagnostic] }) },
      overrides: { setupScenePreview: options => { preview = options; return { setAvailable() {}, setScene() {}, setVisible() {}, invalidate() {} }; } },
      openSource: () => ({ focus: () => {
        focusStates.push(h.element('projectBuildDialog').open);
        h.element('docSourceEditor').focus();
      } }),
    });
    if (entry === 'preview') await preview.openSource(diagnostic.sourcePath, diagnostic);
    else { h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs(); }
    await flushDialogs();
    assert.deepEqual(focusStates, [false]);
    assert.equal(h.runtime.document.activeElement, h.element('docSourceEditor'));
    h.element('projectBuildBtn').click(); await flushDialogs();
    h.element('projectBuildClose').click(); await flushDialogs();
    assert.equal(h.runtime.document.activeElement, h.element('projectBuildBtn'));
    assert.equal(focusStates.length, 1);
  }
});

test('late source navigation cannot close a reopened dialog or replace a newer navigation focus', async () => {
  for (const interruption of ['reopen', 'newer']) {
    let preview; const reads = [], focused = [];
    const h = await harness({ overrides: { setupScenePreview: options => {
      preview = options; return { setAvailable() {}, setScene() {}, setVisible() {}, invalidate() {} };
    } }, openSource: () => { const read = deferred(); reads.push(read); return read.promise; } });
    const first = preview.openSource(scenes[0].sourcePath);
    if (interruption === 'reopen') {
      h.element('projectBuildClose').click(); await flushDialogs(); h.element('projectBuildBtn').click(); await flushDialogs();
    } else {
      const second = preview.openSource(scenes[1].sourcePath);
      reads[1].resolve({ focus: () => { focused.push('new'); h.element('docSourceEditor').focus(); } });
      await second; await flushDialogs();
    }
    reads[0].resolve({ focus: () => focused.push('old') });
    assert.equal(await first, false); await flushDialogs();
    assert.deepEqual(focused, interruption === 'reopen' ? [] : ['new']);
    assert.equal(h.element('projectBuildDialog').open, interruption === 'reopen');
    if (interruption === 'newer') assert.equal(h.runtime.document.activeElement, h.element('docSourceEditor'));
  }
});

test('queued dialog-close focus is discarded when the dialog is reopened before the close event', async () => {
  let preview; let focuses = 0;
  const h = await harness({ overrides: { setupScenePreview: options => {
    preview = options; return { setAvailable() {}, setScene() {}, setVisible() {}, invalidate() {} };
  } }, openSource: () => ({ focus: () => { focuses++; } }) });
  await preview.openSource(scenes[0].sourcePath);
  h.element('projectBuildBtn').click();
  h.element('projectBuildScene').focus();
  await flushDialogs();
  assert.equal(focuses, 0); assert.equal(h.element('projectBuildDialog').open, true);
  assert.equal(h.runtime.document.activeElement, h.element('projectBuildScene'));
});

test('multiple queued close events focus the final closed session only once', async () => {
  let preview; const focused = [];
  const h = await harness({ overrides: { setupScenePreview: options => {
    preview = options; return { setAvailable() {}, setScene() {}, setVisible() {}, invalidate() {} };
  } }, openSource: path => ({ focus: () => { focused.push(path); h.element('docSourceEditor').focus(); } }) });
  await preview.openSource(scenes[0].sourcePath);
  h.element('projectBuildBtn').click();
  await preview.openSource(scenes[1].sourcePath);
  await flushDialogs(); await flushDialogs();
  assert.deepEqual(focused, [scenes[1].sourcePath]);
  assert.equal(h.element('projectBuildDialog').open, false);
  assert.equal(h.runtime.document.activeElement, h.element('docSourceEditor'));
});

test('snapshot conflicts invalidate the approved plan and preserve original error details', async () => {
  const h = await harness(); await h.finishPlan(); h.element('projectBuildGenerate').click();
  h.calls.at(-1).reject(Object.assign(new Error('snapshot differs'), { payload: { errorCode: 'build_snapshot_conflict' } })); await flushDialogs();
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.match(h.element('projectBuildError').textContent, /工程内容已变化/);
  assert.match(h.element('projectBuildLogs').textContent, /snapshot differs/);
});

test('an unconfigured tool permits planning and blocks build/run; unsupported hosts hide the entry', async () => {
  const h = await harness({ state: { ...initial(), available: false, reason: 'tool_missing' } });
  assert.equal(h.element('projectBuildPlan').disabled, false);
  assert.match(h.element('projectBuildAvailability').textContent, /构建工具/);
  await h.finishPlan(); assert.equal(h.element('projectBuildGenerate').disabled, true);
  h.controller.setAvailable(false);
  assert.equal(h.element('projectBuildBtn').hidden, true);
  assert.equal(h.element('projectBuildDialog').open, false);
});

test('all build dialog user messages have English and Japanese translations', async () => {
  const source = await buildPanelSources();
  const keys = [...source.matchAll(/(?:'([^'\n]*[\u3400-\u9fff][^'\n]*)'|data-i18n="([^"]+)")/g)].map(match => match[1] || match[2]);
  for (const key of keys) { assert.ok(en[key], `English: ${key}`); assert.ok(ja[key], `Japanese: ${key}`); }
});


test('asynchronous snapshot conflicts invalidate the plan after the job completes', async () => {
  const h = await harness(); await h.finishPlan(); h.element('projectBuildGenerate').click();
  await h.resolve({ ...initial(), job: job('build') });
  h.setState({ ...initial(), job: job('build', 'failed', { diagnostics: [{ code: 'build_snapshot_changed', message: 'snapshot differs', sourcePath: scenes[0].sourcePath }] }) });
  await h.tick();
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.equal(h.element('projectBuildPlan').disabled, false);
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  assert.match(h.element('projectBuildDiagnostics').textContent, /工程内容已变化/);
});


test('editor build context resolves generated source paths without changing the active draft', async () => {
  let buildContext;
  const stopAfterBuildSetup = new Error('Stop before unrelated editor setup');
  const h = await editorHarness({
    setupStudioSystem: async ({ ports }) => { buildContext = ports.build.getContext; throw stopAfterBuildSetup; },
  });
  h.doc.sourcePath = 'docs-standard/documents/scenes/second.json';
  h.begin('未保存的场景草稿');
  h.state.editHasUnsavedChanges = true;
  await assert.rejects(h.runtime.initApp(), error => error === stopAfterBuildSetup);
  assert.equal(buildContext().path, 'documents/scenes/second.json');
  assert.equal(buildContext().dirty, true);
  assert.equal(h.source.value, '未保存的场景草稿');
  assert.equal(h.doc.sourcePath, 'docs-standard/documents/scenes/second.json');
});

test('source layout bridge uses the active draft, refreshes draft preview, and does not require a disk-write command', async () => {
  let preview, layout, sourceEnabled; const opened = [], applied = [], refreshes = [];
  const draft = { sourcePath: scenes[0].sourcePath, baseSourceRevision: 'sha256:' + 'a'.repeat(64), content: 'raw draft' };
  const h = await harness({ getSceneDraft: async path => { assert.equal(path, draft.sourcePath); return draft; },
    applySceneDraft: async proposal => { applied.push(proposal); return { applied: true }; },
    overrides: {
      setupScenePreview: options => { preview = options; return { setAvailable() {}, setScene() {}, setVisible() {}, invalidate() { assert.fail('Draft application cannot switch to saved mode'); }, refreshDraft() { refreshes.push('draft'); } }; },
      setupSceneLayout: options => { layout = options; return { setAvailable() {}, setSourceAvailable(value) { sourceEnabled = value; }, openSource: async input => { assert.equal(input.isCurrent(), true); opened.push(input); return true; } }; },
    } });
  h.controller.setAvailable(true, [], { scenePreview: true });
  Object.assign(h.current, { dirty: true, sceneDraftWritable: true, sceneDraftPath: scenes[0].sourcePath, sceneDraftToken: 'one' });
  assert.equal(sourceEnabled, true); assert.equal(preview.getContext().canEditScene, false);
  assert.equal(preview.getContext().canEditDraftLayout, true);
  assert.equal(await preview.editDraftLayout({ model: { scene: { objectId: scenes[0].id, sourcePath: scenes[0].sourcePath } }, images: new Map(), isCurrent: () => true }), true);
  assert.equal(opened[0].source, draft);
  const proposal = { sceneId: scenes[0].id, sourcePath: scenes[0].sourcePath };
  assert.equal((await layout.applySourceDraft(proposal)).applied, true); assert.equal(applied[0], proposal);
  await layout.sourceApplied(); assert.deepEqual(refreshes, ['draft']);
  assert.equal(h.calls.some(call => call.request.method === 'POST'), false);
  h.current.sceneDraftWritable = false; assert.equal(preview.getContext().canEditDraftLayout, false);
  await assert.rejects(layout.applySourceDraft(proposal), { errorCode: 'scene_source_layout_conflict' });
});

test('source layout bridge discards delayed opens after scene or dialog ownership changes', async () => {
  for (const change of ['scene', 'close', 'preview']) {
    const waiting = deferred(), opened = []; let preview, previewCurrent = true;
    const h = await harness({ getSceneDraft: () => waiting.promise, overrides: {
      setupScenePreview: options => { preview = options; return { setAvailable() {}, setScene() {}, setVisible() {}, invalidate() {} }; },
      setupSceneLayout: () => ({ setAvailable() {}, setSourceAvailable() {}, openSource: input => { opened.push(input); return true; } }),
    } });
    h.controller.setAvailable(true, [], { scenePreview: true });
    Object.assign(h.current, { dirty: true, sceneDraftWritable: true, sceneDraftPath: scenes[0].sourcePath });
    const request = preview.editDraftLayout({ model: { scene: { objectId: scenes[0].id, sourcePath: scenes[0].sourcePath } }, isCurrent: () => previewCurrent });
    if (change === 'scene') { h.element('projectBuildScene').value = scenes[1].id; h.element('projectBuildScene').dispatch('change'); }
    else if (change === 'close') h.element('projectBuildClose').click();
    else previewCurrent = false;
    waiting.resolve({ sourcePath: scenes[0].sourcePath, content: 'old draft' });
    assert.equal(await request, false); assert.equal(opened.length, 0);
    assert.equal(h.calls.some(call => call.request.method === 'POST'), false);
  }
});


test('source apply propagates live origin ownership to the asynchronous editor host', async () => {
  for (const change of ['scene', 'close', 'layout', 'reopen']) {
    let layout, owner, live = true;
    const h = await harness({ applySceneDraft: async (_proposal, options) => { owner = options.isCurrent; return { applied: true }; }, overrides: {
      setupSceneLayout: options => { layout = options; return { setAvailable() {}, setSourceAvailable() {} }; },
    } });
    h.controller.setAvailable(true, [], { scenePreview: true });
    Object.assign(h.current, { dirty: true, sceneDraftWritable: true, sceneDraftPath: scenes[0].sourcePath });
    await layout.applySourceDraft({ sceneId: scenes[0].id, sourcePath: scenes[0].sourcePath }, { isCurrent: () => live });
    assert.equal(owner(), true);
    if (change === 'scene') { h.element('projectBuildScene').value = scenes[1].id; h.element('projectBuildScene').dispatch('change'); }
    else if (change === 'layout') live = false;
    else {
      h.element('projectBuildClose').click(); await flushDialogs();
      if (change === 'reopen') { h.element('projectBuildBtn').click(); await flushDialogs(); }
    }
    assert.equal(owner(), false);
  }
});

test('source apply bridge forwards the exact owner signal so cancellation retires final worker preparation', async () => {
  let layout, received; const controller = new AbortController(), entered = deferred(), writes = [];
  const h = await harness({ applySceneDraft: async (proposal, ownership) => {
    received = ownership; entered.resolve();
    assert.equal(ownership.signal, controller.signal);
    assert.equal(ownership.isCurrent(), true);
    await new Promise((resolve, reject) => ownership.signal.addEventListener('abort', () => {
      reject(Object.assign(new Error('Final source task cancelled'), { name: 'AbortError', errorCode: 'scene_source_task_cancelled' }));
    }, { once: true }));
    writes.push(proposal); return { applied: true };
  }, overrides: {
    setupSceneLayout: options => { layout = options; return { setAvailable() {}, setSourceAvailable() {} }; },
  } });
  h.controller.setAvailable(true, [], { scenePreview: true });
  Object.assign(h.current, { dirty: true, sceneDraftWritable: true, sceneDraftPath: scenes[0].sourcePath });
  const proposal = { sceneId: scenes[0].id, sourcePath: scenes[0].sourcePath };
  const pending = layout.applySourceDraft(proposal, { signal: controller.signal, isCurrent: () => true });
  await entered.promise; assert.equal(received.signal, controller.signal); controller.abort();
  await assert.rejects(pending, { name: 'AbortError', errorCode: 'scene_source_task_cancelled' });
  assert.deepEqual(writes, []); assert.equal(h.calls.some(call => call.request.method === 'POST'), false);
});

test('problem rows belong to their task rather than the selected scene, and replaced rows cannot navigate', async () => {
  const diagnostic = { code: 'build_actor_value', sourcePath: scenes[0].sourcePath, propertyPath: '/actors/0/speed' };
  const first = job('plan', 'failed', { diagnostics: [diagnostic] });
  const h = await harness({ state: { ...initial(), job: first } });
  const old = h.element('projectBuildDiagnostics').querySelector('button');
  const task = h.element('projectBuildProblemsTask').textContent;
  h.element('projectBuildScene').value = scenes[1].id; h.element('projectBuildScene').dispatch('change');
  assert.equal(h.element('projectBuildProblemsTask').textContent, task);
  h.setState({ ...initial(), job: { ...first, id: 'another-task', sceneId: scenes[1].id } }); await h.refresh();
  old.click(); await flushDialogs(); assert.equal(h.opened.length, 0);
  assert.notEqual(h.element('projectBuildProblemsTask').textContent, task);
  h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs();
  assert.equal(h.opened.length, 1); assert.equal(h.opened[0][0], scenes[0].sourcePath);
});

test('identical polling preserves problem navigation ownership while newer results revoke it', async () => {
  const pending = deferred();
  const diagnostic = { code: 'build_actor_value', sourcePath: scenes[0].sourcePath, propertyPath: '/actors/0/speed' };
  const first = job('plan', 'failed', { diagnostics: [diagnostic] });
  const h = await harness({ state: { ...initial(), job: first }, openSource: () => pending.promise });
  h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs();
  const current = h.opened[0][2].isCurrent; assert.equal(current(), true);
  h.setState({ ...initial(), job: structuredClone(first) }); await h.refresh(); assert.equal(current(), true);
  h.setState({ ...initial(), job: { ...first, diagnostics: [{ ...diagnostic, message: 'new detail' }] } });
  await h.refresh(); assert.equal(current(), false);
  pending.resolve({ focus: () => assert.fail('obsolete result must not focus') }); await flushDialogs();
  assert.equal(h.element('projectBuildDialog').open, true);
});

test('malformed or foreign backend problems clear navigation and show an explicit unavailable result', async () => {
  const diagnostic = { code: 'build_actor_value', sourcePath: scenes[0].sourcePath };
  const first = job('plan', 'failed', { diagnostics: [diagnostic] });
  const h = await harness({ state: { ...initial(), job: first } });
  for (const next of [{ ...first, diagnostics: [{ ...diagnostic, sourcePath: '../outside.txt' }] },
    { ...first, backendId: 'another-backend' }]) {
    h.setState({ ...initial(), job: next }); await h.refresh();
    assert.equal(h.element('projectBuildDiagnostics').querySelector('button'), null);
    assert.equal(h.element('projectBuildProblemsEmpty').hidden, false);
    assert.notEqual(h.element('projectBuildProblemsEmpty').textContent, '');
    assert.equal(h.opened.length, 0);
  }
});


test('recipe materialization is offered only for a saved writable preview selection', async () => {
  const recipe = { id: 'recipe-one', title: 'Recipe', sourcePath: 'documents/recipe.json', kind: 'composition' };
  const opened = [], availability = [];
  const state = { ...initial(), previewDocuments: [...scenes.map(scene => ({ ...scene, kind: 'scene' })), recipe] };
  const h = await harness({ state, overrides: { setupSceneMaterialize: () => ({ open: id => opened.push(id), setAvailable: value => availability.push(value) }) } });
  h.controller.setAvailable(true, ['scene.create'], { scenePreview: true });
  assert.equal(h.element('projectBuildMaterialize').hidden, true);
  h.element('projectBuildTabPreview').click();
  assert.equal(h.element('projectBuildMaterialize').hidden, true, 'ordinary scenes keep their existing editors');
  h.element('projectBuildScene').value = recipe.id; h.element('projectBuildScene').dispatch('change');
  assert.equal(h.element('projectBuildMaterialize').hidden, false);
  assert.equal(h.element('projectBuildMaterialize').disabled, false);
  h.element('projectBuildMaterialize').click(); assert.deepEqual(opened, [recipe.id]);
  for (const change of [{ dirty: true }, { creating: true }, { busy: true }, { editable: false }]) {
    const saved = { ...h.current }; Object.assign(h.current, change);
    h.element('projectBuildMaterialize').dispatch('click');
    assert.deepEqual(opened, [recipe.id], 'event handler rechecks stale rendered controls'); Object.assign(h.current, saved);
  }
  h.setState({ ...state, job: job('run') }); await h.refresh();
  assert.equal(h.element('projectBuildMaterialize').disabled, true);
  h.element('projectBuildMaterialize').dispatch('click'); assert.equal(opened.length, 1);
  h.controller.setAvailable(true, [], { scenePreview: true });
  assert.equal(h.element('projectBuildMaterialize').hidden, true); assert.equal(availability.at(-1), false);
});

test('materialized scene becomes the build selection and requires a fresh explicit plan', async () => {
  const recipe = { id: 'recipe-one', title: 'Recipe', sourcePath: 'documents/recipe.json', kind: 'composition' };
  let bridge;
  const h = await harness({ state: { ...initial(), previewDocuments: [recipe] },
    overrides: { setupSceneMaterialize: options => { bridge = options; return { setAvailable() {}, open() {} }; } } });
  await h.finishPlan();
  h.controller.setAvailable(true, ['scene.create'], { scenePreview: true }); h.element('projectBuildTabPreview').click();
  const created = { id: 'created-scene', title: 'Created', sourcePath: 'documents/generated-scene.json' };
  h.setState({ ...initial(), scenes: [...scenes, created], previewDocuments: [recipe, { ...created, kind: 'scene' }], job: job('plan', 'succeeded', { plan }) });
  await bridge.applied({ object: { id: created.id } });
  assert.equal(h.element('projectBuildTabBuild').getAttribute('aria-selected'), 'true');
  assert.equal(h.element('projectBuildScene').value, created.id);
  assert.equal(h.element('projectBuildPlan').disabled, false);
  assert.equal(h.element('projectBuildGenerate').disabled, true, 'old recipe or scene review never approves a new build');
  assert.equal(h.calls.filter(call => call.body?.action === 'build' || call.body?.action === 'run').length, 0);
  h.element('projectBuildTabPreview').click(); assert.equal(h.element('projectBuildScene').value, recipe.id, 'recipe selection remains available');
});

test('materialization host context reports session, selection and external busy state independently', async () => {
  const recipe = { id: 'recipe-one', title: 'Recipe', sourcePath: 'documents/recipe.json', kind: 'composition' };
  let bridge;
  const h = await harness({ state: { ...initial(), previewDocuments: [recipe] },
    overrides: { setupSceneMaterialize: options => { bridge = options; return { setAvailable() {}, open() {} }; } } });
  h.controller.setAvailable(true, ['scene.create'], { scenePreview: true }); h.element('projectBuildTabPreview').click();
  h.current.nonWorldBusy = false; h.current.sceneDraftToken = 'source-token';
  const before = bridge.getContext(); assert.equal(before.visible, true); assert.equal(before.recipeId, recipe.id); assert.equal(before.sourceToken, 'source-token');
  bridge.setBusy(true); h.current.busy = true;
  assert.equal(bridge.getContext().busy, false, 'own transaction flag does not revoke its owner');
  h.current.nonWorldBusy = true; assert.equal(bridge.getContext().busy, true);
  h.current.nonWorldBusy = false; bridge.setBusy(false); assert.equal(bridge.getContext().busy, true);
  h.current.busy = false; h.element('projectBuildClose').click();
  assert.equal(bridge.getContext().visible, false);
  h.element('projectBuildBtn').click(); await flushDialogs(); assert.notEqual(bridge.getContext().session, before.session);
});


test('successful plan displays input-action warning, keeps build available and navigates to the exact binding', async () => {
  const message = '行为动作未在项目输入映射中找到。请检查行为参数和映射；脚本也可能在运行时注册该动作。';
  assert.ok(en[message]); assert.ok(ja[message]);
  const sourcePath = 'documents/behaviors/demo.json', sourceRevision = `sha256:${'a'.repeat(64)}`;
  const range = { encoding:'utf-16', start:20, end:35, exact:true, propertyPath:'/bindings/0/parameters/right_action' };
  const warning = { code:'build_input_action_unmapped', severity:'warning', message:'Action may be registered at runtime.',
    sourcePath, sourceRevision, propertyPath:range.propertyPath, sourceRange:range };
  const h = await harness({ state:{ ...initial(), job:job('plan', 'succeeded', { plan, diagnostics:[warning] }) } });
  const item = h.element('projectBuildDiagnostics').querySelector('li');
  assert.equal(item.dataset.severity, 'warning'); assert.match(item.textContent, /行为动作未在项目输入映射中找到/);
  assert.equal(h.element('projectBuildGenerate').disabled, false);
  item.querySelector('button').click(); await flushDialogs();
  assert.equal(h.opened.length, 1); assert.equal(h.opened[0][0], sourcePath);
  assert.deepEqual(h.opened[0][1].sourceRange, range);
});


test('successful legacy project plan shows the non-blocking missing-input-map warning in all languages', async () => {
  const message = '项目没有配置输入映射。请检查行为动作参数；脚本也可能在运行时注册该动作。';
  assert.ok(en[message]); assert.ok(ja[message]);
  const warning = { code:'build_input_action_unconfigured', severity:'warning', message:'The project has no input map.',
    sourcePath:'documents/behaviors/demo.json', propertyPath:'/bindings/0/parameters/right_action' };
  const h = await harness({ state:{ ...initial(), job:job('plan', 'succeeded', { plan, diagnostics:[warning] }) } });
  const item = h.element('projectBuildDiagnostics').querySelector('li');
  assert.equal(item.dataset.severity, 'warning'); assert.match(item.textContent, /项目没有配置输入映射/);
  assert.equal(h.element('projectBuildGenerate').disabled, false);
});

test('build diagnostics explain invalid Unicode titles and link to their source', async () => {
  const diagnostic = { code: 'build_scene_title_unicode', sourcePath: scenes[0].sourcePath, propertyPath: '/title', objectId: 'scene-one', message: 'unpaired surrogate' };
  const h = await harness({ state: { ...initial(), job: job('plan', 'failed', { diagnostics: [diagnostic] }) } });
  assert.match(h.element('projectBuildDiagnostics').textContent, /场景标题包含无效的 Unicode 字符/);
  h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs();
  assert.equal(h.opened.at(-1)[1].propertyPath, '/title');
});

async function selectionHarness() {
  const h = await harness();
  h.element('projectBuildClose').click(); await flushDialogs();
  h.controller.setAvailable(true, [], { scenePreview: true });
  const target = scenes[1];
  const receipt = createObjectActions({ worldId: 'world', revision: 'sha256:' + 'a'.repeat(64),
    objectId: target.id, sourceRevision: 'sha256:' + 'b'.repeat(64), targetKind: 'scene2d' },
  { share: true, archive: true, build: 'unchecked' });
  const command = createBuildReviewRequest(receipt);
  const state = { current: true, focus: 0, left: 0 };
  const origin = { receipt, path: target.sourcePath, title: target.title,
    isCurrent: () => state.current, focus() { state.focus++; }, leave() { state.left++; return true; } };
  const open = (options = {}) => h.controller.openReview({ ...origin, ...options });
  function result(status = 'succeeded', extra = {}) {
    return { ...initial(), job: job('plan', status, { sceneId: target.id, selection: command.selection,
      plan: status === 'succeeded' ? { ...plan, title: target.title, snapshotId: 'sha256:' + '6'.repeat(64) } : null, ...extra }) };
  }
  const posts = () => h.calls.filter(call => call.body).map(call => call.body);
  return { ...h, open, state, result, command, posts };
}

test('a negative saved-selection refresh retires the reviewed plan across handoff and cached status reads', async () => {
  for (const handedOff of [false, true]) {
    const h = await selectionHarness(); h.open();
    const done = h.result();
    await h.resolve(done);
    const next = h.element('projectBuildReviewContinue');
    assert.equal(next.disabled, false);
    if (handedOff) {
      h.setState({ ...done, selectionCurrent: true });
      next.click(); await flushDialogs();
      assert.equal(h.state.left, 1);
    }
    h.setState({ ...done, selectionCurrent: false });
    await h.refresh();
    assert.equal(h.element('projectBuildPlanSummary').hidden, true);
    assert.match(h.element('projectBuildError').textContent, /已变化/);
    assert.equal(h.element('projectBuildStatus').textContent, '');
    next.click();
    assert.equal(h.state.left, Number(handedOff));
    h.element('projectBuildGenerate').click();
    assert.deepEqual(h.posts(), [h.command]);
    h.element('projectBuildClose').click(); await flushDialogs();
    h.setState(done);
    h.element('projectBuildBtn').click(); await flushDialogs();
    h.element('projectBuildScene').value = scenes[1].id; h.element('projectBuildScene').dispatch('change');
    await h.refresh();
    assert.equal(h.element('projectBuildGenerate').disabled, true);
    assert.equal(h.element('projectBuildPlan').disabled, false);
    h.element('projectBuildPlan').click();
    await h.resolve(h.result('succeeded', { id: 'new-review', selection: undefined }));
    assert.equal(h.element('projectBuildGenerate').disabled, false);
    assert.equal(h.element('projectBuildError').hidden, true);
  }
});

test('a rejected snapshot stays retired when the reconciliation read returns the last success', async () => {
  const h = await harness(); await h.finishPlan();
  h.element('projectBuildGenerate').click();
  h.calls.at(-1).reject(Object.assign(new Error('changed'), { payload: { errorCode: 'build_snapshot_conflict' } }));
  await flushDialogs(); await h.tick();
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  assert.match(h.element('projectBuildError').textContent, /工程内容已变化/);
  assert.equal(h.element('projectBuildPlan').disabled, false);
  h.element('projectBuildGenerate').click();
  assert.deepEqual(h.calls.filter(call => call.body).map(call => call.body.action), ['plan', 'build']);
  h.element('projectBuildPlan').click();
  await h.resolve({ ...initial(), job: job('plan', 'succeeded', { id: 'new-plan', plan }) });
  assert.equal(h.element('projectBuildGenerate').disabled, false);
});

test('leaving review checks the live editor again even before the next paint', async () => {
  const h = await selectionHarness(); h.open(); await h.resolve(h.result());
  const next = h.element('projectBuildReviewContinue');
  for (const field of ['dirty', 'creating', 'editable', 'busy']) {
    h.current[field] = field !== 'editable';
    next.click();
    assert.equal(h.state.left, 0, field);
    h.controller.setAvailable(true);
    assert.equal(next.disabled, true, field);
    h.current[field] = field === 'editable';
    h.controller.setAvailable(true);
    assert.equal(next.disabled, false, field);
  }
  h.setState({ ...h.result(), selectionCurrent: true });
  next.click(); await flushDialogs();
  assert.equal(h.state.left, 1);
  assert.deepEqual(h.posts(), [h.command]);
});

test('a stale pinned assembly found in the source editor stays retired in the ordinary build picker', async () => {
  for (const returning of [true, false]) {
    const h = await inspectSavedReport({ project: true, oneFile: true });
    h.live.state = { ...h.state, selectionCurrent: false };
    const step = { signal: new AbortController().signal, isCurrent: () => true };
    assert.equal(await (returning ? h.back() : h.origins[0].navigation.moveFile(1, step)), false);
    assert.equal(h.opened.length, 1);
    h.live.state = { ...h.state };
    delete h.live.state.selectionCurrent;
    h.element('projectBuildBtn').click(); await flushDialogs();
    h.element('projectBuildScene').value = h.state.job.targetId;
    h.element('projectBuildScene').dispatch('change');
    await h.refresh();
    assert.equal(h.element('projectBuildGenerate').disabled, true);
    assert.match(h.element('projectBuildError').textContent, /已变化/);
    assert.equal(h.element('projectBuildPlan').disabled, false);
  }
});

test('a running review keeps its cancellation handle but cannot report a stale clean result', async () => {
  const h = await selectionHarness(), results = [];
  h.open({ fromSource: true, previousJobId: 'previous', onReviewed: (...args) => results.push(args) });
  await h.resolve(h.result('running'));
  h.setState({ ...h.result('running'), selectionCurrent: false });
  await h.refresh();
  assert.deepEqual(results, []);
  assert.equal(h.element('projectBuildCancel').disabled, false);
  h.setState(h.result());
  await h.tick(); await h.refresh();
  assert.deepEqual(results, [['job-plan', undefined]]);
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  assert.equal(h.element('projectBuildReviewContinue').hidden, true);
  assert.deepEqual(h.posts(), [h.command]);
});

test('a recheck cannot acknowledge the original plan as a new task for the same selection', async () => {
  const h = await selectionHarness(), results = [];
  h.open({ fromSource: true, previousJobId: 'job-plan', onReviewed: (...args) => results.push(args) });
  await h.resolve(h.result());
  assert.match(h.element('projectBuildError').textContent, /不匹配/);
  h.element('projectBuildReviewContinue').click();
  assert.equal(h.state.left, 0);
  assert.deepEqual(results, []);
  assert.deepEqual(h.posts(), [h.command]);
});

test('handoff reads the saved selection once and transfers only the exact result the author reviewed', async () => {
  for (const mutate of [
    value => { value.selectionCurrent = false; },
    value => { delete value.selectionCurrent; },
    value => { value.job.id = 'replacement'; },
    value => { value.job.plan.snapshotId = 'sha256:' + '5'.repeat(64); },
    value => { value.job.diagnostics.push({ code: 'build_actor_value' }); },
    value => { value.job.diagnosticsIncomplete = true; },
    value => { value.backend.version = '0.2.1'; },
  ]) {
    const h = await selectionHarness(); h.open(); await h.resolve(h.result());
    const changed = { ...h.result(), selectionCurrent: true };
    mutate(changed); h.setState(changed);
    const before = h.calls.length, next = h.element('projectBuildReviewContinue');
    next.focus(); next.click(); next.click(); await flushDialogs();
    assert.equal(h.state.left, 0);
    assert.equal(h.document.activeElement?.id, 'projectBuildClose');
    assert.equal(h.calls.length, before + 1);
    assert.equal(h.calls.at(-1).url, PROJECT_BUILD_API_PATH + '?raw=0&refresh=1');
    assert.equal(h.element('projectBuildPlanSummary').hidden, true);
    assert.equal(h.element('projectBuildError').hidden, false);
    assert.deepEqual(h.posts(), [h.command]);
  }
});

test('a handoff read cannot dismiss a new review or take over a draft started while it was pending', async () => {
  for (const close of [true, false]) {
    const h = await selectionHarness(), waiting = deferred();
    h.open(); await h.resolve(h.result());
    h.setState(waiting.promise);
    const next = h.element('projectBuildReviewContinue');
    next.click();
    assert.equal(next.disabled, true);
    if (close) {
      h.element('projectBuildClose').click(); await flushDialogs();
      assert.equal(h.open(), true);
      await h.resolve(h.result('succeeded', { id: 'fresh-plan' }));
    } else h.current.dirty = true;
    waiting.resolve({ ...h.result(), selectionCurrent: true }); await flushDialogs();
    assert.equal(h.state.left, 0);
    assert.equal(h.element('projectBuildDialog').dataset.review, 'scene2d');
    assert.equal(h.element('projectBuildError').hidden, true);
    assert.equal(h.element('projectBuildPlanSummary').hidden, false);
    assert.equal(next.disabled, !close);
    assert.equal(h.posts().length, close ? 2 : 1);
  }
});

test('a lost handoff read neither posts a replacement nor steals focus from an author inspecting the report', async () => {
  const h = await selectionHarness(), waiting = deferred();
  const done = h.result('succeeded', { diagnostics: [{ code: 'build_actor_value', severity: 'warning' }] });
  h.open(); await h.resolve(done);
  h.setState(waiting.promise);
  const next = h.element('projectBuildReviewContinue');
  next.focus(); next.click();
  const search = h.element('projectBuildProblemsSearch');
  search.focus(); waiting.reject(new Error('offline')); await flushDialogs();
  assert.equal(h.state.left, 0);
  assert.equal(h.document.activeElement?.id, search.id);
  assert.equal(h.element('projectBuildError').hidden, false);
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  assert.equal(h.timers.size, 0);
  assert.deepEqual(h.posts(), [h.command]);
});

test('opening Build from another editor checks the current catalog before trusting an earlier selection', async () => {
  const h = await selectionHarness(), previous = h.result();
  h.setState({ ...previous, selectionCurrent: false });
  h.element('projectBuildBtn').click(); await flushDialogs();
  assert.equal(h.calls.at(-1).url, PROJECT_BUILD_API_PATH + '?raw=0&refresh=1');
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.deepEqual(h.posts(), []);
});

test('a rejected selection before allocation cannot revive the matching plan via the ordinary picker', async () => {
  const h = await selectionHarness();
  h.open(); await h.resolve(h.result());
  h.element('projectBuildClose').click(); await flushDialogs();
  h.open();
  h.calls.at(-1).reject({ payload: { errorCode: 'build_selection_conflict' } }); await flushDialogs();
  h.element('projectBuildClose').click(); await flushDialogs();
  h.element('projectBuildBtn').click(); await flushDialogs();
  h.element('projectBuildScene').value = scenes[1].id; h.element('projectBuildScene').dispatch('change');
  await h.refresh();
  assert.equal(h.element('projectBuildGenerate').disabled, true);
  assert.equal(h.element('projectBuildPlan').disabled, false);
  assert.match(h.element('projectBuildError').textContent, /工程内容已变化/);
});

test('refreshing an interrupted review settles the source once even without a comparison baseline', async () => {
  for (const [status, fields] of [
    ['cancelled', {}], ['timeout', {}],
    ['failed', { diagnostics: [{ code: 'build_selection_conflict' }] }],
    ['failed', { diagnosticsIncomplete: true, diagnostics: [{ code: 'build_actor_value' }] }],
  ]) {
    const h = await selectionHarness(), calls = [];
    assert.equal(h.open({ fromSource: true, previousJobId: 'first', onReviewed: (...args) => calls.push(args) }), true);
    await h.resolve(h.result(status, { ...fields, id: 'second' }));
    await h.refresh(); await h.refresh();
    assert.deepEqual(calls, [['second', undefined]], status);
    assert.deepEqual(h.posts(), [h.command]);
  }
});

test('a pending file change cannot race a second step or a report return from the same source', async () => {
  const h = await inspectSavedReport({ project: true, oneFile: true });
  const { navigation } = h.origins[0], context = { signal: new AbortController().signal, isCurrent: () => true };
  const waiting = deferred();
  h.live.state = waiting.promise;
  const results = [navigation.moveFile(1, context), navigation.moveFile(1, context), h.back()];
  waiting.resolve(h.state);
  assert.deepEqual(await Promise.all(results), [true, false, false]);
  assert.deepEqual(h.reads, [PROJECT_BUILD_API_PATH + '?raw=0&refresh=1']);
  assert.equal(h.dialog.open, false);
  assert.equal(h.source.value, scenes[1].sourcePath);
  assert.equal(h.origins.length, 2);
});

test('World review bypasses preview and prior choices, preserving an explicit, snapshot-bound Build handoff', async () => {
  const h = await selectionHarness();
  h.element('projectBuildBtn').click(); await flushDialogs();
  h.element('projectBuildTabPreview').click();
  h.element('projectBuildClose').click(); await flushDialogs();
  assert.equal(h.open(), true); assert.equal(h.open(), false);
  assert.deepEqual(h.posts(), [h.command]);
  await h.resolve(h.result('running'));
  assert.equal(h.element('projectBuildScene').value, scenes[1].id);
  assert.equal(h.element('projectBuildTabBuild').getAttribute('aria-selected'), 'true');
  h.element('projectBuildReviewContinue').click(); assert.equal(h.state.left, 0);
  const done = h.result();
  h.setState(done); await h.tick();
  assert.equal(h.element('projectBuildProblems').hidden, true);
  assert.equal(h.element('projectBuildPlanSummary').hidden, false);
  for (const id of ['projectBuildPlan', 'projectBuildGenerate', 'projectBuildHeadless', 'projectBuildToolCheck', 'projectBuildTabPreview']) h.element(id).click();
  assert.deepEqual(h.posts(), [h.command]);
  h.setState({ ...done, selectionCurrent: true });
  h.element('projectBuildReviewContinue').click(); await flushDialogs();
  assert.equal(h.state.left, 1);
  assert.equal(h.element('projectBuildDialog').dataset.review, undefined);
  assert.equal(h.element('projectBuildScene').value, scenes[1].id);
  assert.equal(h.element('projectBuildGenerate').disabled, false);
  assert.deepEqual(h.posts(), [h.command]);
  h.element('projectBuildGenerate').click();
  assert.deepEqual(h.posts()[1], { action: 'build', sceneId: scenes[1].id, expectedSnapshotId: done.job.plan.snapshotId });
});

test('World review refuses busy or stale sessions, closes back to the origin, and ignores an earlier POST', async () => {
  const h = await selectionHarness();
  for (const field of ['dirty', 'creating', 'busy']) {
    h.current[field] = true; assert.equal(h.open(), false); h.current[field] = false;
  }
  h.state.current = false; assert.equal(h.open(), false); h.state.current = true;
  assert.equal(h.posts().length, 0);
  assert.equal(h.open(), true);
  const old = h.calls.at(-1);
  h.element('projectBuildClose').click(); await flushDialogs(); assert.equal(h.state.focus, 1);
  assert.equal(h.open(), true);
  old.resolve({ payload: h.result() }); await flushDialogs();
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  h.state.current = false;
  await h.resolve(h.result());
  assert.match(h.element('projectBuildError').textContent, /不匹配/);
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  assert.equal(h.state.left, 0);
  assert.equal(h.timers.size, 0);
});

test('a replaced task cannot transfer its snapshot or cancellation handle into World review', async () => {
  const h = await selectionHarness();
  for (const mutate of [
    value => { value.job.id = 'different-job'; },
    value => { value.job.selection = { ...value.job.selection, revision: 'sha256:' + '9'.repeat(64) }; },
    value => { value.scenes = [{ ...scenes[1], frozenOnly: true }]; },
    value => { value.scenes = [scenes[0]]; },
    value => { value.backend.version = '0.2.1'; },
    value => { value.job.plan.kind = 'project'; },
  ]) {
    assert.equal(h.open(), true);
    await h.resolve(h.result('running'));
    const other = h.result(); mutate(other);
    h.setState(other); await h.tick();
    assert.equal(h.element('projectBuildPlanSummary').hidden, true);
    assert.match(h.element('projectBuildError').textContent, /不匹配/);
    h.element('projectBuildCancel').click(); h.element('projectBuildReviewContinue').click();
    assert.equal(h.state.left, 0);
    assert.equal(h.timers.size, 0);
    h.element('projectBuildClose').click(); await flushDialogs();
  }
  assert.ok(h.posts().every(body => body.action === 'plan'));
});

test('World review cancels only its own plan and does not resubmit a rejected or unconfirmed request', async () => {
  const h = await selectionHarness(); h.open();
  await h.resolve(h.result('running'));
  h.element('projectBuildCancel').click(); h.element('projectBuildCancel').click();
  assert.deepEqual(h.posts(), [h.command, { action: 'cancel', jobId: 'job-plan' }]);
  await h.resolve(h.result('cancelled'));
  assert.equal(h.element('projectBuildReviewContinue').hidden, true);
  for (const [error, message] of [[{ errorCode: 'build_selection_conflict' }, /刷新后重新审查/], [new Error('offline'), /避免重复提交/]]) {
    h.element('projectBuildClose').click(); await flushDialogs(); h.open();
    h.calls.at(-1).reject(error); await flushDialogs();
    assert.match(h.element('projectBuildError').textContent, message);
    assert.equal(h.element('projectBuildProblems').hidden, true);
    assert.equal(h.timers.size, 0);
  }
  assert.equal(h.posts().length, 4);
});

test('a failed selected plan retains source diagnostics without a previous plan or generation controls', async () => {
  const h = await selectionHarness(); h.open();
  await h.resolve(h.result('failed', { diagnostics: [{ code: 'build_selection_conflict', message: 'changed' }] }));
  assert.equal(h.element('projectBuildProblems').hidden, false);
  assert.match(h.element('projectBuildDiagnostics').textContent, /刷新后重新审查/);
  assert.equal(h.element('projectBuildPlanSummary').hidden, true);
  assert.equal(h.element('projectBuildReviewContinue').hidden, true);
});

test('diagnostic repair returns to the owning task target even after changing the normal picker', async () => {
  const source = { sourcePath: 'documents/behaviors/first.json', sourceRevision: 'sha256:' + 'a'.repeat(64),
    code: 'build_behavior_invalid', severity: 'error', propertyPath: '/bindings/0', message: 'Error' };
  for (const kind of ['plan', 'build']) {
    const returns = [];
    const h = await harness({ state: { ...initial(), job: job(kind, 'failed', { diagnostics: [source] }) },
      connectRepair: () => ({ setAvailable() {}, begin(item) { returns.push(item); } }),
      openSource: () => ({ focus() {} }) });
    const picker = h.element('projectBuildScene');
    picker.value = scenes[1].id; picker.dispatch('change');
    h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs();
    assert.equal(returns.length, 1); assert.equal(returns[0].diagnostic.targetId, scenes[0].id);
    assert.equal(returns[0].targetPath, scenes[0].sourcePath);
    assert.equal(returns[0].diagnostic.sourcePath, source.sourcePath);
    assert.equal(returns[0].diagnostic.kind, kind);
  }
});

test('no repair return for a failed navigation, protected draft, missing source revision or frozen-only target', async () => {
  for (const mode of ['failed', 'draft', 'unlocated', 'frozen']) {
    const source = { sourcePath: scenes[0].sourcePath, code: 'build_actor_value', propertyPath: '/actors/0/speed',
      sourceRevision: mode === 'unlocated' ? '' : 'sha256:' + 'a'.repeat(64) };
    const state = { ...initial(), job: job('plan', 'failed', { diagnostics: [source] }) };
    if (mode === 'frozen') state.scenes = [{ ...scenes[0], frozenOnly: true }];
    const returns = [];
    const h = await harness({ state, connectRepair: () => ({ setAvailable() {}, begin(value) { returns.push(value); } }),
      openSource: () => mode === 'draft' ? true : mode === 'failed' ? false : { focus() {} } });
    h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs();
    assert.equal(returns.length, 0);
  }
});

test('rechecking the same target shows the adjacent plan changes through polling, refresh and a clean third review', async () => {
  const h = await selectionHarness();
  const field = propertyPath => ({ code: 'build_actor_value', sourcePath: 'documents/other.json', propertyPath });
  const totals = h.element('projectBuildProblemChanges'), oldRows = h.element('projectBuildProblemsResolved');
  const close = async () => { h.element('projectBuildClose').click(); await flushDialogs(); };
  h.open();
  await h.resolve(h.result('failed', { id: 'first', diagnostics: [field('/speed'), field('/color')] }));
  assert.equal(totals.hidden, true);
  await close();
  const completed = [], next = { previousPlanJobId: 'first', id: 'second' };
  h.open({ fromSource: true, previousJobId: 'first', onReviewed(...values) { completed.push(values); } });
  await h.resolve(h.result('running', next));
  assert.equal(totals.hidden, true);
  h.setState(h.result('failed', { ...next, diagnostics: [field('/color'), field('/size')] }));
  await h.tick();
  assert.deepEqual(completed, [['second', 2]]);
  assert.equal(totals.hidden, false);
  assert.deepEqual([totals.dataset.resolved, totals.dataset.remaining, totals.dataset.added], ['1', '1', '1']);
  assert.deepEqual(h.element('projectBuildDiagnostics').children.map(x => x.dataset.change), ['remaining', 'added']);
  assert.match(oldRows.textContent, /speed/);
  oldRows.open = true;
  await h.refresh();
  assert.equal(oldRows.open, true); assert.equal(totals.dataset.resolved, '1');
  assert.deepEqual(completed, [['second', 2]]);
  await close();
  h.open();
  assert.equal(totals.hidden, true);
  await h.resolve(h.result('succeeded', { id: 'third', previousPlanJobId: 'second' }));
  assert.equal(h.element('projectBuildProblems').hidden, false);
  assert.equal(totals.dataset.resolved, '2');
  assert.doesNotMatch(oldRows.textContent, /speed/); assert.match(oldRows.textContent, /color.*size/s);
  assert.equal(oldRows.open, false);
  assert.equal(h.posts().length, 3);
});

test('only a saved, pinned plan location recommends a row and slow reviews respect intervening input', async () => {
  for (const mode of ['saved', 'pointerdown', 'keydown', 'wheel', 'input', 'changed', 'unsaved', 'replaced']) {
    const h = await selectionHarness();
    const field = propertyPath => ({ code: 'build_actor_value', sourcePath: scenes[1].sourcePath, propertyPath,
      sourceRevision: 'sha256:' + 'a'.repeat(64) });
    const first = h.result('failed', { id: 'first', diagnostics: [field('/color'), field('/speed')] });
    h.open(); await h.resolve(first);
    const saved = captureBuildDiagnostic(first.job, 1);
    const repaired = mode === 'changed' ? { ...saved, sourceRevision: 'sha256:' + 'c'.repeat(64) }
      : mode === 'unsaved' ? undefined : saved;
    h.element('projectBuildClose').click(); await flushDialogs();
    assert.equal(h.open({ fromSource: true, previousJobId: 'first', repaired }), true);
    const next = { id: 'second', previousPlanJobId: mode === 'replaced' ? 'another' : 'first' };
    await h.resolve(h.result('running', next));
    const close = h.element('projectBuildClose');
    close.focus();
    const interacted = ['pointerdown', 'keydown', 'wheel', 'input'].includes(mode);
    if (interacted) h.element('projectBuildDialog').dispatch(mode);
    h.setState(h.result('failed', { ...next, diagnostics: [field('/size'), field('/color')] }));
    await h.tick();
    const rows = h.element('projectBuildDiagnostics').children;
    assert.deepEqual(rows.map(row => row.dataset.continuation), [undefined, mode === 'saved' || interacted ? 'remaining' : undefined], mode);
    assert.ok(h.document.activeElement === (mode === 'saved' ? rows[1].querySelector('button') : close), mode);
    close.focus(); await h.refresh();
    assert.ok(h.document.activeElement === close);
    assert.deepEqual(h.posts(), [h.command, h.command]);
    assert.equal(h.opened.length, 0);
  }
});

test('only an explicit source recheck transfers filters across a running plan, once and outside its request', async () => {
  const h = await selectionHarness();
  const item = suffix => h.element('projectBuildProblems' + suffix);
  const values = () => ['Severity', 'Change', 'Search'].map(id => item(id).value);
  const defaults = ['all', 'all', ''];
  const field = propertyPath => ({ code: 'build_actor_value', sourcePath: scenes[1].sourcePath, propertyPath });
  const close = async () => { h.element('projectBuildClose').click(); await flushDialogs(); };
  const report = (id, previousPlanJobId, fields) => h.result('failed', { id, previousPlanJobId, diagnostics: fields.map(field) });
  h.open(); await h.resolve(report('a', undefined, ['/speed'])); await close();
  h.open(); await h.resolve(report('b', 'a', ['/speed', '/size']));
  item('Severity').value = 'error'; item('Severity').dispatch('change');
  item('Change').value = 'added'; item('Change').dispatch('change');
  item('Search').value = '/size'; item('Search').dispatch('input');
  await close();
  h.open({ fromSource: true, previousJobId: 'b' });
  await h.resolve(h.result('running', { id: 'c', previousPlanJobId: 'b' }));
  assert.deepEqual(values(), defaults);
  h.setState(report('c', 'b', ['/size'])); await h.tick();
  assert.deepEqual(values(), ['error', 'added', '/size']);
  assert.equal(item('Summary').dataset.total, '1'); assert.equal(item('Summary').dataset.matched, '0');
  assert.equal(item('Next').disabled, true); assert.equal(item('ClearFilters').hidden, false);
  item('ClearFilters').click(); await h.refresh();
  assert.deepEqual(values(), defaults); assert.equal(item('Summary').dataset.matched, '1');
  item('Search').value = '/speed'; item('Search').dispatch('input');
  await h.refresh(); assert.equal(item('Search').value, '/speed');
  await close();
  h.open(); await h.resolve(report('d', 'c', ['/speed']));
  assert.deepEqual(values(), defaults);
  assert.deepEqual(h.posts(), Array(4).fill(h.command));
});

test('intervening jobs, interrupted checks, conflicts and truncated plans cannot report resolved problems', async () => {
  for (const [status, patch] of [
    ['succeeded', { previousPlanJobId: 'intervening' }], ['succeeded', { previousPlanJobId: undefined }],
    ['cancelled', {}], ['timeout', {}], ['failed', { diagnostics: [{ code: 'build_selection_conflict' }] }],
    ['failed', { diagnostics: [{ code: 'build_actor_value' }], diagnosticsIncomplete: true }],
  ]) {
    const h = await selectionHarness();
    h.open();
    await h.resolve(h.result('failed', { id: 'first', diagnostics: [{ code: 'build_actor_value' }] }));
    const search = h.element('projectBuildProblemsSearch');
    search.value = 'build_actor'; search.dispatch('input');
    h.element('projectBuildClose').click(); await flushDialogs();
    h.open({ fromSource: true, previousJobId: 'first' });
    await h.resolve(h.result(status, { id: 'second', previousPlanJobId: 'first', ...patch }));
    const totals = h.element('projectBuildProblemChanges');
    assert.equal(search.value, '');
    assert.equal(h.element('projectBuildProblemsClearFilters').hidden, true);
    assert.equal(totals.hidden, false); assert.equal(totals.dataset.resolved, undefined);
    assert.equal(h.element('projectBuildProblemsResolved').hidden, true);
  }
});

test('source navigation rechecks the host before switching files and cannot use a changed job, target, backend or row', async () => {
  const diagnostics = scenes.map((scene, index) => ({ sourcePath: scene.sourcePath, code: 'build_actor_value',
    sourceRevision: 'sha256:' + String(index).repeat(64), propertyPath: '/actors/0/speed' }));
  const state = { ...initial(), job: job('plan', 'failed', { diagnostics }) };
  const returns = [];
  const h = await harness({ state, openSource: () => ({ focus() { return true; } }),
    connectRepair: () => ({ setAvailable() {}, begin(value) { returns.push(value); } }) });
  h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs();
  const { navigation } = returns[0];
  assert.equal(returns[0].back, null, 'an unpinned task requires an explicit recheck');
  assert.deepEqual([...navigation.indices], [0, 1]);
  const context = { isCurrent: () => true, signal: new AbortController().signal };
  for (const mutate of [
    value => { value.job.id = 'new'; },
    value => { value.backend.version = '9.0.0'; },
    value => { value.scenes[0].sourcePath = 'moved.json'; },
    value => { value.job.diagnostics[1].sourceRevision = 'sha256:' + '2'.repeat(64); },
    value => { value.catalogDiagnostic = { code: 'build_catalog_unavailable' }; },
  ]) {
    const changed = structuredClone(state); mutate(changed); h.setState(changed);
    assert.equal(await navigation.move(1, context), false);
    assert.equal(await navigation.moveFile(1, context), false);
  }
  assert.equal(h.opened.length, 1);
  h.setState(state);
  assert.equal(await navigation.move(99, context), false);
  assert.equal(await navigation.move(1, context), true);
  assert.equal(h.opened[1][0], scenes[1].sourcePath);
  assert.equal(returns[1].diagnostic.index, 1);
  assert.equal(returns[1].diagnostic.targetId, scenes[0].id);
  assert.equal(returns[1].navigation, navigation);
  assert.equal(navigation.files.position, 2);
  assert.equal(await navigation.moveFile(-1, context), true);
  assert.equal(h.opened[2][0], scenes[0].sourcePath);
  assert.deepEqual([...navigation.indices], [0, 1]);
  assert.equal(h.element('projectBuildProblemsSource').value, '');
  h.element('projectBuildBtn').click(); await flushDialogs();
  assert.equal(await navigation.move(0, context), false);
  assert.equal(h.calls.some(item => item.body), false);
});

async function inspectSavedReport({ project = false, oneFile = false } = {}) {
  const targetKind = project ? 'project' : 'scene2d';
  const target = project ? { id: 'assembly', title: 'Demo', kind: 'project', sourcePath: 'documents/projects/demo.json',
    entrySceneId: scenes[0].id } : scenes[0];
  const receipt = createObjectActions({ worldId: 'world', revision: 'sha256:' + 'a'.repeat(64),
    objectId: target.id, sourceRevision: 'sha256:' + 'b'.repeat(64), targetKind },
  { share: true, archive: true, build: 'unchecked' });
  const { selection } = createBuildReviewRequest(receipt);
  const diagnostics = scenes.map((scene, index) => ({ sourcePath: scene.sourcePath,
    sourceRevision: index ? 'sha256:' + 'c'.repeat(64) : selection.sourceRevision,
    code: 'build_actor_value', propertyPath: '/actors/0/speed', severity: project ? 'warning' : 'error' }));
  const state = { ...initial(), selectionCurrent: true, scenes: project ? [target, ...scenes] : scenes,
    job: job('plan', project ? 'succeeded' : 'failed', { sceneId: target.id, targetId: target.id, targetKind,
      selection, diagnostics, plan: project ? { ...plan, kind: 'project', entrySceneId: target.entrySceneId,
        snapshotId: 'sha256:' + '7'.repeat(64) } : null }) };
  const reads = [], origins = [];
  const live = { state, focus: 0, opened: { focus() {} } };
  const h = await harness({ openSource: () => live.opened,
    connectRepair: () => ({ setAvailable() {}, begin(item) { origins.push(item); } }),
    overrides: { fetchJsonApiRequest: async (url, options) => {
      assert.ok(!options.method && !options.body, 'return must only read');
      reads.push(url);
      return { payload: structuredClone(await live.state) };
    } } });
  const search = h.element('projectBuildProblemsSearch');
  search.value = oneFile ? '/speed' : 'first.json'; search.dispatch('input');
  const source = h.element('projectBuildProblemsSource');
  if (oneFile) { source.value = scenes[0].sourcePath; source.dispatch('change'); }
  h.element('projectBuildDiagnostics').querySelector('button').click(); await flushDialogs();
  const origin = origins[0];
  if (!oneFile) assert.equal(origin.navigation, null);
  assert.equal(typeof origin.back, 'function');
  reads.length = 0;
  const back = (options = {}) => origin.back(0, { signal: new AbortController().signal, isCurrent: () => true,
    focus(navigation) { live.focus++; live.navigation = navigation; }, leave() { return true; }, ...options });
  return { ...h, live, reads, state, source, search, back, origins, dialog: h.element('projectBuildDialog') };
}

test('a single-file source walk commits the new scope only after a verified open and returns to that row', async () => {
  const h = await inspectSavedReport({ project: true, oneFile: true });
  const { navigation } = h.origins[0], context = { signal: new AbortController().signal, isCurrent: () => true };
  assert.deepEqual([...navigation.indices], [0]);
  assert.equal(navigation.files.next.index, 1);
  assert.equal(await navigation.move(1, context), false, 'F8 cannot leave the selected file');
  assert.equal(await navigation.moveFile(0, context), false);
  assert.equal(h.reads.length, 0);
  for (const result of [false, true]) {
    h.live.opened = result;
    assert.equal(await navigation.moveFile(1, context), false);
    assert.equal(h.source.value, scenes[0].sourcePath);
    assert.equal(navigation.files.position, 1);
    assert.equal(h.origins.length, 1);
  }
  h.live.opened = { focus() {} };
  assert.equal(await navigation.moveFile(-1, context), true);
  assert.equal(h.source.value, scenes[1].sourcePath);
  assert.equal(h.search.value, '/speed');
  assert.deepEqual([...navigation.indices], [1]);
  assert.equal(navigation.files.position, 2);
  const next = h.origins[1];
  assert.equal(next.diagnostic.targetId, 'assembly');
  assert.equal(next.diagnostic.index, 1);
  assert.equal(await h.back(), false, 'the previous row cannot resume the new source');
  assert.equal(await next.back(1, { ...context, focus() {}, leave: () => true }), true);
  assert.equal(h.document.activeElement, h.element('projectBuildDiagnostics').children[1].querySelector('button'));
  assert.ok(h.reads.every(url => url === PROJECT_BUILD_API_PATH + '?raw=0&refresh=1'));
});

test('a changed review or a cancelled status read cannot retarget a file walk', async () => {
  for (const mutate of [
    value => { value.selectionCurrent = false; },
    value => { value.job.diagnostics[0].propertyPath = '/moved'; },
    value => { value.job.diagnostics[1].sourceRevision = 'sha256:' + 'e'.repeat(64); },
    value => { value.job.plan.snapshotId = 'sha256:' + '8'.repeat(64); },
    value => { value.job.id = 'another-job'; },
    value => { value.supported = false; },
  ]) {
    const h = await inspectSavedReport({ project: true, oneFile: true });
    h.live.state = structuredClone(h.state); mutate(h.live.state);
    assert.equal(await h.origins[0].navigation.moveFile(1, { signal: new AbortController().signal, isCurrent: () => true }), false);
    assert.deepEqual(h.reads, [PROJECT_BUILD_API_PATH + '?raw=0&refresh=1']);
    assert.equal(h.opened.length, 1);
  }
  const h = await inspectSavedReport({ project: true, oneFile: true });
  const { navigation } = h.origins[0];
  const waiting = deferred(), request = new AbortController();
  h.live.state = waiting.promise;
  const pending = navigation.moveFile(1, { signal: request.signal, isCurrent: () => true });
  request.abort(); waiting.resolve({ ...h.state, selectionCurrent: false });
  assert.equal(await pending, false);
  assert.equal(navigation.current(), true, 'an aborted read cannot retire the report');
  assert.equal(h.source.value, scenes[0].sourcePath);
  assert.deepEqual([...navigation.indices], [0]);
  assert.equal(h.opened.length, 1);
  assert.equal(h.origins.length, 1);
});

test('returning to a saved report reuses the filtered row and reads the pinned target and task without replanning', async () => {
  for (const project of [false, true]) {
    const h = await inspectSavedReport({ project });
    const { targetKind } = h.state.job;
    h.live.state = { ...h.state, job: { ...h.state.job, logs: 'different output window' } };
    assert.equal(await h.back(), true);
    assert.deepEqual(h.reads, [PROJECT_BUILD_API_PATH + '?raw=0&refresh=1']);
    assert.equal(h.dialog.open, true);
    assert.equal(h.dialog.dataset.review, targetKind);
    assert.equal(h.search.value, 'first.json');
    assert.equal(h.document.activeElement, h.element('projectBuildDiagnostics').querySelector('button'));
    h.element('projectBuildClose').click(); await flushDialogs();
    assert.equal(h.live.focus, 1);
  }
});

test('a report cannot return after a sibling edit, task replacement or a change to a filtered-out row or plan', async () => {
  for (const mutate of [
    value => { value.selectionCurrent = false; },
    value => { delete value.selectionCurrent; },
    value => { value.job.id = 'replacement'; },
    value => { value.backend.version = '9.0.0'; },
    value => { value.scenes[0].sourcePath = 'moved.json'; },
    value => { value.job.diagnostics[1].propertyPath = '/changed'; },
    value => { value.job.diagnosticsIncomplete = true; },
    value => { value.job.previousPlanJobId = 'unrelated'; },
    value => { value.job.plan.snapshotId = 'sha256:' + '8'.repeat(64); },
    value => { value.catalogDiagnostic = { code: 'build_catalog_invalid' }; },
  ]) {
    const h = await inspectSavedReport({ project: true });
    h.live.state = structuredClone(h.state); mutate(h.live.state);
    assert.equal(await h.back(), false);
    assert.deepEqual(h.reads, [PROJECT_BUILD_API_PATH + '?raw=0&refresh=1']);
    assert.equal(h.dialog.open, false);
  }
});

test('closing the reopened report follows its latest filters, including a source hidden by a new search', async () => {
  const h = await inspectSavedReport();
  for (const query of ['', 'second.json', 'no matches', 'first.json']) {
    assert.equal(await h.back(), true);
    h.search.value = query; h.search.dispatch('input');
    // The restored button can be activated before the native close event.
    h.element('projectBuildClose').click();
    if (!query) assert.deepEqual([...h.live.navigation.indices], [0, 1]);
    else assert.equal(h.live.navigation, null);
  }
  await flushDialogs();
  assert.equal(h.live.focus, 4, 'queued close events must not refocus the source');
});

test('late verification cannot reopen a report after cancellation or a newer Build session', async () => {
  for (const interrupt of ['cancel', 'replace']) {
    const h = await inspectSavedReport();
    const pending = deferred(), request = new AbortController();
    h.live.state = pending.promise;
    const returning = h.back({ signal: request.signal });
    await flushDialogs(); assert.equal(h.reads.length, 1);
    if (interrupt === 'cancel') request.abort();
    else {
      h.live.state = h.state;
      h.element('projectBuildBtn').click(); await flushDialogs();
      h.element('projectBuildClose').click(); await flushDialogs();
    }
    pending.resolve(h.state);
    assert.equal(await returning, false);
    assert.equal(h.dialog.open, false);
    assert.equal(h.live.focus, 0);
  }
});

async function progressPanel(overrides, hasGameId = false) {
  const room = { ...scenes[0], id: '450250a1-7262-4278-a71b-0631d0d20458' };
  const target = { id: '7ac05536-52bb-487c-b11c-bbf30443ffba', title: 'Course', kind: 'project', entrySceneId: room.id, sourcePath: 'documents/projects/demo.json' };
  const latestBuild = { id: 'ddb818df-3fa2-4a25-8630-343320a32ebd', backendId, targetKind: 'project', sceneId: target.id,
    snapshotId: 'sha256:' + 'a'.repeat(64), scenes: [{ sceneId: room.id, title: 'Frozen' }] };
  if (hasGameId) latestBuild.progressGameId = '506081cb-9fcf-40d0-a430-aca84602cbee';
  const state = { ...initial(), scenes: [target, room], progressPreview: true, latestBuild };
  const h = await harness({ state, overrides });
  const change = id => { h.element('projectBuildScene').value = id; h.element('projectBuildScene').dispatch('change'); };
  change(target.id);
  const panel = h.element('projectBuildProgress'), get = suffix => h.element('projectBuildProgress' + suffix);
  const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: '506081cb-9fcf-40d0-a430-aca84602cbee',
    assemblyId: target.id, slotId: 'my-slot', contentVersion: 1, keys: ['checkpoint', 'score'] };
  const data = { format: 'viento-project-progress-review', schemaVersion: 1, profile, buildId: latestBuild.id,
    snapshotId: latestBuild.snapshotId, status: 'missing', generation: null, keyCount: null, revision: null,
    reviewId: '00000000-0000-4000-8000-000000000004' };
  const pick = (file = new Blob([JSON.stringify(profile)])) => { get('Profile').files = [file]; get('Profile').dispatch('change'); };
  const inspect = async () => { get('Review').click(); await flushDialogs(); return h.calls.at(-1); };
  const reply = async value => { h.calls.at(-1).resolve({ payload: value }); await flushDialogs(); };
  return { h, panel, get, profile, target, room, state, data, change, pick, inspect, reply };
}

test('a profile never starts a game by itself and exactly one reviewed launch uses the shared task and cancellation controls', async () => {
  const { h, panel, get, profile, data, state, pick, inspect, reply } = await progressPanel();
  assert.equal(panel.hidden, false);
  const before = h.calls.length;
  pick();
  assert.equal(h.calls.length, before);
  assert.equal(get('Run').disabled, true);
  const call = await inspect();
  assert.deepEqual(call.body, { action: 'progress-review', buildId: data.buildId, expectedSnapshotId: data.snapshotId, profile });
  assert.equal(get('Run').disabled, true);
  await reply(data);
  assert.match(get('Scope').textContent, /my-slot/);
  assert.match(get('FieldCount').textContent, /2/);
  assert.equal(get('Keys').textContent, 'checkpoint\nscore');
  assert.match(get('Message').textContent, /空槽位/);
  assert.equal(get('Run').disabled, false);
  get('Run').click(); get('Run').click();
  await flushDialogs();
  assert.equal(h.calls.length, before + 2);
  assert.deepEqual(h.calls.at(-1).body, { action: 'run', buildId: data.buildId, mode: 'progress', progressReviewId: data.reviewId });
  const live = job('run', 'running', { id: 'bb789cf2-a7cd-49b2-bd4d-2e43e4077fef', mode: 'progress', buildId: data.buildId,
    snapshotId: data.snapshotId, targetId: profile.assemblyId, targetKind: 'project', sceneId: profile.assemblyId,
    progressPreview: { identity: { gameId: profile.gameId, assemblyId: profile.assemblyId, slotId: profile.slotId, contentVersion: 1 },
      initialRevision: null, initialGeneration: null, opened: true, saved: 1, rejected: 0, unknown: 1, lastSavedRevision: 'sha256:' + 'c'.repeat(64) } });
  await h.resolve({ ...state, job: live });
  assert.equal(get('Run').disabled, true);
  assert.equal(get('Result').hidden, false);
  assert.match(get('Result').textContent, /已保存 1 次.*结果未知 1 次.*不要重复保存/);
  h.element('projectBuildCancel').click();
  assert.deepEqual(h.calls.at(-1).body, { action: 'cancel', jobId: live.id });
  await h.resolve({ ...state, job: { ...live, status: 'cancelled' } });
  assert.match(get('Result').textContent, /已保存 1 次/);
  assert.equal(get('Run').disabled, true);
  assert.equal(get('Review').disabled, false);
  assert.equal(h.element('projectBuildWindow').disabled, false);
  get('Clear').click();
  assert.equal(get('Review').disabled, true);
  assert.equal(get('Scope').textContent, '');
});

test('reviewing malformed, wrong-assembly or replaced profile bytes cannot submit a game or reuse approval', async () => {
  const { h, get, data, profile, pick, inspect, reply } = await progressPanel();
  const before = h.calls.length;
  for (const file of [new Blob([new Uint8Array([255, 240])]), new Blob(['{}']), new Blob([JSON.stringify({ ...profile, assemblyId: profile.gameId })]),
    { size: 65537, arrayBuffer() { assert.fail('oversize profile read'); } }]) {
    pick(file); await inspect();
    assert.equal(get('Run').disabled, true);
    assert.equal(h.calls.length, before);
    assert.match(get('Message').textContent, /请选择/);
  }
  let content = new Blob([JSON.stringify(profile)]);
  pick({ size: content.size, arrayBuffer: () => content.arrayBuffer() });
  await inspect(); await reply(data);
  content = new Blob([JSON.stringify({ ...profile, slotId: 'changed' })]);
  get('Run').click(); await flushDialogs();
  assert.match(get('Message').textContent, /配置已变化/);
  assert.equal(get('Run').disabled, true);
  assert.equal(h.calls.length, before + 1);
});

test('old, blocked, wrong or late slot reviews cannot follow another selection, close or capability change', async () => {
  const { h, panel, get, data, state, pick, inspect, reply, change, room, target } = await progressPanel();
  pick();
  await inspect(); await reply({ ...data, status: 'busy', reviewId: null });
  assert.match(get('Message').textContent, /槽位正在使用/);
  assert.equal(get('Run').disabled, true);
  await inspect(); await reply({ ...data, snapshotId: 'sha256:' + 'd'.repeat(64) });
  assert.match(get('Message').textContent, /重新审查/);
  assert.equal(get('Run').disabled, true);
  await inspect(); await reply({ ...data, entries: [{ key: 'score', value: 'hidden' }] });
  assert.doesNotMatch(get('Message').textContent, /hidden/);
  assert.equal(get('Run').disabled, true);
  const late = await inspect();
  change(room.id);
  assert.equal(panel.hidden, true);
  change(target.id);
  late.resolve({ payload: data }); await flushDialogs();
  assert.equal(get('Run').disabled, true);
  assert.equal(get('Review').disabled, true);
  pick(); await inspect(); await reply(data);
  assert.equal(get('Run').disabled, false);
  h.setState({ ...state, progressPreview: undefined }); await h.refresh();
  assert.equal(panel.hidden, true);
  h.setState(state); await h.refresh();
  assert.equal(get('Run').disabled, true);
  pick();
  const pending = await inspect();
  h.element('projectBuildClose').click(); await flushDialogs();
  pending.resolve({ payload: data }); await flushDialogs();
  h.element('projectBuildBtn').click(); await flushDialogs();
  assert.equal(get('Run').disabled, true);
  assert.equal(get('Review').disabled, true);
});

const sourceEntries = [{ key: 'checkpoint', value: 'private-point' }];
const localEntries = [{ key: 'checkpoint', value: 'private-old' }, { key: 'score', value: 72 }];
const pin = digit => 'sha256:' + digit.repeat(64);
const digest = value => createHash('sha256').update(value).digest('hex');
async function waitForProgress(check) {
  const deadline = Date.now() + 3000;
  while (!check()) {
    assert.ok(Date.now() < deadline, 'expected a progress UI transition');
    await new Promise(resolve => setTimeout(resolve, 2));
  }
}
async function transferPanel(entries = null, overrides) {
  const base = await progressPanel(overrides), { pick, inspect, reply, data, profile, get, h } = base;
  const from = gameProgressSnapshot(profile, 'ready', { revision: pin('d'), generation: 11, entries: sourceEntries });
  const file = await createGameProgressTransfer({ profile, snapshot: from }, { digest });
  const snapshot = entries ? gameProgressSnapshot(profile, 'ready', { revision: pin('b'), generation: 3, entries })
    : gameProgressSnapshot(profile, 'missing');
  const selection = { ...data, status: snapshot.status, keyCount: entries?.length ?? null,
    generation: snapshot.generation, revision: snapshot.revision };
  const plan = await planGameProgressImport({ profile, snapshot, transfer: file.transfer }, { digest });
  const changes = plan.action !== 'unchanged';
  const decision = { format: 'viento-project-progress-import', schemaVersion: 1, buildId: data.buildId, snapshotId: data.snapshotId,
    progressReviewId: data.reviewId, importReviewId: changes ? '00000000-0000-4000-8000-000000000016' : null, plan,
    nextRevision: changes ? pin('e') : null };
  const receipt = { format: 'viento-project-progress-receipt', schemaVersion: 1, outcome: 'saved',
    transferRevision: plan.transferRevision, revision: decision.nextRevision, generation: (selection.generation ?? 0) + 1 };
  pick();
  assert.equal(get('Transfer').hidden, true);
  await inspect(); await reply(selection);
  assert.equal(get('Transfer').hidden, false);
  const choose = (content = new File([file.text], 'mine.json')) => {
    get('File').files = [content]; get('File').dispatch('change');
  };
  const click = async id => {
    const before = h.calls.length;
    get(id).click();
    await waitForProgress(() => h.calls.length > before || !get(id).disabled && !get(id).hidden || get('Transfer').hidden);
    assert.equal(h.calls.length, before + 1, get('Message').textContent + ' ' + get('TransferMessage').textContent);
    return h.calls.at(-1);
  };
  const preview = async () => { choose(); await click('Inspect'); await reply(decision); };
  const confirm = () => { get('Confirm').checked = true; get('Confirm').dispatch('change'); };
  return { ...base, file, selection, decision, receipt, choose, click, preview, confirm };
}

test('progress transfer creates an empty slot only after explicit inspection and application and consumes the approval once', async () => {
  const { get, h, reply, data, file, choose, click, decision, receipt } = await transferPanel();
  const before = h.calls.length;
  assert.equal(get('Export').disabled, true);
  choose();
  assert.equal(h.calls.length, before);
  assert.equal(get('Filename').textContent, 'mine.json');
  assert.equal(get('Apply').hidden, true);
  assert.equal(get('Run').disabled, true);
  const expected = { buildId: data.buildId, progressReviewId: data.reviewId, text: file.text };
  assert.deepEqual((await click('Inspect')).body, { action: 'progress-import-review', ...expected });
  await reply(decision);
  assert.match(get('Decision').textContent, /创建/);
  assert.equal(get('Hash').textContent, file.summary.transferRevision.slice(7));
  assert.match(get('Changes').textContent, /新增 1 · checkpoint/);
  assert.match(get('Source').textContent, /11.*dddddddddddd/);
  assert.match(get('Destination').textContent, /空槽位/);
  assert.equal(get('Confirmation').hidden, true);
  assert.equal(get('Apply').disabled, false);
  const submitted = await click('Apply');
  get('Apply').click(); get('Run').click(); get('Review').click(); get('Clear').click();
  assert.equal(h.calls.length, before + 2);
  assert.deepEqual(submitted.body, { action: 'progress-import-apply', ...expected, importReviewId: decision.importReviewId });
  await reply(receipt);
  assert.match(get('Message').textContent, /已导入为第 1 版.*eeeeeeeeeeee/);
  assert.equal(get('Run').disabled, true);
  assert.equal(get('Transfer').hidden, true);
  assert.equal(get('Filename').textContent, '');
  assert.equal(get('Hash').textContent, '');
  assert.equal(get('Changes').textContent, '');
  assert.equal(get('Review').disabled, false);
  assert.equal(h.calls.length, before + 2);
});

test('progress transfer replacement lists changed and removed keys and requires the reviewed target revision', async () => {
  const { get, h, reply, preview, confirm, click, selection, receipt } = await transferPanel(localEntries);
  await preview();
  assert.equal(get('Confirmation').hidden, false);
  assert.equal(get('Apply').disabled, true);
  assert.match(get('Changes').textContent, /改动 1 · checkpoint\n移除 1 · score/);
  assert.doesNotMatch(get('Diff').textContent, /private-|72/);
  const count = h.calls.length;
  get('Apply').click(); get('Run').click();
  assert.equal(h.calls.length, count);
  confirm();
  assert.equal((await click('Apply')).body.replaceRevision, selection.revision);
  await reply(receipt);
  assert.match(get('Message').textContent, /已导入为第 4 版/);
  assert.equal(get('Confirm').checked, false);
});

test('progress transfer with matching fields shows a no-op and back discards the selection before reviewing again', async () => {
  const { get, h, reply, selection, preview } = await transferPanel(sourceEntries);
  await preview();
  assert.match(get('Decision').textContent, /无需导入/);
  assert.match(get('Changes').textContent, /不变 1 · checkpoint/);
  assert.equal(get('Apply').hidden, true);
  assert.equal(get('Run').disabled, true);
  get('Back').click(); await flushDialogs();
  assert.deepEqual(h.calls.slice(-2).map(row => row.body.action), ['progress-discard', 'progress-review']);
  h.calls.at(-2).resolve({ payload: { discarded: true } });
  await reply({ ...selection, reviewId: '00000000-0000-4000-8000-000000000015' });
  assert.equal(get('Run').disabled, false);
  assert.equal(get('Apply').disabled, true);
  assert.equal(get('Diff').hidden, true);
});

test('progress transfer rejects malformed, oversized and mismatched files locally and invalidates re-read bytes on apply', async () => {
  const { get, h, reply, file, choose, click, decision, profile } = await transferPanel();
  const previous = h.calls.length;
  const other = { ...profile, slotId: 'alternate' };
  const snapshot = gameProgressSnapshot(other, 'ready', { revision: pin('c'), generation: 9, entries: sourceEntries });
  const foreign = await createGameProgressTransfer({ profile: other, snapshot }, { digest });
  for (const value of [new Blob(['\uFEFF' + file.text]), new Blob([file.text + '\n']), new Blob([new Uint8Array([0xff])]),
    new Blob([file.text.replace('point', 'other')]), new Blob([foreign.text]),
    { size: 73729, arrayBuffer: () => assert.fail('oversized input read') }]) {
    choose(value);
    get('Inspect').click(); await waitForProgress(() => !get('Inspect').disabled);
    assert.match(get('TransferMessage').textContent, /72 KiB/);
    assert.equal(get('Apply').disabled, true);
    assert.equal(h.calls.length, previous);
  }
  let bytes = new Blob([file.text]);
  choose({ size: bytes.size, arrayBuffer: () => bytes.arrayBuffer() });
  await click('Inspect'); await reply(decision);
  bytes = new Blob([file.text.replace('point', 'other')]);
  get('Apply').click();
  await waitForProgress(() => get('Transfer').hidden);
  assert.deepEqual(h.calls.slice(previous).map(x => x.body.action), ['progress-import-review', 'progress-discard']);
  assert.match(get('Message').textContent, /已变化/);
  assert.equal(get('Run').disabled, true);
});

test('progress transfer never reuses a decision after profile edits or a late review after leaving the target', async () => {
  const { get, h, reply, preview, pick, profile, selection, decision, inspect, choose, click, change, room, target } = await transferPanel(localEntries);
  let bytes = new Blob([JSON.stringify(profile)]);
  pick({ size: bytes.size, arrayBuffer: () => bytes.arrayBuffer() });
  await inspect(); await reply(selection);
  await preview();
  get('Confirm').checked = true; get('Confirm').dispatch('change');
  bytes = new Blob([JSON.stringify({ ...profile, slotId: 'another' })]);
  get('Apply').click(); await flushDialogs();
  assert.match(get('Message').textContent, /配置已变化/);
  assert.equal(get('Confirm').checked, false);
  assert.equal(get('Apply').disabled, true);
  assert.equal(h.calls.at(-1).body.action, 'progress-discard');
  pick(); await inspect(); await reply(selection);
  choose();
  const pending = await click('Inspect');
  change(room.id); change(target.id);
  assert.equal(h.calls.at(-1).body.action, 'progress-discard');
  pending.resolve({ payload: decision }); await flushDialogs();
  assert.equal(get('Transfer').hidden, true);
  assert.equal(get('Filename').textContent, '');
  assert.equal(get('Decision').textContent, '');
  assert.equal(get('Apply').disabled, true);
  assert.ok(!h.calls.some(call => call.body?.action === 'progress-import-apply'));
});

test('progress transfer distinguishes conflicts and uncertain commits and never resends on a missing or malformed response', async () => {
  for (const outcome of ['lost', 'unknown', 'malformed', 'conflict']) {
    const { get, h, reply, preview, click, receipt } = await transferPanel();
    await preview();
    const submission = await click('Apply');
    if (outcome === 'lost') submission.reject(Error('lost response'));
    if (outcome === 'unknown') await reply({ ...receipt, outcome, generation: null, revision: null });
    if (outcome === 'malformed') await reply({ ...receipt, revision: pin('1') });
    if (outcome === 'conflict') submission.reject({ payload: { errorCode: 'game_progress_transfer_changed' } });
    await flushDialogs();
    assert.match(get('Message').textContent, outcome === 'conflict' ? /槽位已变化/ : /无法确认.*不要重复导入/);
    assert.equal(get('Transfer').hidden, true);
    assert.equal(get('Run').disabled, true);
    get('Apply').click(); await flushDialogs();
    assert.equal(h.calls.filter(call => call.body?.action === 'progress-import-apply').length, 1);
  }
});

test('progress transfer downloads only verified data from the selected slot and ignores late or invalid responses', async () => {
  for (const variant of ['ok', 'invalid', 'late']) {
    const { h, get, reply, click, selection, profile } = await transferPanel(sourceEntries);
    const snapshot = gameProgressSnapshot(profile, 'ready', { ...selection, entries: sourceEntries });
    const { text, summary } = await createGameProgressTransfer({ profile, snapshot }, { digest });
    const downloads = [], urls = [], released = [];
    h.runtime.URL = { createObjectURL(blob) { urls.push(blob); return 'blob:test'; }, revokeObjectURL(url) { released.push(url); } };
    const create = h.document.createElement;
    h.document.createElement = name => {
      const node = create(name);
      if (name === 'a') node.addEventListener('click', () => downloads.push(node.download));
      return node;
    };
    assert.equal(get('Export').disabled, false);
    const pending = await click('Export');
    assert.deepEqual(pending.body, { action: 'progress-export', progressReviewId: selection.reviewId, buildId: selection.buildId });
    if (variant === 'late') get('Clear').click();
    await reply({ text: variant === 'invalid' ? text + '\n' : text, summary });
    await waitForProgress(() => !get('Export').disabled || get('Transfer').hidden);
    if (variant === 'ok') {
      assert.match(get('TransferMessage').textContent, /已请求下载/);
      assert.equal(get('Hash').textContent, summary.transferRevision.slice(7));
      assert.equal(get('Run').disabled, false);
      assert.deepEqual(downloads, ['viento-my-slot-' + summary.transferRevision.slice(7, 19) + '.viento-progress.json']);
      assert.equal(await urls[0].text(), text);
      [...h.timers.values()].at(-1)();
      assert.deepEqual(released, ['blob:test']);
    } else {
      assert.equal(urls.length, 0);
      assert.equal(downloads.length, 0);
      assert.equal(get('Transfer').hidden, true);
    }
  }
});

async function interruptedPanel(action = 'publish') {
  const base = await progressPanel(), { pick, inspect, reply, data, profile, get } = base;
  const recovery = { recoveryReviewId: '66660000-0000-4000-8000-000000000001', action, generation: 7,
    commitId: '66660000-0000-4000-8000-000000000002', evidence: pin('c'), candidateRevision: pin('d') };
  const selection = { ...data, reviewId: null, status: 'busy', recovery };
  const receipt = { format: 'viento-project-progress-recovery', schemaVersion: 1, outcome: 'recovered',
    action, generation: 7, commitId: recovery.commitId, revision: recovery.candidateRevision };
  const confirm = () => { get('RecoveryCheck').checked = true; get('RecoveryCheck').dispatch('change'); };
  let content = new Blob([JSON.stringify(profile)]);
  pick({ size: content.size, arrayBuffer: () => content.arrayBuffer() });
  const changeFile = () => { content = new Blob([JSON.stringify({ ...profile, slotId: 'external-change' })]); };
  await inspect(); await reply(selection);
  return { ...base, selection, receipt, recovery, confirm, changeFile };
}

for (const action of ['publish','acknowledge']) {
  test('progress recovery ' + action + ' spends one explicit confirmation without exposing launch or transfer', async () => {
    const { get, h, data, reply, confirm, receipt, recovery } = await interruptedPanel(action);
    assert.equal(get('Recovery').hidden, false);
    assert.equal(get('Run').disabled, true);
    assert.equal(get('Transfer').hidden, true);
    assert.equal(get('RecoveryApply').disabled, true);
    const before = h.calls.length;
    get('RecoveryApply').click(); get('Run').click(); get('Export').click(); await flushDialogs();
    assert.equal(h.calls.length, before);
    assert.match(get('RecoveryDetail').textContent, /第 7 版.*dddddddddddd/);
    assert.match(get('RecoveryAction').textContent, action === 'publish' ? /替换/ : /保持不变/);
    assert.match(get('RecoveryEvidence').textContent, /sha256:c{64}/);
    assert.ok(get('RecoveryCommit').textContent.includes(recovery.commitId));
    confirm();
    assert.equal(get('RecoveryApply').disabled, false);
    get('RecoveryApply').click(); get('RecoveryApply').click(); get('Clear').click(); get('RecoveryCancel').click();
    await flushDialogs();
    assert.deepEqual(h.calls.at(-1).body, { action: 'progress-recovery-apply', buildId: data.buildId,
      recoveryReviewId: recovery.recoveryReviewId, expectedAction: action,
      expectedEvidence: recovery.evidence, expectedRevision: recovery.candidateRevision });
    assert.equal(get('Profile').disabled, true);
    assert.equal(get('Review').disabled, true);
    assert.equal(h.calls.length, before + 1);
    await reply(receipt);
    assert.match(get('Message').textContent, action === 'publish' ? /已恢复第 7 版/ : /已补确认第 7 版/);
    assert.equal(get('Run').disabled, true);
    assert.equal(get('Review').disabled, false);
    assert.equal(get('Recovery').hidden, true);
    assert.equal(get('RecoveryCheck').checked, false);
    assert.equal(get('RecoveryEvidence').textContent, '');
    assert.equal(h.calls.length, before + 1);
  });
}

test('progress recovery decline, re-review or profile changes release the decision without publication', async () => {
  const { get, h, selection, recovery, data, confirm, changeFile, inspect, reply } = await interruptedPanel();
  const decline = { action: 'progress-recovery-discard', buildId: data.buildId, recoveryReviewId: recovery.recoveryReviewId };
  confirm(); get('RecoveryCancel').click(); await flushDialogs();
  assert.deepEqual(h.calls.at(-1).body, decline);
  assert.equal(get('Recovery').hidden, true);
  assert.match(get('Message').textContent, /保留/);
  await inspect(); await reply(selection);
  assert.equal(get('RecoveryCheck').checked, false);
  confirm(); await inspect(); await reply(selection);
  assert.deepEqual(h.calls.at(-2).body, decline);
  assert.equal(get('RecoveryApply').disabled, true);
  confirm(); changeFile();
  get('RecoveryApply').click(); await flushDialogs();
  assert.match(get('Message').textContent, /配置已变化/);
  assert.deepEqual(h.calls.at(-1).body, decline);
  assert.equal(h.calls.filter(row => row.body?.action === 'progress-recovery-apply').length, 0);
  await inspect(); await reply({ ...selection, recovery: { ...recovery, evidence: 'invalid' } });
  assert.equal(get('Recovery').hidden, true);
  assert.equal(get('RecoveryApply').disabled, true);
});

test('progress recovery rejects stale decisions and never replays unknown, malformed or late outcomes', async () => {
  for (const reason of ['stale', 'unknown', 'mismatch', 'lost', 'late']) {
    const { get, h, reply, confirm, receipt, change, room, target } = await interruptedPanel();
    confirm(); get('RecoveryApply').click(); await flushDialogs();
    const call = h.calls.at(-1);
    if (reason === 'late') {
      change(room.id); change(target.id);
      call.resolve({ payload: receipt });
    } else if (reason === 'lost') call.reject(Error('lost acknowledgement'));
    else if (reason === 'stale') call.reject({ payload: { errorCode: 'game_progress_recovery_changed' } });
    else if (reason === 'mismatch') await reply({ ...receipt, revision: pin('1') });
    else await reply({ ...receipt, outcome: 'unknown', generation: null, revision: null });
    await flushDialogs();
    if (reason === 'late') assert.equal(get('Message').textContent, '');
    else assert.match(get('Message').textContent, reason === 'stale' ? /恢复依据已改变/ : /无法确认恢复结果/);
    get('RecoveryApply').click();
    assert.equal(get('Recovery').hidden, true);
    assert.equal(get('Run').disabled, true);
    assert.equal(h.calls.filter(row => row.body?.action === 'progress-recovery-apply').length, 1);
  }
});

test('a rejected slot location remains actionable on review, import or recovery without disclosing a filesystem path', async () => {
  for (const action of ['review','import','recovery']) {
    const f = action === 'review' ? await progressPanel() : action === 'import' ? await transferPanel() : await interruptedPanel();
    if (action === 'review') { f.pick(); await f.inspect(); }
    if (action === 'import') { await f.preview(); await f.click('Apply'); }
    if (action === 'recovery') { f.confirm(); f.get('RecoveryApply').click(); await flushDialogs(); }
    f.h.calls.at(-1).reject({ payload: { errorCode: 'game_progress_runtime_location', message: '/tmp/private/path' } });
    await flushDialogs();
    assert.match(f.get('Message').textContent, /独立目录/);
    assert.doesNotMatch(f.get('Message').textContent, /private|未知/);
    assert.equal(f.get('Run').disabled, true);
    assert.equal(f.get('Recovery').hidden, true);
    assert.equal(f.get('Transfer').hidden, true);
  }
});

for (const outcome of ['saved', 'cancelled', 'failed', 'rejected', 'unknown']) {
  test('native playtest picker ' + outcome + ' is bound to the reviewed digest and never falls back to a browser link', async () => {
    const posts = [];
    const { h, get, reply, click, selection, profile } = await transferPanel(sourceEntries, {
      location: { href: 'http://127.0.0.1/?mode=edit&desktop=1' },
      fetch: async (url, options) => {
        posts.push({ url, body: JSON.parse(options.body) });
        if (outcome === 'unknown') throw Error('connection lost');
        return { status: outcome === 'rejected' ? 409 : 204 };
      },
    });
    const snapshot = gameProgressSnapshot(profile, 'ready', { ...selection, entries: sourceEntries });
    const { text, summary } = await createGameProgressTransfer({ profile, snapshot }, { digest });
    const requested = await click('Export');
    assert.equal(requested.body.action, 'progress-export');
    await reply({ text, summary });
    await waitForProgress(() => posts.length === 1);
    const { url, body } = posts[0];
    assert.equal(url, '/__desktop/progress-export');
    assert.match(body.requestId, /^[a-f0-9-]{36}$/);
    assert.deepEqual(body, { requestId: body.requestId, transferRevision: summary.transferRevision,
      buildId: selection.buildId, progressReviewId: selection.reviewId });
    const emit = data => h.runtime.window.dispatch('viento-progress-export-result', { detail: {
      requestId: body.requestId, transferRevision: summary.transferRevision, outcome, ...data,
    } });
    if (!['rejected', 'unknown'].includes(outcome)) {
      assert.equal(get('Clear').disabled, true);
      emit({ requestId: 'other' }); emit({ transferRevision: pin('1') });
      get('Export').click(); await flushDialogs();
      assert.equal(get('Export').disabled, true);
      assert.equal(posts.length, 1);
      emit({}); emit({ outcome: 'failed' });
    }
    await flushDialogs();
    assert.equal(h.runtime.window.listeners.get('viento-progress-export-result')?.length, 0);
    if (outcome === 'unknown' || outcome === 'rejected') {
      assert.equal(get('Transfer').hidden, true);
      assert.match(get('Message').textContent, outcome === 'unknown' ? /无法确认.*不要重复导出/ : /重新审查/);
    } else {
      assert.equal(get('Export').disabled, false);
      assert.equal(get('Hash').textContent, outcome === 'saved' ? summary.transferRevision.slice(7) : '');
      assert.match(get('TransferMessage').textContent, { saved: /试玩存档已保存/, cancelled: /已取消导出/, failed: /未能保存迁移文件/ }[outcome]);
    }
    assert.equal(posts.length, 1);
  });
}

const draftEntry = (get, key, text) => {
  get('Draft' + key).value = text;
  get('Draft' + key).dispatch('input');
};

test('an inline profile uses frozen identities and requires a separate review and launch', async () => {
  const { h, get, data, profile, inspect, reply } = await progressPanel({}, true);
  const initial = h.calls.length;
  assert.equal(get('Draft').hidden, false);
  get('Draft').click();
  assert.equal(get('Form').hidden, false);
  assert.equal(get('DraftSlot').value, 'main');
  assert.equal(get('DraftVersion').value, '1');
  assert.equal(get('Review').disabled, true);
  draftEntry(get, 'Slot', profile.slotId);
  draftEntry(get, 'Keys', 'score\ncheckpoint');
  assert.equal(get('DraftIssue').hidden, true);
  assert.deepEqual(JSON.parse(get('DraftJson').value), profile);
  get('DraftSelect').click();
  assert.equal(get('DraftJson').selectionEnd, get('DraftJson').value.length);
  // The read-only JSON is a presentation, never the source of a grant.
  get('DraftJson').value = '{}';
  assert.equal(h.calls.length, initial);
  const call = await inspect();
  assert.deepEqual(call.body, { action: 'progress-review', buildId: data.buildId, expectedSnapshotId: data.snapshotId, profile });
  await reply(data);
  assert.equal(get('Run').disabled, false);
  get('Run').click(); get('Run').click(); await flushDialogs();
  assert.equal(h.calls.length, initial + 2);
  assert.deepEqual(h.calls.at(-1).body, { action: 'run', mode: 'progress', buildId: data.buildId, progressReviewId: data.reviewId });
});

test('invalid inline input never silently truncates, broadens the field list or inspects storage', async () => {
  const { h, get } = await progressPanel({}, true);
  const initial = h.calls.length;
  get('Draft').click();
  draftEntry(get, 'Keys', 'foo');
  for (const [key, value, text] of [
    ['Slot', '1', /槽位/], ['Slot', 'A', /槽位/], ['Version', '1e2', /内容版本/],
    ['Version', '01', /内容版本/], ['Version', '1000000001', /内容版本/],
    ['Keys', 'k,k', /重复/], ['Keys', 'foo,', /有效字段/], ['Keys', 'foo,constructor', /有效字段/],
    ['Keys', Array.from({ length: 33 }, (_, i) => 'k' + i).join(','), /有效字段/],
  ]) {
    const original = get('Draft' + key).value;
    draftEntry(get, key, value);
    assert.equal(get('Review').disabled, true);
    assert.equal(get('DraftDetails').hidden, true);
    assert.equal(get('DraftJson').value, '');
    assert.match(get('DraftIssue').textContent, text);
    get('Review').click();
    draftEntry(get, key, original);
    assert.equal(get('Review').disabled, false);
  }
  assert.equal(h.calls.length, initial);
});

test('changing a profile revokes reviews across late replies, silent field changes and switching sources', async () => {
  const { h, get, profile, data, inspect, reply, pick, change, room, target } = await progressPanel({}, true);
  get('Draft').click();
  draftEntry(get, 'Slot', profile.slotId);
  draftEntry(get, 'Keys', 'score, checkpoint');
  await inspect();
  draftEntry(get, 'Keys', 'score');
  draftEntry(get, 'Keys', 'score, checkpoint');
  await reply(data);
  assert.equal(get('Run').disabled, true);
  await inspect(); await reply(data);
  assert.equal(get('Run').disabled, false);
  const before = h.calls.length;
  get('DraftVersion').value = '2';
  get('Run').click(); await flushDialogs();
  assert.equal(h.calls.length, before);
  assert.equal(get('Run').disabled, true);
  assert.match(get('Message').textContent, /配置已变化/);
  assert.equal(JSON.parse(get('DraftJson').value).contentVersion, 2);
  draftEntry(get, 'Version', '1');
  await inspect(); await reply(data);
  pick();
  assert.equal(get('Form').hidden, true);
  assert.equal(get('Run').disabled, true);
  await inspect(); await reply(data);
  get('Draft').click();
  assert.equal(get('Run').disabled, true);
  change(room.id); change(target.id);
  assert.equal(get('Form').hidden, true);
  assert.equal(get('DraftJson').value, '');
  assert.equal(get('Review').disabled, true);
  assert.equal(get('DraftKeys').value, '');
});

test('legacy builds stay file-only and a known game identity rejects foreign profiles before review', async () => {
  const legacy = await progressPanel();
  assert.equal(legacy.get('Draft').hidden, true);
  legacy.get('Draft').click();
  assert.equal(legacy.get('Form').hidden, true);
  const { h, get, profile, inspect, pick } = await progressPanel({}, true);
  const before = h.calls.length;
  pick(new Blob([JSON.stringify({ ...profile, gameId: profile.assemblyId })]));
  await inspect();
  assert.equal(h.calls.length, before);
  assert.match(get('Message').textContent, /匹配/);
  get('Clear').click();
  assert.equal(get('Review').disabled, true);
});
