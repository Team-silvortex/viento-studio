import { bindTextControl } from '../modules/app-keyboard.js';
import { resetHistoryTool } from '../modules/app-editor-history.js';
import { t } from '/i18n/index.js';
import { createSourceLineIndex } from '../../engine/source-position.mjs';
import { displaySource } from '../../engine/source-text.mjs';
import { findSourceOffsets } from '../../engine/source-workspace.mjs';
import { node, renderLine } from './syntax.js';

const el = id => document.getElementById(id);
const rowLimit = 4000;
export function setupReader(read, errorText, { beforeNavigate, onSelection, onEdit, editor, profile }) {
  let loaded = null, pendingHit, caret;
  let project, entries = [], selected, kind = 'all', generation = 0, limit = 300;
  let lines = [], matches = [], at = 0, marked, note = null;
  let display, positionsByLine, editHit, findRange;
  const back = [], forward = [], links = new Map(), positions = new Map();
  const fileList = el('files'), pane = el('sourcePane'), code = el('code');
  const kinds = Object.keys(profile.kinds);
  for (const kind of kinds) {
    if (!profile.kinds[kind].label) continue;
    const button = node('button', '');
    button.dataset.kind = kind;
    button.setAttribute('aria-pressed', 'false');
    el('kinds').append(button);
  }
  function directory() {
    const filter = el('filter').value.trim().toLowerCase();
    const visible = entries.filter(({ file }) => (kind === 'all' || file.kind === kind) && file.path.toLowerCase().includes(filter));
    el('fileCount').textContent = String(visible.length);
    const fragment = document.createDocumentFragment();
    let parent = '';
    for (const { file, index } of visible.slice(0, limit)) {
      const end = file.path.lastIndexOf('/') + 1;
      const folder = file.path.slice(0, end);
      if (parent !== folder && folder) fragment.append(node('div', folder, 'folder'));
      parent = folder;
      const button = node('button', '', 'file');
      button.title = file.path;
      button.dataset.index = index;
      button.dataset.kind = file.kind;
      button.setAttribute('aria-current', String(selected === file));
      const icon = node('i', profile.kinds[file.kind]?.icon ?? '·');
      icon.setAttribute('aria-hidden', 'true');
      button.append(icon, node('span', file.path.slice(end), 'leaf'));
      button.addEventListener('click', () => navigate(file));
      fragment.append(button);
    }
    if (!visible.length) fragment.append(node('p', t('没有匹配的文件')));
    if (visible.length > limit) {
      const more = node('button', t('显示更多文件'), 'quiet');
      more.addEventListener('click', () => { limit += 300; directory(); });
      fragment.append(more);
    }
    fileList.replaceChildren(fragment);
  }

  function displayIndex() {
    return positionsByLine ??= createSourceLineIndex(display, { skipBom: false });
  }
  const highlights = globalThis.CSS?.highlights;
  const matchName = 'viento-source-match';
  function clearMatch() {
    if (findRange) highlights?.delete(matchName);
    findRange = null;
  }
  function selectRange(range) {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    highlights?.delete(matchName);
  }
  function selectedLine() {
    return editHit?.line || Number(marked?.dataset.line) || undefined;
  }
  function jump(line, scroll = true) {
    clearMatch();
    editHit = null;
    if (caret?.line !== line) caret = null;
    marked?.classList.remove('focus');
    marked = null;
    if (!line || line > lines.length) return;
    if (lines.length <= rowLimit) {
      marked = code.children[line - 1];
      marked.classList.add('focus');
    } else {
      // Avoid allocating a DOM node per line for generated text resources.
      const { start, end } = displayIndex().lineRange(line);
      marked = node('span', display.slice(start, end), 'focus');
      marked.dataset.line = line;
      code.replaceChildren(display.slice(0, start), marked, display.slice(end));
    }
    if (!scroll) return;
    pane.scrollTop += marked.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight * 0.36;
    pane.scrollLeft = 0;
  }
  function selectMatch(row, hit) {
    const nodes = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let start = hit.offset + (lines.length <= rowLimit && hit.line === 1 && row.textContent.startsWith('\ufeff') ? 1 : 0);
    let end = Math.min(row.textContent.length, start + (hit.text?.length ?? hit.length));
    const range = document.createRange();
    for (let text = nodes.nextNode(); text; text = nodes.nextNode()) {
      if (start >= 0 && (start < text.length || start === end && start === text.length)) range.setStart(text, start);
      if (end <= text.length) {
        range.setEnd(text, end);
        if (hit.text !== undefined && range.toString() !== hit.text) return;
        // A native selection outside a focused input can consume its
        // next keystroke. Paint the match without moving the query caret.
        // Older hosts still mark the row until Find closes.
        if (document.activeElement?.matches('input, textarea')) {
          if (highlights && globalThis.Highlight) highlights.set(matchName, new Highlight(range));
        } else selectRange(range);
        // F4 can land in the reader when all draft tabs are occupied.
        // Keep the verified occurrence for Edit after a tab is freed.
        editHit = hit;
        findRange = range;
        pane.scrollLeft += range.getBoundingClientRect().left - pane.getBoundingClientRect().left - pane.clientWidth * .35;
        return;
      }
      start -= text.length;
      end -= text.length;
    }
  }
  function find(delta = 0) {
    if (editor()?.active) return editor().find(delta);
    const query = el('query').value;
    if (!delta) {
      display ??= displaySource(loaded.content);
      matches = findSourceOffsets(display, query);
      at = 0;
    } else if (matches.length) at = (at + delta + matches.length) % matches.length;
    el('matches').textContent = (matches.length ? at + 1 : 0) + '/' + matches.length;
    el('next').disabled = el('previous').disabled = !matches.length;
    // A miss must not reset the line used by Edit and Lese proposals.
    const selected = window.getSelection();
    if (findRange && selected?.rangeCount && selected.getRangeAt(0) === findRange) selected.removeAllRanges();
    if (findRange) {
      // The default edit action selects a whole line. After a miss, leave
      // an insertion point at the end of the previously verified match.
      const offset = editHit.offset + (editHit.text?.length ?? editHit.length);
      editHit = { line: editHit.line, offset, length: 0 };
      caret = { line: editHit.line, column: offset + 1 };
      clearMatch();
    }
    if (!matches.length) return;
    const start = matches[at], { line, column } = displayIndex().position(start);
    jump(line);
    caret = { line, column };
    selectMatch(marked, { line, offset: column - 1, text: display.slice(start, start + query.length) });
  }
  function finder(open) {
    el('finder').hidden = !open;
    el('findButton').setAttribute('aria-expanded', String(open));
    if (open) { el('query').select(); el('query').focus(); find(); }
  }
  function annotate() {
    el('sourceNote').textContent = note?.() || '';
    el('sourceNote').hidden = !note;
  }
  async function select(file, line, restore, hit) {
    const serial = ++generation;
    pendingHit = hit;
    selected = file;
    loaded = caret = null;
    matches = [];
    clearMatch();
    display = positionsByLine = editHit = null;
    const index = project?.files.indexOf(file);
    onSelection(index);
    finder(false);
    el('findButton').disabled = true;
    el('path').textContent = el('path').title = file?.path || '';
    lines = []; marked = null;
    code.replaceChildren();
    pane.scrollTop = pane.scrollLeft = 0;
    fileList.querySelector('[aria-current=true]')?.setAttribute('aria-current', 'false');
    fileList.querySelector('[data-index="' + index + '"]')?.setAttribute('aria-current', 'true');
    if (!file?.readable) {
      note = file ? () => t('此资源仅显示文件信息。') + '\n\n' + file.path + '\n' + file.bytes + ' B\nSHA-256  ' + file.sha256 : null;
      annotate();
      return;
    }
    note = () => t('正在读取源码…'); annotate();
    try {
      const cached = editor()?.cached(file.path, project.snapshotId);
      const result = cached ?? await read({ snapshotId: project.snapshotId, index });
      if (serial !== generation) return;
      if (result.path !== file.path || result.snapshotId !== project.snapshotId || result.index !== index) throw Error();
      const content = result.content;
      lines = content.split(/\r\n?|\n/);
      if (lines.length > rowLimit) {
        display = displaySource(content);
        code.textContent = display;
      } else {
        const fragment = document.createDocumentFragment();
        lines.forEach((text, i) => {
          const row = node('span', '', 'row');
          row.dataset.line = i + 1;
          if (content.length < 150000) renderLine(row, text, links, profile.tokens);
          else row.textContent = text;
          fragment.append(row);
        });
        code.append(fragment);
      }
      note = null; annotate();
      loaded = result;
      el('findButton').disabled = false;
      if (line) jump(line);
      // An in-flight F4 read may complete after the user has returned
      // to the search form. Show the line without taking the caret back.
      if (hit && hit !== pendingHit) hit = null;
      if (cached || hit) editor()?.resume(restore ? undefined : line, hit);
      if (hit && !editor()?.active && marked) selectMatch(marked, hit);
      onSelection(index);
      if (restore) { pane.scrollTop = restore.top; pane.scrollLeft = restore.left; }
    } catch (error) {
      if (serial === generation) {
        loaded = null;
        note = () => errorText(error.code);
        annotate();
        onSelection();
      }
    }
  }
  function setKind(value, count = 300) {
    kind = value; limit = count;
    for (const button of el('kinds').children) button.setAttribute('aria-pressed', String(button.dataset.kind === value));
    directory(); fileList.scrollTop = 0;
  }
  // History belongs to the current snapshot. Keep only view positions,
  // never source bodies or a path to be resolved by the local filesystem.
  function updateHistory() {
    el('back').disabled = !back.length;
    el('forward').disabled = !forward.length;
  }
  function remember(stack) {
    if (!selected) return;
    stack.push({ file: selected, kind, filter: el('filter').value, limit, listTop: fileList.scrollTop,
      top: pane.scrollTop, left: pane.scrollLeft, line: selectedLine() });
    if (stack.length > 50) stack.shift();
  }
  function travel(from, to) {
    if (!from.length || beforeNavigate(() => travel(from, to))) return;
    const entry = from.pop();
    if (!entry) return;
    remember(to);
    resetHistoryTool(el('filter'), entry.filter);
    setKind(entry.kind, entry.limit);
    fileList.scrollTop = entry.listTop;
    updateHistory();
    void select(entry.file, entry.line, entry);
  }
  function navigate(file, revealInList = false, line, internal = false, hit) {
    if (!file || !internal && beforeNavigate(() => navigate(file, revealInList, line, false, hit))) return;
    if (file !== selected || line) {
      remember(back);
      forward.length = 0;
      updateHistory();
    }
    if (revealInList) {
      resetHistoryTool(el('filter'));
      const position = entries.findIndex(item => item.file === file);
      setKind('all', Math.max(300, position + 1));
    }
    const pending = select(file, line, null, hit);
    if (revealInList) fileList.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' });
    return pending;
  }
  function reveal(path, line, internal = false, hit) {
    return navigate(project?.files[positions.get(path)], true, line, internal, hit);
  }
  el('back').onclick = () => travel(back, forward);
  el('forward').onclick = () => travel(forward, back);
  // Reader rows are separate elements, so Range.toString() can omit
  // blank lines. Resolve both ends against the same LF text as the editor.
  function sourceOffset(container, offset) {
    if (container === code) {
      if (lines.length <= rowLimit) return offset === lines.length ? display.length : displayIndex().lineRange(offset + 1).start;
      let total = 0;
      for (let i = 0; i < offset; i++) total += code.childNodes[i].textContent.length;
      return total;
    }
    if (lines.length > rowLimit && container.parentNode === code && container.nodeType === Node.TEXT_NODE) {
      // One plain text node, or a prefix and suffix around a marked row.
      return (container === code.firstChild ? 0 : display.length - container.length) + offset;
    }
    const row = (container.nodeType === Node.TEXT_NODE ? container.parentElement : container)?.closest('[data-line]');
    if (!row) return;
    const before = document.createRange();
    before.selectNodeContents(row);
    before.setEnd(container, offset);
    const line = Number(row.dataset.line);
    const bom = line === 1 && lines.length <= rowLimit && loaded.content.startsWith('\ufeff') ? 1 : 0;
    return displayIndex().lineRange(line).start + Math.max(0, before.toString().length - bom);
  }
  function sourceCaret() {
    const selected = window.getSelection();
    if (!loaded || editor()?.active || !selected?.rangeCount) return;
    const range = selected.getRangeAt(0);
    const insideStart = code.contains(range.startContainer), insideEnd = code.contains(range.endContainer);
    if ((!insideStart && !insideEnd) || (range.collapsed && range.startContainer === code)) return;
    display ??= displaySource(loaded.content);
    // A drag can finish on the header or footer. Clip the ordered range
    // to this file, even if the pointer skipped the final line entirely.
    const start = insideStart ? sourceOffset(range.startContainer, range.startOffset) : 0;
    if (start === undefined) return;
    caret = displayIndex().position(start);
    if (range === findRange && !range.collapsed) return caret;
    // A keyboard collapse inside the reader ends a selection. A focus
    // change to the Edit button must not erase it before the handoff.
    if (range.collapsed && (!editHit || document.activeElement !== pane)) return caret;
    const end = insideEnd ? sourceOffset(range.endContainer, range.endOffset) : display.length;
    if (end === undefined || end < start) return caret;
    const backward = !range.collapsed && selected.anchorNode === range.endContainer && selected.anchorOffset === range.endOffset;
    editHit = { line: caret.line, offset: caret.column - 1, length: end - start,
      direction: backward ? 'backward' : 'forward' };
    clearMatch();
    // Painting another long row here would destroy the live selection.
    if (Number(marked?.dataset.line) !== caret.line) marked?.classList.remove('focus');
    return caret;
  }
  document.addEventListener('selectionchange', sourceCaret);
  function clickedLine(target) {
    if (lines.length <= rowLimit) return Number(target.closest('.row')?.dataset.line);
    const position = sourceCaret();
    if (position) caret = position;
    return position?.line;
  }
  code.addEventListener('click', event => {
    const index = event.target.closest('button[data-reference]')?.dataset.reference;
    if (index !== undefined) navigate(project?.files[Number(index)], true);
    else if (window.getSelection()?.isCollapsed === false) sourceCaret();
    else {
      const line = clickedLine(event.target);
      if (line) jump(line, false);
    }
  });
  code.addEventListener('dblclick', event => {
    const line = clickedLine(event.target);
    if (!line || event.target.closest('.reference')) return;
    sourceCaret();
    if (!editHit || window.getSelection()?.isCollapsed) jump(line, false);
    onEdit();
  });
  function translate() {
    directory(); annotate();
    for (const button of el('kinds').children) {
      const spec = profile.kinds[button.dataset.kind];
      if (spec) button.textContent = spec.label();
    }
    el('counts').textContent = project ? profile.counts(project) : '';
  }
  bindTextControl(el('filter'), null, { input: () => setKind(kind) });
  for (const button of el('kinds').children) button.addEventListener('click', () => setKind(button.dataset.kind));
  function dismissFind() {
    finder(false);
    if (editor()?.active) editor().focus();
    else {
      el('findButton').focus();
      if (findRange && code.contains(findRange.startContainer)) selectRange(findRange);
    }
  }
  el('findButton').onclick = () => el('finder').hidden ? finder(true) : dismissFind();
  el('hideFind').onclick = dismissFind;
  let composingQuery = false;
  const endQueryComposition = () => { composingQuery = false; };
  el('previous').onclick = () => find(-1);
  el('next').onclick = () => find(1);
  const findKey = event => {
    if (event.defaultPrevented || composingQuery || event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && event.target === el('query')) { event.preventDefault(); find(event.shiftKey ? -1 : 1); }
    if (event.key === 'Escape') { event.preventDefault(); dismissFind(); }
  };
  el('finder').addEventListener('keydown', findKey);
  bindTextControl(el('query'), endQueryComposition, {
    input: () => find(),
    compositionstart: () => { composingQuery = true; },
    compositionend: endQueryComposition, blur: endQueryComposition,
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || composingQuery || event.isComposing || event.keyCode === 229 || document.querySelector('dialog[open]')) return;
    if (event.altKey && !event.ctrlKey && !event.metaKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      el(event.key === 'ArrowLeft' ? 'back' : 'forward').click();
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'f' && !el('findButton').disabled) {
      event.preventDefault(); finder(true);
    }
  });
  return {
    owns: (index, path) => project?.files[index]?.readable && project.files[index].path === path,
    cancelHit() { pendingHit = null; },
    translate, reveal, closeFind: () => finder(false),
    get editHit() { return editHit; },
    caret: () => caret ?? { line: selectedLine() || 1, column: 1 },
    selection: () => loaded && { ...loaded, line: selectedLine() || 1 },
    load(next, focus) {
      const previous = selected?.path;
      project = next;
      selected = null;
      back.length = forward.length = 0;
      updateHistory();
      links.clear(); positions.clear();
      entries = (project?.files || []).map((file, index) => {
        positions.set(file.path, index);
        for (const ref of profile.references?.(file, project) ?? []) links.set(ref, index);
        return { file, index };
      });
      if (profile.groupByKind) entries.sort((a, b) => kinds.indexOf(a.file.kind) - kinds.indexOf(b.file.kind));
      translate();
      const desired = focus?.path || previous;
      if (entries.length) {
        const first = profile.initial?.(project) || entries.find(row => row.file.readable)?.file.path || entries[0].file.path;
        reveal(positions.has(desired) ? desired : first, focus?.line, true);
      } else {
        void select(null);
        if (project) { note = profile.empty; annotate(); }
      }
    },
  };
}
