import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { sceneAuthoringHost, sceneAuthoringAvailability } from '../../engine/scene-authoring-availability.mjs';
import { createObjectActions } from '../../engine/object-actions.mjs';
import { formatMessage } from '../../web/i18n/messages.js';
import { createWorldProjection } from '../../engine/world-projection.mjs';
import { preparePropertySet, propertySetPreview } from '../../engine/world-commands.mjs';
import { queryWorldProjection, WORLD_API_PATH } from '../../engine/world-query.mjs';
import { canSetObjectProperty, canRelateObject, MAX_CHANGESET_COMMANDS } from '../../engine/world-command-contract.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';

async function harness(overrides = {}) {
  const content = '姓名：旅人\n生命：100\n';
  const digest = value => createHash('sha256').update(value).digest('hex');
  const source = { workspace: { id: 'ui-world', name: 'UI fixture', version: 3 },
    definition: { documentTypes: [{ id: 'character', label: '角色', directory: 'characters', parserProfile: 'structured' }] }, documents: [{ sourcePath: 'documents/hero.md', record: { id: 'object-1' }, content,
      sourceRevision: `sha256:${createHash('sha256').update(content).digest('hex')}` },
    { sourcePath: 'documents/second.md', record: { id: 'object-2' }, content,
      sourceRevision: `sha256:${createHash('sha256').update(content).digest('hex')}` }],
  };
  const projection = await createWorldProjection(source, { digest });
  let saved = projection;
  const calls = [], current = { editable: true, dirty: false, creating: false, busy: false };
  const h = await dialogHarness('app-world-browser', {
    WORLD_API_PATH, queryWorldProjection, canSetObjectProperty, canRelateObject, MAX_CHANGESET_COMMANDS, crypto: webcrypto,
    fetchJsonApiRequest: async () => ({ payload: saved }),
    requestWorldCommand: payload => { const waiting = deferred(); calls.push({ payload, ...waiting }); return waiting.promise; },
    ...overrides,
  });
  const controller = h.runtime.setupWorldBrowser({ sceneAuthorTools: overrides.sceneAuthorTools,
    isProjectReady: overrides.isProjectReady, isIndexUpdating: overrides.isIndexUpdating, getContext: () => ({ ...current }), setBusy: value => { current.busy = value; }, applied: overrides.applied });
  controller.setAvailable(true, ['property.set']);
  h.element('worldBrowserBtn').click(); await flushDialogs();
  const edit = () => h.element('worldInspector').querySelector('[aria-label="修改属性：生命"]')?.click();
  const type = value => { h.element('worldPropertyValue').value = value; h.element('worldPropertyValue').dispatch('input'); };
  const preview = () => { h.element('worldPropertyPreview').click(); return calls.at(-1); };
  async function respond(pending = preview(), transform = result => result) {
    const request = pending.payload;
    const plan = await preparePropertySet(projection, content, request, { digest });
    const next = await createWorldProjection({ ...source, documents: source.documents.map(doc =>
      doc.sourcePath === plan.sourcePath ? { ...doc, content: plan.afterContent, sourceRevision: plan.change.afterSourceRevision } : doc) }, { digest });
    const result = propertySetPreview(request, plan, next);
    pending.resolve(transform(structuredClone(result)));
    await flushDialogs();
    return { result, next, publish() { saved = next; } };
  }
  return { ...h, controller, calls, current, edit, type, preview, respond, projection };
}
test('World waits for the project index even when host capabilities arrive first', async () => {
  let ready = false;
  const h = await harness({ isProjectReady: () => ready });
  const button = h.element('worldBrowserBtn'), dialog = h.element('worldBrowserDialog');
  assert.equal(button.hidden, true); assert.equal(dialog.open, false);
  ready = true;
  h.controller.setAvailable(false); assert.equal(button.hidden, true);
  h.controller.setAvailable(true, ['property.set']); assert.equal(button.hidden, false);
  button.click(); await flushDialogs();
  assert.equal(dialog.open, true);
  assert.ok(h.element('worldObjects').querySelector('button'));
});

test('World GUI previews the exact draft, invalidates an edited preview and retains conflicts without retrying', async () => {
  const h = await harness(); h.edit(); h.type('125');
  assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true');
  assert.equal(h.element('worldPropertyApply').disabled, true);
  await h.respond();
  assert.equal(h.element('worldPropertyApply').disabled, false);
  assert.equal(h.document.activeElement, h.element('worldPropertyApply'));
  assert.match(h.element('worldPropertyDiff').textContent, /100.*125/);
  h.type('150'); assert.equal(h.element('worldPropertyApply').disabled, true);
  assert.equal(h.element('worldPropertyDiff').hidden, true);
  await h.respond();
  h.element('worldPropertyApply').click();
  assert.equal(h.calls[2].payload.mode, 'apply'); assert.equal(h.calls[2].payload.value, '150');
  assert.equal(h.calls[2].payload.baseRevision, h.calls[1].payload.baseRevision);
  h.calls[2].reject(Object.assign(new Error('conflict'), { status: 409, payload: { errorCode: 'world_revision_conflict' } })); await flushDialogs();
  assert.equal(h.element('worldPropertyValue').value, '150');
  assert.match(h.element('worldPropertyMessage').textContent, /版本已变化.*草稿仍保留/);
  assert.equal(h.element('worldPropertyApply').disabled, true); assert.equal(h.calls.length, 3);
  assert.equal(h.document.activeElement, h.element('worldPropertyValue'));
  h.runtime.window.confirm = () => false;
  h.element('worldRefresh').click(); h.element('worldClose').click();
  assert.equal(h.element('worldBrowserDialog').open, true); assert.equal(h.element('worldPropertyValue').value, '150');
});

test('World GUI blocks closing and overlapping writes until a command finishes', async () => {
  const h = await harness(); h.edit(); h.type('125'); const pending = h.preview();
  assert.equal(h.current.busy, true); assert.equal(h.element('worldBrowserDialog').getAttribute('aria-busy'), 'true');
  h.element('worldClose').click(); h.element('worldBrowserDialog').dispatch('cancel'); h.element('worldPropertyPreview').click();
  assert.equal(h.element('worldBrowserDialog').open, true); assert.equal(h.calls.length, 1);
  const event = h.element('worldBrowserDialog').dispatch('keydown', { key: 's', ctrlKey: true });
  assert.equal(event.defaultPrevented, true); assert.equal(event.stopped, true);
  pending.reject(new Error('network timeout')); await flushDialogs();
  assert.equal(h.current.busy, false); assert.equal(h.element('worldPropertyValue').value, '125');
  assert.match(h.element('worldPropertyMessage').textContent, /刷新核对已保存内容/);
});

test('World GUI reports a successful source save even if the document preview rebuild fails', async () => {
  const h = await harness({ applied: async () => { throw new Error('index build failed'); } });
  h.edit(); h.type('125'); const review = await h.respond();
  h.element('worldPropertyApply').click(); review.publish();
  h.calls.at(-1).resolve({ ...review.result, status: 'applied' }); await flushDialogs();
  assert.equal(h.element('worldPropertyValue'), null);
  assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'false');
  assert.match(h.element('worldCommandStatus').textContent, /属性已保存.*预览更新失败/);
});

test('World GUI does not offer property writes over a document draft or on a host without command support', async () => {
  const h = await harness();
  for (const key of ['dirty', 'creating', 'busy']) {
    h.current[key] = true; h.element('worldRefresh').click(); await flushDialogs();
    assert.equal(h.element('worldInspector').querySelector('[aria-label="修改属性：生命"]'), null, key);
    h.current[key] = false;
  }
  h.controller.setAvailable(true); h.element('worldRefresh').click(); await flushDialogs();
  assert.equal(h.element('worldInspector').querySelector('[aria-label="修改属性：生命"]'), null);
  assert.equal(h.calls.length, 0);
});

test('World GUI stages different objects, guards the queue on exit and preserves batch conflicts', async () => {
  const h = await harness(); h.controller.setAvailable(true, ['property.set', 'changeset.apply', 'world.recover']);
  h.edit(); h.type('125'); await h.respond();
  h.element('worldPropertyStage').click();
  assert.equal(h.element('worldPropertyValue'), null);
  assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true');
  h.runtime.window.confirm = () => { assert.fail('switching objects must preserve the queue without a discard prompt'); };
  h.element('worldObjects').children[1].click(); h.edit(); h.type('150');
  await h.respond();
  assert.equal(h.element('worldPropertyApply').disabled, true, 'single writes cannot invalidate a queued batch');
  assert.ok(h.document.activeElement === h.element('worldPropertyStage'));
  assert.equal(h.element('worldPropertyStage').getAttribute('aria-details'), 'worldPropertyDiff');
  assert.match(h.element('worldPropertyMessage').textContent, /加入待提交修改/);
  h.element('worldPropertyStage').click();
  assert.equal(h.element('worldBatchApply').disabled, true);
  h.element('worldBatchPreview').click();
  const preview = h.calls.at(-1);
  assert.equal(preview.payload.command, 'changeset.apply'); assert.equal(preview.payload.commands.length, 2);
  assert.deepEqual(Array.from(preview.payload.commands, item => item.value), ['125', '150']);
  preview.resolve({ status: 'preview', changes: [] }); await flushDialogs();
  assert.equal(h.element('worldBatchApply').disabled, false);
  h.element('worldBatchApply').click();
  const pending = h.calls.at(-1);
  h.element('worldClose').click(); assert.equal(h.element('worldBrowserDialog').open, true);
  pending.reject(Object.assign(new Error('conflict'), { payload: { errorCode: 'world_revision_conflict' } })); await flushDialogs();
  assert.match(h.element('worldBatch').textContent, /125/); assert.match(h.element('worldBatch').textContent, /150/);
  assert.equal(h.element('worldBatchApply').disabled, true);
  h.runtime.window.confirm = () => false;
  h.element('worldRefresh').click(); h.element('worldClose').click();
  assert.equal(h.element('worldBrowserDialog').open, true); assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true');
  h.element('worldBatchPreview').click(); h.calls.at(-1).resolve({ status: 'preview', changes: [] }); await flushDialogs();
  h.element('worldBatchApply').click(); h.calls.at(-1).resolve({ status: 'applied', changes: [] }); await flushDialogs();
  assert.equal(h.element('worldBatch').hidden, true); assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'false');
  assert.match(h.element('worldCommandStatus').textContent, /整批修改已保存/);
});

test('recovery navigation rechecks the active host and reads current World state without applying anything', async () => {
  let reads = 0;
  const h = await harness({ fetchJsonApiRequest: async () => {
    reads++;
    throw Object.assign(new Error('pending'), { payload: { errorCode: 'world_recovery_required' } });
  } });
  h.element('worldClose').click();
  const review = h.controller.recoveryReview;
  assert.equal(review.available(), false);
  assert.equal(review.open(), false);
  h.controller.setAvailable(true, ['world.recover']);
  assert.equal(review.available(), true);
  h.current.busy = true;
  assert.equal(review.open(), false);
  h.current.busy = false;
  h.controller.setAvailable(false);
  assert.equal(review.open(), false);
  h.controller.setAvailable(true, ['world.recover']);
  const before = reads;
  assert.equal(review.open(), true);
  assert.equal(review.open(), false);
  await flushDialogs();
  assert.equal(reads, before + 1);
  assert.equal(h.element('worldBrowserDialog').open, true);
  assert.equal(h.element('worldRecover').hidden, false);
  assert.deepEqual(h.calls, []);
});

test('World GUI exposes recovery on an unfinished transaction and never resubmits staged edits automatically', async () => {
  let pending = true;
  const h = await harness({ fetchJsonApiRequest: async () => { throw Object.assign(new Error('pending'), { payload: { errorCode: pending ? 'world_recovery_required' : 'world_unavailable' } }); } });
  h.controller.setAvailable(true, ['property.set', 'changeset.apply', 'world.recover']);
  h.element('worldRefresh').click(); await flushDialogs();
  assert.equal(h.element('worldRecover').hidden, false);
  h.element('worldRecover').click();
  assert.equal(h.calls[0].payload.command, 'world.recover');
  pending = false; h.calls[0].resolve({ status: 'rolled-back' }); await flushDialogs();
  assert.equal(h.calls.length, 1); assert.equal(h.element('worldRecover').hidden, true);
});

async function creationHarness(overrides = {}) {
  const h = await harness(overrides);
  h.controller.setAvailable(true, ['property.set', 'changeset.apply', 'object.create', 'world.recover']);
  h.element('worldRefresh').click(); await flushDialogs(); h.element('worldCreate').click();
  const fill = (id, value) => { h.element(id).value = value; h.element(id).dispatch('input'); };
  const preview = () => { h.element('worldCreatePreview').click(); return h.calls.at(-1); };
  const result = () => {
    const { payload } = h.calls.at(-1);
    return { status: 'preview', changes: [{ sourcePath: payload.sourcePath, afterText: payload.content }],
      object: { ...h.projection.objects[0], id: payload.objectId, name: 'Created', documentRefs: [{ sourcePath: payload.sourcePath }] } };
  };
  return { ...h, fill, createPreview: preview, createResult: result };
}

test('World GUI creates one stable identity, requires an exact preview, guards the draft and retains path conflicts', async () => {
  const h = await creationHarness();
  h.fill('worldCreatePath', 'documents/characters/new.json'); h.fill('worldCreateContent', '{"name":"Created"}');
  assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true');
  assert.equal(h.element('worldCreateApply').disabled, true);
  h.runtime.window.confirm = () => false;
  h.element('worldClose').click(); h.element('worldRefresh').click(); h.element('worldObjects').children[1].click();
  assert.equal(h.element('worldCreateContent').value, '{"name":"Created"}');
  const pending = h.createPreview();
  assert.equal(pending.payload.command, 'object.create'); assert.match(pending.payload.objectId, /^[a-f0-9-]{36}$/);
  assert.equal(h.current.busy, true); assert.equal(h.element('worldCreateContent').disabled, true);
  h.element('worldClose').click(); h.element('worldBrowserDialog').dispatch('cancel');
  pending.resolve(h.createResult()); await flushDialogs();
  assert.equal(h.element('worldCreateApply').disabled, false);
  h.fill('worldCreateContent', '{"name":"Changed"}');
  assert.equal(h.element('worldCreateApply').disabled, true); assert.equal(h.element('worldCreateDiff').hidden, true);
  h.createPreview().resolve(h.createResult()); await flushDialogs();
  h.element('worldCreateApply').click();
  const apply = h.calls.at(-1);
  assert.equal(apply.payload.objectId, pending.payload.objectId);
  assert.equal(apply.payload.baseRevision, pending.payload.baseRevision);
  assert.equal(apply.payload.content, '{"name":"Changed"}');
  apply.reject(Object.assign(new Error('path conflict'), { payload: { errorCode: 'world_create_path_conflict' } })); await flushDialogs();
  assert.match(h.element('worldCreateMessage').textContent, /更换原文路径/);
  assert.equal(h.element('worldCreateContent').value, '{"name":"Changed"}');
  assert.equal(h.element('worldCreateApply').disabled, true); assert.equal(h.calls.length, 3);
});

test('World GUI keeps a creation receipt successful when index rebuild fails and selects the saved object', async () => {
  const h = await creationHarness({ applied: async () => { throw new Error('index unavailable'); } });
  h.fill('worldCreateContent', '# Created'); h.createPreview().resolve(h.createResult()); await flushDialogs();
  h.element('worldCreateApply').click(); const result = h.createResult();
  h.projection.objects.push(result.object); h.calls.at(-1).resolve({ ...result, status: 'applied' }); await flushDialogs();
  assert.equal(h.element('worldCreateContent'), null); assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'false');
  assert.equal(h.element('worldObjectName').textContent, 'Created');
  assert.match(h.element('worldCommandStatus').textContent, /新对象已保存.*预览更新失败/);
});

test('World GUI never mixes object creation with queued edits or an editor draft, and requires host support', async () => {
  const h = await harness();
  assert.equal(h.element('worldCreate').hidden, true);
  h.controller.setAvailable(true, ['property.set', 'changeset.apply', 'object.create']);
  h.current.dirty = true; h.element('worldRefresh').click(); await flushDialogs();
  assert.equal(h.element('worldCreate').disabled, true);
  h.current.dirty = false; h.element('worldRefresh').click(); await flushDialogs();
  h.edit(); h.type('125'); await h.respond(); h.element('worldPropertyStage').click();
  assert.equal(h.element('worldCreate').disabled, true); h.element('worldCreate').click(); assert.equal(h.element('worldCreateContent'), null);
});

test('World GUI recovery retains a new object draft, invalidates preview and does not resubmit creation', async () => {
  const h = await creationHarness(); h.fill('worldCreateContent', '# Retained');
  h.createPreview().resolve(h.createResult()); await flushDialogs(); h.element('worldCreateApply').click();
  h.calls.at(-1).reject(Object.assign(new Error('pending'), { payload: { errorCode: 'world_recovery_required' } })); await flushDialogs();
  assert.equal(h.element('worldRecover').hidden, false); h.element('worldRecover').click();
  assert.equal(h.calls.at(-1).payload.command, 'world.recover');
  h.calls.at(-1).resolve({ status: 'rolled-back' }); await flushDialogs();
  assert.equal(h.element('worldCreateContent').value, '# Retained'); assert.equal(h.element('worldCreateApply').disabled, true);
  assert.equal(h.calls.length, 3); assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true');
});

async function relationHarness(overrides = {}) {
  const h = await harness(overrides);
  h.projection.objects.push({ ...h.projection.objects[1], id: 'object-3', name: 'Third', revision: `sha256:${'a'.repeat(64)}` });
  h.controller.setAvailable(true, ['property.set', 'changeset.apply', 'object.create', 'relation.add', 'world.recover']);
  h.element('worldRefresh').click(); await flushDialogs(); h.element('worldRelationAdd').click();
  const fill = (id, value) => { const el = h.element(id); el.value = value; el.dispatch(id === 'worldRelationSlot' ? 'input' : 'change'); };
  const preview = () => { h.element('worldRelationPreview').click(); return h.calls.at(-1); };
  const result = () => {
    const { payload } = h.calls.at(-1);
    return { status: 'preview', changes: [{ kind: 'relation.add' }], relation: {
      sourceObjectId: payload.objectId, targetObjectId: payload.targetObjectId,
      properties: { kind: payload.kind, targetId: payload.targetObjectId, slot: payload.slot },
    } };
  };
  return { ...h, fill, relationPreview: preview, relationResult: result };
}

test('World GUI relation drafts pin both endpoint revisions and require a fresh preview after every selection change', async () => {
  const h = await relationHarness();
  h.fill('worldRelationKind', 'part-of'); h.fill('worldRelationSlot', '共同背景');
  assert.equal(h.element('worldRelationApply').disabled, true);
  const first = h.relationPreview();
  assert.equal(first.payload.command, 'relation.add'); assert.equal(first.payload.targetObjectId, 'object-2');
  assert.equal(first.payload.targetRevision, h.projection.objects[1].revision);
  first.resolve(h.relationResult()); await flushDialogs();
  assert.equal(h.element('worldRelationApply').disabled, false);
  assert.equal(h.document.activeElement, h.element('worldRelationApply'));
  assert.match(h.element('worldRelationDiff').textContent, /归属.*共同背景/);
  for (const [id, value] of [['worldRelationTarget','object-3'], ['worldRelationKind','references'], ['worldRelationSlot','关联设定']]) {
    h.fill(id, value); assert.equal(h.element('worldRelationApply').disabled, true); assert.equal(h.element('worldRelationDiff').hidden, true);
    h.relationPreview().resolve(h.relationResult()); await flushDialogs();
  }
  h.element('worldRelationApply').click();
  const apply = h.calls.at(-1);
  assert.equal(apply.payload.baseRevision, first.payload.baseRevision); assert.equal(apply.payload.objectRevision, first.payload.objectRevision);
  assert.equal(apply.payload.targetRevision, h.projection.objects[2].revision);
  assert.equal(apply.payload.kind, 'references'); assert.equal(apply.payload.slot, '关联设定');
  apply.reject(Object.assign(new Error('conflict'), { payload: { errorCode: 'world_revision_conflict' } })); await flushDialogs();
  assert.equal(h.element('worldRelationTarget').value, 'object-3'); assert.equal(h.element('worldRelationSlot').value, '关联设定');
  assert.match(h.element('worldRelationMessage').textContent, /版本已变化.*草稿仍保留/);
  assert.equal(h.element('worldRelationApply').disabled, true); assert.equal(h.calls.length, 5);
});

test('World GUI retains invalid relation drafts and guards refresh, language changes and closing while busy', async () => {
  let languageChanged;
  const h = await relationHarness({ onLanguageChange: callback => { languageChanged = callback; } });
  h.fill('worldRelationKind', 'part-of'); h.fill('worldRelationSlot', '保留');
  languageChanged(); assert.equal(h.element('worldRelationSlot').value, '保留');
  h.runtime.window.confirm = () => false;
  for (const id of ['worldClose','worldRefresh','worldRelationCancel','worldCreate']) h.element(id).click();
  h.element('worldObjects').children[1].click();
  assert.equal(h.element('worldBrowserDialog').open, true); assert.equal(h.element('worldRelationSlot').value, '保留');
  for (const [code, message] of [['world_relation_exists', /此关系已存在/], ['world_relation_cycle', /形成循环/]]) {
    const pending = h.relationPreview(); assert.equal(h.current.busy, true);
    assert.equal(h.element('worldRelationTarget').disabled, true); assert.equal(h.element('worldRelationSlot').disabled, true);
    h.element('worldClose').click(); h.element('worldBrowserDialog').dispatch('cancel'); h.element('worldRelationPreview').click();
    assert.equal(h.element('worldBrowserDialog').open, true);
    pending.reject(Object.assign(new Error('invalid'), { payload: { errorCode: code } })); await flushDialogs();
    assert.equal(h.current.busy, false); assert.match(h.element('worldRelationMessage').textContent, message);
    assert.equal(h.element('worldRelationSlot').value, '保留'); assert.equal(h.element('worldRelationApply').disabled, true);
  }
  assert.equal(h.calls.length, 2);
});

test('World GUI relation recovery retains choices without automatically retrying the mutation', async () => {
  const h = await relationHarness(); h.fill('worldRelationSlot', '恢复后保留');
  h.relationPreview().resolve(h.relationResult()); await flushDialogs(); h.element('worldRelationApply').click();
  h.calls.at(-1).reject(Object.assign(new Error('pending'), { payload: { errorCode: 'world_recovery_required' } })); await flushDialogs();
  assert.equal(h.element('worldRecover').hidden, false); h.element('worldRecover').click();
  assert.equal(h.calls.at(-1).payload.command, 'world.recover'); h.calls.at(-1).resolve({ status: 'rolled-back' }); await flushDialogs();
  assert.equal(h.element('worldRelationSlot').value, '恢复后保留'); assert.equal(h.element('worldRelationApply').disabled, true);
  assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true'); assert.equal(h.calls.length, 3);
});

test('World GUI distinguishes a saved relation from a failed preview rebuild', async () => {
  const h = await relationHarness({ applied: async () => { throw new Error('index unavailable'); } });
  h.relationPreview().resolve(h.relationResult()); await flushDialogs(); h.element('worldRelationApply').click();
  h.calls.at(-1).resolve({ ...h.relationResult(), status: 'applied' }); await flushDialogs();
  assert.equal(h.element('worldRelationSlot'), null); assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'false');
  assert.match(h.element('worldCommandStatus').textContent, /关系已保存.*预览更新失败/);
});

test('World GUI requires relation support and available endpoints, and never mixes relations with queued or document drafts', async () => {
  const h = await harness(); assert.equal(h.element('worldRelationAdd'), null);
  h.controller.setAvailable(true, ['property.set','changeset.apply','relation.add']);
  for (const key of ['dirty','creating','busy']) {
    h.current[key] = true; h.element('worldRefresh').click(); await flushDialogs();
    assert.equal(h.element('worldRelationAdd').disabled, true, key); h.current[key] = false;
  }
  h.element('worldRefresh').click(); await flushDialogs(); h.edit(); h.type('125');
  await h.respond(); h.element('worldPropertyStage').click();
  assert.equal(h.element('worldRelationAdd').disabled, true); h.element('worldRelationAdd').click(); assert.equal(h.element('worldRelationSlot'), null);
  const unavailable = await harness(); unavailable.controller.setAvailable(true, ['relation.add']);
  unavailable.projection.objects[1].documentRefs[0].sourceRevision = null;
  unavailable.element('worldRefresh').click(); await flushDialogs();
  assert.equal(unavailable.element('worldRelationAdd').disabled, true);
});

async function resourceHarness(overrides = {}) {
  const h = await harness(overrides);
  h.projection.resources = [0,1].map(index => ({ id: `resource-${index}`, revision: `sha256:${String(index).repeat(64)}`,
    descriptor: { name: `Media ${index}`, location: { path: `media-${index}.ogg` } }, availability: index ? 'missing' : 'present-unverified' }));
  h.controller.setAvailable(true, ['property.set','changeset.apply','object.create','relation.add','resource.bind','world.recover']);
  h.element('worldRefresh').click(); await flushDialogs(); h.element('worldResourceAdd').click();
  const fill = (id,value) => { const el = h.element(id); el.value = value; el.dispatch(id === 'worldResourceSlot' ? 'input' : 'change'); };
  const result = () => { const { payload } = h.calls.at(-1); return { status:'preview', changes:[{ kind:'resource.bind' }],
    binding: { objectId:payload.objectId,resourceId:payload.resourceId,slot:payload.slot } }; };
  const preview = () => { h.element('worldResourcePreview').click(); return h.calls.at(-1); };
  return { ...h, fill, resourceResult:result, resourcePreview:preview };
}

test('World GUI binds resources with pinned revisions and invalidates previews for every resource or role edit', async () => {
  const h = await resourceHarness(); h.fill('worldResourceSlot','voice');
  assert.equal(h.element('worldResourceApply').disabled,true);
  const first=h.resourcePreview(); assert.equal(first.payload.command,'resource.bind');
  assert.equal(first.payload.resourceRevision,h.projection.resources[0].revision);
  first.resolve(h.resourceResult()); await flushDialogs();
  assert.equal(h.document.activeElement,h.element('worldResourceApply'));
  assert.match(h.element('worldResourceDiff').textContent,/voice.*Media 0/);
  for(const [id,value] of [['worldResourceTarget','resource-1'],['worldResourceSlot','声音 🎵']]) {
    h.fill(id,value); assert.equal(h.element('worldResourceApply').disabled,true); assert.equal(h.element('worldResourceDiff').hidden,true);
    h.resourcePreview().resolve(h.resourceResult()); await flushDialogs();
  }
  h.element('worldResourceApply').click(); const apply=h.calls.at(-1);
  assert.equal(apply.payload.baseRevision,first.payload.baseRevision); assert.equal(apply.payload.objectRevision,first.payload.objectRevision);
  assert.equal(apply.payload.resourceRevision,h.projection.resources[1].revision); assert.equal(apply.payload.slot,'声音 🎵');
  apply.reject(Object.assign(new Error('changed'),{payload:{errorCode:'world_revision_conflict'}})); await flushDialogs();
  assert.equal(h.element('worldResourceTarget').value,'resource-1'); assert.equal(h.element('worldResourceSlot').value,'声音 🎵');
  assert.match(h.element('worldResourceMessage').textContent,/版本已变化.*草稿仍保留/);
  assert.equal(h.element('worldResourceApply').disabled,true); assert.equal(h.calls.length,4);
});

test('resource drafts survive language changes, navigation guards and recovery without automatic resubmission', async () => {
  let languageChanged;
  const h = await resourceHarness({onLanguageChange:callback=>{languageChanged=callback;}});
  h.fill('worldResourceSlot','保留'); languageChanged();
  h.runtime.window.confirm=()=>false;
  for(const id of ['worldClose','worldRefresh','worldResourceCancel','worldCreate'])h.element(id).click();
  h.element('worldObjects').children[1].click();
  assert.equal(h.element('worldResourceSlot').value,'保留'); assert.equal(h.element('worldBrowserDialog').open,true);
  const pending=h.resourcePreview(); assert.equal(h.current.busy,true);
  assert.equal(h.element('worldResourceTarget').disabled,true); assert.equal(h.element('worldResourceSlot').disabled,true);
  h.element('worldClose').click(); h.element('worldBrowserDialog').dispatch('cancel'); h.element('worldResourcePreview').click();
  pending.reject(Object.assign(new Error('duplicate'),{payload:{errorCode:'world_resource_binding_exists'}})); await flushDialogs();
  assert.equal(h.calls.length,1); assert.match(h.element('worldResourceMessage').textContent,/已绑定/);
  h.resourcePreview().resolve(h.resourceResult()); await flushDialogs(); h.element('worldResourceApply').click();
  h.calls.at(-1).reject(Object.assign(new Error('pending'),{payload:{errorCode:'world_recovery_required'}})); await flushDialogs();
  assert.equal(h.element('worldRecover').hidden,false); h.element('worldRecover').click();
  assert.equal(h.calls.at(-1).payload.command,'world.recover'); h.calls.at(-1).resolve({status:'rolled-back'}); await flushDialogs();
  assert.equal(h.element('worldResourceSlot').value,'保留'); assert.equal(h.element('worldResourceApply').disabled,true);
  assert.equal(h.element('worldBrowserDialog').dataset.dirty,'true'); assert.equal(h.calls.length,4);
});

test('resource drafts can be discarded by cancel, object switch, creation or close, and saved bindings report rebuild errors accurately', async () => {
  for(const action of ['cancel','switch','create','close','apply']) {
    const h=await resourceHarness({applied:async()=>{throw new Error('index unavailable');}});
    h.resourcePreview().resolve(h.resourceResult()); await flushDialogs(); h.runtime.window.confirm=()=>true;
    if(action==='cancel') h.element('worldResourceCancel').click();
    if(action==='switch') h.element('worldObjects').children[1].click();
    if(action==='create') h.element('worldCreate').click();
    if(action==='close') h.element('worldClose').click();
    if(action==='apply') {
      h.element('worldResourceApply').click(); h.calls.at(-1).resolve({...h.resourceResult(),status:'applied'}); await flushDialogs();
      assert.match(h.element('worldCommandStatus').textContent,/资源绑定已保存.*预览更新失败/);
    }
    assert.equal(h.element('worldResourceSlot'),null,action);
    assert.equal(h.element('worldBrowserDialog').dataset.dirty,String(action==='create'),action);
  }
});

test('resource actions respect capabilities, available objects, empty roles and staged properties', async () => {
  const h=await harness(); assert.equal(h.element('worldResourceAdd'),null);
  h.controller.setAvailable(true,['resource.bind']); h.element('worldRefresh').click(); await flushDialogs();
  assert.equal(h.element('worldResourceAdd').disabled,true);
  const r=await resourceHarness(); r.fill('worldResourceSlot','  ');
  assert.equal(r.element('worldResourcePreview').disabled,true); r.element('worldResourcePreview').click(); assert.equal(r.calls.length,0);
  r.runtime.window.confirm=()=>true; r.element('worldResourceCancel').click();
  for(const key of ['dirty','creating','busy']) {
    r.current[key]=true; r.element('worldRefresh').click(); await flushDialogs();
    assert.equal(r.element('worldResourceAdd').disabled,true,key); r.current[key]=false;
  }
  r.element('worldRefresh').click(); await flushDialogs(); r.edit(); r.type('125');
  await r.respond(); r.element('worldPropertyStage').click();
  assert.equal(r.element('worldResourceAdd').disabled,true); r.element('worldResourceAdd').click(); assert.equal(r.element('worldResourceSlot'),null);
});

test('a delayed native close event cannot invalidate a read after the World dialog has reopened', async () => {
  const h = await harness(), reading = deferred();
  h.runtime.fetchJsonApiRequest = () => reading.promise;
  h.element('worldClose').click();
  h.element('worldBrowserBtn').click();
  assert.equal(h.element('worldBrowserDialog').open, true);
  assert.match(h.element('worldStatus').textContent, /正在处理/);
  // close() queues the native close event; let it arrive while the next open's
  // request is still pending, rather than concealing the race with a UI delay.
  await flushDialogs();
  reading.resolve({ payload: h.projection }); await flushDialogs();
  assert.equal(h.element('worldBrowserDialog').open, true);
  assert.doesNotMatch(h.element('worldStatus').textContent, /正在处理/);
  assert.equal(h.element('worldObjects').querySelectorAll('button').length, 2);
  assert.equal(h.element('worldBrowserDialog').getAttribute('aria-busy'), 'false');
});

test('World refresh drops a reply from a replaced workspace even when the reopened project ID matches', async () => {
  const h = await harness(), reading = deferred();
  const id = h.projection.world.projectId;
  h.current.workspace = { id };
  h.runtime.fetchJsonApiRequest = () => reading.promise;
  h.element('worldRefresh').click();
  h.current.workspace = { id };
  reading.resolve({ payload: h.projection }); await flushDialogs();
  assert.equal(h.element('worldObjects').querySelectorAll('button').length, 0);
  assert.match(h.element('worldStatus').textContent, /无法读取/);
  h.current.workspace = { id: 'a-different-project' };
  h.element('worldRefresh').click(); await flushDialogs();
  assert.equal(h.element('worldObjects').querySelectorAll('button').length, 0);
  h.current.workspace = { id };
  h.element('worldRefresh').click(); await flushDialogs();
  assert.equal(h.element('worldObjects').querySelectorAll('button').length, 2);
});

async function actionsHarness(sceneAuthorTools) {
  let language = 'zh-CN';
  const listeners = [], requests = [];
  const h = await harness({ sceneAuthorTools, onLanguageChange: callback => listeners.push(callback), t: (...args) => formatMessage(language, ...args) });
  assert.equal(h.element('worldObjectActions'), null, 'Older views do not advertise this query.');
  const { world, objects: [object] } = h.projection;
  h.current.workspace = { id: world.projectId };
  h.runtime.fetchJsonApiRequest = (url, options) => {
    if (url === WORLD_API_PATH) return { payload: queryWorldProjection(h.projection, { command: 'world.inspect' }) };
    const waiting = deferred();
    requests.push({ url, options, ...waiting });
    return waiting.promise;
  };
  h.element('worldRefresh').click(); await flushDialogs();
  const actions = (targetKind = 'document', build = 'missing', authoring) => createObjectActions({
    worldId: world.id, revision: world.revision, objectId: object.id, sourceRevision: object.documentRefs[0].sourceRevision, targetKind,
  }, { share: true, archive: true, build, authoring });
  const toggle = () => { h.element('worldObjectActions').click(); return requests.at(-1); };
  return { ...h, requests, actions, toggle, panel: () => h.element('worldObjectActionList'),
    translate(locale) { language = locale; listeners.forEach(listener => listener()); } };
}

test('scene tools respect local capability changes, pending edits and the issuing World session', async () => {
  const opened = [];
  let owner;
  const h = await actionsHarness({ connect(ports) {
    owner = ports;
    return { setAvailable() {}, open(command, id) { opened.push([command, id]); } };
  } });
  const host = sceneAuthoringHost(), rows = sceneAuthoringAvailability(host);
  const configure = () => {
    h.controller.setSceneAuthoring(sceneAuthoringAvailability(host));
    h.controller.setAvailable(true, host.semanticCommands);
  };
  configure();
  h.toggle().resolve({ payload: h.actions('scene2d', 'disabled', rows) });
  await flushDialogs();
  const tool = command => h.panel().querySelectorAll('button').find(button => button.dataset.authorCommand === command);
  const oldAudio = tool('audio.create');
  assert.equal(oldAudio.disabled, false);
  host.sceneAudioCreation = false;
  configure();
  assert.equal(tool('audio.create').disabled, true);
  assert.match(tool('audio.create').textContent, /缺少对应的编辑服务/);
  oldAudio.click();
  assert.equal(opened.length, 0);
  h.edit(); h.type('888');
  assert.ok(tool('physics2d.create').disabled);
  assert.ok(h.element('worldSceneCreate').disabled);
  assert.equal(h.element('worldPropertyValue').value, '888');
  h.element('worldPropertyCancel').click();
  tool('physics2d.create').click();
  assert.deepEqual(opened, [['physics2d.create', 'object-1']]);
  assert.equal(owner.getContext('physics2d.create').visible, true);
  h.current.workspace = { ...h.current.workspace };
  assert.equal(owner.getContext('physics2d.create').visible, false);
  await assert.rejects(owner.applied({}, 'physics2d.create', 'object-1'), /selection changed/);
  assert.equal(h.calls.length, 0);
});

test('World offers only available document reviews and pins the issuing object through language and workspace changes', async () => {
  const h = await actionsHarness(), opened = [];
  const buttons = () => h.panel().querySelectorAll('button').filter(button => button.dataset.exportFormat);
  h.controller.setDocumentExport(request => opened.push(request));
  const receipt = h.actions();
  h.toggle().resolve({ payload: receipt }); await flushDialogs();
  assert.equal(opened.length, 0);
  assert.deepEqual(buttons().map(item => item.dataset.exportFormat), ['html', 'markdown']);
  const previous = buttons()[0];
  for (const locale of ['en', 'ja', 'zh-CN']) {
    h.translate(locale);
    assert.equal(buttons().length, 2);
  }
  previous.click();
  assert.equal(opened.length, 0);
  buttons()[1].click();
  const review = opened[0];
  assert.equal(review.format, 'markdown');
  assert.equal(review.path, 'documents/hero.md');
  assert.equal(review.title, h.projection.objects[0].name);
  const { worldId, revision, objectId, sourceRevision } = receipt;
  assert.deepEqual(review.selection, { worldId, revision, objectId, sourceRevision });
  assert.equal(Object.isFrozen(review.selection), true);
  h.translate('en');
  assert.equal(review.isCurrent(), true);
  h.current.workspace = { ...h.current.workspace };
  buttons()[0].click();
  assert.equal(review.isCurrent(), false);
  assert.equal(opened.length, 1);
  assert.equal(h.requests.length, 1);
  assert.equal(h.calls.length, 0);
});

test('World skips disabled export services, blocks pending author edits and rejects detached selection buttons', async () => {
  const h = await actionsHarness(), opened = [];
  const buttons = () => h.panel().querySelectorAll('button').filter(button => button.dataset.exportFormat);
  h.toggle().resolve({ payload: h.actions() }); await flushDialogs();
  assert.equal(buttons().length, 0);
  h.controller.setDocumentExport(request => opened.push(request));
  h.toggle();
  const unavailable = createObjectActions(h.actions(), { share: false, archive: true });
  h.toggle().resolve({ payload: unavailable }); await flushDialogs();
  assert.equal(buttons().length, 0);
  h.toggle(); h.toggle().resolve({ payload: h.actions() }); await flushDialogs();
  for (const field of ['dirty', 'creating', 'busy']) {
    h.current[field] = true;
    buttons()[0].click();
    h.current[field] = false;
  }
  assert.equal(opened.length, 0);
  h.controller.setAvailable(true, ['property.set', 'changeset.apply']);
  h.edit(); h.type('145');
  assert.deepEqual(buttons().map(item => item.disabled), [true, true]);
  await h.respond();
  h.element('worldPropertyStage').click();
  h.toggle().resolve({ payload: h.actions() }); await flushDialogs();
  assert.deepEqual(buttons().map(item => item.disabled), [true, true]);
  h.element('worldBatchClear').click();
  const previous = buttons()[0];
  previous.click();
  assert.equal(opened.length, 1);
  h.element('worldObjects').children[1].click();
  assert.equal(opened[0].isCurrent(), false);
  previous.click();
  assert.equal(opened.length, 1);
});

test('World lists saved outputs on demand without disturbing edits, executing or refetching on language change', async () => {
  const h = await actionsHarness();
  h.edit(); h.type('234');
  assert.equal(h.requests.length, 0);
  assert.equal(h.panel().hidden, true);
  const { url, options, resolve } = h.toggle();
  assert.equal(url, WORLD_API_PATH + '?' + new URLSearchParams({ command: 'object.actions', objectId: 'object-1', expectedRevision: h.projection.world.revision }));
  assert.equal(options.cache, 'no-store');
  assert.equal(options.method ?? 'GET', 'GET');
  assert.equal(h.current.busy, false);
  assert.equal(h.panel().getAttribute('aria-busy'), 'true');
  resolve({ payload: h.actions('scene2d') }); await flushDialogs();
  assert.equal(h.element('worldObjectActions').getAttribute('aria-expanded'), 'true');
  assert.deepEqual(h.panel().querySelectorAll('li').map(row => row.dataset.actionStatus), ['available', 'available', 'available', 'available', 'blocked', 'blocked']);
  assert.match(h.panel().textContent, /生成构建计划.*缺少引擎工具/);
  h.translate('en'); assert.match(h.panel().textContent, /Export offline HTML.*Engine tool missing/);
  h.translate('ja'); assert.match(h.panel().textContent, /バックアップ.*エンジンツールが見つかりません/);
  assert.equal(h.requests.length, 1);
  h.toggle(); assert.equal(h.panel().hidden, true);
  h.toggle().resolve({ payload: h.actions() }); await flushDialogs();
  assert.equal(h.panel().querySelectorAll('li').length, 3);
  assert.equal(h.element('worldPropertyValue').value, '234');
  assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true');
  assert.equal(h.calls.length, 0);
});

test('World discards late action results across object, session, workspace, capability and refresh changes', async () => {
  for (const leave of ['object', 'reopen', 'workspace', 'unmount', 'refresh', 'collapse']) {
    const h = await actionsHarness(), pending = h.toggle();
    if (leave === 'object') { h.element('worldObjects').children[1].click(); h.element('worldObjects').children[0].click(); }
    if (leave === 'reopen') { h.element('worldClose').click(); h.element('worldBrowserBtn').click(); }
    if (leave === 'workspace') h.current.workspace = { ...h.current.workspace };
    if (leave === 'unmount') h.controller.setAvailable(false);
    if (leave === 'refresh') h.element('worldRefresh').click();
    if (leave === 'collapse') h.toggle();
    await flushDialogs();
    if (leave === 'object' || leave === 'collapse') { h.toggle().resolve({ payload: h.actions() }); await flushDialogs(); }
    pending.resolve({ payload: h.actions('scene2d') }); await flushDialogs();
    assert.equal(pending.options.signal.aborted, true, leave);
    assert.equal(h.panel()?.querySelectorAll('li').length ?? 0, ['object', 'collapse'].includes(leave) ? 3 : 0, leave);
  }
});

test('World refuses stale, denied or malformed action lists and skips objects with no saved source', async () => {
  const h = await actionsHarness();
  h.edit(); h.type('456');
  h.toggle().reject({ status: 409 }); await flushDialogs();
  assert.match(h.panel().textContent, /版本有变化/);
  h.toggle(); h.toggle().reject({ status: 403 }); await flushDialogs();
  assert.match(h.panel().textContent, /无权查看/);
  for (const malformed of [{ objectId: 'object-2' }, { sourceRevision: 'sha256:' + 'f'.repeat(64) }, { actions: [{ id: 'unknown' }] }]) {
    h.toggle(); h.toggle().resolve({ payload: { ...h.actions(), ...malformed } }); await flushDialogs();
    assert.equal(h.panel().querySelectorAll('li').length, 0);
    assert.match(h.panel().textContent, /无法读取操作清单/);
  }
  assert.equal(h.element('worldPropertyValue').value, '456');
  assert.equal(h.calls.length, 0);
  h.projection.objects[0].documentRefs[0].sourceRevision = null;
  h.element('worldRefresh').click(); await flushDialogs();
  assert.equal(h.element('worldObjectActions'), null);
});

test('World exposes build review only for available, saved targets with the current provider and a clean session', async () => {
  const h = await actionsHarness(), opened = [];
  const button = () => h.panel().querySelector('[data-build-review]');
  const offer = async result => {
    if (!h.panel().hidden) h.toggle();
    h.toggle().resolve({ payload: result }); await flushDialogs();
  };
  h.controller.setBuildReview(value => { opened.push(value); return true; });
  for (const receipt of [h.actions(), h.actions('project', 'disabled'), h.actions('scene2d', 'local-only')]) {
    await offer(receipt); assert.equal(button(), null);
  }
  await offer(h.actions('project'));
  const detached = button();
  assert.equal(detached.dataset.buildReview, 'project');
  for (const field of ['dirty', 'busy', 'creating']) {
    h.current[field] = true; button().click(); h.current[field] = false;
  }
  h.current.editable = false; button().click(); h.current.editable = true;
  for (const locale of ['zh-CN', 'en', 'ja']) h.translate(locale);
  detached.click(); assert.equal(opened.length, 0);
  button().click();
  assert.equal(opened.length, 1); assert.equal(opened[0].receipt.targetKind, 'project');
  assert.equal(opened[0].path, 'documents/hero.md'); assert.equal(opened[0].isCurrent(), true);
  h.translate('zh-CN');
  h.edit(); h.type('101'); assert.equal(button().disabled, true);
  assert.equal(opened[0].isCurrent(), false);
  h.controller.setBuildReview(null); h.translate('en');
  assert.equal(button(), null);
  assert.equal(h.calls.length, 0);
});


const filterObjects = (h, text) => {
  const field = h.element('worldSearch');
  field.value = text; field.dispatch('input');
  return field;
};

test('World distinguishes a single result from the current object, including no matches and IME composition', async () => {
  const h = await harness(), get = h.element;
  const inspector = get('worldInspector'), note = get('worldOutsideSearch');
  assert.ok(note.hidden && !inspector.hidden);
  const field = filterObjects(h, 'second.md');
  assert.equal(get('worldObjects').querySelectorAll('button').length, 1);
  assert.ok(!note.hidden && inspector.hidden);
  assert.equal(get('worldOutsideSource').textContent, 'documents/hero.md');
  assert.match(get('worldOutsideHint').textContent, /回车/);
  for (const flags of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }, { ctrlKey: true }, { shiftKey: true }]) {
    field.dispatch('keydown', { key: 'Enter', ...flags });
    assert.ok(!note.hidden && inspector.hidden);
  }
  filterObjects(h, 'no-matches');
  assert.equal(get('worldOutsideHint').textContent, '清空搜索可返回当前对象。');
  field.dispatch('keydown', { key: 'Enter' });
  assert.ok(!note.hidden && inspector.hidden);
  filterObjects(h, 'documents');
  field.dispatch('keydown', { key: 'Enter' });
  assert.ok(note.hidden && !inspector.hidden);
  assert.equal(get('worldObjects').querySelectorAll('button').length, 2);
  filterObjects(h, 'second.md');
  assert.equal(field.dispatch('keydown', { key: 'Enter' }).defaultPrevented, true);
  assert.ok(note.hidden && !inspector.hidden);
  assert.match(inspector.textContent, /documents\/second\.md/);
  assert.equal(get('worldOutsideSource').textContent, '');
  assert.ok(h.document.activeElement === get('worldObjects').querySelector('[aria-pressed="true"]'));
  assert.equal(h.calls.length, 0);
});

test('filtering and returning keep the draft and its reviewed value, with ordinary discard guards on switching', async () => {
  const h = await harness(), get = h.element;
  h.edit(); h.type('125');
  const proposal = h.preview();
  await h.respond(proposal);
  const original = get('worldPropertyValue');
  assert.equal(get('worldPropertyApply').disabled, false);
  let prompts = 0;
  h.runtime.window.confirm = () => { prompts++; return false; };
  const field = filterObjects(h, 'second.md');
  assert.equal(get('worldInspector').hidden, true);
  assert.match(get('worldOutsideHint').textContent, /未保存/);
  field.dispatch('keydown', { key: 'Enter' });
  assert.equal(prompts, 1); assert.equal(get('worldInspector').hidden, true);
  get('worldShowSelected').click();
  assert.equal(field.value, '');
  assert.ok(get('worldOutsideSearch').hidden && !get('worldInspector').hidden);
  assert.ok(get('worldPropertyValue') === original);
  assert.equal(original.value, '125');
  assert.equal(get('worldPropertyApply').disabled, false);
  filterObjects(h, 'hero.md').dispatch('keydown', { key: 'Enter' });
  assert.ok(get('worldPropertyValue') === original);
  assert.equal(prompts, 1); assert.equal(h.calls.length, 1);
  filterObjects(h, 'second.md');
  h.runtime.window.confirm = () => { prompts++; return true; };
  get('worldObjects').querySelector('button').click();
  assert.equal(prompts, 2); assert.equal(h.calls.length, 1);
  assert.ok(!get('worldPropertyValue'));
  assert.match(get('worldInspector').textContent, /documents\/second\.md/);
});

test('an active object creation form stays visible during a search and Enter cannot discard it', async () => {
  const h = await creationHarness(), get = h.element;
  const source = get('worldCreatePath');
  assert.ok(source);
  h.runtime.window.confirm = () => assert.fail('search must not discard an in-progress object');
  filterObjects(h, 'second.md').dispatch('keydown', { key: 'Enter' });
  assert.ok(get('worldOutsideSearch').hidden && !get('worldInspector').hidden);
  assert.ok(get('worldCreatePath') === source);
  assert.equal(h.calls.length, 0);
});


test('World waits through the save/index handoff without opening a stale projection or replaying a click',async()=>{
  let updating=true;
  const h=await harness({isIndexUpdating:()=>updating});
  const button=h.element('worldBrowserBtn'),dialog=h.element('worldBrowserDialog');
  assert.equal(dialog.open,false);
  assert.equal(button.disabled,true);
  assert.equal(button.getAttribute('aria-busy'),'true');
  h.controller.setAvailable(true,['property.set','world.recover']);
  assert.equal(h.controller.recoveryReview.available(),false);
  assert.equal(h.controller.recoveryReview.open(),false);
  // Even a programmatic click before the next control update rechecks the owner.
  button.disabled=false;button.click();await flushDialogs();
  assert.equal(dialog.open,false);
  h.controller.refreshEntry();assert.equal(button.disabled,true);
  updating=false;h.controller.refreshEntry();await flushDialogs();
  assert.equal(button.getAttribute('aria-busy'),'false');
  assert.equal(button.disabled,false);assert.equal(dialog.open,false);
  assert.equal(h.controller.recoveryReview.available(),true);
  h.current.dirty=true;button.click();await flushDialogs();
  assert.equal(dialog.open,true);
  assert.ok(h.element('worldObjects').querySelector('button'));
  assert.equal(h.element('worldInspector').querySelector('[aria-label="修改属性：生命"]'),null);
});

test('a field preview must identify the same command, source range, actor and next revision', async () => {
  for (const alter of [
    r => { r.proposal.commands[0].input.value = 'wrong'; },
    r => { r.proposal.actorRef.id = 'other'; },
    r => { r.proposal.commands.push(r.proposal.commands[0]); },
    r => { r.change.range.end++; },
    r => { r.change.beforeSourceRevision = r.change.afterSourceRevision; },
    r => { r.inverseCommand.sourceRevision = r.change.beforeSourceRevision; },
    r => { r.revision = r.baseRevision; },
    r => { r.change.afterText = r.change.beforeText; },
    r => { r.inverseCommand.objectRevision = r.proposal.preconditions[0].revision; },
    r => { r.change.afterSourceRevision = r.inverseCommand.sourceRevision = r.change.beforeSourceRevision; },
  ]) {
    const h = await harness();
    h.controller.setAvailable(true, ['property.set', 'changeset.apply', 'world.recover']);
    h.edit(); h.type('125');
    await h.respond(h.preview(), reply => { alter(reply); return reply; });
    for (const name of ['Apply', 'Stage']) assert.equal(h.element('worldProperty' + name).disabled, true);
    assert.equal(h.element('worldPropertyValue').value, '125');
    assert.equal(h.calls.length, 1);
  }
});

test('lost or inconsistent save receipts allow a read-only recheck and keep later typing on the new revision', async () => {
  for (const loss of ['network', 'wrong revision', 'wrong text', 'unchanged']) {
    const receipts = [];
    const h = await harness({ applied: async item => receipts.push(item) });
    h.controller.setAvailable(true, ['property.set', 'changeset.apply', 'world.recover']);
    h.edit(); h.type('125'); const saved = await h.respond();
    h.element('worldPropertyApply').click();
    const publish = h.calls.at(-1);
    saved.publish();
    const receipt = { ...structuredClone(saved.result), status: 'applied' };
    if (loss === 'wrong revision') receipt.revision = receipt.baseRevision;
    if (loss === 'wrong text') receipt.change.afterText = 'other';
    if (loss === 'unchanged') receipt.status = 'unchanged';
    if (loss === 'network') publish.reject(Error('lost'));
    else publish.resolve(receipt);
    await flushDialogs();
    assert.equal(receipts.length, 0);
    assert.match(h.element('worldPropertyMessage').textContent, /待核对/);
    h.type('100');
    assert.equal(h.element('worldBrowserDialog').dataset.dirty, 'true');
    h.runtime.window.confirm = () => false;
    h.element('worldClose').click();
    h.type('137');
    for (const name of ['Apply', 'Preview', 'Stage']) assert.equal(h.element('worldProperty' + name).disabled, true);
    h.element('worldPropertyRecheck').click(); await flushDialogs();
    assert.deepEqual(h.calls.map(c => c.payload.mode), ['preview', 'apply']);
    assert.deepEqual(receipts.map(c => c.status), ['reconciled']);
    assert.equal(h.element('worldPropertyValue').value, '137');
    assert.equal(h.element('worldPropertyApply').disabled, true);
    assert.equal(h.element('worldPropertyRecheck'), null);
    const request = h.preview().payload;
    assert.equal(request.mode, 'preview');
    assert.equal(request.value, '137');
    assert.equal(request.baseRevision, saved.next.world.revision);
    assert.equal(request.objectRevision, saved.result.inverseCommand.objectRevision);
    assert.equal(request.sourceRevision, saved.result.change.afterSourceRevision);
    h.calls.at(-1).reject(Error('end')); await flushDialogs();
  }
});

test('even an applied receipt cannot confirm a publication when the source is unchanged', async () => {
  const receipts = [];
  const h = await harness({ applied: async item => receipts.push(item) });
  h.edit(); h.type('125'); const saved = await h.respond();
  h.element('worldPropertyApply').click();
  h.calls.at(-1).resolve({ ...saved.result, status: 'applied' });
  await flushDialogs();
  assert.match(h.element('worldPropertyMessage').textContent, /未核对到/);
  assert.equal(h.element('worldPropertyPreview').disabled, true);
  h.element('worldPropertyRecheck').click(); await flushDialogs();
  assert.match(h.element('worldPropertyMessage').textContent, /修改前的版本/);
  assert.equal(h.element('worldPropertyRecheck'), null);
  assert.equal(h.element('worldPropertyPreview').disabled, false);
  assert.equal(h.element('worldPropertyApply').disabled, true);
  assert.equal(h.element('worldPropertyValue').value, '125');
  assert.deepEqual(h.calls.map(c => c.payload.mode), ['preview', 'apply']);
  assert.deepEqual(receipts, []);
});

test('a conflicting read never targets another object or consumes the pending draft', async () => {
  const receipts = [];
  const h = await harness({ applied: async item => receipts.push(item) });
  h.edit(); h.type('125'); const saved = await h.respond();
  h.element('worldPropertyApply').click(); saved.publish();
  h.calls.at(-1).reject(Error('lost')); await flushDialogs();
  for (const mutate of [
    p => { p.worldId = 'other'; },
    p => { p.revision = saved.result.baseRevision; },
    p => { p.objects[0].documentRefs[0].sourcePath = 'other.md'; },
    p => { p.objects[0].propertyBindings[1].sourceRevision = saved.result.change.beforeSourceRevision; },
    p => { p.objects[0].worldId = 'other'; },
    p => { p.objects[0].revision = p.objects[1].revision; },
    p => { p.objects.push(p.objects[0]); },
  ]) {
    const copy = structuredClone(saved.next);
    mutate(saved.next);
    h.element('worldPropertyRecheck').click(); await flushDialogs();
    assert.equal(h.element('worldPropertyValue').value, '125');
    assert.equal(h.element('worldPropertyApply').disabled, true);
    assert.equal(h.element('worldPropertyPreview').disabled, true);
    assert.deepEqual(receipts, []);
    for (const key of Object.keys(saved.next)) if (!(key in copy)) delete saved.next[key];
    Object.assign(saved.next, copy);
  }
  assert.equal(h.calls.length, 2);
  h.element('worldPropertyRecheck').click(); await flushDialogs();
  assert.deepEqual(receipts.map(c => c.status), ['reconciled']);
});
