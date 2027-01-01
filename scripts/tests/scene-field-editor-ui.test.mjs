import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneEditValue } from '../../engine/scene-identity.mjs';
import { applyLanguage, onLanguageChange, t as translate, translatePage } from '../../web/i18n/index.js';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';

const instanceId = 'baaccdde-0000-4000-8000-000000000001';
async function panel(t, options = {}) {
  const h = await dialogHarness('app-scene-field-editor', { sceneEditValue, onLanguageChange, translatePage });
  const editor = h.runtime.setupSceneFieldEditor(), previews = [], applies = [];
  const el = id => h.element('sceneField' + id), opener = h.document.createElement('button');
  h.document.body.append(opener); opener.focus();
  const open = (props, client = editor) => client.open({
    actorName: '<Actor>', instanceId, field: 'speed', value: 0, origin: 'projection',
    isCurrent: () => true,
    preview: async (intent, context) => {
      previews.push({ intent, context });
      return { changed: true, after: { value: 0, origin: intent.action === 'inherit' ? 'projection' : 'override' } };
    },
    apply: async (receipt, context) => { applies.push({ receipt, context }); return context.closeForHandoff(); },
    ...options, ...props,
  });
  assert.equal(open(), true);
  t.after(() => { editor.close(); applyLanguage('zh-CN'); });
  function edit(value) {
    const input = el('Value'); input.value = value;
    input.dispatch(input.tagName === 'SELECT' ? 'change' : 'input');
  }
  return { el, open, edit, editor, previews, applies, opener, document: h.document, newClient: h.runtime.setupSceneFieldEditor };
}

test('two parents share one panel and only the current owner can dismiss it or receive cancellation', async t => {
  const cancelled = [];
  const { el, open, editor, newClient, document, opener, applies } = await panel(t, { onCancel: () => cancelled.push('scene') });
  const projection = newClient(), dialog = el('Dialog'), previousCancel = el('Cancel');
  t.after(() => projection.close());
  const visit = { value: 70, onCancel: () => cancelled.push('projection') };
  assert.equal(document.body.querySelectorAll('#sceneFieldDialog').length, 1);
  assert.equal(open(visit, projection), false);
  projection.close();
  assert.equal(dialog.open, true); assert.equal(el('Value').value, '0');
  assert.deepEqual(cancelled, []);
  assert.equal(dialog.dispatch('cancel').defaultPrevented, true);
  assert.deepEqual(cancelled, ['scene']); assert.equal(document.activeElement, opener);

  // Reopen before the native close event for the previous visit arrives.
  assert.equal(open(visit, projection), true);
  editor.close(); previousCancel.dispatch('click'); await flushDialogs();
  assert.equal(el('Dialog'), dialog); assert.equal(dialog.open, true);
  assert.equal(el('Value').value, '70'); assert.equal(document.activeElement, el('Value'));
  assert.deepEqual(cancelled, ['scene']);
  const cancel = el('Cancel');
  cancel.click(); cancel.dispatch('click'); projection.close(); await flushDialogs();
  assert.deepEqual(cancelled, ['scene', 'projection']);
  assert.equal(open(), true);
  editor.close(); editor.close(); await flushDialogs();
  assert.deepEqual(cancelled, ['scene', 'projection', 'scene']);
  assert.equal(applies.length, 0); assert.equal(document.activeElement, opener);
});

test('only the owning parent can retire an input and a disabled controls choice stays copyable', async t => {
  const { el, edit, editor, newClient, open } = await panel(t, { field: 'controls', value: 'arrows' });
  edit('none');
  assert.equal(newClient().retire(), false);
  assert.equal(el('Check').disabled, false);
  assert.equal(editor.retire(), true);
  assert.equal(el('Value').disabled, true);
  assert.equal(el('Check').disabled, true);
  applyLanguage('en');
  assert.equal(el('Note').hidden, false);
  assert.equal(el('Note').textContent, 'Draft · none');
  el('Cancel').click(); await flushDialogs();
  assert.equal(editor.retire(), false);
  assert.equal(open({ field: 'speed', value: 42 }), true);
  assert.equal(el('Check').disabled, false);
});

test('the projection note follows language changes and a single handoff restores the normal hint on the next visit', async t => {
  const note = '修改此实例时将保留投影草稿。请先保存或撤销场景修改，再返回审查。';
  const normal = '应用只更新原文草稿；仍需在编辑器保存。';
  const { el, editor, open, newClient, applies } = await panel(t);
  const projection = newClient();
  t.after(() => projection.close());
  let cancellations = 0;
  editor.close();
  assert.equal(open({ note, onCancel: () => cancellations++ }, projection), true);
  assert.equal(el('Note').textContent, note);
  el('Check').click(); await flushDialogs();
  for (const language of ['en', 'ja']) {
    applyLanguage(language);
    assert.notEqual(translate(note), note);
    assert.equal(el('Note').textContent, translate(note));
    assert.equal(el('Apply').disabled, false);
  }
  const apply = el('Apply'), cancel = el('Cancel');
  apply.click(); apply.dispatch('click');
  assert.equal(el('Dialog').open, false);
  assert.equal(open(), true);
  projection.close(); cancel.dispatch('click'); await flushDialogs();
  assert.equal(applies.length, 1); assert.equal(cancellations, 0);
  assert.equal(applies[0].context.closeForHandoff(), false);
  assert.equal(el('Dialog').open, true); assert.equal(el('Apply').disabled, true);
  assert.equal(el('Note').textContent, translate(normal));
  applyLanguage('zh-CN'); assert.equal(el('Note').textContent, normal);
});

test('an equal inherited speed can become local, with explicit review before one handoff', async t => {
  const { el, document, previews, applies } = await panel(t);
  assert.equal(document.activeElement, el('Value'));
  assert.equal(el('Actor').textContent, '<Actor>'); assert.ok(el('Instance').textContent.includes(instanceId));
  assert.equal(el('Reset').hidden, true);
  el('Apply').dispatch('click'); assert.equal(applies.length, 0);
  el('Value').dispatch('keydown', { key: 'Enter' }); await flushDialogs();
  assert.deepEqual({ ...previews[0].intent }, { action: 'set', value: '0' });
  assert.match(el('Before').textContent, /^0 · 继承自投影/);
  assert.match(el('After').textContent, /^0 · 此实例覆盖/);
  for (const [language, label] of [['en', 'Overridden'], ['ja', '上書き']]) {
    applyLanguage(language); assert.ok(el('After').textContent.includes(label));
    assert.equal(el('Value').value, '0'); assert.equal(el('Apply').disabled, false);
  }
  const button = el('Apply'); button.click(); button.dispatch('click'); await flushDialogs();
  assert.equal(applies.length, 1); assert.equal(applies[0].context.signal.aborted, false);
  assert.equal(applies[0].context.closeForHandoff(), false);
  assert.equal(el('Dialog').open, false);
});

test('restore inheritance is only offered for overrides and switching back preserves the input but retires the preview', async t => {
  const { el, edit, previews, applies, document, opener } = await panel(t, { origin: 'override', value: 100 });
  edit('25.5'); el('Inherit').checked = true; el('Inherit').dispatch('change');
  assert.equal(el('Value').disabled, true);
  el('Check').click(); await flushDialogs();
  assert.deepEqual({ ...previews[0].intent }, { action: 'inherit' });
  assert.match(el('After').textContent, /^0 · 继承自投影/);
  el('Inherit').checked = false; el('Inherit').dispatch('change');
  assert.equal(el('Value').value, '25.5'); assert.equal(el('Apply').disabled, true);
  el('Dialog').dispatch('cancel'); assert.equal(document.activeElement, opener); assert.equal(applies.length, 0);
});

test('invalid and composing values cannot dispatch, and a no-op or changed input cannot be applied', async t => {
  let calls = 0;
  const { el, edit, open, editor, applies } = await panel(t, { origin: 'scene', field: 'color', value: '#AABBCC',
    preview: async intent => { calls++; return { changed: false, after: { origin: 'scene', value: intent.value } }; } });
  edit('#123'); el('Check').dispatch('click');
  assert.equal(el('Value').getAttribute('aria-invalid'), 'true'); assert.match(el('Message').textContent, /#RRGGBBAA/);
  el('Value').dispatch('compositionstart'); edit('#aabbccff'); el('Value').dispatch('keydown', { key: 'Enter' });
  el('Check').dispatch('click'); assert.equal(calls, 0);
  el('Value').dispatch('compositionend'); el('Check').click(); await flushDialogs();
  assert.equal(calls, 1); assert.equal(el('Apply').disabled, true); assert.match(el('Message').textContent, /未变化/);
  editor.close();
  open({ field: 'controls', value: 'none', preview: async () => ({ changed: true, after: { origin: 'scene', value: 'arrows' } }) });
  assert.equal(el('Value').tagName, 'SELECT'); assert.equal(el('Reset').hidden, true);
  edit('arrows'); el('Check').click(); await flushDialogs(); assert.match(el('After').textContent, /方向键/);
  el('Value').value = 'none'; el('Apply').dispatch('click'); assert.equal(applies.length, 0);
});

test('later edits, cancel and reopening retire late previews and pending transfers', async t => {
  const pending = [];
  const pause = (_value, context) => new Promise(resolve => pending.push({ resolve, context }));
  const { el, edit, open } = await panel(t, { preview: pause, apply: pause });
  const result = { changed: true, after: { value: 50, origin: 'override' } };
  edit('50'); el('Check').click(); edit('123'); edit('50');
  assert.equal(pending[0].context.signal.aborted, true);
  el('Check').click(); pending[0].resolve(result); await flushDialogs();
  assert.equal(el('Apply').disabled, true);
  pending[1].resolve(result); await flushDialogs();
  el('Apply').click(); el('Apply').dispatch('click'); assert.equal(pending.length, 3);
  el('Cancel').click(); assert.equal(pending[2].context.signal.aborted, true);
  assert.equal(open({ value: 30 }), true);
  assert.equal(pending[2].context.closeForHandoff(), false);
  pending[2].resolve(false); await flushDialogs();
  assert.equal(el('Dialog').open, true); assert.equal(el('Value').value, '30');
  assert.equal(el('Apply').disabled, true);
});

test('a changed owner or revision rejects the edit and leaves its value available for review', async t => {
  let current = true;
  const { el, edit, open, editor, applies } = await panel(t, { isCurrent: () => current });
  edit('250'); el('Check').click(); await flushDialogs();
  current = false; el('Apply').click();
  assert.equal(applies.length, 0); assert.equal(el('Value').value, '250'); assert.match(el('Message').textContent, /刷新预览/);
  current = true;
  for (const errorCode of ['world_revision_conflict', 'world_read_conflict', 'scene_field_edit_conflict']) {
    editor.close(); open({ preview: async () => { throw Object.assign(new Error(), { payload: { errorCode } }); } });
    el('Check').click(); await flushDialogs();
    assert.match(el('Message').textContent, /刷新预览/); assert.equal(el('Check').disabled, true);
  }
});

test('an oversized scene points to the source editor and keeps the proposed value editable', async t => {
  const { el, edit } = await panel(t, { preview: async () => {
    throw Object.assign(new Error(), { code: 'scene_field_edit_content_limit' });
  } });
  edit('37.5');
  el('Check').click(); await flushDialogs();
  assert.match(el('Message').textContent, /128 KiB.*原文编辑器/);
  assert.equal(el('Value').value, '37.5');
  assert.equal(el('Apply').disabled, true);
  edit('9');
  assert.doesNotMatch(el('Message').textContent, /128 KiB/);
});

test('a failed or interrupted handoff requires a fresh preview and cannot reclaim focus from a new edit', async t => {
  let reject, transfer;
  const { el, edit, document } = await panel(t, { apply: (_receipt, context) => {
    transfer = context;
    return new Promise((_, fail) => { reject = fail; });
  } });
  el('Check').focus(); el('Check').click(); await flushDialogs();
  assert.equal(document.activeElement, el('Check'));
  el('Apply').click(); reject(new Error('unavailable')); await flushDialogs();
  assert.equal(el('Apply').disabled, true); assert.match(el('Message').textContent, /无法完成/);
  el('Check').click(); await flushDialogs();
  el('Apply').click(); el('Value').focus(); edit('300');
  assert.equal(transfer.isCurrent(), false); assert.equal(transfer.closeForHandoff(), false);
  reject(new Error('late failure')); await flushDialogs();
  assert.equal(document.activeElement, el('Value')); assert.equal(el('Value').value, '300');
  assert.doesNotMatch(el('Message').textContent, /无法完成/);
});
