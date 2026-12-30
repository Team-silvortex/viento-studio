import { bindTextControl } from '../modules/app-keyboard.js';
import { t } from '/i18n/index.js';
import { WORKSPACE_LIMITS } from '../../engine/source-contract.mjs';
import { node } from './syntax.js';

const el = id => document.getElementById(id);
const hitIds = rows => rows.map(row => row.id);
const check = (input, selected, total) => {
  input.checked = selected > 0 && selected === total;
  input.indeterminate = selected > 0 && selected < total;
};
const pressed = id => el(id).getAttribute('aria-pressed') === 'true';

// Search owns transient selection only. The editor owns all buffers and the
// host resolves indexed hits afresh before returning any candidate text.
export function setupProjectSearch({ reader, state, editor, post, request, errorText, haltReads, profile, showPane }) {
  let result, active, code, stale = false, current = -1, controls = [], open = false;
  const selected = new Set(), list = el('searchHits');
  function query() {
    return { text: el('searchText').value, path: el('searchPath').value,
      matchCase: pressed('matchCase'), wholeWord: pressed('wholeWord') };
  }
  function cancel() {
    reader.cancelHit();
    active?.controller.abort();
    active = null;
  }
  function clear(changed = false) {
    cancel();
    current = -1;
    result = code = null;
    stale = changed;
    controls = [];
    selected.clear();
    list.replaceChildren();
  }
  function valid(item, context) {
    return item.revision === context.revision && item.snapshotId === context.snapshotId && item.reviewId === context.reviewId;
  }
  function selection() {
    const hits = result?.hits ?? [];
    const count = hits.length;
    const writable = state().canEdit && !state().running;
    const blocked = Boolean(active || editor.busy || editor.unresolved || state().busy);
    el('searchActions').hidden = !count || !writable;
    el('allHits').hidden = !count || !writable;
    el('nextHit').hidden = el('previousHit').hidden = !count;
    if (!count) return;
    check(el('allHits'), selected.size, count);
    el('allHits').disabled = blocked;
    for (const { field, ids } of controls) {
      field.hidden = !writable;
      field.disabled = blocked;
      check(field, ids.reduce((n, id) => n + Number(selected.has(id)), 0), ids.length);
    }
    const remove = !el('replacement').value;
    const files = new Set([...selected].map(id => hits[id].index)).size;
    const overflow = files > WORKSPACE_LIMITS.files;
    el('selectionCount').textContent = overflow ? t('已选 {0} 个文件，每批最多 {1} 个。', files, WORKSPACE_LIMITS.files)
      : remove ? t('已选 {0} 处，留空将删除', selected.size) : t('已选择 {0} 处', selected.size);
    el('draftSelection').disabled = blocked || !selected.size || overflow;
    el('draftSelection').textContent = remove ? t('从草稿删除') : t('替换到草稿');
    el('leseSelection').disabled = el('draftSelection').disabled || editor.dirty;
    el('leseSelection').title = editor.dirty ? t('Lese 只读取已保存的文件。请先保存草稿。') : t('用 Lese 核对所选范围并提议替换');
  }
  function render() {
    const context = editor.snapshot();
    if (result && !valid(result, context) || active && !valid(active, context)) clear(true);
    if (!open) return;
    const busy = Boolean(active);
    el('searchSubmit').hidden = busy;
    el('searchSubmit').disabled = !context.snapshotId || !el('searchText').value || state().busy || editor.busy || editor.unresolved;
    el('cancelSearch').hidden = !busy;
    el('replaceLine').hidden = !state().canEdit;
    el('replacement').disabled = busy;
    el('searchCount').textContent = busy ? t('正在核对…') : result
      ? t('{0} 处 · {1} 个文件', result.hits.length, result.matched) : stale ? t('请重新查找') : t('查找工程源码');
    const notes = [];
    if (code) notes.push(errorText(code));
    else {
      if (result?.truncated) notes.push(t('只显示前 {0} 处。请缩小查找范围。', result.hits.length));
      else if (result?.matched > WORKSPACE_LIMITS.files && state().canEdit) notes.push(t('每批最多选择 {0} 个文件。', WORKSPACE_LIMITS.files));
      if (result?.skipped) notes.push(t('已跳过 {0} 个非 UTF-8 文件', result.skipped));
      if (result && !result.hits.length) notes.push(t('已查找 {0} 个文件，没有匹配项。', result.scanned));
      if (context.drafts.length) notes.push(t('含 {0} 个未保存的草稿', context.drafts.length));
      if (!result && !stale && !context.drafts.length) notes.push(t('输入文本并按 Enter。用 F4 跳到下一处。'));
    }
    el('searchNote').hidden = !notes.length;
    el('searchNote').textContent = notes.join(' · ');
    el('searchNote').classList.toggle('warning', Boolean(code || result?.truncated));
    selection();
  }
  function select(ids, value) {
    if (active) return;
    for (const id of ids) {
      if (value) selected.add(id);
      else selected.delete(id);
    }
    selection();
  }
  function checkbox(ids, title) {
    const field = document.createElement('input');
    field.type = 'checkbox';
    field.setAttribute('aria-label', title);
    field.onchange = () => select(ids, field.checked);
    controls.push({ field, ids });
    return field;
  }
  function visit(id) {
    if (editor.busy || editor.unresolved || active || !result) return;
    const hit = result.hits[id];
    if (!hit || !reader.owns(hit.index, hit.path)) return;
    current = id;
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const button = list.querySelector('[data-hit="' + id + '"]');
    button.setAttribute('aria-current', 'true');
    button.scrollIntoView({ block: 'nearest' });
    reader.reveal(hit.path, hit.line, false, hit);
  }
  function step(delta) {
    const n = result?.hits.length;
    if (n) visit((current === -1 ? delta === 1 ? 0 : n - 1 : current + delta + n) % n);
  }
  function draw() {
    controls = [];
    const groups = new Map(), fragment = document.createDocumentFragment();
    for (const hit of result.hits) {
      if (!groups.has(hit.index)) groups.set(hit.index, []);
      groups.get(hit.index).push(hit);
    }
    for (const hits of groups.values()) {
      const { path, draft } = hits[0];
      const title = node('div', '', 'hit-file');
      const name = node('code', (draft ? '● ' : '') + path);
      name.title = path;
      title.append(checkbox(hitIds(hits), t('选择文件 {0} 的匹配项', path)), name, node('small', String(hits.length)));
      fragment.append(title);
      for (const hit of hits) {
        const location = path + ':' + hit.line + ':' + hit.column;
        const row = node('div', '', 'hit-row');
        const button = node('button', '', 'quiet');
        button.dataset.hit = hit.id;
        button.title = location + '\n' + hit.prefix + hit.text + hit.suffix;
        const excerpt = node('code', '');
        excerpt.dir = 'ltr';
        excerpt.append(hit.prefix.trimStart(), node('mark', hit.text), hit.suffix);
        button.append(node('small', hit.line + ':' + hit.column), excerpt);
        button.onclick = () => visit(hit.id);
        row.append(checkbox([hit.id], location), button);
        fragment.append(row);
      }
    }
    list.replaceChildren(fragment);
    alignMatches();
  }
  function alignMatches() {
    if (!open || !result) return;
    for (const mark of list.querySelectorAll('mark')) {
      const line = mark.parentElement;
      // Spend space on context only after the match itself fits.
      const spare = line.clientWidth - mark.offsetWidth;
      const context = Math.max(0, Math.min(line.clientWidth / 3, spare - 1));
      line.scrollLeft = mark.offsetLeft >= spare ? Math.max(0, mark.offsetLeft - context) : 0;
    }
  }
  new ResizeObserver(alignMatches).observe(list);
  async function lese(body, signal) {
    const { reviewId, snapshotId, query, digest, selection, replacement } = body;
    const reply = await request('/api/leselang/run', { scope: profile.searchScope, query,
      expectedSnapshotId: snapshotId, expectedReviewId: reviewId, expectedDigest: digest, selection, allowProposals: true,
      source: 'fn main(value: string) = studio.' + profile.namespace + '.propose_replace(replacement: value)', arguments: { value: replacement } }, signal);
    const [proposal] = reply.proposals;
    if (reply.scope !== profile.searchScope || reply.status !== 'verified' || reply.proposals.length !== 1
      || proposal.digest !== digest || proposal.reviewId !== reviewId || proposal.snapshotId !== snapshotId
      || proposal.replacement !== replacement || JSON.stringify(selection) !== JSON.stringify(proposal.selection)) throw Error();
  }
  async function execute(mode) {
    if (active || state().busy || editor.busy || editor.unresolved || window.__vientoCloseGuard) return;
    const replacing = mode !== 'search';
    if (replacing && (!result || !selected.size || mode === 'lese' && editor.dirty)) return;
    if (!replacing) clear();
    haltReads();
    const { revision, ...source } = editor.snapshot();
    const operation = active = { ...source, revision, controller: new AbortController() };
    const { signal } = operation.controller;
    const body = { ...source, query: query() };
    code = null;
    render();
    try {
      if (replacing) {
        Object.assign(body, { digest: result.digest, replacement: el('replacement').value, selection: [...selected].sort((a, b) => a - b) });
        if (mode === 'lese') await lese(body, signal);
      }
      if (active !== operation) return;
      const answer = await post(replacing ? 'replace' : 'search', body, signal);
      if (active !== operation) return;
      if (answer.reviewId !== source.reviewId || answer.snapshotId !== source.snapshotId
        || !valid(operation, editor.snapshot())) throw Object.assign(Error(), { code: 'workspace_search_expired' });
      if (replacing) {
        if (answer.digest !== result.digest) throw Error();
        active = null;
        editor.stage(answer, revision);
        clear(true);
      } else {
        result = { ...answer, revision };
        if (!answer.truncated && answer.matched <= WORKSPACE_LIMITS.files) for (const hit of answer.hits) selected.add(hit.id);
        draw();
        list.scrollTop = 0;
      }
    } catch (error) {
      if (!signal.aborted) {
        code = error.code || error.errorCode || 'workspace_host_failed';
        if (['workspace_review_changed', 'workspace_source_changed', 'workspace_recovery_required'].includes(code)) editor.failure(error);
      }
    } finally {
      if (active === operation) active = null;
      render();
    }
  }
  function show(value, replace = false) {
    open = value;
    if (!open) { cancel(); return; }
    render();
    alignMatches();
    const field = el(replace && state().canEdit && el('searchText').value ? 'replacement' : 'searchText');
    field.focus();
    field.select();
  }
  el('projectSearch').addEventListener('focusin', () => reader.cancelHit());
  el('searchForm').onsubmit = event => { event.preventDefault(); void execute('search'); };
  for (const id of ['searchText', 'searchPath']) bindTextControl(el(id), null, {
    input() { clear(); render(); },
  });
  for (const id of ['matchCase', 'wholeWord']) el(id).onclick = () => {
    el(id).setAttribute('aria-pressed', String(!pressed(id)));
    clear();
    render();
  };
  bindTextControl(el('replacement'), null, {
    input() { reader.cancelHit(); code = null; render(); },
  });
  el('allHits').onchange = () => select(hitIds(result.hits), el('allHits').checked);
  el('draftSelection').onclick = () => execute('draft');
  el('leseSelection').onclick = () => execute('lese');
  el('cancelSearch').onclick = () => { cancel(); render(); };
  el('nextHit').onclick = () => step(1);
  el('previousHit').onclick = () => step(-1);
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229 || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && (key === 'f' || key === 'h')) {
      event.preventDefault();
      showPane('projectSearch', key === 'h');
    } else if (open && key === 'f4' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      step(event.shiftKey ? -1 : 1);
    } else if (open && key === 'escape' && el('projectSearch').contains(event.target)) {
      event.preventDefault();
      showPane('explorer');
      if (editor.active) editor.focus();
      else el('showSearch').focus();
    }
  });
  return { cancel, render, show, translate() { if (result) draw(); } };
}
