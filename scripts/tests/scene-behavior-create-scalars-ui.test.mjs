import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { setupSceneBehaviorCreateScalars } from '../../web/modules/app-scene-behavior-create-scalars.js';

const settle = async () => { await flushDialogs(); await flushDialogs(); };
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
async function fixture(t, options = {}) {
  const h = await dialogHarness('app-scene-behavior-create');
  if (options.normalizeTextareas) {
    const create = h.document.createElement;
    h.document.createElement = tag => {
      const element = create(tag);
      if (tag.toLowerCase() === 'textarea') { let value = ''; Object.defineProperty(element, 'value', { configurable: true,
        get: () => value, set: next => { value = String(next).replace(/\r\n?/g, '\n'); } }); }
      return element;
    };
  }
  const container = h.document.createElement('section'); h.document.body.append(container);
  const context = { current: true, pending: false, session: {}, catalog: {}, source: { objectId: 'custom-script', sourceRevision: 'source-1', sourcePath: 'documents/scripts/zone.txt' }, bindingId: 'binding-1',
    backendId: 'org.viento.godot4', language: 'gdscript', epoch: 1, readEpoch: 1, content: '{}', ...options.context };
  let language = 'zh', approved = true, controller;
  const uses = [], notifications = [];
  controller = setupSceneBehaviorCreateScalars({ container, getContext: () => context,
    translate: (key, ...args) => (language + ':' + key).replace(/\{(\d+)\}/g, (_, n) => String(args[n])),
    onDirtyChange(value) { notifications.push(value); if (options.reentrant) controller?.refresh(); },
    onUse: async (proposal, guard) => {
      uses.push({ proposal, guard });
      if (options.onUse) return options.onUse(proposal, guard, context, () => controller.refresh());
      assert.equal(guard.isCurrent(), true); context.content = proposal.content; approved = false; controller.refresh();
    } });
  t.after(() => controller.dispose());
  const el = suffix => container.querySelector('#sceneBehaviorCreateScalars' + suffix);
  const set = (suffix, value, event = 'input') => { const element = el(suffix); element.value = value; element.dispatch(event); };
  const click = async suffix => { el(suffix).click(); await settle(); };
  return { ...h, context, container, controller, uses, notifications, el, set, click, approved: () => approved,
    language(next) { language = next; controller.refresh(); }, async newParameter(name, type, value) { await click('New'); set('Name', name); set('Type', type, 'change'); set('Value', value, type === 'boolean' ? 'change' : 'input'); },
    async load(name) { set('Select', name, 'change'); await click('Load'); } };
}

test('custom scripts need no parameter contract and mounting or selection does not mutate raw or approval', async t => {
  const h = await fixture(t, { context: { content: '{"kind":"collect","score_goal":3}' } });
  assert.equal(h.container.hidden, false); assert.equal(h.el('Select').value, ''); assert.equal(h.el('Form').hidden, true);
  h.set('Select', 'kind', 'change'); assert.equal(h.el('Form').hidden, true); assert.equal(h.context.content, '{"kind":"collect","score_goal":3}');
  assert.equal(h.uses.length, 0); assert.equal(h.approved(), true); assert.equal(h.controller.isDirty(), false); assert.deepEqual(h.notifications, []);
  await h.click('Load'); assert.equal(h.el('Name').value, 'kind'); assert.equal(h.el('Name').readOnly, true); assert.equal(h.el('Value').value, 'collect'); assert.equal(h.uses.length, 0);
});

test('explicit String, number lexeme and Boolean additions fill only local raw and preserve unrelated source bytes', async t => {
  const h = await fixture(t, { context: { content: '\ufeff{\r\n "keep":"\\u0061", "zero":-0, "exponent":1e+2\r\n}\r\n' } });
  for (const [name, type, value] of [['player_instance_id', 'string', '角色 · Player 😀\nline'], ['score_goal', 'number', '3.0e+0'], ['enabled', 'boolean', 'false']]) {
    const before = h.context.content; await h.newParameter(name, type, value);
    assert.equal(h.context.content, before); assert.equal(h.controller.isDirty(), true); assert.equal(h.el('Use').disabled, false);
    await h.click('Use'); assert.equal(h.controller.isDirty(), false); assert.equal(JSON.parse(h.context.content.replace(/^\ufeff/, ''))[name], type === 'boolean' ? false : type === 'number' ? 3 : value);
    assert.match(h.context.content, /"keep":"\\u0061", "zero":-0, "exponent":1e\+2/); assert.ok(h.context.content.startsWith('\ufeff{\r\n')); assert.ok(h.context.content.endsWith('\r\n}\r\n'));
  }
  assert.match(h.context.content, /"score_goal": 3\.0e\+0/); assert.equal(h.uses.length, 3); assert.equal(h.approved(), false);
  assert.deepEqual(h.notifications, [true, false, true, false, true, false]);
});

test('new name collisions never upsert; an existing parameter requires explicit selection and load', async t => {
  const h = await fixture(t, { context: { content: '{"kind":"collect"}' } }); await h.newParameter('kind', 'string', 'hazard');
  assert.match(h.el('Validation').textContent, /同名参数已存在/); assert.equal(h.el('Use').disabled, true); h.el('Use').dispatch('click'); await settle();
  assert.equal(h.context.content, '{"kind":"collect"}'); assert.equal(h.uses.length, 0); assert.equal(h.el('Value').value, 'hazard');
  await h.load('kind'); h.set('Value', 'hazard'); await h.click('Use'); assert.equal(h.context.content, '{"kind":"hazard"}');
});

test('incomplete and unsafe numeric forms are retained without rounding or truncating', async t => {
  const h = await fixture(t); await h.newParameter('amount', 'number', '1e-');
  for (const value of ['1e-', '01', ' 3', '3\n', 'Infinity', '1e999', '9007199254740993', 'true']) {
    h.set('Value', value); h.controller.refresh(); assert.equal(h.el('Value').value, value); assert.equal(h.el('Use').disabled, true);
    h.el('Use').dispatch('click'); await settle(); assert.equal(h.context.content, '{}');
  }
  h.set('Value', '-0'); await h.click('Use'); assert.match(h.context.content, /"amount": -0/); assert.equal(h.uses.length, 1);
});

test('same-value edits retain raw numeric spelling and approval without calling the host', async t => {
  const h = await fixture(t, { context: { content: '{"amount":1e2,"negative_zero":-0}' } }); await h.load('amount');
  assert.equal(h.el('Value').value, '1e2'); h.set('Value', '100'); assert.equal(h.controller.isDirty(), true); await h.click('Use');
  assert.equal(h.context.content, '{"amount":1e2,"negative_zero":-0}'); assert.equal(h.controller.isDirty(), false); assert.equal(h.approved(), true); assert.equal(h.uses.length, 0);
});

test('removal and local discard are explicit and distinct', async t => {
  const h = await fixture(t, { context: { content: '{"keep":"value","remove":false}' } }); await h.load('remove'); h.set('Value', 'true', 'change');
  await h.click('Discard'); assert.equal(h.context.content, '{"keep":"value","remove":false}'); assert.equal(h.uses.length, 0); assert.equal(h.controller.isDirty(), false);
  await h.load('remove'); await h.click('Remove'); assert.deepEqual(JSON.parse(h.context.content), { keep: 'value' }); assert.equal(h.uses[0].proposal.operation, 'remove');
});

test('Boolean selection is explicit, type changes preserve input, and replaced value controls are inert', async t => {
  const h = await fixture(t); await h.newParameter('flag', 'string', 'not a Boolean'); const old = h.el('Value');
  h.set('Type', 'boolean', 'change'); assert.equal(h.el('Value').value, 'not a Boolean'); assert.equal(h.el('Use').disabled, true);
  old.value = 'false'; old.dispatch('input'); assert.equal(h.el('Value').value, 'not a Boolean'); assert.equal(h.el('Use').disabled, true);
  h.set('Value', 'false', 'change'); await h.click('Use'); assert.deepEqual(JSON.parse(h.context.content), { flag: false });
});

test('IME completion is required before apply and retranslation preserves the active input node and caret', async t => {
  const h = await fixture(t); await h.newParameter('caption', 'string', ''); const value = h.el('Value');
  value.dispatch('compositionstart'); value.value = '中庭'; value.dispatch('input', { isComposing: true }); value.selectionStart = value.selectionEnd = 2;
  assert.equal(h.el('Use').disabled, true); h.el('Use').dispatch('click'); await settle(); assert.equal(h.uses.length, 0);
  for (const lang of ['en', 'ja', 'zh']) { h.language(lang); assert.equal(h.el('Value'), value); assert.equal(value.value, '中庭'); assert.equal(value.selectionStart, 2); }
  value.dispatch('compositionend'); assert.equal(h.el('Use').disabled, false); await h.click('Use'); assert.deepEqual(JSON.parse(h.context.content), { caption: '中庭' });
});

test('uncommitted drafts survive pending and hidden pauses without gaining write authority', async t => {
  const h = await fixture(t); await h.newParameter('score', 'number', '1e-'); const before = h.el('Value');
  for (const key of ['pending', 'current']) {
    h.context[key] = key === 'pending'; h.controller.refresh(); assert.equal(h.el('Value'), before); assert.equal(h.el('Value').value, '1e-');
    for (const suffix of ['Use', 'Remove', 'New', 'Load']) h.el(suffix).dispatch('click'); await settle(); assert.equal(h.uses.length, 0); assert.equal(h.controller.isDirty(), true);
    h.context[key] = key !== 'pending'; h.controller.refresh();
  }
  h.set('Value', '3'); await h.click('Use'); assert.deepEqual(JSON.parse(h.context.content), { score: 3 });
});

test('binding and script drafts are isolated and dirty is aggregated with no refresh notification loop', async t => {
  const h = await fixture(t, { reentrant: true }); const original = h.context.source; await h.newParameter('first', 'number', '1e-'); const oldUse = h.el('Use');
  h.context.bindingId = 'binding-2'; h.controller.refresh(); await h.newParameter('second', 'string', 'draft');
  h.context.source = { ...original, objectId: 'other-script' }; h.controller.refresh(); assert.equal(h.el('Form').hidden, true); assert.equal(h.controller.isDirty(), true); assert.match(h.el('Status').textContent, /2/);
  oldUse.dispatch('click'); await settle(); assert.equal(h.uses.length, 0);
  h.context.source = original; h.controller.refresh(); assert.equal(h.el('Name').value, 'second'); assert.equal(h.el('Value').value, 'draft'); await h.click('Discard'); assert.equal(h.controller.isDirty(), true);
  h.context.bindingId = 'binding-1'; h.controller.refresh(); assert.equal(h.el('Name').value, 'first'); assert.equal(h.el('Value').value, '1e-'); await h.click('Discard');
  assert.equal(h.controller.isDirty(), false); assert.deepEqual(h.notifications, [true, false]);
});

test('invalid or externally changed raw preserves typed input and refuses stale overwrite even after raw ABA', async t => {
  const h = await fixture(t); await h.newParameter('score', 'number', '3');
  h.context.content = '{"broken":'; h.controller.refresh(); assert.equal(h.el('Value').value, '3'); assert.equal(h.el('Use').disabled, true); assert.equal(h.controller.isDirty(), true);
  h.context.content = '{}'; h.controller.refresh(); assert.equal(h.el('Use').disabled, true); assert.match(h.el('Validation').textContent, /已变化/);
  h.el('Use').dispatch('click'); await settle(); assert.equal(h.uses.length, 0); await h.click('New'); h.set('Name', 'score'); h.set('Type', 'number', 'change'); h.set('Value', '3');
  await h.click('Use'); assert.deepEqual(JSON.parse(h.context.content), { score: 3 });
});

test('32-item limit permits editing/removing existing parameters but not a new parameter', async t => {
  const initial = Object.fromEntries(Array.from({ length: 32 }, (_, i) => ['key' + i, i])); const h = await fixture(t, { context: { content: JSON.stringify(initial) } });
  assert.equal(h.el('New').disabled, true); h.el('New').dispatch('click'); assert.equal(h.el('Form').hidden, true);
  await h.load('key0'); h.set('Value', '64'); await h.click('Use'); assert.equal(JSON.parse(h.context.content).key0, 64);
  await h.click('Remove'); assert.equal(Object.keys(JSON.parse(h.context.content)).length, 31); assert.equal(h.el('New').disabled, false);
});

test('readonly, detached/replaced controls and synthetic DOM changes cannot call the host', async t => {
  const h = await fixture(t); await h.newParameter('score', 'number', '3');
  h.context.editable = false; h.controller.refresh(); h.el('Use').dispatch('click'); await settle(); assert.equal(h.uses.length, 0);
  h.context.editable = true; h.controller.refresh(); h.el('Value').value = '4'; h.el('Use').dispatch('click'); await settle(); assert.equal(h.uses.length, 0);
  h.set('Value', '3'); const use = h.el('Use'); h.container.remove(); use.dispatch('click'); await settle(); assert.equal(h.uses.length, 0);
});

test('late callbacks are revoked permanently after source or owner changes, reset, and dispose', async t => {
  for (const action of ['binding', 'source-revision', 'pending', 'reset', 'dispose']) {
    const wait = deferred(); let accepted = false;
    const h = await fixture(t, { onUse: async (proposal, guard, context) => { await wait.promise; if (guard.isCurrent()) { accepted = true; context.content = proposal.content; } } });
    await h.newParameter('score', 'number', '3'); h.el('Use').click(); await settle(); assert.equal(h.uses.length, 1); const guard = h.uses[0].guard;
    if (action === 'binding') h.context.bindingId = 'other'; else if (action === 'source-revision') h.context.source.sourceRevision = 'changed'; else if (action === 'pending') h.context.pending = true;
    else h.controller[action]();
    h.controller.refresh(); assert.equal(guard.isCurrent(), false);
    if (action === 'binding') h.context.bindingId = 'binding-1'; else if (action === 'source-revision') h.context.source.sourceRevision = 'source-1'; else if (action === 'pending') h.context.pending = false;
    h.controller.refresh(); wait.resolve(); await settle(); assert.equal(accepted, false); assert.equal(h.context.content, '{}'); assert.equal(guard.isCurrent(), false);
  }
});

test('callback failure leaves local input dirty and reset explicitly discards it once', async t => {
  const h = await fixture(t, { onUse: async () => { throw Error('not applied'); } }); await h.newParameter('caption', 'string', '保留'); await h.click('Use');
  assert.equal(h.context.content, '{}'); assert.equal(h.el('Value').value, '保留'); assert.equal(h.controller.isDirty(), true); assert.match(h.el('Status').textContent, /未填入/);
  h.controller.reset(); assert.equal(h.controller.isDirty(), false); assert.deepEqual(h.notifications, [true, false]); h.controller.reset(); assert.deepEqual(h.notifications, [true, false]);
});


test('textarea newline normalization preserves the original decoded String on untouched load, no-op and removal', async t => {
  const raw = '{"message":"line\\r\\nsecond\\rthird","keep":-0}';
  const h = await fixture(t, { normalizeTextareas: true, context: { content: raw } }); await h.load('message');
  assert.equal(h.el('Value').value, 'line\nsecond\nthird'); assert.equal(h.el('Use').disabled, false);
  await h.click('Use'); assert.equal(h.context.content, raw); assert.equal(h.uses.length, 0);
  h.el('Value').dispatch('input'); assert.equal(h.controller.isDirty(), false);
  await h.click('Remove'); assert.deepEqual(JSON.parse(h.context.content), { keep: -0 });
});

test('a callback throwing after the successful local handoff cannot report failure or strand dirty input', async t => {
  const h = await fixture(t, { onUse: async (proposal, guard, context, refresh) => {
    assert.equal(guard.isCurrent(), true); context.content = proposal.content; refresh(); throw Error('post-handoff notification');
  } });
  await h.newParameter('score', 'number', '3'); await h.click('Use');
  assert.deepEqual(JSON.parse(h.context.content), { score: 3 }); assert.equal(h.controller.isDirty(), false); assert.match(h.el('Status').textContent, /已填入/);
});


test('Boolean choices retranslate in place without changing the selected false value', async t => {
  const h = await fixture(t); await h.newParameter('flag', 'boolean', 'false'); const value = h.el('Value');
  for (const locale of ['en', 'ja', 'zh']) {
    h.language(locale); assert.equal(h.el('Value'), value); assert.equal(value.value, 'false');
    assert.equal(value.children.find(option => option.value === 'true').textContent, locale + ':真');
    assert.equal(value.children.find(option => option.value === 'false').textContent, locale + ':假');
  }
  assert.equal(h.context.content, '{}'); assert.equal(h.controller.isDirty(), true);
});

test('explicit discard-all releases drafts whose binding or source is no longer available without changing raw', async t => {
  const h = await fixture(t); await h.newParameter('old_binding', 'number', '1e-'); h.context.bindingId = 'removed-binding-replacement'; h.controller.refresh();
  await h.newParameter('old_source', 'string', 'retain'); h.context.source.sourceRevision = 'new revision'; h.controller.refresh();
  assert.equal(h.el('Form').hidden, true); assert.equal(h.controller.isDirty(), true); assert.equal(h.el('DiscardAll').hidden, false);
  await h.click('DiscardAll'); assert.equal(h.controller.isDirty(), false); assert.equal(h.el('DiscardAll').hidden, true); assert.equal(h.context.content, '{}');
  assert.equal(h.uses.length, 0); assert.deepEqual(h.notifications, [true, false]);
});
