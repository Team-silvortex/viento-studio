import test from 'node:test';
import assert from 'node:assert/strict';
import { bindTextControl, replaceTextDraft } from '../../web/modules/app-keyboard.js';
import { bindEditorHistory, resetHistoryTool } from '../../web/modules/app-editor-history.js';
import { setupSourceHistory } from '../../web/modules/app-source-history.js';
import { editorHarness } from './editor-harness.mjs';

// Unlike the detached dialog fixtures, this control actually changes identity.
function mountedControl() {
  const document = { body: {}, querySelector: () => null };
  class Control extends EventTarget {
    ownerDocument = document;
    parentNode = document.body;
    isConnected = true;
    value = '';
    focus() { document.activeElement = this; }
    cloneNode(deep) { assert.equal(deep, false); return new Control(); }
    replaceWith() {
      this.isConnected = false;
      this.parentNode = null;
      if (document.activeElement === this) document.activeElement = document.body;
    }
    undo() {
      return !this.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'z', ctrlKey: true }));
    }
  }
  return new Control();
}

test('draft replacement moves all live listeners once, releases stale controls and respects unrelated focus', () => {
  let current = mountedControl();
  const document = current.ownerDocument, inputs = [], notices = [];
  const unbind = bindTextControl(current, next => { current = next; }, { input: e => inputs.push(e.target.value) });
  const stop = bindTextControl(current, null, { input: e => notices.push(e.target.value) });
  current.focus();
  for (const text of ['同一篇', '同一篇', '甲\n\n乙']) {
    const old = current;
    assert.equal(replaceTextDraft(old, text), current);
    assert.notEqual(old, current);
    assert.equal(document.activeElement, current);
    old.dispatchEvent(new Event('input'));
    current.dispatchEvent(new Event('input'));
  }
  stop(); stop();
  const other = document.activeElement = {};
  replaceTextDraft(current);
  assert.equal(document.activeElement, other);
  current.dispatchEvent(new Event('input'));
  unbind(); unbind();
  current.dispatchEvent(new Event('input'));
  assert.deepEqual(notices, ['同一篇', '同一篇', '甲\n\n乙']);
  assert.deepEqual(inputs, [...notices, '']);
});

test('source history drops stale composition and a synchronous switch inside undo never notifies the new draft', () => {
  const first = mountedControl(), document = first.ownerDocument, inputs = [];
  const history = setupSourceHistory({ textarea: first, container: { isConnected: true },
    getContext: () => ({ editable: true, sourceToken: 'same-path' }) });
  const stop = bindTextControl(first, null, { input: e => inputs.push(e.target.value) });
  first.focus();
  first.dispatchEvent(new Event('compositionstart'));
  const second = replaceTextDraft(first, '乙');
  let third;
  document.execCommand = () => { third = replaceTextDraft(second, '丙'); return true; };
  assert.equal(first.undo(), false);
  assert.equal(second.undo(), true);
  assert.deepEqual(inputs, []);
  document.execCommand = () => { third.value = '修改'; return true; };
  assert.equal(third.undo(), true);
  assert.deepEqual(inputs, ['修改']);
  history.dispose(); stop();
  assert.equal(third.undo(), false);
});

// Model only the synchronous browser command/event boundary. Real browser and
// installed WebKit tests exercise its native history stack and keyboard route.
function fixture(t, options = {}) {
  const context = { editable: true, sourceToken: 'session:1', ...options.context };
  const listeners = new Map(), commands = [], inputs = [];
  const textarea = options.textarea || { value: 'edited source', isConnected: true };
  const container = options.container || { isConnected: true };
  const document = options.document || {};
  document.activeElement = textarea;
  document.querySelector = () => options.modal ? {} : null;
  document.defaultView = { Event: class {
    constructor(type, properties) { this.type = type; Object.assign(this, properties); }
  } };
  textarea.ownerDocument = document;
  textarea.isConnected = container.isConnected = true;
  textarea.readOnly = textarea.disabled = false;
  textarea.addEventListener = (type, listener) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(listener);
  };
  textarea.removeEventListener = (type, listener) => listeners.get(type)?.delete(listener);
  const dispatch = (type, properties = {}) => {
    const event = { type, target: textarea,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; }, ...properties };
    options.historyPanel?.capture(type, event);
    for (const listener of [...(listeners.get(type) || [])]) listener(event);
    return event;
  };
  textarea.dispatchEvent = event => { dispatch(event.type, event); return true; };
  textarea.setRangeText = () => assert.fail('history must not rewrite the source');
  textarea.focus = () => assert.fail('history must not steal focus');
  textarea.addEventListener('input', event => { inputs.push(event); options.onInput?.({ textarea, context }); });
  document.execCommand = (command, ...args) => {
    commands.push([command, ...args]);
    if (options.exec) return options.exec({ command, textarea, context, document, dispatch });
    textarea.value = command === 'undo' ? 'original source' : 'edited source';
    if (options.nativeInput !== false) dispatch('input', { bubbles: true, inputType: command === 'undo' ? 'historyUndo' : 'historyRedo' });
    return true;
  };
  const controller = setupSourceHistory({ textarea, container, getContext: options.getContext || (() => context),
    historyPanel: options.historyPanel });
  t.after(() => controller.dispose());
  return { textarea, container, document, context, commands, inputs, controller, dispatch, listeners,
    key: (properties = {}) => dispatch('keydown', { key: 'z', ctrlKey: true, ...properties }) };
}

test('Ctrl/Cmd Z, Shift Z and Ctrl Y each use one native history command and one input', t => {
  const h = fixture(t);
  for (const [properties, command] of [[{}, 'undo'], [{ key: 'Z', shiftKey: true }, 'redo'],
    [{ ctrlKey: false, metaKey: true }, 'undo'], [{ ctrlKey: false, metaKey: true, shiftKey: true }, 'redo'],
    [{}, 'undo'], [{ key: 'y' }, 'redo']]) {
    const before = h.commands.length, event = h.key(properties);
    assert.equal(event.defaultPrevented, true); assert.equal(event.stopped, true);
    assert.equal(h.commands.length, before + 1); assert.deepEqual(h.commands.at(-1), [command, false]);
    assert.equal(h.inputs.length, before + 1);
    assert.equal(h.inputs.at(-1).inputType, command === 'undo' ? 'historyUndo' : 'historyRedo');
  }
});

test('a host omitting native input receives exactly one ordinary input per text change', t => {
  const h = fixture(t, { nativeInput: false }); h.key(); h.key({ key: 'y' });
  assert.equal(h.commands.length, 2); assert.equal(h.inputs.length, 2);
  assert.ok(h.inputs.every(event => event.bubbles)); assert.equal(h.textarea.value, 'edited source');
});

function panelFixture() {
  const listeners = new Map();
  return {
    addEventListener(type, listener, capture) { assert.equal(capture, true); listeners.set(type, listener); },
    removeEventListener(type, listener, capture) {
      assert.equal(capture, true); assert.equal(listeners.get(type), listener); listeners.delete(type);
    },
    capture(type, event) { listeners.get(type)?.(event); },
    get size() { return listeners.size; },
  };
}

function webkitSearch(profile) {
  const panel = panelFixture();
  const control = name => ({ matches: selector => selector.includes(name), getClientRects: () => [{}] });
  const owner = control('#docSourceEditor'), query = control('#sourceSearchQuery');
  const replacement = control('#sourceSearchReplacement');
  const commands = [], document = {
    ...panel, activeElement: owner, querySelector: () => null,
    defaultView: { navigator: { vendor: 'Apple Computer, Inc.', userAgent: 'Linux x86_64) AppleWebKit/605.1.15' } },
    execCommand(verb) { commands.push(verb); },
  };
  bindEditorHistory(document, profile);
  const edit = (target, inputType = 'insertText', isTrusted = true) => panel.capture('input', { target, inputType, isTrusted });
  const step = (target, options) => {
    const event = { target, inputType: 'historyUndo', isTrusted: true,
      preventDefault() { this.defaultPrevented = true; }, ...options };
    panel.capture('beforeinput', event);
    return event.defaultPrevented === true;
  };
  const key = (target, options) => {
    const event = { target, key: 'z', ctrlKey: true, isTrusted: true, cancelable: true,
      preventDefault() { this.defaultPrevented = true; }, ...options };
    panel.capture('keydown', event);
    return event.defaultPrevented === true;
  };
  return { document, commands, owner, query, replacement, control, step, edit, key };
}

test('a standalone text pane ignores unrelated controls and protects its draft inside Find and the path filter', () => {
  const tools = ['#query', '#filter', '#searchText', '#searchPath', '#replacement'];
  const { document, control, commands, step, edit, key } = webkitSearch({
    drafts: '#sourceInput', tools: tools.join(', '),
  });
  const body = control('#sourceInput');
  document.activeElement = control('#docSourceEditor');
  assert.equal(key(document.activeElement), false);
  for (const name of tools) {
    const field = document.activeElement = control(name);
    edit(body);
    assert.ok(step(body, { cancelable: true }), name);
    assert.equal(commands.pop(), 'redo');
    edit(field);
    document.activeElement = body;
    assert.ok(step(field, { cancelable: true }), name);
    assert.equal(commands.pop(), 'undo');
    assert.deepEqual(commands, []);
    edit(body, 'historyUndo');
    edit(field);
    assert.ok(key(body, { key: 'y' }));
    assert.equal(commands.pop(), 'redo');
    edit(body);
    assert.ok(key(body, { shiftKey: true }));
    assert.deepEqual(commands, [], 'a fresh edit retires earlier Redos');
  }
});

test('read-only panes and composing shortcuts keep the current history position', () => {
  const { document, control, commands, key, step } = webkitSearch({ drafts: '#sourceInput', tools: '#filter' });
  const body = document.activeElement = control('#sourceInput');
  for (const flags of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }, { altKey: true }]) {
    assert.equal(key(body, flags), false);
  }
  body.readOnly = true;
  assert.equal(key(body), false);
  assert.deepEqual(commands, []);
  assert.ok(step(body, { cancelable: true }));
  assert.deepEqual(commands, ['redo']);
});

test('WebKitGTK cannot redo abandoned text, even if the replacement looks identical', () => {
  for (const name of ['#docSourceEditor', '.doc-block-editor-text', '.doc-field-input', '#docCreatePathInput',
    '#sourceSearchQuery', '#sourceSearchReplacement', '#searchInput', '.doc-field-search', '#projectTypeForm textarea']) {
    const { document, control, step, edit, commands, key } = webkitSearch();
    const box = document.activeElement = control(name);
    const redo = { inputType: 'historyRedo' };
    box.value = '小路'; edit(box);
    edit(box, 'historyUndo');
    assert.equal(step(box, redo), false);
    edit(box);
    assert.equal(key(box, { key: 'y' }), true);
    assert.deepEqual(commands, []);
    assert.equal(step(box, redo), true);
    assert.deepEqual(commands, ['undo']);
    edit(box, 'historyUndo');
    assert.equal(key(box, { shiftKey: true }), name !== '#docSourceEditor');
    // Source dispatches only after its own session checks.
    assert.deepEqual(commands, name === '#docSourceEditor' ? ['undo'] : ['undo', 'redo']);
    assert.equal(step(box, redo), false);
    edit(box, 'historyRedo');
    assert.equal(step(box, redo), true);
    edit(box, 'historyUndo', false);
    assert.equal(step(box, redo), true);
  }
});

test('a fresh row edit retires outstanding WebKitGTK Redos in the same draft, while filtering keeps them', () => {
  const { document, control, step, edit, commands, key } = webkitSearch();
  const parent = {};
  const row = () => Object.assign(control('.doc-field-input'), { closest: () => parent });
  const a = row(), b = document.activeElement = row(), filter = control('.doc-field-search');
  const redo = { inputType: 'historyRedo' };
  edit(a, 'historyUndo'); edit(b, 'historyUndo');
  edit(filter);
  assert.ok(key(b, { shiftKey: true }));
  assert.equal(step(a, redo), false);
  edit(a, 'historyRedo');
  assert.equal(key(a, { shiftKey: true }), false);
  assert.equal(step(b, redo), false);
  edit(a, 'insertFromPaste');
  assert.ok(key(b, { shiftKey: true }));
  assert.deepEqual(commands, ['redo']);
  assert.ok(step(b, redo));
});

test('WebKitGTK routes a trusted edit shortcut once and leaves composition, read-only and unrelated controls alone', () => {
  const { document, control, edit, key, commands } = webkitSearch();
  const box = document.activeElement = control('.doc-block-editor-text');
  edit(box);
  assert.ok(key(box));
  edit(box, 'historyUndo');
  assert.ok(key(box, { key: 'y' }));
  for (const ignored of [{ altKey: true }, { repeat: true }, { metaKey: true }, { isComposing: true },
    { keyCode: 229 }, { cancelable: false }, { isTrusted: false }, { key: 'y', shiftKey: true }]) {
    assert.equal(key(box, ignored), false);
  }
  box.readOnly = true;
  assert.equal(key(box), false);
  document.activeElement = control('#other');
  assert.equal(key(document.activeElement), false);
  assert.deepEqual(commands, ['undo', 'redo']);
});

test('WebKitGTK pairs cancelled history events in a hidden draft without applying either edit', () => {
  for (const direction of ['historyUndo', 'historyRedo']) {
    const { document, control, owner, step, commands } = webkitSearch();
    const parent = {};
    const away = Object.assign(control('.doc-block-editor-text'), {
      getClientRects: () => [], closest: () => parent, isConnected: true,
    });
    owner.closest = () => parent;
    owner.isConnected = true;
    const inverse = direction === 'historyUndo' ? 'historyRedo' : 'historyUndo';
    const cancel = inputType => step(away, { inputType, cancelable: true });
    const leave = () => {
      document.activeElement = document.body = {};
      document.capture('focusout', { target: owner, isTrusted: true });
    };
    assert.ok(cancel(direction)); assert.ok(cancel(inverse));
    leave();
    assert.deepEqual(commands, []);
    document.activeElement = owner;
    assert.ok(cancel(direction));
    assert.deepEqual(commands, []);
    let refused = false;
    document.execCommand = name => { commands.push(name); refused = cancel(inverse); };
    leave(); leave();
    assert.ok(refused);
    assert.deepEqual(commands, [direction === 'historyUndo' ? 'redo' : 'undo']);
  }
});

test('a cancelled visit cannot issue an inverse after a new input, dialog or loss of ownership', () => {
  for (const change of ['beforeinput', 'input', 'composition', 'dialog', 'visible', 'detached',
    'readonly', 'background', 'untrusted', 'other', 'focused']) {
    const { document, control, owner, step, edit, commands } = webkitSearch();
    const parent = {};
    const away = Object.assign(control('.doc-field-input'), {
      getClientRects: () => [], closest: () => parent, isConnected: true,
    });
    owner.closest = () => parent;
    owner.isConnected = true;
    assert.ok(step(away, { cancelable: true }));
    if (change === 'beforeinput') step(owner, { inputType: 'insertText' });
    if (change === 'input') edit(owner);
    if (change === 'composition') document.capture('compositionstart', { target: owner });
    if (change === 'dialog') document.querySelector = () => ({});
    if (change === 'visible') away.getClientRects = () => [{}];
    if (change === 'detached') away.isConnected = false;
    if (change === 'readonly') owner.readOnly = true;
    if (change === 'background') document.hidden = true;
    document.body = {};
    document.activeElement = change === 'focused' ? owner : document.body;
    document.capture('focusout', { target: change === 'other' ? away : owner, isTrusted: change !== 'untrusted' });
    document.activeElement = document.body;
    document.capture('focusout', { target: owner, isTrusted: true });
    assert.deepEqual(commands, [], change);
  }
});

test('WebKitGTK repeated history requests in a visiting view keep both underlying edits intact', () => {
  for (const direction of ['historyUndo', 'historyRedo']) {
    const { document, control, owner, step, commands, key } = webkitSearch();
    const parent = {};
    const away = Object.assign(control('.doc-block-editor-text'), {
      getClientRects: () => [], closest: () => parent, isConnected: true,
    });
    owner.closest = () => parent;
    owner.isConnected = true;
    const inverse = direction === 'historyUndo' ? 'historyRedo' : 'historyUndo';
    const verb = direction === 'historyUndo' ? 'redo' : 'undo';
    const cancel = inputType => step(away, { inputType, cancelable: true });
    let refused = 0;
    document.execCommand = name => { commands.push(name); if (cancel(inverse)) refused++; };
    assert.ok(cancel(direction));
    assert.ok(key(owner));
    assert.ok(key(owner, { key: 'y' }));
    assert.deepEqual(commands, []);
    assert.ok(cancel(direction));
    assert.deepEqual(commands, [verb]);
    document.activeElement = document.body = {};
    document.capture('focusout', { target: owner, isTrusted: true });
    assert.deepEqual(commands, [verb, verb]);
    assert.equal(refused, 2);
  }
});

test('WebKitGTK advances only past confirmed cancelled search steps, stopping at a single native draft event', () => {
  for (const [verb, inputType] of [['undo', 'historyUndo'], ['redo', 'historyRedo']]) {
    const { document, commands, owner, query, replacement, step, edit } = webkitSearch();
    edit(query); edit(replacement);
    if (verb === 'redo') edit(owner, 'historyUndo');
    const queue = [query, owner], events = [];
    document.execCommand = key => {
      commands.push(key);
      const next = queue.shift();
      const cancelled = step(next, { inputType });
      events.push([next === owner, cancelled]);
    };
    assert.equal(step(replacement, { inputType }), true);
    assert.deepEqual(commands, [verb, verb]);
    assert.deepEqual(queue, []);
    assert.deepEqual(events, [[true, false], [false, true]]);
  }
});

test('unowned, synthetic or noncancellable search events cannot forward a history command', () => {
  const { document, commands, owner, query, step, edit } = webkitSearch();
  assert.equal(step(query), true);
  edit(query);
  assert.equal(step(query, { isTrusted: false }), true);
  assert.equal(step(query, { preventDefault() {} }), false);
  assert.equal(step(query, { defaultPrevented: true }), true);
  assert.equal(step(query, { inputType: 'insertText' }), false);
  document.activeElement = query; assert.equal(step(query), false);
  document.activeElement = owner;
  owner.readOnly = true; step(query); owner.readOnly = false;
  owner.disabled = true; step(query); owner.disabled = false;
  document.querySelector = () => ({});
  assert.equal(step(query), true);
  assert.deepEqual(commands, []);
});

test('a skipped Find edit is already present and cannot be redone twice when returning to the tool', () => {
  const { document, query, step, edit, commands } = webkitSearch();
  query.value = '说明';
  edit(query);
  assert.ok(step(query));
  assert.deepEqual(commands, ['undo']);
  document.activeElement = query;
  const redo = { inputType: 'historyRedo' };
  assert.ok(step(query, redo));
  assert.deepEqual(commands, ['undo', 'undo']);
  query.value = '新词'; edit(query);
  assert.equal(step(query), false);
  query.value = '说明'; edit(query, 'historyUndo');
  assert.ok(step(query));
  assert.equal(step(query, redo), false);
});

test('a WebKitGTK history step blocked by another tool is returned to the original stack without applying its inverse', () => {
  for (const [inputType, inverse] of [['historyUndo', 'redo'], ['historyRedo', 'undo']]) {
    const { document, commands, query, replacement, step, edit } = webkitSearch();
    edit(query); document.activeElement = replacement;
    if (inputType === 'historyRedo') edit(query, 'historyUndo');
    let stopped;
    document.execCommand = verb => {
      commands.push(verb);
      stopped = step(query, { inputType: verb === 'undo' ? 'historyUndo' : 'historyRedo' });
    };
    assert.ok(step(query, { inputType }));
    assert.deepEqual(commands, [inverse]);
    assert.equal(stopped, true);
    document.activeElement = query;
    assert.equal(step(query, { inputType }), false);
  }
});

test('WebKitGTK does not mix native Go to line edits from two visits to the same document', () => {
  const { document, control, step, commands, edit } = webkitSearch();
  const line = Object.assign(control('#sourcePositionLine'), { ownerDocument: document });
  document.activeElement = line;
  resetHistoryTool(line, '3');
  const change = (value, inputType = 'insertText') => {
    line.value = value; edit(line, inputType);
  };
  const undo = () => step(line), redo = () => step(line, { inputType: 'historyRedo' });
  change('14');
  resetHistoryTool(line, '5');
  assert.equal(undo(), true); assert.equal(redo(), true);
  change('23'); change('45');
  assert.equal(undo(), false); change('23', 'historyUndo');
  assert.equal(undo(), false); change('5', 'historyUndo');
  assert.equal(undo(), true);
  assert.equal(redo(), false); change('23', 'historyRedo');
  assert.equal(redo(), false); change('45', 'historyRedo');
  assert.equal(redo(), true);
  assert.deepEqual(commands, ['redo', 'undo', 'redo', 'undo']);
});

test('WebKitGTK stops on another tool, a silent result, an exception or an unbounded series of cancellations', () => {
  const { document, commands, query, control, step, edit } = webkitSearch();
  edit(query);
  let cancelled;
  document.execCommand = verb => { commands.push(verb); cancelled = step(control('#other')); };
  step(query); assert.equal(commands.length, 1);
  assert.equal(cancelled, true);
  document.execCommand = verb => { commands.push(verb); return false; };
  step(query); assert.equal(commands.length, 2);
  document.execCommand = verb => { commands.push(verb); throw Error('unsupported'); };
  step(query); assert.equal(commands.length, 3);
  document.execCommand = verb => { commands.push(verb); step(query); };
  step(query); assert.equal(commands.length, 3 + 16);
});

test('after a visit to another input, uncertain shortcuts use the keyboard path and a known source step keeps its direction', t => {
  for (const other of ['.doc-block-editor-text', '.doc-field-input', '.doc-field-search']) {
    for (const signal of ['typed', 'untyped', 'omitted']) {
      const historyPanel = panelFixture();
      const h = fixture(t, { historyPanel, exec: ({ command, textarea, dispatch }) => {
        textarea.value = command === 'undo' ? 'original source' : 'edited source';
        if (signal === 'typed') dispatch('input', { inputType: command === 'undo' ? 'historyUndo' : 'historyRedo' });
        if (signal === 'untyped') dispatch('input');
      } });
      h.dispatch('input', { target: { matches: selector => selector.includes(other) } });
      assert.equal(h.key().defaultPrevented, undefined);
      assert.equal(h.key({ shiftKey: true }).defaultPrevented, undefined);
      assert.deepEqual(h.commands, []);
      h.dispatch('input', { inputType: 'insertText' });
      assert.equal(h.key().defaultPrevented, true);
      assert.equal(h.key().defaultPrevented, undefined);
      assert.equal(h.key({ key: 'y' }).defaultPrevented, true);
      assert.equal(h.key({ key: 'y' }).defaultPrevented, undefined);
      assert.deepEqual(h.commands, [['undo', false], ['redo', false]]);
      h.controller.dispose();
      assert.equal(historyPanel.size, 0);
    }
  }
});

test('a hidden or locked history target is protected even when the visible input has no edits', t => {
  const historyPanel = panelFixture(), h = fixture(t, { historyPanel });
  const visible = { getClientRects: () => [{}] };
  Object.assign(h.textarea, visible);
  for (const inputType of ['historyUndo', 'historyRedo']) {
    const blocked = target => Boolean(h.dispatch('beforeinput', { target, inputType }).defaultPrevented);
    for (const target of [{ ...visible, disabled: true }, { ...visible, readOnly: true }, { getClientRects: () => [] }]) {
      assert.ok(blocked(target));
      assert.equal(h.dispatch('beforeinput', { target, inputType: 'insertText' }).defaultPrevented, undefined);
    }
    h.document.activeElement = { matches: selector => selector.includes('input, textarea') };
    assert.ok(blocked(h.textarea));
    assert.ok(!blocked(visible));
    h.document.activeElement = { matches: selector => selector.includes('.doc-field-input') };
    assert.ok(!blocked(h.textarea));
  }
});

test('false command results that changed text still notify once without retrying', t => {
  const h = fixture(t, { exec: ({ textarea }) => { textarea.value = 'native result'; return false; } });
  h.key(); assert.equal(h.commands.length, 1); assert.equal(h.inputs.length, 1); assert.equal(h.textarea.value, 'native result');
});

test('unsupported, throwing, or empty native history leaves the text untouched and emits no input', t => {
  for (const exec of [() => false, () => true, () => { throw Error('unsupported'); }]) {
    const h = fixture(t, { exec }); const event = h.key();
    assert.equal(event.defaultPrevented, true); assert.equal(h.commands.length, 1);
    assert.equal(h.textarea.value, 'edited source'); assert.equal(h.inputs.length, 0);
  }
});

test('unrelated or already handled shortcuts pass through without taking focus or running a command', t => {
  const h = fixture(t);
  for (const properties of [{ key: 's' }, { key: 'f' }, { key: 'Tab', ctrlKey: false },
    { ctrlKey: false }, { metaKey: true }, { altKey: true }, { repeat: true },
    { key: 'y', shiftKey: true }, { key: 'y', ctrlKey: false, metaKey: true },
    { defaultPrevented: true }, { target: {} }]) {
    const event = h.key(properties);
    assert.equal(h.commands.length, 0); assert.notEqual(event.stopped, true);
    assert.equal(event.defaultPrevented, properties.defaultPrevented);
  }
});

test('IME sessions and composition-marked events retain ownership of undo keys', t => {
  const h = fixture(t); h.dispatch('compositionstart');
  assert.notEqual(h.key().defaultPrevented, true); assert.equal(h.commands.length, 0);
  h.dispatch('compositionend');
  for (const properties of [{ isComposing: true }, { keyCode: 229 }]) assert.notEqual(h.key(properties).defaultPrevented, true);
  assert.equal(h.commands.length, 0); h.key(); assert.equal(h.commands.length, 1);
});

test('an interrupted input method in one document does not swallow undo in another', t => {
  const h = fixture(t);
  h.dispatch('compositionstart');
  assert.notEqual(h.key().defaultPrevented, true);
  h.context.sourceToken = 'session:2';
  assert.notEqual(h.key({ isComposing: true }).defaultPrevented, true);
  assert.equal(h.key().defaultPrevented, true);
  assert.equal(h.commands.length, 1);
});

test('busy, readonly, disconnected, missing-owner and unfocused source sessions cannot run history', t => {
  for (const disable of [h => { h.context.editable = false; }, h => { h.context.sourceToken = ''; },
    h => { h.context.sourceToken = null; }, h => { h.textarea.readOnly = true; }, h => { h.textarea.disabled = true; },
    h => { h.textarea.isConnected = false; }, h => { h.container.isConnected = false; },
    h => { h.document.activeElement = {}; }, h => { h.document.execCommand = undefined; }]) {
    const h = fixture(t); disable(h); assert.notEqual(h.key().defaultPrevented, true);
    assert.equal(h.commands.length, 0); assert.equal(h.inputs.length, 0);
  }
});

test('open modal dialogs and failing context providers leave the shortcut to its current owner', t => {
  for (const options of [{ modal: true }, { getContext: () => null }, { getContext: () => { throw Error('gone'); } }]) {
    const h = fixture(t, options); assert.notEqual(h.key().defaultPrevented, true); assert.equal(h.commands.length, 0);
  }
});

test('synchronous navigation during a native command never notifies the new document', t => {
  const h = fixture(t, { exec: ({ textarea, context }) => {
    textarea.value = 'the next document'; context.sourceToken = 'session:2'; return true;
  } });
  h.key(); assert.equal(h.commands.length, 1); assert.equal(h.inputs.length, 0); assert.equal(h.textarea.value, 'the next document');
});

test('losing editability, focus, or disposal during a native command suppresses fallback input', t => {
  for (const relinquish of [h => { h.context.editable = false; }, h => { h.document.activeElement = {}; },
    h => h.controller.dispose()]) {
    let h;
    h = fixture(t, { exec: ({ textarea }) => { textarea.value = 'native changed text'; relinquish(h); return true; } });
    h.key(); assert.equal(h.commands.length, 1); assert.equal(h.inputs.length, 0);
  }
});

test('native input may navigate without a duplicate input or overwriting the next document', t => {
  const h = fixture(t, { onInput: ({ textarea, context }) => {
    textarea.value = 'new owner'; context.sourceToken = 'session:2';
  } });
  h.key(); assert.equal(h.commands.length, 1); assert.equal(h.inputs.length, 1); assert.equal(h.textarea.value, 'new owner');
});

test('native and fallback input cannot recursively start another history command', t => {
  for (const nativeInput of [true, false]) {
    let h; h = fixture(t, { nativeInput, onInput: () => h.key({ key: 'y' }) });
    h.key(); assert.equal(h.commands.length, 1); assert.equal(h.inputs.length, 1); assert.equal(h.textarea.value, 'original source');
  }
});

test('dispose is idempotent and detaches listeners; absent source returns an inert controller', t => {
  const h = fixture(t); h.controller.dispose(); h.controller.dispose();
  h.dispatch('compositionstart'); h.key(); assert.equal(h.commands.length, 0);
  assert.equal(h.listeners.get('keydown').size, 0); assert.equal(h.listeners.get('compositionstart').size, 0);
  assert.equal(h.listeners.get('compositionend').size, 0); setupSourceHistory().dispose();
});

test('host context gates source history through editing modes and every busy workflow', async t => {
  const editor = await editorHarness(); editor.begin();
  const h = fixture(t, { textarea: editor.source, getContext: () => editor.runtime.sourceEditorContext(), exec: () => false });
  for (const [key, value] of [['mode', 'browse'], ['editBackendAvailable', false], ['editInputMode', 'blocks'],
    ['editInputMode', 'fields'], ['isSaving', true], ['isRebuilding', true], ['isLoadingSource', true],
    ['isLoadingTemplate', true], ['isLoadingFields', true], ['isImportingMedia', true], ['isExporting', true],
    ['isConfiguringProject', true], ['isMutatingWorld', true]]) {
    const previous = editor.state[key]; editor.state[key] = value;
    assert.notEqual(h.key().defaultPrevented, true, key); editor.state[key] = previous;
  }
  assert.equal(h.commands.length, 0); assert.equal(h.key().defaultPrevented, true); assert.equal(h.commands.length, 1);
  editor.runtime.resetDocEditorState(); assert.notEqual(h.key().defaultPrevented, true); assert.equal(h.commands.length, 1);
});

test('history inputs use ordinary dirty tracking and Save retains BOM and CRLF', async t => {
  const writes = [], editor = await editorHarness({ writeDoc: async payload => { writes.push(payload); return { version: '2' }; } });
  editor.runtime.rebuildIndexForDoc = async () => {};
  const before = '\uFEFFextends Node\r\n\r\nfunc _ready():\r\n\tpass\r\n';
  const after = before.replace('\tpass', '\tprint("hello")');
  editor.begin(before, '1'); editor.source.value = after; editor.runtime.handleSourceInput();
  assert.equal(editor.state.editHasUnsavedChanges, true);
  const h = fixture(t, { textarea: editor.source, getContext: () => editor.runtime.sourceEditorContext(),
    onInput: () => editor.runtime.handleSourceInput(), exec: ({ command, textarea, dispatch }) => {
      textarea.value = command === 'undo' ? before : after;
      dispatch('input', { bubbles: true, inputType: command === 'undo' ? 'historyUndo' : 'historyRedo' }); return true;
    } });
  h.key(); assert.equal(editor.state.editHasUnsavedChanges, false); assert.equal(editor.runtime.getCurrentEditContent(), before);
  h.key({ shiftKey: true }); assert.equal(editor.state.editHasUnsavedChanges, true); assert.equal(editor.runtime.getCurrentEditContent(), after);
  assert.equal(writes.length, 0); h.textarea.focus = () => {}; await editor.runtime.saveCurrentDoc();
  assert.equal(writes.length, 1); assert.equal(writes[0].content, after); assert.equal(editor.state.editHasUnsavedChanges, false);
  assert.equal(h.inputs.length, 2); assert.equal(h.commands.length, 2);
});
