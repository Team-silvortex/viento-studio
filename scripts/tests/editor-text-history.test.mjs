import assert from 'node:assert/strict';
import test from 'node:test';
import { insertNativeText, needsHistoryEvent, protectTextHistory } from '../../web/modules/app-native-text.js';

// Model failures the browser smoke cannot request from a real text control.
// Event trust is an explicit fixture input. The real shortcut, undo grouping,
// selection and composition checks live in the two disposable browser smokes.
function surface({ host = 'Chrome/159', behavior = '' } = {}) {
  const listeners = new Map(), calls = [], changes = [], notices = [];
  const document = {
    defaultView: { navigator: { userAgent: host }, Event, CustomEvent },
    queryCommandSupported: () => true,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
  };
  function fire(type, inputType, options = {}) {
    const event = {
      type, inputType, target: area, isTrusted: true, cancelable: true, ...options,
      stopImmediatePropagation() { this.stopped = true; },
      preventDefault() { this.defaultPrevented = true; },
    };
    for (const listener of listeners.get(type) || []) {
      listener(event);
      if (event.stopped) break;
    }
    if (type === 'input' && !event.stopped) changes.push(event.target.value);
    return event;
  }
  const area = {
    ownerDocument: document, tagName: 'TEXTAREA', isConnected: true, value: '旧稿\n', matches: selector => selector === '#text',
    setSelectionRange(start, end, direction = 'none') {
      this.selectionStart = start; this.selectionEnd = end; this.selectionDirection = direction;
    },
    dispatchEvent(event) {
      if (event.type === 'input') fire('input', event.inputType, { isTrusted: false });
      else notices.push(event.detail);
    },
  };
  area.setSelectionRange(0, area.value.length, 'backward');
  document.activeElement = area;
  document.execCommand = (command, _, text) => {
    calls.push(command);
    const { selectionStart: start, selectionEnd: end, value } = area;
    if (command === 'forwardDelete') {
      if (behavior === 'throw') throw Error('failed native delete');
      if (behavior === 'partial') return false;
      area.value = value.slice(0, start) + value.slice(end + 1);
      if (behavior !== 'silent') fire('input', 'deleteContentForward');
    } else {
      assert.equal(command, 'insertText');
      if (behavior === 'refuse') return false;
      area.value = value.slice(0, start) + text + value.slice(end);
      area.setSelectionRange(start + text.length, start + text.length);
      if (behavior !== 'silent') fire('input', 'insertText');
      if (behavior === 'focus') document.activeElement = {};
      if (behavior === 'replace') area.isConnected = false;
    }
    return behavior !== 'false-negative';
  };
  protectTextHistory(document, '#text');
  protectTextHistory(document, '#text');
  function step(inputType, result, props = {}) {
    const event = fire('beforeinput', inputType, props);
    if (!event.defaultPrevented) {
      area.value = result;
      area.setSelectionRange(result.length, result.length);
      fire('input', inputType, props);
    }
    return area.value;
  }
  return { document, area, calls, changes, notices, fire, step };
}

test('a single replacement publishes the final value once, including false native results and shared line breaks', () => {
  for (const text of ['春', '山\n水', '雨\n', '冬\n\n']) {
    const { area, fire, calls, changes, notices } = surface({ behavior: 'false-negative' });
    assert.ok(fire('beforeinput', 'insertText', { data: text }).defaultPrevented);
    assert.equal(area.value, text);
    assert.deepEqual(calls, text.endsWith('\n') ? ['insertText'] : ['insertText', 'forwardDelete']);
    assert.deepEqual(changes, [text]);
    assert.deepEqual(notices, []);
  }
});

test('partial replacements report the actual draft without a second insertion or taking focus back', () => {
  for (const behavior of ['partial', 'throw', 'focus', 'refuse', 'replace']) {
    const h = surface({ behavior });
    h.fire('beforeinput', 'insertText', { data: '新稿' });
    assert.deepEqual(h.calls, ['partial', 'throw'].includes(behavior) ? ['insertText', 'forwardDelete'] : ['insertText']);
    assert.deepEqual(h.changes, ['refuse', 'replace'].includes(behavior) ? [] : ['新稿\n']);
    assert.equal(h.notices.length, behavior === 'replace' ? 0 : 1);
    if (behavior === 'focus') assert.notEqual(h.document.activeElement, h.area);
    if (behavior === 'refuse') assert.deepEqual([h.area.selectionStart, h.area.selectionEnd, h.area.selectionDirection], [0, 3, 'backward']);
  }
});

test('a buffered native input wins and a retired or superseded silent success never publishes a later value', async () => {
  const hosts = Array.from({ length: 4 }, () => surface({ behavior: 'silent' }));
  for (const h of hosts) h.fire('beforeinput', 'insertText', { data: '新稿' });
  hosts[1].fire('input', 'insertText');
  hosts[2].area.isConnected = false;
  hosts[3].area.value = '后来的内容';
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(hosts.map(h => h.changes), [['新稿'], ['新稿'], [], []]);
});

test('other hosts, unavailable recipients and composition updates retain their own editing route', () => {
  for (const host of ['Version/16 Safari/605', 'Firefox/142']) {
    const h = surface({ host });
    assert.ok(!h.fire('beforeinput', 'insertText', { data: '春' }).defaultPrevented);
    assert.deepEqual(h.calls, []);
  }
  const h = surface();
  for (const options of [{ cancelable: false }, { isTrusted: false }, { isComposing: true }, { defaultPrevented: true }]) {
    h.fire('beforeinput', 'insertText', { data: '春', ...options });
  }
  h.area.readOnly = true;
  assert.equal(insertNativeText(h.document, h.area, '春'), false);
  h.area.readOnly = false; h.document.activeElement = {};
  assert.equal(insertNativeText(h.document, h.area, '春'), false);
  assert.deepEqual(h.calls, []);
});

function throughEmpty() {
  const h = surface();
  h.step('deleteContentBackward', '');
  assert.ok(needsHistoryEvent(h.area, 'undo'));
  h.area.value = '黄昏\n小路';
  h.fire('input', 'insertText');
  h.step('historyUndo', '');
  h.step('historyUndo', '旧稿\n');
  h.step('historyRedo', '');
  return h;
}

test('only a matched native history action through a real clear repairs a dropped first line', () => {
  const h = throughEmpty();
  assert.equal(h.step('historyRedo', '\n小路'), '黄昏\n小路');
  assert.equal(h.step('historyUndo', '黄昏\n小路'), '');
  assert.equal(h.step('historyRedo', ''), '黄昏\n小路');
  assert.deepEqual(h.calls, []);
  assert.deepEqual(h.notices, []);
  assert.deepEqual(h.changes.slice(-3), ['黄昏\n小路', '', '黄昏\n小路']);
  for (const options of [{ isTrusted: false }, { isComposing: true }]) {
    const h = throughEmpty();
    assert.equal(h.step('historyRedo', '', options), '');
  }
});

test('a new decision, a changed owner, a cancelled event or unexplained native text retires stale Redo', () => {
  for (const cause of ['owner', 'cancelled', 'changed', 'new', 'missing', 'foreign']) {
    const h = throughEmpty();
    if (cause === 'owner') h.document.activeElement = {};
    if (cause === 'changed') h.area.value = '另一篇';
    if (cause === 'new') {
      h.area.value = '新句';
      h.fire('input', 'insertText');
      h.step('deleteContentBackward', '');
    }
    if (cause === 'cancelled') h.fire('beforeinput', 'historyRedo').preventDefault();
    if (cause === 'missing' || cause === 'cancelled') {
      h.fire('input', 'historyRedo'); assert.equal(h.area.value, '');
    } else {
      const target = cause === 'foreign' ? '另一句' : '';
      assert.equal(h.step('historyRedo', target), target);
    }
  }
});

test('the same words on a new branch cannot override a real native Undo', () => {
  const h = throughEmpty(), old = '黄昏\n小路';
  assert.equal(h.step('historyRedo', ''), old);
  for (const value of ['晚霞', old, old + '！']) { h.area.value = value; h.fire('input', 'insertText'); }
  assert.equal(h.step('historyUndo', old), old);
  assert.equal(h.step('historyUndo', '晚霞'), '晚霞');
  assert.equal(h.step('historyUndo', old), old);
  assert.equal(h.step('historyUndo', old), '');
});

function afterCommit(behavior) {
  const h = surface({ behavior });
  h.document.queryCommandEnabled = () => false;
  h.fire('compositionstart');
  h.area.value = '玉';
  h.area.setSelectionRange(1, 1);
  h.fire('input', 'insertCompositionText', { isComposing: true });
  h.fire('compositionend', undefined, { data: '玉' });
  h.area.value = '玉。';
  h.area.setSelectionRange(2, 2);
  h.fire('input', 'insertText');
  h.step('historyUndo', '玉');
  h.step('historyUndo', '旧稿\n');
  assert.deepEqual(h.calls, []);
  h.step('historyRedo', '');
  h.redo = options => h.fire('keydown', undefined, { key: 'Z', ctrlKey: true, shiftKey: true, ...options });
  return h;
}

test('a composition Redo leaves the next observed edit for a separate trusted shortcut', () => {
  const h = afterCommit();
  assert.deepEqual(h.calls, ['insertText', 'forwardDelete']);
  assert.equal(h.area.value, '玉');
  for (const props of [{ isTrusted: false }, { cancelable: false }, { repeat: true }, { altKey: true },
    { metaKey: true }, { isComposing: true }, { keyCode: 229 }, { key: 'z', shiftKey: false }]) {
    assert.ok(!h.redo(props).defaultPrevented);
    assert.equal(h.area.value, '玉');
  }
  h.document.queryCommandEnabled = () => true;
  assert.ok(!h.redo().defaultPrevented);
  h.document.queryCommandEnabled = () => false;
  assert.ok(h.redo().defaultPrevented);
  assert.equal(h.area.value, '玉。');
  assert.deepEqual(h.changes.slice(-2), ['玉', '玉。']);
  assert.ok(!h.redo().defaultPrevented);
  assert.deepEqual(h.calls, ['insertText', 'forwardDelete', 'insertText']);
});

test('an interrupted composition Redo cannot type in another view or replay an abandoned sentence', () => {
  for (const cause of ['typing', 'other', 'focus', 'disconnect', 'readOnly', 'stale', 'partial', 'throw']) {
    const h = afterCommit(cause === 'focus' ? '' : cause);
    const count = h.calls.length;
    if (cause === 'typing') {
      h.area.value = '海';
      h.fire('input', 'insertText');
      h.area.value = '玉';
      h.fire('input', 'insertText');
    }
    if (cause === 'other') h.fire('input', 'insertText', { target: { value: '另一稿' } });
    if (cause === 'focus') h.document.activeElement = {};
    if (cause === 'readOnly') h.area.readOnly = true;
    if (cause === 'disconnect') h.area.isConnected = false;
    if (cause === 'stale') h.area.value = '新题';
    const before = h.area.value;
    assert.ok(!h.redo().defaultPrevented, cause);
    assert.equal(h.area.value, before);
    assert.equal(h.calls.length, count);
  }
});

test('a host omitting input on a follow-up Redo still publishes the final text once', async () => {
  const h = afterCommit('silent');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(h.area.value, '玉');
  assert.ok(h.redo().defaultPrevented);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(h.area.value, '玉。');
  assert.deepEqual(h.changes.slice(-2), ['玉', '玉。']);
});
