import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorldProjection } from '../../engine/world-projection.mjs';
import { preparePropertySet, propertySetPreview } from '../../engine/world-commands.mjs';
import { queryWorldProjection } from '../../engine/world-query.mjs';
import { canSetObjectProperty, canRelateObject, MAX_CHANGESET_COMMANDS } from '../../engine/world-command-contract.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');
const original = '{\r\n  "场景名称": "旧街🌙", "说明": "", "显示路牌": true\r\n}\r\n';

// Keep both preview and publication on the real planner. Only storage and
// the surrounding window are substituted. Every request is counted.
async function openPlace(initial = original, applied = () => {}) {
  const workspace = { id: 'local-places', name: 'Places', version: 3 };
  const sourcePath = 'documents/places/market.json';
  const project = content => createWorldProjection({ workspace,
    definition: { documentTypes: [{ id: 'place', label: '地点', directory: 'places', parserProfile: 'structured' }] },
    documents: [{ sourcePath, record: { id: 'place-1' }, content, sourceRevision: 'sha256:' + digest(content) }],
  }, { digest });
  let saved = initial, view = await project(saved), lost = false;
  const calls = [], context = { workspace, editable: true };
  const h = await dialogHarness('app-world-browser', {
    queryWorldProjection, canSetObjectProperty, canRelateObject, MAX_CHANGESET_COMMANDS,
    fetchJsonApiRequest: async () => ({ payload: view }),
    async requestWorldCommand(request) {
      calls.push(structuredClone(request));
      const plan = await preparePropertySet(view, saved, request, { digest });
      const next = await project(plan.afterContent);
      const result = propertySetPreview(request, plan, next);
      if (request.mode === 'preview') return result;
      view = next;
      saved = plan.afterContent;
      if (lost) { lost = false; throw Error('Lost response'); }
      return { ...result, status: 'applied' };
    },
  });
  const controller = h.runtime.setupWorldBrowser({ getContext: () => context, applied: receipt => applied(context, receipt, controller) });
  controller.setAvailable(true, ['property.set', 'changeset.apply']);
  const get = h.element;
  const click = async id => { assert.ok(get(id), id); get(id).click(); await flushDialogs(); };
  const type = text => { get('worldPropertyValue').value = text; get('worldPropertyValue').dispatch('input'); };
  const edit = label => get('worldInspector').querySelector('[aria-label="修改属性：' + label + '"]').click();
  async function save(label, value) {
    edit(label); type(value); await click('worldPropertyPreview'); await click('worldPropertyApply');
  }
  await click('worldBrowserBtn');
  return { get, type, edit, click, calls, save, controller, context,
    read: () => saved, loseReply: () => { lost = true; },
    async external(text) { saved = text; view = await project(saved); } };
}

test('a local draft restore and redo never revive a review or send a request', async () => {
  const h = await openPlace();
  h.edit('场景名称'); h.type('旧街🌟');
  await h.click('worldPropertyPreview');
  const diff = h.get('worldPropertyDiff');
  assert.deepEqual(diff.querySelectorAll('mark').map(e => e.textContent), ['🌙', '🌟']);
  assert.match(diff.textContent, /market\.json/);
  await h.click('worldPropertyReset');
  assert.equal(h.get('worldPropertyValue').value, '旧街🌙');
  assert.equal(h.get('worldPropertyDiff').hidden, true);
  assert.equal(h.get('worldPropertyApply').disabled, true);
  assert.equal(h.get('worldBrowserDialog').dataset.dirty, 'false');
  await h.click('worldPropertyReset');
  assert.equal(h.get('worldPropertyValue').value, '旧街🌟');
  assert.equal(h.get('worldPropertyApply').disabled, true);
  assert.equal(h.get('worldPropertyStage').disabled, true);
  assert.equal(h.calls.length, 1);
  assert.equal(h.read(), original);
});

test('a boolean has two choices and a saved change needs a separate reverse review and confirmation', async () => {
  const h = await openPlace();
  h.edit('显示路牌');
  const picker = h.get('worldPropertyValue');
  assert.equal(picker.tagName, 'SELECT');
  assert.deepEqual(picker.children.map(c => c.value), ['true', 'false']);
  h.type('false'); await h.click('worldPropertyPreview');
  assert.equal(h.read(), original);
  await h.click('worldPropertyApply');
  assert.equal(h.read(), original.replace('true', 'false'));
  const undo = h.get('worldPropertyUndo');
  assert.match(undo.textContent, /显示路牌/);
  await h.click('worldPropertyUndo');
  assert.equal(h.get('worldPropertyStage'), null);
  assert.equal(h.get('worldPropertyReset'), null);
  assert.match(h.get('worldPropertyDiff').textContent, /false.*true/);
  assert.match(h.get('worldPropertyApply').textContent, /确认撤销/);
  await h.click('worldPropertyCancel');
  assert.equal(h.read(), original.replace('true', 'false'));
  await h.click('worldPropertyUndo');
  await h.click('worldPropertyApply');
  assert.equal(h.read(), original);
  assert.match(h.get('worldCommandStatus').textContent, /已撤销/);
  assert.equal(h.get('worldPropertyUndo'), null);
  undo.click(); await flushDialogs();
  assert.deepEqual(h.calls.map(c => c.mode), ['preview', 'apply', 'preview', 'preview', 'apply']);
  assert.notEqual(h.calls[2].sourceRevision, h.calls[0].sourceRevision);
  assert.equal(h.calls[4].sourceRevision, h.calls[2].sourceRevision);
});

test('the inverse cannot overwrite a later edit or a new workspace with the same name', async () => {
  const h = await openPlace();
  await h.save('场景名称', '风铃路');
  const old = h.get('worldPropertyUndo');
  assert.ok(old);
  h.context.workspace = { ...h.context.workspace };
  old.click(); await flushDialogs();
  assert.equal(h.calls.length, 2);
  const k = await openPlace();
  await k.save('场景名称', '风铃路');
  const elsewhere = original.replace('旧街🌙', '星光路');
  await k.external(elsewhere);
  await k.click('worldPropertyUndo');
  assert.equal(k.get('worldPropertyApply').disabled, true);
  assert.match(k.get('worldPropertyMessage').textContent, /版本已变化/);
  assert.equal(k.read(), elsewhere);
  assert.deepEqual(k.calls.map(c => c.mode), ['preview', 'apply', 'preview']);
});

test('an inverse that would reformat an escaped string is never presented as an exact undo', async () => {
  const h = await openPlace(original.replace('旧街🌙', '\\u65e7街🌙'));
  await h.save('场景名称', '风铃路');
  await h.click('worldPropertyUndo');
  assert.match(h.get('worldPropertyMessage').textContent, /原文格式/);
  assert.equal(h.get('worldPropertyApply').disabled, true);
  assert.equal(h.read(), original.replace('旧街🌙', '风铃路'));
  assert.deepEqual(h.calls.map(c => c.mode), ['preview', 'apply', 'preview']);
});

test('a lost undo acknowledgement allows one readback without another reverse write', async () => {
  const h = await openPlace();
  await h.save('说明', '桥边有一张长椅。');
  await h.click('worldPropertyUndo');
  h.loseReply(); await h.click('worldPropertyApply');
  assert.equal(h.read(), original);
  assert.equal(h.get('worldPropertyApply').disabled, true);
  assert.equal(h.get('worldPropertyUndo'), null);
  assert.equal(h.get('worldPropertyReset'), null);
  await h.click('worldPropertyRecheck');
  assert.equal(h.get('worldPropertyValue'), null);
  assert.equal(h.get('worldPropertyUndo'), null);
  assert.deepEqual(h.calls.map(c => c.mode), ['preview', 'apply', 'preview', 'apply']);
  assert.equal(h.read(), original);
});

test('only the accepted index refresh carries undo to a new catalog instance', async () => {
  for (const reason of ['accepted', 'unrelated', 'wrong prior', 'wrong result', 'changed project', 'refresh failed']) {
    const h = await openPlace(original, context => {
      if (reason === 'refresh failed') throw Error('Could not refresh');
      const prior = context.workspace;
      context.workspace = { ...prior };
      if (reason === 'unrelated') return;
      if (reason === 'changed project') context.workspace.id = 'elsewhere';
      return { prior: reason === 'wrong prior' ? { ...prior } : prior,
        refreshed: reason === 'wrong result' ? { ...prior } : context.workspace };
    });
    await h.save('场景名称', '暮色集市');
    assert.equal(Boolean(h.get('worldPropertyUndo')), reason === 'accepted', reason);
    if (reason === 'accepted') {
      await h.click('worldPropertyUndo');
      assert.equal(h.get('worldPropertyApply').disabled, false);
      assert.equal(h.get('worldBrowserDialog').dataset.dirty, 'false', 'a read-only reverse preview is not a draft');
      await h.click('worldPropertyApply');
      assert.equal(h.read(), original);
    } else assert.equal(h.calls.length, 2);
  }
});

test('changing workspace or losing permission permanently retires the pending undo offer', async () => {
  for (const moved of [true, false]) {
    const h = await openPlace();
    await h.save('显示路牌', 'false');
    const button = h.get('worldPropertyUndo');
    const initial = h.context.workspace;
    if (moved) h.context.workspace = { ...initial };
    h.controller.setAvailable(true, moved ? ['property.set'] : []);
    assert.ok(h.get('worldPropertyUndo') !== button || button.disabled || button.hidden);
    h.context.workspace = initial;
    h.controller.setAvailable(true, ['property.set']);
    button.click(); await flushDialogs();
    assert.equal(h.calls.length, 2);
    assert.equal(h.read(), original.replace('true', 'false'));
  }
});

test('a reverse preview cannot be confirmed after a workspace replacement or capability loss', async () => {
  for (const moved of [true, false]) {
    const h = await openPlace();
    await h.save('说明', '风吹过空地。');
    await h.click('worldPropertyUndo');
    const confirm = h.get('worldPropertyApply');
    const initial = h.context.workspace;
    if (moved) h.context.workspace = { ...initial };
    h.controller.setAvailable(true, moved ? ['property.set'] : []);
    assert.equal(confirm.disabled, true);
    assert.match(h.get('worldPropertyMessage').textContent, /刷新/);
    h.context.workspace = initial;
    h.controller.setAvailable(true, ['property.set']);
    confirm.click(); await flushDialogs();
    assert.deepEqual(h.calls.map(c => c.mode), ['preview', 'apply', 'preview']);
    await h.click('worldPropertyCancel');
    assert.equal(h.get('worldPropertyUndo'), null);
    assert.equal(h.read(), original.replace('""', '"风吹过空地。"'));
  }
});

test('a later author wins between reverse preview and confirmation, with no automatic replay', async () => {
  const h = await openPlace();
  await h.save('场景名称', '暮色集市');
  await h.click('worldPropertyUndo');
  const latest = h.read().replace('""', '"保留后来补充的说明。"');
  await h.external(latest);
  await h.click('worldPropertyApply');
  assert.equal(h.get('worldPropertyApply').disabled, true);
  assert.match(h.get('worldPropertyMessage').textContent, /版本已变化/);
  await h.click('worldPropertyRecheck');
  assert.equal(h.get('worldPropertyApply').disabled, true);
  assert.deepEqual(h.calls.map(c => c.mode), ['preview', 'apply', 'preview', 'apply']);
  assert.equal(h.read(), latest);
});

test('readback after a lost original receipt never offers to undo a write of uncertain authorship', async () => {
  const h = await openPlace();
  h.loseReply();
  await h.save('场景名称', '星光路');
  assert.equal(h.get('worldPropertyReset'), null);
  await h.click('worldPropertyRecheck');
  assert.equal(h.read(), original.replace('旧街🌙', '星光路'));
  assert.equal(h.get('worldPropertyUndo'), null);
  assert.equal(h.calls.length, 2);
});

test('a matching recheck preserves later typing across the catalog refresh from this exact readback', async () => {
  const h = await openPlace(original, (context, _receipt, controller) => {
    const prior = context.workspace;
    context.workspace = { ...prior };
    controller.refreshEntry();
    return { prior, refreshed: context.workspace };
  });
  h.loseReply();
  await h.save('场景名称', '星光路');
  h.type('星光桥');
  await h.click('worldPropertyRecheck');
  assert.equal(h.read(), original.replace('旧街🌙', '星光路'));
  assert.equal(h.get('worldPropertyValue').value, '星光桥');
  assert.equal(h.get('worldPropertyPreview').disabled, false);
  assert.equal(h.get('worldPropertyApply').disabled, true);
  assert.equal(h.get('worldPropertyUndo'), null);
  await h.click('worldPropertyPreview');
  assert.equal(h.calls.length, 3);
  assert.equal(h.calls[2].sourceRevision, 'sha256:' + digest(h.read()));
  await h.click('worldPropertyApply');
  assert.equal(h.read(), original.replace('旧街🌙', '星光桥'));
  await h.click('worldPropertyUndo');
  await h.click('worldPropertyApply');
  assert.equal(h.read(), original.replace('旧街🌙', '星光路'));
});

test('an ordinary field also keeps the text and retires its preview when its workspace changes', async () => {
  const h = await openPlace();
  h.edit('说明'); h.type('最新草稿');
  await h.click('worldPropertyPreview');
  const confirm = h.get('worldPropertyApply');
  h.context.workspace = { ...h.context.workspace };
  h.controller.refreshEntry();
  confirm.click(); await flushDialogs();
  assert.equal(h.get('worldPropertyValue').value, '最新草稿');
  assert.equal(h.get('worldPropertyStage').disabled, true);
  assert.match(h.get('worldPropertyMessage').textContent, /复制草稿/);
  assert.equal(h.read(), original);
  assert.equal(h.calls.length, 1);
});

test('an oversized follow-up stays intact and cannot submit a truncated prefix', async () => {
  const h = await openPlace();
  h.edit('说明');
  const original = 'a'.repeat(262143) + '🏮末尾';
  h.type(original);
  assert.equal(h.get('worldPropertyValue').value, original);
  assert.equal(h.get('worldPropertyValue').getAttribute('aria-invalid'), 'true');
  assert.match(h.get('worldPropertyMessage').textContent, /262144/);
  assert.equal(h.get('worldPropertyPreview').disabled, true);
  await h.click('worldPropertyPreview');
  await h.click('worldPropertyReset');
  assert.equal(h.get('worldPropertyValue').value, '');
  await h.click('worldPropertyReset');
  assert.equal(h.get('worldPropertyValue').value, original);
  assert.equal(h.calls.length, 0);
  h.type('a'.repeat(262142) + '🏮');
  assert.equal(h.get('worldPropertyValue').getAttribute('aria-invalid'), 'false');
  assert.equal(h.get('worldPropertyPreview').disabled, false);
  assert.doesNotMatch(h.get('worldPropertyMessage').textContent, /262144/);
});
