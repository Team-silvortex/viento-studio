import { bindEditorHistory } from '../modules/app-editor-history.js';
import { trackInputComposition } from '../modules/app-keyboard.js';
import { renderLine } from './syntax.js';
import { insertNativeText, protectTextHistory } from '../modules/app-native-text.js';
import { t } from '/i18n/index.js';
import { displaySource, sourceFormat, sourceFromInput } from '../../engine/source-text.mjs';
import { findSourceOffsets } from '../../engine/source-workspace.mjs';
import { planSourceIndentation } from '../../engine/source-indentation.mjs';

const el = id => document.getElementById(id);
const height = 22;

// Keep the disk representation separate from the LF text used by the
// textarea. Draw only visible rows, with native text during IME composition.
export function setupSourceInput(changed, tokens) {
  trackInputComposition(document);
  bindEditorHistory(document, {
    drafts: '#sourceInput', tools: '#query, #filter, #searchText, #searchPath, #replacement',
  });
  protectTextHistory(document, '#sourceInput');
  let area = el('sourceInput');
  const numbers = el('lineNumbers');
  const highlight = el('editHighlight');
  let content = '', original = '', baseline = '', reference = '', composing = false;
  let loaded = '', loadedView = '', lineEnding;
  let text = '', starts = [0], active = 0, drawn = '';
  let matches = [], at = 0, findSelection;
  function indexAt(offset) {
    let left = 0, right = starts.length;
    while (right - left > 1) {
      const mid = (left + right) >> 1;
      if (starts[mid] > offset) right = mid;
      else left = mid;
    }
    return left;
  }
  function activeRow() {
    numbers.parentNode.style.setProperty('--active-row', (12 + active * height - area.scrollTop) + 'px');
  }
  function gutter() {
    const top = Math.max(0, Math.floor((area.scrollTop - 12) / height));
    const count = Math.min(Math.max(0, starts.length - top), Math.ceil(area.clientHeight / height) + 2);
    const offset = top * height - area.scrollTop;
    numbers.style.transform = 'translateY(' + offset + 'px)';
    activeRow();
    highlight.hidden = composing || text.length > 150000 || !count;
    highlight.style.transform = 'translate(' + (-area.scrollLeft) + 'px,' + offset + 'px)';
    const id = [top, count, highlight.hidden].join(':');
    if (drawn === id) return;
    drawn = id;
    numbers.textContent = Array.from({ length: count }, (_, i) => top + i + 1).join('\n');
    const fragment = document.createDocumentFragment();
    if (!highlight.hidden) for (let i = top; i < top + count; i++) {
      const row = document.createElement('div');
      renderLine(row, text.slice(starts[i], i + 1 < starts.length ? starts[i + 1] - 1 : text.length), undefined, tokens);
      fragment.append(row);
    }
    highlight.replaceChildren(fragment);
  }
  function cursor() {
    const start = area.selectionDirection === 'backward' ? area.selectionStart : area.selectionEnd;
    active = indexAt(start);
    activeRow();
    const line = active + 1;
    const column = 1 + Array.from(text.slice(starts[active], start)).length;
    el('caret').textContent = t('第 {0} 行，第 {1} 列', line, column);
    return line;
  }
  function select(line, offset, length = 0, direction) {
    area.setSelectionRange(offset, offset + length, direction);
    const row = direction === 'forward' ? indexAt(offset + length) : line - 1;
    area.scrollTop = Math.max(0, row * height - area.clientHeight * .35);
    area.scrollLeft = 0;
    cursor(); gutter();
  }
  function find(delta = 0) {
    const query = el('query').value;
    if (!delta) {
      matches = findSourceOffsets(text, query); at = 0;
    } else if (matches.length) at = (at + delta + matches.length) % matches.length;
    el('matches').textContent = (matches.length ? at + 1 : 0) + '/' + matches.length;
    el('next').disabled = el('previous').disabled = !matches.length;
    if (matches.length) {
      const row = indexAt(matches[at]);
      highlightMatch({ line: row + 1, offset: matches[at] - starts[row], length: query.length });
      findSelection = { start: area.selectionStart, end: area.selectionEnd };
    } else if (findSelection) {
      // Do not let typing after a miss replace an obsolete match. An
      // author selection made in the editor belongs to the author.
      if (area.selectionStart === findSelection.start && area.selectionEnd === findSelection.end
        && area.selectionDirection !== 'backward') {
        area.setSelectionRange(findSelection.end, findSelection.end);
        cursor();
      }
      findSelection = null;
    }
  }
  function render() {
    text = area.value;
    starts = [0];
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
    drawn = '';
    el('encoding').textContent = sourceFormat(lineEnding && !text.includes('\n') ? content + lineEnding : content).label;
    cursor(); gutter();
  }
  function input() {
    findSelection = null;
    // Undo returns to the draft mounted in this control. A restored draft
    // and the file can look identical while their BOM or line endings differ.
    const value = area.value;
    content = value === loadedView ? loaded : value === baseline ? original : sourceFromInput(reference ?? content, value, original);
    if (!el('finder').hidden) {
      el('finder').hidden = true;
      el('findButton').setAttribute('aria-expanded', 'false');
    }
    render();
    changed();
  }
  function load(base, draft, line, savedEnding) {
    findSelection = null;
    original = base; baseline = displaySource(base);
    loaded = content = draft;
    loadedView = draft === base ? baseline : displaySource(draft);
    // A single-line draft no longer carries an example of its separator.
    // Retain the tab's preference, including when all text was deleted.
    const format = sourceFormat(draft), hasBreaks = /[\r\n]/.test(draft);
    lineEnding = format.mixed ? undefined : hasBreaks ? format.first : savedEnding ?? sourceFormat(base).first;
    reference = format.mixed ? null : hasBreaks ? draft : draft + lineEnding;
    area.value = loadedView;
    composing = false;
    render();
    area.focus();
    const target = Math.max(1, Math.min(starts.length, line));
    const start = starts[target - 1];
    const end = area.value.indexOf('\n', start);
    select(target, start, (end === -1 ? area.value.length : end) - start);
  }
  function caret() {
    const start = area.selectionStart, row = indexAt(start);
    return { line: row + 1, column: start - starts[row] + 1 };
  }
  function position() {
    return { line: active + 1, start: area.selectionStart, end: area.selectionEnd, direction: area.selectionDirection,
      top: area.scrollTop, left: area.scrollLeft, lineEnding };
  }
  function restore(saved) {
    area.setSelectionRange(saved.start, saved.end, saved.direction);
    area.scrollTop = saved.top;
    area.scrollLeft = saved.left;
    cursor(); gutter();
  }
  function highlightMatch(hit) {
    const start = starts[hit.line - 1] + hit.offset;
    if (!Number.isSafeInteger(start) || hit.text !== undefined && !text.startsWith(hit.text, start)) return;
    select(hit.line, start, hit.text?.length ?? hit.length, hit.direction);
    // Manual ranges can span multiple rows. Use the same active end on
    // both axes. A Find result still reveals the start of its match.
    if (area.scrollWidth > area.clientWidth) {
      const measure = document.createElement('span');
      measure.className = 'measure-match';
      const target = hit.direction === 'forward' ? area.selectionEnd : start;
      measure.textContent = text.slice(starts[indexAt(target)], target);
      area.parentElement.append(measure);
      area.scrollLeft = Math.max(0, measure.offsetWidth - area.clientWidth * .35);
      measure.remove();
      gutter();
    }
  }
  function insert(replacement) {
    const owner = area, before = area.value, { selectionStart: start, selectionEnd: end } = area;
    const owns = () => owner === area && !area.readOnly && !composing && document.activeElement === owner;
    if (!owns()) return false;
    // Some hosts deliver input but report false. Never insert twice, or
    // follow a synchronous change of tab into the new control.
    const applied = insertNativeText(document, owner, replacement);
    if (!owns()) return false;
    if (!applied && area.value === before && area.selectionStart === start && area.selectionEnd === end) {
      area.setRangeText(replacement, start, end, 'end');
    }
    if (text !== area.value) input();
    return owns() && area.value === before.slice(0, start) + replacement + before.slice(end);
  }
  function keydown(event) {
    if (event.defaultPrevented || composing || event.isComposing || event.keyCode === 229
      || area.readOnly || event.altKey || event.ctrlKey || event.metaKey || document.activeElement !== area) return;
    const start = area.selectionStart, end = area.selectionEnd;
    if (event.key === 'Tab') {
      event.preventDefault();
      const before = area.value, tabs = /^\t/m.test(before) || !/^ +\S/m.test(before);
      if (!event.shiftKey && start === end) return insert(tabs ? '\t' : '    ');
      // Opening a file selects a whole line. Indent it like any other
      // selection, even when it contains no line break.
      const owner = area, direction = area.selectionDirection;
      let plan;
      try {
        plan = planSourceIndentation({ text: before, selectionStart: start, selectionEnd: end, selectionDirection: direction,
          action: event.shiftKey ? 'outdent' : 'indent', indent: tabs ? 'tab' : 'spaces-4' });
      } catch (error) {
        if (error.errorCode === 'source_indentation_invalid') return;
        throw error;
      }
      if (!plan.changed) return;
      owner.setSelectionRange(plan.start, plan.end);
      if (owner !== area || area.value !== before || area.selectionStart !== plan.start || area.selectionEnd !== plan.end) return;
      if (insert(plan.replacement)) {
        owner.setSelectionRange(plan.selectionStart, plan.selectionEnd, plan.selectionDirection);
        cursor();
      } else if (owner === area && area.value === before) owner.setSelectionRange(start, end, direction);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      const prefix = area.value.slice(0, start);
      const indent = /^[\t ]*/.exec(prefix.slice(prefix.lastIndexOf('\n') + 1))[0];
      if (indent) { event.preventDefault(); insert('\n' + indent); }
    }
  }
  const resize = new ResizeObserver(gutter);
  let handlers;
  function attach() {
    handlers = new AbortController();
    const events = { keydown, input, scroll: gutter, select: cursor, keyup: cursor, click: cursor,
      focus() { findSelection = null; },
      compositionstart() { composing = true; gutter(); changed(); },
      compositionend() { composing = false; input(); },
    };
    for (const [type, handler] of Object.entries(events)) area.addEventListener(type, handler, { signal: handlers.signal });
    resize.observe(area);
  }
  attach();
  return { load, find, cursor, caret, render, position, restore, highlightMatch, focus: () => area.focus(), lock: busy => { area.readOnly = busy; },
    reset() {
      // WebKit can replay a detached control's history if we reinsert it.
      // A different file gets its own control, even for identical text.
      handlers.abort();
      resize.unobserve(area);
      const next = area.cloneNode(false);
      original = baseline = content = text = reference = loaded = loadedView = drawn = next.value = '';
      lineEnding = undefined;
      area.replaceWith(next);
      area = next;
      composing = false; matches = []; findSelection = null; starts = [0]; active = 0;
      highlight.replaceChildren();
      attach();
    },
    get content() { return content; }, get composing() { return composing; } };
}
