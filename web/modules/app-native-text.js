// Chromium can redo only part of a replacement if it consumed the final
// line break of a textarea. This is a view workaround. The host's file
// contents, line-ending map and native history remain authoritative.
const sessions = new WeakMap();

function ending(input) {
  return input.tagName === 'TEXTAREA' && input.selectionStart < input.selectionEnd
    && input.selectionEnd === input.value.length && input.value.endsWith('\n');
}

function writable(document, input) {
  return document.activeElement === input && input.isConnected !== false && !input.disabled && !input.readOnly;
}

// A native command may have changed the value despite returning false,
// throwing, losing focus or omitting its final input event. Publish only
// the actual result on the original control. Never retry the command.
function publish(session, input, edit) {
  if (session.current?.get(input) !== edit || !input.isConnected || edit.notified || input.value === edit.before) return;
  const Event = input.ownerDocument.defaultView.Event;
  const record = session.records.get(input);
  if (record?.buffered?.value === input.value) record.publishing = true;
  try { input.dispatchEvent(new Event('input', { bubbles: true })); }
  finally { if (record) record.publishing = false; }
}

// Make the replacement *beside* the last break. Reuse it if the requested
// text ends with one. Otherwise Chromium groups the following forward delete
// at the caret with the insertion. Changing the selection between the two
// commands would make a second undo step.
function replaceSuffix(session, input, text) {
  const document = input.ownerDocument;
  const before = input.value, start = input.selectionStart, end = input.selectionEnd;
  const direction = input.selectionDirection;
  const after = before.slice(0, start) + text;
  if (after === before) {
    input.setSelectionRange(end, end);
    return true;
  }
  const throughBreak = ending(input);
  const keepBreak = throughBreak && text.endsWith('\n');
  const deleteBreak = throughBreak && !keepBreak;
  const until = throughBreak ? end - 1 : end;
  const insertion = keepBreak ? text.slice(0, -1) : text;
  const active = () => writable(document, input);
  const selected = (a, b) => input.selectionStart === a && input.selectionEnd === b;
  input.setSelectionRange(start, until, direction);
  if (!active() || before !== input.value || !selected(start, until)) return false;
  const edit = { before, after, start, direction, deleteBreak };
  session.current = new WeakMap([[input, edit]]);
  session.replacing = true;
  try {
    if (start !== until || insertion) document.execCommand('insertText', false, insertion);
    if (active() && deleteBreak && session.current?.get(input) === edit
      && input.value === after + '\n' && selected(after.length, after.length)) {
      document.execCommand('forwardDelete', false);
    }
  } catch {
    // Check the value below, including a successful first command.
  } finally {
    session.replacing = false;
    if (active() && input.value === before && selected(start, until)) input.setSelectionRange(start, end, direction);
  }
  if (!deleteBreak && active() && input.value === after) input.setSelectionRange(after.length, after.length);
  if (edit.withheld || input.value !== after) publish(session, input, edit);
  // Some hosts buffer native input until beforeinput returns. Let the
  // final notification arrive first, with no callback on a retired field.
  else if (!edit.notified) setTimeout(() => {
    if (input.value === edit.after) publish(session, input, edit);
  }, 0);
  return input.value === after;
}

function replaceTypedText(session, input, text) {
  const before = input.value;
  if (replaceSuffix(session, input, text) || !input.isConnected) return;
  reportIncomplete(input, before);
}

function reportIncomplete(input, before) {
  const CustomEvent = input.ownerDocument.defaultView.CustomEvent;
  input.dispatchEvent(new CustomEvent('viento-edit-incomplete', { bubbles: true,
    detail: input.value === before ? '当前浏览器无法保留撤销记录，未执行替换。' : '替换未能完整应用，请检查原文或撤销后重试。' }));
}

// Programmatic text tools bypass beforeinput. Keep their usual checks
// for a refused, partial or superseded edit at the call site.
export function insertNativeText(document, input, text) {
  const session = sessions.get(document);
  if (!writable(document, input) || session?.replacing) return false;
  if (!session || !ending(input)) return document.execCommand?.('insertText', false, text);
  return replaceSuffix(session, input, text);
}

const history = event => event.inputType === 'historyUndo' || event.inputType === 'historyRedo';
const view = input => ({ value: input.value, start: input.selectionStart,
  end: input.selectionEnd, direction: input.selectionDirection });
const weight = pair => pair.from.value.length + pair.to.value.length;
const newSequence = () => ({ undone: [], repaired: [], size: 0 });

function restore(input, snapshot) {
  input.value = snapshot.value;
  input.setSelectionRange(snapshot.start, snapshot.end, snapshot.direction);
}

// Chromium can detach the text nodes referenced by later history entries
// when Redo clears a textarea. The next Redo still fires a trusted input,
// but produces nothing or loses the first line. Use only confirmed inverse
// steps in this control. Never issue a command to discover or advance them.
function observeStep(state, input, before, undo) {
  const previous = state.repaired.at(-1);
  const adjacent = !state.intervened && previous?.to.value === before.value;
  if (undo) {
    // The same text may occur in several different edits. Never override
    // a real Undo change, even if the earlier words match exactly.
    let pair;
    if (adjacent && input.value === before.value) {
      pair = state.repaired.pop();
      restore(input, pair.from);
    } else {
      pair = { from: view(input), to: before };
      state.size += weight(pair);
      state.intervened = input.value !== previous?.to.value;
    }
    state.afterClear = false;
    state.undone.push(pair);
    // Bound retained text per affected control. On overflow leave the
    // whole sequence to the browser, never replay a partial sequence.
    return state.undone.length + state.repaired.length <= 64 && state.size <= 4 * 1024 * 1024;
  }
  const pair = state.undone.pop();
  if (!pair || before.value !== pair.from.value) return false;
  if (input.value === pair.to.value) {
    state.size -= weight(pair);
  } else {
    const missing = state.afterClear && !before.value && pair.to.value
      && (!input.value || input.value.startsWith('\n') && pair.to.value.includes('\n'));
    if (!missing && !pair.repaired && !adjacent) return false;
    restore(input, pair.to);
    pair.repaired = true;
    state.repaired.push(pair);
    state.intervened = false;
  }
  state.afterClear = Boolean(before.value && !pair.to.value);
  return true;
}

// Redo of a confirmed composition through the last break needs a normal
// native insertion. That insertion consumes later native Redos. Keep their
// observed inverses only while this exact branch is still current, and only
// replay one step on an explicit keyboard Redo when the browser has none.
function replayStep(document, input, state, pair, start) {
  const selection = view(input);
  const next = pair.to;
  input.setSelectionRange(start, selection.value.length);
  if (!writable(document, input) || input.value !== selection.value
    || input.selectionStart !== start || input.selectionEnd !== selection.value.length) return false;
  state.replaying = true;
  try {
    replaceSuffix(sessions.get(document), input, next.value.slice(start));
  } catch {
    // A host can throw after editing. Check the text, never retry.
  } finally {
    state.replaying = false;
  }
  if (!input.isConnected) return false;
  if (input.value !== next.value) {
    if (input.value === selection.value && writable(document, input)) {
      input.setSelectionRange(selection.start, selection.end, selection.direction);
    }
    reportIncomplete(input, selection.value);
    return false;
  }
  if (!writable(document, input)) return false;
  input.setSelectionRange(next.start, next.end, next.direction);
  state.undone.pop();
  state.size -= weight(pair);
  state.afterClear = false;
  state.buffered = next;
  setTimeout(() => { if (state.buffered === next) state.buffered = null; }, 0);
  return true;
}

function watchTextHistory(document, selector, { rows, filter }) {
  const records = new WeakMap(), groups = new WeakSet();
  const group = input => rows && input.closest?.(rows) || input;
  // The browser orders steps across rows. Only store their order here,
  // never a reference to a removed control or its draft. A hidden or
  // replaced row must not be skipped in favour of a later edit.
  let order = [], continuing = false;
  const retire = () => { order = []; continuing = false; };
  const top = input => records.get(input)?.undone.at(-1);
  const candidate = (input, current) => {
    if (top(input)?.ticket === current) return input;
    const container = group(input);
    if (container !== input) {
      for (const row of container.querySelectorAll(selector)) if (top(row)?.ticket === current) return row;
    }
  };
  const visible = input => !input.disabled && !input.readOnly && input.isConnected
    && (!input.getClientRects || input.getClientRects().length > 0);
  const sameGroup = (input, active) => active?.matches?.(selector)
    && group(input) === group(active) && writable(document, active);
  const redo = (event, input, pair, start) => {
    event.preventDefault();
    const state = records.get(input), prior = order;
    if (input !== document.activeElement) input.focus();
    if (order === prior && writable(document, input) && visible(input) && input.value === pair.from.value
      && top(input) === pair && replayStep(document, input, state, pair, start) && order === prior) {
      order.pop();
      continuing = order.length > 0;
    } else {
      records.delete(input);
      retire();
    }
  };
  document.addEventListener('keydown', event => {
    const active = event.target;
    if (!continuing || !order.length || !event.isTrusted || !event.cancelable || event.defaultPrevented
      || event.isComposing || event.keyCode === 229 || event.altKey || event.repeat || !active.matches?.(selector)
      || Boolean(event.ctrlKey) === Boolean(event.metaKey) || !writable(document, active)) return;
    const key = event.key?.toLowerCase();
    if (!(key === 'z' && event.shiftKey || key === 'y' && event.ctrlKey && !event.shiftKey)) return;
    if (document.queryCommandEnabled?.('redo') !== false) return;
    const input = candidate(active, order.at(-1));
    if (!input || !visible(input)) return;
    const pair = top(input);
    if (input.value !== pair.from.value) return retire();
    redo(event, input, pair, pair.to.value.startsWith(pair.from.value) ? pair.from.value.length : 0);
  }, true);
  document.addEventListener('beforeinput', event => {
    const input = event.target;
    if (!history(event) || !event.isTrusted || event.isComposing || event.defaultPrevented
      || !input.matches?.(selector) || !visible(input)) return;
    if (!sameGroup(input, document.activeElement)) return;
    if (!records.has(input) && groups.has(group(input))) records.set(input, newSequence());
    const state = records.get(input);
    if (!state) return;
    const pair = top(input);
    if (event.cancelable && event.inputType === 'historyRedo' && state.commit && pair && pair.ticket === order.at(-1)
      && input.value === pair.from.value && pair.from.value === state.commit.before && pair.to.value === state.commit.after) {
      redo(event, input, pair, state.commit.start);
      return;
    }
    const pending = { event, before: view(input), active: document.activeElement };
    state.pending = pending;
    setTimeout(() => { if (state.pending === pending) state.pending = null; }, 0);
  });
  document.addEventListener('input', event => {
    const input = event.target, state = records.get(input);
    if (state?.replaying || state?.publishing || (state?.buffered && event.isTrusted
      && state.buffered.value === input.value && event.inputType === 'insertText')) return;
    if (!history(event) && !(filter && input.matches?.(filter))) retire();
    if (!state) {
      if (event.isTrusted && !event.isComposing && !history(event) && input.matches?.(selector)
        && writable(document, input) && input.value === '') records.set(input, newSequence());
      return;
    }
    const pending = state.pending;
    state.pending = null;
    // Native history can leave the caret on the starting row even when
    // the event explicitly targets another visible row of the same table.
    const sibling = history(event) && pending && sameGroup(input, pending.active) && visible(input);
    if (!event.isTrusted || (!writable(document, input) && !sibling) || !input.matches?.(selector)) {
      retire();
      return records.delete(input);
    }
    if (!history(event)) {
      state.undone.length = 0;
      state.size = state.repaired.reduce((size, pair) => size + weight(pair), 0);
      state.afterClear = false;
      state.intervened = true;
      return;
    }
    const undo = event.inputType === 'historyUndo';
    if (event.isComposing || !pending || pending.event.defaultPrevented || event.inputType !== pending.event.inputType
      || !observeStep(state, input, pending.before, undo)) {
      retire();
      return records.delete(input);
    }
    if (undo) {
      const ticket = {};
      top(input).ticket = ticket;
      order.push(ticket);
      if (order.length > 64) retire();
    } else {
      order.pop();
      if (!order.length) continuing = false;
    }
  }, true);
  return { records, rememberCommit(input, edit) {
    const state = records.get(input) || newSequence();
    state.commit = { before: edit.before, after: edit.after, start: edit.start };
    records.set(input, state);
    groups.add(group(input));
  } };
}

// The normal keyboard route provides the trusted beforeinput that a
// direct execCommand can skip. Other webviews keep their shortcut bridge.
export function needsHistoryEvent(input) {
  return sessions.get(input.ownerDocument)?.records.has(input) || false;
}

export function protectTextHistory(document, selector, options = {}) {
  if (sessions.has(document) || !/Chrom(?:e|ium)\/\d/.test(document.defaultView?.navigator?.userAgent)
    || !document.queryCommandSupported?.('insertText') || !document.queryCommandSupported('forwardDelete')) return;
  const session = { current: null, replacing: false, ...watchTextHistory(document, selector, options) };
  sessions.set(document, session);

  // Retain at most the latest affected control, weakly. An intervening
  // edit anywhere in the page retires the pair, including another tool.
  document.addEventListener('input', event => {
    if (!session.current) return;
    const input = event.target, edit = session.current.get(input);
    if (edit && session.replacing) {
      // Do not publish a temporary extra break to the draft or a filter.
      if (edit.deleteBreak && input.value === edit.after + '\n') {
        edit.withheld = true;
        event.stopImmediatePropagation();
      } else edit.notified = true;
      return;
    }
    if (edit && event.isTrusted) {
      edit.notified = true;
      if (event.isComposing && edit.composing) return;
      if (event.inputType === 'historyUndo' && !edit.undone && edit.after != null && input.value === edit.before) {
        edit.undone = true;
        input.setSelectionRange(edit.start, edit.before.length, edit.direction);
        return;
      }
      if (event.inputType === 'historyRedo' && edit.undone && input.value === edit.after) {
        edit.undone = false;
        if (!edit.deleteBreak) input.setSelectionRange(edit.after.length, edit.after.length);
        return;
      }
      // Native multiline edits can deliver several input events together.
      if (!edit.undone && input.value === edit.after && event.inputType === 'insertText') return;
    }
    session.current = null;
  }, true);

  // Composition belongs to the IME. Touch neither the provisional text
  // nor the selection. Only a confirmed commit, followed by an exact undo,
  // can be replayed on the author's next native Redo in the same control.
  document.addEventListener('compositionstart', event => {
    const input = event.target;
    session.current = event.isTrusted && input.matches?.(selector) && ending(input)
      ? new WeakMap([[input, { composing: true, before: input.value, start: input.selectionStart,
        direction: input.selectionDirection }]]) : null;
  }, true);
  document.addEventListener('compositionend', event => {
    const input = event.target, edit = session.current?.get(input);
    if (!edit?.composing) return;
    if (!event.data || input.value === edit.before || input.value !== edit.before.slice(0, edit.start) + event.data) {
      session.current = null;
      return;
    }
    edit.composing = false;
    edit.after = input.value;
    session.rememberCommit(input, edit);
  }, true);
  document.addEventListener('beforeinput', event => {
    const input = event.target;
    if (session.replacing || event.defaultPrevented || !event.isTrusted || event.isComposing || !event.cancelable
      || !input.matches?.(selector) || !writable(document, input)) return;
    if (!ending(input)) return;
    const text = event.inputType === 'insertLineBreak' ? '\n'
      : event.inputType === 'insertText' || event.inputType === 'insertFromPaste' ? event.data : null;
    if (typeof text !== 'string') return;
    event.preventDefault();
    replaceTypedText(session, input, text.replace(/\r\n?/g, '\n'));
  });
}
