import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { setupProjectMenuStateValues } from '../../web/modules/app-project-menu-state-values.js';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const wait = async () => { await flushDialogs(); await flushDialogs(); };
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
async function fixture(t, use) {
  const h = await dialogHarness('app-scene-behavior-references'), container = h.document.createElement('section'); h.document.body.append(container);
  let language = 'zh'; const calls = [], context = { enabled: true, items: [{ id: 'again', label: 'Retry <b>', command: 'retry', values: { health: 3, door_open: false, name: '雪😀' } }, { id: 'restart', label: 'Restart', command: 'restart' }, { id: 'exit', label: 'Exit', command: 'finish' }] };
  const controller = setupProjectMenuStateValues({ container, prefix: 'testValues', getContext: () => context, translate: key => ({ en, ja }[language]?.[key] || key),
    onUse: async (input, guard) => { if (use) await use(input, guard); if (guard.isCurrent()) calls.push(input); } });
  t.after(() => controller.dispose());
  const el = suffix => container.querySelector('#testValues' + suffix), set = (suffix, value, event = suffix.endsWith('Key') || suffix.endsWith('Value') ? 'input' : 'change') => { el(suffix).value = value; el(suffix).dispatch(event); };
  return { ...h, context, container, controller, calls, el, set, async click(suffix) { el(suffix).click(); await wait(); }, language(value) { language = value; controller.refresh(); } };
}

test('menu values require explicit selection and load, and never infer defaults or include other commands', async t => {
  const h = await fixture(t); assert.equal(h.el('Select').value, ''); assert.equal(h.el('Load').disabled, true); assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Row0Key'), null);
  assert.deepEqual(h.el('Select').children.slice(1).map(row => row.value), ['again', 'restart']); assert.equal(h.container.querySelector('b'), null);
  h.set('Select', 'restart'); assert.equal(h.el('Apply').disabled, true); await h.click('Load'); assert.equal(h.el('Row0Key'), null); assert.equal(h.calls.length, 0);
  await h.click('Apply'); assert.deepEqual(h.calls, [{ itemId: 'restart', valuesJson: '{}' }]);
});

test('existing boolean false, finite number and Unicode string load without writing and apply with explicit types', async t => {
  const h = await fixture(t); h.set('Select', 'again'); await h.click('Load'); assert.equal(h.calls.length, 0);
  assert.equal(h.el('Row0Type').value, 'number'); assert.equal(h.el('Row0Value').value, '3'); assert.equal(h.el('Row1Type').value, 'boolean'); assert.equal(h.el('Row1Value').value, 'false'); assert.equal(h.el('Row2Value').value, '雪😀');
  h.set('Row0Value', '1e2'); h.set('Row2Value', '音楽 <b>😀'); await h.click('Apply'); assert.deepEqual(JSON.parse(h.calls[0].valuesJson), { health: 100, door_open: false, name: '音楽 <b>😀' });
});

test('new rows require key, explicit type and explicit boolean; unfinished input survives language refresh and button selection', async t => {
  const h = await fixture(t); h.set('Select', 'restart'); await h.click('Load'); await h.click('Add'); assert.equal(h.el('Row0Key').value, ''); assert.equal(h.el('Row0Type').value, ''); assert.equal(h.el('Apply').disabled, true);
  h.set('Row0Key', 'score'); h.set('Row0Type', 'number'); h.set('Row0Value', '1e-'); const focused = h.el('Row0Value'); focused.focus();
  for (const language of ['en', 'ja', 'zh']) { h.language(language); assert.equal(h.el('Row0Value'), focused); assert.equal(focused.value, '1e-'); assert.equal(h.document.activeElement, focused); assert.equal(h.el('Apply').disabled, true); }
  h.set('Select', 'again'); assert.equal(h.el('Row0Value').value, '1e-'); assert.equal(h.el('Apply').disabled, true); h.set('Select', 'restart'); h.set('Row0Value', '0');
  await h.click('Add'); h.set('Row1Key', 'door_open'); h.set('Row1Type', 'boolean'); assert.equal(h.el('Row1Value').value, ''); assert.equal(h.el('Apply').disabled, true); h.set('Row1Value', 'false', 'change'); await h.click('Apply'); assert.deepEqual(JSON.parse(h.calls[0].valuesJson), { score: 0, door_open: false });
});

test('invalid and duplicate keys, nonfinite and oversized values never dispatch or discard the draft', async t => {
  const h = await fixture(t); h.set('Select', 'again'); await h.click('Load');
  for (const value of ['', 'NaN', 'Infinity', '1e999', '1000000001', '0x10', ' 2 ']) { h.set('Row0Value', value); await h.click('Apply'); assert.equal(h.el('Row0Value').value, value); assert.equal(h.calls.length, 0); }
  h.set('Row0Value', '3'); h.set('Row1Key', 'health'); assert.equal(h.el('Apply').disabled, true); h.set('Row1Key', '__proto__'); assert.equal(h.el('Apply').disabled, true); h.set('Row1Key', 'door_open');
  h.set('Row2Value', 'x'.repeat(4097)); assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Row2Value').value.length, 4097); h.set('Row2Value', '\ud800'); assert.equal(h.el('Apply').disabled, true); assert.equal(h.calls.length, 0);
});

test('row removal and clear modify only local drafts until explicit apply; detached remove controls cannot remove another row', async t => {
  const h = await fixture(t); h.set('Select', 'again'); await h.click('Load'); const old = h.el('Row0Remove'); await h.click('Row0Remove'); old.dispatch('click'); assert.ok(h.el('Row1Value')); assert.ok(h.el('Row2Value')); assert.equal(h.calls.length, 0);
  await h.click('Apply'); assert.deepEqual(JSON.parse(h.calls[0].valuesJson), { door_open: false, name: '雪😀' }); await h.click('Clear'); assert.equal(h.el('Row1Value'), null); assert.equal(h.calls.length, 1); await h.click('Apply'); assert.equal(h.calls[1].valuesJson, '{}');
});

test('late apply guards reject edits, observed ABA, source replacement, detached and equivalent replacement nodes', async t => {
  for (const mutate of [h => h.set('Row0Value', '4'), h => { h.set('Row0Value', '4'); h.set('Row0Value', '3'); }, h => { h.context.items[0].values.health = 4; }, h => h.el('Row0Value').remove(), h => { const old = h.el('Row0Value'), next = h.document.createElement('input'); next.id = old.id; next.value = old.value; old.parentElement.append(next); old.remove(); }]) {
    const pending = deferred(), h = await fixture(t, async () => pending.promise); h.set('Select', 'again'); await h.click('Load'); h.el('Apply').click(); await wait(); mutate(h); h.controller.refresh(); pending.resolve(); await wait(); assert.equal(h.calls.length, 0);
  }
});

test('disabled ownership, dispose and the row limit cannot create state changes', async t => {
  const h = await fixture(t); h.set('Select', 'restart'); await h.click('Load'); for (let i = 0; i < 16; i++) await h.click('Add'); assert.equal(h.el('Add').disabled, true); h.el('Add').dispatch('click'); assert.equal(h.el('Row16Key'), null);
  const old = h.el('Apply'); h.context.enabled = false; h.controller.refresh(); old.dispatch('click'); assert.equal(h.calls.length, 0); h.controller.dispose(); old.dispatch('click'); assert.equal(h.calls.length, 0);
});

function recoveryFixture(h) {
  h.context.sceneId = 'hall';
  h.context.items[0].targetSceneId = 'level';
  h.context.members = [
    { objectId: 'hall', name: 'Hall', recovery: [{ instanceId: 'guard', name: 'Guard', healthKey: 'hp', maxHealth: 5, courseBindingId: null }] },
    { objectId: 'level', name: 'Bridge', recovery: [
      { instanceId: 'one', name: 'Runner', healthKey: 'health', maxHealth: 8, courseBindingId: 'race' },
      { instanceId: 'two', name: 'Runner', healthKey: null, maxHealth: null, courseBindingId: 'other' },
    ] },
  ];
  h.context.itemsJson = JSON.stringify(h.context.items);
}

test('choosing a destination character stages recovery with other typed edits intact and applies once', async t => {
  const h = await fixture(t); recoveryFixture(h);
  h.set('Select', 'again'); await h.click('Load');
  assert.equal(h.el('RecoveryUse').disabled, true);
  const options = h.el('RecoveryActor').children;
  assert.notEqual(options[1].textContent, options[2].textContent);
  h.set('RecoveryActor', 'one'); assert.equal(h.el('RecoveryMode').value, 'both');
  h.set('Row0Value', '1e-'); assert.equal(h.el('RecoveryUse').disabled, true);
  await h.click('RecoveryUse'); assert.equal(h.el('Row0Value').value, '1e-');
  h.set('Row0Value', '1'); h.set('Row2Value', 'sky');
  h.language('ja'); assert.equal(h.el('RecoveryActor').value, 'one');
  await h.click('RecoveryUse');
  assert.equal(h.calls.length, 0); assert.equal(h.controller.dirty(), true);
  assert.equal(h.el('Load').disabled, true); assert.equal(h.el('Discard').hidden, false);
  await h.click('Apply');
  assert.equal(h.calls.length, 1);
  assert.deepEqual(JSON.parse(h.calls[0].valuesJson), { health: 8, door_open: false, name: 'sky', 'course.race.revive': true });
});

test('single capabilities, mode choice, stale sources and explicit discard never lose a draft silently', async t => {
  const h = await fixture(t); recoveryFixture(h);
  h.set('Select', 'again'); await h.click('Load');
  h.set('RecoveryActor', 'two'); assert.equal(h.el('RecoveryMode').value, 'checkpoint'); assert.equal(h.el('RecoveryMode').disabled, true);
  h.set('RecoveryActor', 'one'); h.set('RecoveryMode', 'checkpoint'); await h.click('RecoveryUse');
  assert.equal(h.el('Row3Value').value, '3'); assert.equal(h.el('Row6Key').value, 'course.race.revive');
  h.context.members[1].recovery[0].maxHealth = 4;
  h.controller.refresh(); assert.equal(h.el('Apply').disabled, true);
  h.context.enabled = false; h.context.members = []; h.controller.refresh();
  await h.click('Discard'); assert.equal(h.controller.dirty(), false); assert.equal(h.calls.length, 0);
  h.context.enabled = true; recoveryFixture(h); h.controller.refresh();
  h.set('Select', 'restart'); await h.click('Load');
  assert.deepEqual(h.el('RecoveryActor').children.map(row => row.value), ['', 'guard']);
  h.set('RecoveryActor', 'guard'); assert.equal(h.el('RecoveryMode').value, 'health');
  await h.click('RecoveryUse'); await h.click('Apply');
  assert.deepEqual(JSON.parse(h.calls[0].valuesJson), { hp: 5 });
});

test('every typed-state fixed message has English and Japanese text', async () => {
  const source = (await Promise.all(['state-values', 'recovery'].map(name =>
    fs.readFile(new URL('../../web/modules/app-project-menu-' + name + '.js', import.meta.url), 'utf8')))).join('\n');
  const keys = [...source.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)].map(match => match[1]); for (const key of keys) { assert.ok(en[key], 'en: ' + key); assert.ok(ja[key], 'ja: ' + key); }
});
