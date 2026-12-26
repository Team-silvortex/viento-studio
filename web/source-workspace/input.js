import { renderLine } from './syntax.js';
import { t } from '/i18n/index.js';
import { displaySource, sourceFormat, sourceFromInput } from '../../engine/source-text.mjs';

const el = id => document.getElementById(id);
const height = 22;

// Keep the disk representation separate from the LF text used by the
// textarea. Draw only visible rows, with native text during IME composition.
export function setupSourceInput(changed, tokens) {
  const area = el('sourceInput'), numbers = el('lineNumbers');
  const highlight = el('editHighlight');
  let content = '', original = '', baseline = '', reference = '', composing = false;
  let text = '', starts = [0], active = 0, drawn = '';
  let matches = [], at = 0;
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
  function select(line, offset, length = 0) {
    area.setSelectionRange(offset, offset + length);
    area.scrollTop = Math.max(0, (line - 1) * height - area.clientHeight * .35);
    area.scrollLeft = 0;
    cursor(); gutter();
  }
  function find(delta = 0) {
    const query = el('query').value;
    if (!delta) {
      matches = []; at = 0;
      if (query) {
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        for (const match of text.matchAll(new RegExp(escaped, 'giu'))) matches.push(match.index);
      }
    } else if (matches.length) at = (at + delta + matches.length) % matches.length;
    el('matches').textContent = (matches.length ? at + 1 : 0) + '/' + matches.length;
    el('next').disabled = el('previous').disabled = !matches.length;
    if (matches.length) select(indexAt(matches[at]) + 1, matches[at], query.length);
  }
  function render() {
    text = area.value;
    starts = [0];
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
    drawn = '';
    el('encoding').textContent = sourceFormat(content).label;
    cursor(); gutter();
  }
  function input() {
    content = area.value === baseline ? original : sourceFromInput(reference ?? content, area.value);
    if (!el('finder').hidden) {
      el('finder').hidden = true;
      el('findButton').setAttribute('aria-expanded', 'false');
    }
    render();
    changed();
  }
  function load(base, text, line) {
    original = base; baseline = displaySource(base);
    content = text;
    // A select-all deletion must not turn the next CRLF paste into LF.
    reference = sourceFormat(text).mixed ? null : text;
    area.value = displaySource(text);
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
      top: area.scrollTop, left: area.scrollLeft };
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
    select(hit.line, start, hit.text?.length ?? hit.length);
    // Let the native caret scroll horizontally to long, unwrapped matches.
    if (area.scrollWidth > area.clientWidth) {
      const measure = document.createElement('span');
      measure.className = 'measure-match';
      measure.textContent = text.slice(starts[hit.line - 1], start);
      area.parentElement.append(measure);
      area.scrollLeft = Math.max(0, measure.offsetWidth - area.clientWidth * .35);
      measure.remove();
      gutter();
    }
  }
  function insert(text) {
    // Keep browser undo/redo for inserted indentation where supported.
    if (document.execCommand?.('insertText', false, text)) return;
    area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
    input();
  }
  area.onkeydown = event => {
    if (composing || event.isComposing || event.keyCode === 229 || area.readOnly || event.altKey || event.ctrlKey || event.metaKey) return;
    const start = area.selectionStart, end = area.selectionEnd;
    if (event.key === 'Tab') {
      event.preventDefault();
      const text = area.value;
      const indent = /^\t/m.test(text) || !/^ +\S/m.test(text) ? '\t' : '    ';
      if (!event.shiftKey && !text.slice(start, end).includes('\n')) return insert(indent);
      const first = text.slice(0, start).lastIndexOf('\n') + 1;
      const last = end > start && text[end - 1] === '\n' ? end - 1 : end;
      const segment = text.slice(first, last);
      const adjusted = event.shiftKey ? segment.replace(/^(?:\t| {1,4})/gm, '') : segment.replace(/^/gm, indent);
      if (adjusted === segment) return;
      area.setSelectionRange(first, last);
      insert(adjusted);
      area.setSelectionRange(first, first + adjusted.length);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      const prefix = area.value.slice(0, start);
      const indent = /^[\t ]*/.exec(prefix.slice(prefix.lastIndexOf('\n') + 1))[0];
      if (indent) { event.preventDefault(); insert('\n' + indent); }
    }
  };
  area.addEventListener('compositionstart', () => { composing = true; gutter(); changed(); });
  area.addEventListener('compositionend', () => { composing = false; input(); });
  area.oninput = input;
  area.onscroll = gutter;
  area.onselect = area.onkeyup = area.onclick = cursor;
  new ResizeObserver(gutter).observe(area);
  return { load, find, cursor, caret, render, position, restore, highlightMatch, focus: () => area.focus(), lock: busy => { area.readOnly = busy; },
    reset() {
      original = baseline = content = text = reference = drawn = area.value = '';
      composing = false; matches = []; starts = [0]; active = 0;
      highlight.replaceChildren();
    },
    get content() { return content; }, get composing() { return composing; } };
}
