import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { projectCapabilityPlan, captureProjectCapabilities } from '../../engine/project-capabilities.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { serializeSourceDraft } from '../../web/modules/app-editor-draft.js';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';
const source = await fs.readFile(new URL('../../web/modules/app-project-capabilities.js', import.meta.url), 'utf8');
const projectId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const worldId = 'world:capabilities-ui';
const revision = `sha256:${'b'.repeat(64)}`;
const profile = { format: 'viento-studio-profile', schemaVersion: 1, required: [
  { capability: 'document.edit', apiVersion: 1 }, { capability: 'example.future', apiVersion: 1 },
], optional: [{ capability: 'language.json', apiVersion: 2 }] };
const receipt = (workspace = { id: projectId, studioProfile: profile }) => ({ format: 'viento-project-capabilities', schemaVersion: 1,
  worldId, revision, projectId, scope: 'registered-studio-requirements', hostAvailabilityVerified: false, ...projectCapabilityPlan(workspace) });
const world = () => ({ world: { id: worldId, revision, projectId } });
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function controllerFixture() {
  const calls = [], changes = [], context = { workspace: { id: projectId }, open: true };
  const runtime = vm.createContext({ AbortController, captureProjectCapabilities: (raw, expected) => captureProjectCapabilities(raw, structuredClone(expected)) });
  vm.runInContext(source.replace(/^import[^\n]+\n/gm, '').replaceAll('export ', ''), runtime);
  const controller = runtime.createProjectCapabilitiesController({ getContext: () => context,
    query(query, { signal }) { const pending = deferred(); calls.push({ query: structuredClone(query), signal, ...pending }); return pending.promise; },
    onChange: state => changes.push(state) });
  controller.opened(context.workspace);
  return { controller, calls, changes, context };
}
async function reachCapabilities(f) {
  const pending = f.controller.refresh(); f.calls.at(-1).resolve(world()); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls.at(-1).query.command, 'project.capabilities');
  return { pending };
}
test('saved capability controller binds both GET reads and captures the complete receipt against one World and project', async () => {
  const f = controllerFixture(), { pending } = await reachCapabilities(f);
  assert.deepEqual(f.calls.map(call => call.query), [{ command: 'world.inspect' }, { command: 'project.capabilities', expectedRevision: revision }]);
  f.calls[1].resolve(receipt()); await pending;
  const state = f.controller.snapshot(); assert.equal(state.phase, 'ready'); assert.equal(state.value.plan.requests.length, 3);
  assert.ok(Object.isFrozen(state.value)); assert.equal(state.value.hostAvailabilityVerified, false);
});
test('a newer refresh aborts the previous read and ignores its delayed success or error', async () => {
  const f = controllerFixture(), first = f.controller.refresh(), initial = f.calls[0];
  const second = f.controller.refresh(); assert.equal(initial.signal.aborted, true);
  initial.resolve(world()); await first; assert.equal(f.calls.length, 2);
  f.calls[1].resolve(world()); await Promise.resolve(); await Promise.resolve();
  f.calls[2].resolve(receipt()); await second; assert.equal(f.controller.snapshot().phase, 'ready');
});
test('closing and reopening prevent an old capability response from being published into a new settings session', async () => {
  const f = controllerFixture(), { pending } = await reachCapabilities(f);
  const old = f.calls[1]; f.context.open = false; f.controller.closed(); assert.equal(old.signal.aborted, true);
  f.context.open = true; f.controller.opened(f.context.workspace); old.resolve(receipt()); await pending;
  assert.equal(f.controller.snapshot().phase, 'idle'); assert.equal(f.controller.snapshot().value, null);
});
test('workspace replacement, including another object with the same ID, invalidates late responses and clears loading', async () => {
  for (const failure of [false, true]) {
    const f = controllerFixture(), { pending } = await reachCapabilities(f);
    f.context.workspace = { id: projectId };
    if (failure) f.calls[1].reject(new Error('Old transport failed')); else f.calls[1].resolve(receipt());
    await pending; assert.equal(f.controller.snapshot().phase, 'idle'); assert.equal(f.controller.snapshot().value, null);
  }
});
test('World conflicts and forged source identities fail locally without keeping the prior result', async () => {
  for (const change of [{ revision: `sha256:${'c'.repeat(64)}` }, { projectId: 'other' }, { hostAvailabilityVerified: true }]) {
    const f = controllerFixture(), { pending } = await reachCapabilities(f); f.calls[1].resolve({ ...receipt(), ...change }); await pending;
    assert.equal(f.controller.snapshot().phase, 'failed'); assert.equal(f.controller.snapshot().value, null);
  }
  const f = controllerFixture(), { pending } = await reachCapabilities(f);
  f.calls[1].reject(Object.assign(new Error('Source changed'), { errorCode: 'world_revision_conflict' })); await pending;
  assert.equal(f.controller.snapshot().errorCode, 'world_revision_conflict');
});
async function settingsFixture() {
  const workspace = { id: projectId, configurable: true, name: 'Author workspace' }, calls = [], writes = [];
  const configuration = { workspace, revision: 'template-revision', warnings: [], entries: [{ type: {
    id: 'chapter', label: 'Chapter', directory: 'chapters', parserProfile: 'prose' }, content: '\ufeff# First\r\n', format: 'md' }] };
  const h = await dialogHarness('app-project-settings', { serializeSourceDraft, renderDocumentLayout: () => [],
    requestProject: async (action, value) => { if (action) writes.push({ action, value }); return configuration; },
    fetchJsonApiRequest: (url, options) => { const pending = deferred(); calls.push({ url, options, ...pending }); return pending.promise; } });
  h.runtime.setupProjectSettings({ getContext: () => ({ workspace, editable: true }), applied() {}, setBusy() {} });
  h.element('projectSettingsBtn').click(); await flushDialogs();
  return { ...h, calls, writes };
}
test('the real settings controller keeps capability reads outside template selection, dirty state and busy ownership', async () => {
  const h = await settingsFixture(), e = h.element;
  assert.equal(e('projectCapabilities').open, false); assert.equal(h.calls.length, 0);
  e('projectTemplateContent').value = '# Unsaved draft\n人物甲：hello'; e('projectTypeForm').dispatch('input');
  const selected = e('projectTypeList').value;
  e('projectCapabilities').open = true; e('projectCapabilities').dispatch('toggle'); await flushDialogs();
  assert.equal(h.calls.length, 1); assert.equal(h.calls[0].options.cache, 'no-store');
  assert.equal(e('projectTypeFields').disabled, false); assert.equal(e('projectSettingsClose').disabled, false);
  assert.equal(e('projectSettingsDialog').dataset.dirty, 'true');
  h.calls[0].resolve({ payload: world() }); await flushDialogs();
  assert.equal(new URL(h.calls[1].url, 'http://localhost').searchParams.get('expectedRevision'), revision);
  h.calls[1].resolve({ payload: receipt() }); await flushDialogs();
  assert.equal(e('projectTypeList').value, selected); assert.equal(e('projectTemplateContent').value, '# Unsaved draft\n人物甲：hello');
  assert.equal(e('projectSettingsDialog').dataset.dirty, 'true'); assert.equal(e('projectCapabilitiesRequests').children.length, 3);
  assert.match(e('projectCapabilitiesRequests').textContent, /example.future/);
  assert.match(e('projectCapabilitiesRequests').textContent, /尚未注册此能力/);
  assert.match(e('projectCapabilitiesRequests').textContent, /所需接口版本尚不支持/);
  assert.deepEqual(h.writes, []);
});
test('a delayed close event cannot detach the capability reader from a reopened settings dialog', async () => {
  const h = await settingsFixture(), e = h.element;
  e('projectSettingsClose').click();
  e('projectSettingsBtn').click();
  await flushDialogs();
  assert.equal(e('projectSettingsDialog').open, true);
  e('projectCapabilities').open = true;
  e('projectCapabilities').dispatch('toggle');
  await flushDialogs();
  assert.equal(h.calls.length, 1);
  h.calls[0].resolve({ payload: world() }); await flushDialogs();
  h.calls[1].resolve({ payload: receipt() }); await flushDialogs();
  assert.equal(e('projectCapabilitiesRequests').children.length, 3);
  assert.deepEqual(h.writes, []);
});
test('capability read failures leave ordinary template editing and retry available', async () => {
  const h = await settingsFixture(), e = h.element;
  e('projectCapabilities').open = true; e('projectCapabilities').dispatch('toggle'); await flushDialogs();
  h.calls[0].reject(new Error('Unavailable')); await flushDialogs();
  assert.match(e('projectCapabilitiesStatus').textContent, /模板编辑保持可用/);
  assert.equal(e('projectTemplateSave').disabled, false); assert.equal(e('projectCapabilitiesRefresh').disabled, false);
  e('projectTypeLabel').value = 'Author title'; e('projectTypeForm').dispatch('input');
  e('projectCapabilitiesRefresh').click(); await flushDialogs();
  assert.equal(h.calls.length, 2); assert.equal(e('projectTypeLabel').value, 'Author title'); assert.equal(e('projectSettingsDialog').dataset.dirty, 'true');
  e('projectSettingsClose').click(); await flushDialogs();
  h.calls[1].resolve({ payload: world() }); await flushDialogs(); assert.equal(h.calls.length, 2);
  assert.equal(e('projectSettingsDialog').open, false);
});
test('all capability view messages have explicit English and Japanese translations', () => {
  const keys = [...source.matchAll(/dataset\.i18n = '([^']+)'/g)].map(match => match[1]);
  keys.push('正在读取工程能力要求…', '无法读取能力要求。模板编辑保持可用，请刷新重试。', '展开后读取已保存的工程能力要求。',
    '工程未声明能力要求；继续使用现有编辑功能。', '工程能力声明无效或版本尚不支持；声明原文保留，模板编辑仍可使用。',
    '必需能力均已注册支持。', '部分必需能力尚不满足，请查看以下要求。', '已注册支持', '尚未注册此能力', '所需接口版本尚不支持',
    '提供此能力的模块未启用', '接口版本 {0}', '必需', '可选', '工程声明没有列出必需或可选要求。', '来源修订：{0}');
  for (const language of [en, ja]) for (const key of keys) assert.ok(language[key], key);
});
