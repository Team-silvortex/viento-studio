import { t } from '/i18n/index.js';
import { node, renderLine } from './syntax.js';

const el = id => document.getElementById(id);
export function setupReader(read, errorText, { beforeNavigate, onSelection, onEdit, editor, profile }) {
  let loaded = null, pendingHit, caret;
  let project, entries = [], selected, kind = 'all', generation = 0, limit = 300;
  let lines = [], matches = [], at = 0, marked, note = null;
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

  function jump(line, scroll = true) {
    if (caret?.line !== line) caret = null;
    marked?.classList.remove('focus');
    marked = null;
    if (!line || line > lines.length) return;
    if (lines.length <= 4000) {
      marked = code.children[line - 1];
      marked.classList.add('focus');
    } else {
      // Avoid allocating a DOM node per line for generated text resources.
      code.replaceChildren(lines.slice(0, line - 1).join('\n') + (line > 1 ? '\n' : ''));
      marked = node('span', lines[line - 1], 'focus');
      marked.dataset.line = line;
      code.append(marked, '\n' + lines.slice(line).join('\n'));
    }
    if (!scroll) return;
    pane.scrollTop += marked.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight * 0.36;
    pane.scrollLeft = 0;
  }
  function selectMatch(row, hit) {
    const nodes = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let start = hit.offset + (hit.line === 1 && row.textContent.startsWith('\ufeff') ? 1 : 0);
    let end = Math.min(row.textContent.length, start + (hit.text?.length ?? hit.length));
    const range = document.createRange();
    for (let text = nodes.nextNode(); text; text = nodes.nextNode()) {
      if (start >= 0 && (start < text.length || start === end && start === text.length)) range.setStart(text, start);
      if (end <= text.length) {
        range.setEnd(text, end);
        if (hit.text !== undefined && range.toString() !== hit.text) return;
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        pane.scrollLeft += range.getBoundingClientRect().left - pane.getBoundingClientRect().left - pane.clientWidth * .35;
        return;
      }
      start -= text.length;
      end -= text.length;
    }
  }
  function find(delta = 0) {
    if (editor()?.active) return editor().find(delta);
    if (!delta) {
      const query = el('query').value.toLowerCase();
      matches = [];
      if (query) lines.forEach((line, index) => { if (line.toLowerCase().includes(query)) matches.push(index + 1); });
      at = 0;
    } else if (matches.length) at = (at + delta + matches.length) % matches.length;
    el('matches').textContent = (matches.length ? at + 1 : 0) + '/' + matches.length;
    el('next').disabled = el('previous').disabled = !matches.length;
    jump(matches[at]);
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
    onSelection();
    finder(false);
    el('findButton').disabled = true;
    el('path').textContent = el('path').title = file?.path || '';
    lines = []; marked = null;
    code.replaceChildren();
    pane.scrollTop = pane.scrollLeft = 0;
    const index = project?.files.indexOf(file);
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
      if (lines.length > 4000) code.textContent = content;
      else {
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
      onSelection();
      if (restore) { pane.scrollTop = restore.top; pane.scrollLeft = restore.left; }
    } catch (error) {
      if (serial === generation) { note = () => errorText(error.code); annotate(); }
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
      top: pane.scrollTop, left: pane.scrollLeft, line: Number(marked?.dataset.line) || undefined });
    if (stack.length > 50) stack.shift();
  }
  function travel(from, to) {
    if (!from.length || beforeNavigate(() => travel(from, to))) return;
    const entry = from.pop();
    if (!entry) return;
    remember(to);
    el('filter').value = entry.filter;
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
      el('filter').value = '';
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
  document.addEventListener('selectionchange', () => {
    const selected = window.getSelection();
    if (!loaded || editor()?.active || !selected?.rangeCount) return;
    const range = selected.getRangeAt(0);
    const row = range.startContainer.parentElement?.closest('[data-line]');
    if (!row && lines.length > 4000 && code.contains(range.startContainer)) {
      const prefix = document.createRange();
      prefix.selectNodeContents(code);
      prefix.setEnd(range.startContainer, range.startOffset);
      const text = prefix.toString().replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
      let line = 1;
      for (const char of text) if (char === '\n') line++;
      caret = { line, column: text.length - text.lastIndexOf('\n') };
      return;
    }
    if (!row || !code.contains(row)) return;
    const before = document.createRange();
    before.selectNodeContents(row);
    before.setEnd(range.startContainer, range.startOffset);
    const line = Number(row.dataset.line), text = before.toString();
    caret = { line, column: (line === 1 ? text.replace(/^\ufeff/, '') : text).length + 1 };
  });
  code.addEventListener('click', event => {
    const index = event.target.closest('button[data-reference]')?.dataset.reference;
    if (index !== undefined) navigate(project?.files[Number(index)], true);
    else {
      const row = event.target.closest('.row');
      if (row && !window.getSelection()?.toString()) jump(Number(row.dataset.line), false);
    }
  });
  code.addEventListener('dblclick', event => {
    const row = event.target.closest('.row');
    if (!row || event.target.closest('.reference')) return;
    jump(Number(row.dataset.line), false);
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
  el('filter').addEventListener('input', () => setKind(kind));
  for (const button of el('kinds').children) button.addEventListener('click', () => setKind(button.dataset.kind));
  el('findButton').onclick = () => finder(el('finder').hidden);
  function dismissFind() {
    finder(false);
    if (editor()?.active) editor().focus();
    else el('findButton').focus();
  }
  el('hideFind').onclick = dismissFind;
  el('query').oninput = () => find();
  el('previous').onclick = () => find(-1);
  el('next').onclick = () => find(1);
  el('query').onkeydown = event => {
    if (event.key === 'Enter') { event.preventDefault(); find(event.shiftKey ? -1 : 1); }
    if (event.key === 'Escape') { event.preventDefault(); dismissFind(); }
  };
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229 || document.querySelector('dialog[open]')) return;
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
    caret: () => caret ?? { line: Number(marked?.dataset.line) || 1, column: 1 },
    selection: () => loaded && { ...loaded, line: Number(marked?.dataset.line) || 1 },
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
