import { t } from '/i18n/index.js';
import { checkSourceText, changeRegion } from '../../engine/source-text.mjs';
import { createDraftSet, changedRuns } from '../../engine/source-workspace.mjs';
import { WORKSPACE_LIMITS } from '../../engine/source-contract.mjs';
import { setupSourceInput } from './input.js';
import { setupEditReview } from './review.js';

const el = id => document.getElementById(id);
const problem = code => Object.assign(Error(), { code });
const conflicts = ['workspace_source_changed', 'workspace_review_changed', 'workspace_edit_expired', 'workspace_edit_unknown'];

export function setupSourceEditor({ reader, state, post, update, accept, errorText, haltReads, stopAndEdit, reviewAction, recoveryRequired, profile }) {
  const tabs = createDraftSet(), discard = el('discardDraft');
  const input = setupSourceInput(() => { capture(); update(); }, profile.tokens);
  const review = setupEditReview({ publish, rebase, reviewAction, focus: input.focus });
  let active, work, unknown, afterDiscard, message, tabKey, undoFill;
  const current = () => tabs.get(active);
  const dirty = () => input.composing || tabs.changes().length > 0;
  const blocked = () => work || input.composing || window.__vientoCloseGuard || review.open || discard.open;
  function canStart() {
    const host = state(), file = reader.selection();
    return !active && !blocked() && !unknown && !host.busy && !host.running && host.canEdit && file && host.snapshotId === file.snapshotId;
  }
  function capture() {
    const file = current();
    if (!file) return;
    const position = input.position();
    tabs.put({ ...file, line: position.line, text: input.content, position });
    if (undoFill && undoFill.revision !== tabs.revision) undoFill = null;
  }
  function notice(text, code) {
    message = text ? { text, code } : null;
    showMessage();
  }
  function showMessage() {
    el('editNotice').hidden = !message;
    el('editMessage').textContent = message?.text() || '';
    el('editNotice').classList.toggle('warning', Boolean(message?.code));
    el('compareSource').hidden = !dirty() || !conflicts.includes(message?.code);
    el('querySave').hidden = !unknown;
    el('hideNotice').hidden = Boolean(unknown);
    el('undoReplace').textContent = undoFill?.format ? t('撤销格式化') : t('撤销替换');
    el('undoReplace').hidden = !undoFill || undoFill.revision !== tabs.revision;
  }
  function failure(error) {
    const code = error.code || error.errorCode || 'workspace_host_failed';
    if (code === 'workspace_recovery_required') recoveryRequired();
    notice(() => errorText(code), code);
  }
  function renderTabs(files) {
    const key = JSON.stringify([active, files.map(f => [f.path, f.text !== f.content])]);
    if (key === tabKey) return;
    tabKey = key;
    el('draftStrip').hidden = !files.length;
    const fragment = document.createDocumentFragment();
    const names = files.map(file => file.path.split('/').pop());
    files.forEach((file, i) => {
      const tab = document.createElement('div');
      tab.className = 'draft-tab';
      tab.classList.toggle('dirty', file.text !== file.content);
      tab.classList.toggle('current', file.path === active);
      const open = document.createElement('button'), close = document.createElement('button');
      open.textContent = names.lastIndexOf(names[i]) === names.indexOf(names[i]) ? names[i] : file.path;
      open.title = file.path;
      open.dataset.path = file.path;
      open.setAttribute('aria-current', String(file.path === active));
      open.onclick = () => file.path === active ? input.focus() : reader.reveal(file.path);
      close.textContent = '×';
      close.title = t('关闭 {0}', file.path);
      close.setAttribute('aria-label', close.title);
      close.onclick = () => closeTab(file.path);
      tab.append(open, close);
      fragment.append(tab);
    });
    el('draftTabs').replaceChildren(fragment);
    el('draftTabs').querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function render() {
    const host = state(), changes = tabs.changes(), changed = dirty(), editing = Boolean(current());
    const busy = Boolean(work || host.recovering);
    renderTabs(tabs.entries());
    el('sourceEditor').setAttribute('aria-busy', String(busy));
    el('editPane').hidden = !editing;
    el('sourcePane').hidden = editing;
    el('editState').classList.toggle('is-unsaved', changed);
    el('editState').textContent = work === 'save' ? t('正在保存…') : busy ? t('正在核对…')
      : unknown ? t('保存待核对') : changes.length > 1 || changed && !editing ? t('未保存 ({0})', changes.length)
        : changed ? t('未保存') : editing ? t('编辑中') : host.canEdit ? '' : t('只读');
    el('editState').hidden = !changed && !editing && !busy && host.canEdit;
    el('startEdit').hidden = editing || !host.canEdit;
    el('startEdit').textContent = host.running ? t('停止并编辑') : t('编辑源码');
    el('startEdit').disabled = host.running
      ? host.busy || host.stopping || busy || !reader.selection() : !canStart();
    el('stopEdit').hidden = el('reviewEdit').hidden = !editing;
    el('stopEdit').disabled = busy || Boolean(unknown);
    const locked = busy || input.composing || Boolean(unknown) || host.running || host.busy;
    el('reviewEdit').disabled = locked || !editing || current().text === current().content;
    el('reviewAll').hidden = !changes.length || changes.length === 1 && changes[0].path === active;
    el('reviewAll').textContent = t('审阅全部 ({0})', changes.length);
    el('reviewAll').disabled = locked;
    el('undoSave').hidden = editing || !host.canEdit || !host.undo || changed
      || !host.undo.files && reader.selection()?.index !== host.undo.index;
    el('undoSave').disabled = locked;
    el('undoSave').textContent = host.undo?.files ? t('撤销上次保存 ({0})', host.undo.files.length) : t('撤销上次保存');
    el('querySave').disabled = el('compareSource').disabled = el('undoReplace').disabled = busy;
    input.lock(busy || Boolean(unknown));
    showMessage();
  }
  function mount(file, line, hit) {
    reader.closeFind();
    active = file.path;
    tabs.put(file);
    update();
    input.load(file.content, file.text, line ?? file.line ?? 1);
    if (hit) input.highlightMatch(hit);
    else if (!line && file.position) input.restore(file.position);
    update();
  }
  function begin(content, line, hit) {
    if (!canStart()) return;
    const file = reader.selection();
    try {
      checkSourceText(file.content);
      checkSourceText(content ?? file.content);
      if (tabs.entries().length >= WORKSPACE_LIMITS.files) throw problem('workspace_tab_limit');
    } catch (error) { failure(error); return; }
    haltReads();
    if (!dirty()) notice();
    mount({ ...file, text: content ?? file.content, reviewId: state().reviewId }, line, hit);
  }
  function cached(path, snapshotId) {
    const file = tabs.get(path);
    return file?.snapshotId === snapshotId ? { snapshotId, path, index: file.index, content: file.content } : null;
  }
  function resume(line, hit) {
    const file = tabs.get(reader.selection()?.path);
    if (file && file.snapshotId === reader.selection().snapshotId) mount(file, line, hit);
    else if (hit && state().canEdit) begin(undefined, line, hit);
  }
  function detach() {
    capture();
    active = null;
    input.reset();
    reader.closeFind();
  }
  function leave() {
    if (blocked() || unknown) return true;
    if (active) detach();
    if (!dirty()) notice();
    update();
    return false;
  }
  function ask(files, resume) {
    if (!files.length) { resume(); return; }
    afterDiscard = resume;
    el('discardPath').textContent = files.map(file => file.path).join('\n');
    discard.showModal();
  }
  function closeTab(path) {
    if (blocked() || unknown) return;
    capture();
    const file = tabs.get(path);
    if (!file) return;
    ask(file.text === file.content ? [] : [file], () => {
      if (active === path) detach();
      tabs.remove(path);
      undoFill = null;
      if (!dirty()) notice();
      update();
    });
  }
  function clear() {
    detach();
    tabs.clear();
    undoFill = unknown = null;
    notice();
    update();
  }
  function guard(resume) {
    if (blocked() || unknown) return true;
    capture();
    if (!dirty()) { clear(); return false; }
    ask(tabs.changes(), () => { clear(); resume(); });
    return true;
  }
  discard.oncancel = () => { afterDiscard = null; };
  discard.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const resume = afterDiscard;
    afterDiscard = null;
    discard.close();
    if (event.submitter === el('discardConfirm') && resume) resume();
    else if (active) input.focus();
  };
  const payload = file => ({ index: file.index, content: file.text });
  function same(file) {
    const tab = tabs.get(file.path);
    return tab && tab.content === file.content && tab.snapshotId === file.snapshotId && tab.text === file.text;
  }
  async function compare(files, focus) {
    const latest = await post('review', {});
    const revised = [], changed = new Map();
    for (const file of files) {
      const index = latest.project.files.findIndex(f => f.path === file.path && f.readable);
      if (index < 0) throw problem('workspace_source_changed');
      const saved = await post('source', { index, snapshotId: latest.snapshotId });
      if (saved.index !== index || saved.path !== file.path || saved.snapshotId !== latest.snapshotId) throw problem('workspace_source_changed');
      if (saved.content !== file.content) changed.set(file.path, changedRuns(changeRegion(file.content, saved.content)));
      revised.push({ ...file, ...saved, reviewId: latest.reviewId });
    }
    review.show({ latest, active: changed.keys().next().value ?? focus, files: revised, changed });
  }
  async function prepare(mode = 'all') {
    if (blocked() || !dirty() || state().running || state().busy) return;
    capture();
    const changes = tabs.changes();
    const files = mode === 'current' && changes.some(file => file.path === active) ? [current()] : changes;
    const focus = files.some(file => file.path === active) ? active : files[0].path;
    const { reviewId, snapshotId } = state();
    work = 'review'; update();
    try {
      for (const file of files) checkSourceText(file.text);
      if (mode === 'compare') return await compare(files, focus);
      if (unknown) throw problem('workspace_edit_unknown');
      if (files.some(file => file.snapshotId !== snapshotId || file.reviewId !== reviewId)) throw problem('workspace_review_changed');
      const plan = files.length > 1
        ? await post('edit/batch', { reviewId, snapshotId, edits: files.map(payload) })
        : await post('edit/review', { reviewId, snapshotId, ...payload(files[0]) });
      const proposed = plan.files ?? [plan];
      if (plan.reviewId !== reviewId || plan.snapshotId !== snapshotId || proposed.length !== files.length
        || !files.every(file => same(file) && proposed.some(p => p.index === file.index && p.path === file.path))) {
        throw problem('workspace_review_changed');
      }
      review.show({ active: focus, files, plan, complete: files.length === changes.length });
    } catch (error) { failure(error); }
    finally { work = null; update(); }
  }

  async function resolveSave(item, answer, run) {
    const { plan, files } = item;
    const result = answer.lastEdit;
    if (!result || result.editId !== plan.editId) throw problem('workspace_edit_unknown');
    if (result.status === 'failed') { unknown = null; throw problem(result.errorCode); }
    const published = result.files ?? [result], expected = plan.files ?? [plan];
    if (result.status !== 'saved' || answer.snapshotId !== plan.nextSnapshotId || result.snapshotId !== plan.snapshotId
      || result.nextSnapshotId !== answer.snapshotId || published.length !== files.length
      || !expected.every(p => published.some(f => p.path === f.path && p.index === f.index)
        && answer.project?.files[p.index]?.path === p.path && answer.project.files[p.index].sha256 === p.to)
      || !files.every(same)) throw problem('workspace_edit_unknown');
    const retained = tabs.entries().filter(tab => !files.some(file => file.path === tab.path));
    if (retained.some(tab => answer.project.files[tab.index]?.path !== tab.path)) throw problem('workspace_edit_unknown');
    const target = files.find(file => file.path === item.active);
    const focus = { path: target.path, line: active === target.path ? input.cursor() : target.line };
    detach();
    unknown = undoFill = null;
    tabs.clear();
    if (!run || result.warning) {
      for (const tab of retained) tabs.put({ ...tab, snapshotId: answer.snapshotId, reviewId: answer.reviewId });
    }
    work = null;
    notice(() => result.warning ? errorText(result.warning) : files.length === 1
      ? t('已保存 {0}', target.path) : t('已保存 {0} 个文件', files.length), result.warning);
    await accept(answer, focus, run && !result.warning);
  }
  async function publish(item, run, reconcile = false) {
    if (blocked() || !item.files.every(same)) return;
    work = 'save'; update();
    const { editId, digest } = item.plan;
    try {
      if (!reconcile) {
        let saved;
        try { saved = await post('edit/apply', { editId, digest }); }
        catch (error) { if (error.code) throw error; }
        if (saved) {
          try { return await resolveSave(item, saved, run); }
          catch (error) { if (error.code !== 'workspace_edit_unknown') throw error; }
        }
      }
      // Never retry a write or a run after losing the original receipt.
      unknown = item;
      const observed = await post('edit/result', { editId });
      await resolveSave(item, observed, false);
    } catch (error) { failure(unknown ? problem('workspace_edit_unknown') : error); }
    finally { work = null; update(); }
  }
  async function rebase(item) {
    if (blocked()) return;
    const line = item.focus?.line ?? (active === item.active ? input.cursor() : undefined);
    work = 'review'; update();
    try {
      detach();
      tabs.clear();
      for (const file of item.files) tabs.put(file);
      unknown = undoFill = null;
      await accept(item.latest, { path: item.focus?.path ?? item.active, line }, false);
      notice(() => t('已更新磁盘基准。请检查草稿，尚未写入。'));
    } finally { work = null; update(); }
  }

  function snapshot() {
    return { reviewId: state().reviewId, snapshotId: state().snapshotId, revision: tabs.revision, drafts: tabs.changes().map(payload) };
  }
  function stage(answer, revision, replacing = true) {
    const { reviewId, snapshotId, edits } = answer;
    if (blocked() || unknown || state().busy || !state().canEdit || state().running || !edits?.length) throw problem('workspace_busy');
    capture();
    if (revision !== tabs.revision || reviewId !== state().reviewId || snapshotId !== state().snapshotId) throw problem('workspace_search_expired');
    const changes = new Set(edits.map(file => file.path));
    if (changes.size !== edits.length || edits.some(({ path, index, original }) => {
      const tab = tabs.get(path);
      return !reader.owns(index, path) || tab && (tab.content !== original || tab.index !== index);
    })) throw problem('workspace_search_expired');
    const previous = tabs.entries();
    const retained = previous.filter(file => !changes.has(file.path));
    if (retained.length + edits.length > WORKSPACE_LIMITS.files) throw problem('workspace_tab_limit');
    const next = edits.map(({ path, index, line, content, original }) => ({ path, index, snapshotId, reviewId, line,
      content: checkSourceText(original), text: checkSourceText(content) }));
    const previousPath = reader.selection()?.path;
    haltReads();
    detach();
    for (const file of next) tabs.put(file);
    const format = answer.query?.action === 'format';
    undoFill = replacing ? { previous, previousPath, revision: tabs.revision, format } : null;
    const target = next.find(file => file.path === previousPath) ?? next[0];
    reader.reveal(target.path, target.line, true);
    notice(format ? () => t('格式化已填入草稿，尚未写入。') : replacing ? () => t('已在 {0} 个文件的草稿中替换 {1} 处，尚未写入。', edits.length, answer.changed)
      : () => t('上次保存前的原文已填入草稿，尚未写入。'));
    update();
  }
  function revertFill() {
    if (!undoFill || blocked() || undoFill.revision !== tabs.revision) return;
    const { previous, previousPath, format } = undoFill;
    undoFill = null;
    detach();
    tabs.clear();
    for (const file of previous) tabs.put(file);
    reader.reveal(previousPath ?? reader.selection()?.path, undefined, true);
    notice(format ? () => t('已恢复格式化前的草稿。') : () => t('已撤销替换，保留原来的草稿。'));
    update();
  }
  async function restore() {
    const { snapshotId, reviewId, undo, canEdit, running, busy } = state();
    if (!undo || !canEdit || blocked() || busy || running || dirty() || unknown) return;
    const revision = tabs.revision;
    work = 'restore'; update();
    try {
      const edits = [];
      for (const { index, path } of undo.files ?? [undo]) {
        const saved = await post('source', { index, snapshotId });
        const previous = await post('edit/previous', { editId: undo.editId, snapshotId, index });
        if (previous.path !== path || saved.path !== path || saved.snapshotId !== snapshotId
          || previous.snapshotId !== snapshotId || previous.editId !== undo.editId) throw problem('workspace_review_changed');
        edits.push({ path, index, original: saved.content, content: previous.content, line: changeRegion(saved.content, previous.content).line });
      }
      work = null;
      stage({ edits, snapshotId, reviewId }, revision, false);
    } catch (error) { failure(error); }
    finally { work = null; update(); }
  }
  el('startEdit').onclick = () => state().running ? stopAndEdit() : begin();
  el('stopEdit').onclick = () => closeTab(active);
  el('reviewEdit').onclick = () => prepare('current');
  el('reviewAll').onclick = () => prepare();
  el('undoSave').onclick = restore;
  el('undoReplace').onclick = revertFill;
  el('querySave').onclick = () => { if (unknown) void publish(unknown, false, true); };
  el('compareSource').onclick = () => prepare('compare');
  el('hideNotice').onclick = () => { undoFill = null; notice(); };
  document.addEventListener('keydown', event => {
    if (!tabs.entries().length || document.querySelector('dialog[open]') || event.isComposing || event.keyCode === 229) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void prepare(event.shiftKey ? 'all' : 'current');
    }
  });
  window.addEventListener('beforeunload', event => {
    if (!window.__vientoCloseGuard && (dirty() || work)) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  return { begin, render, guard, prepare, cached, resume, leave, snapshot, stage, failure, caret: input.caret, find: input.find, focus: input.focus,
    translate() { tabKey = null; if (active) input.cursor(); }, get busy() { return Boolean(work || input.composing); },
    get active() { return Boolean(active); }, get dirty() { return dirty(); }, get unresolved() { return Boolean(unknown); } };
}
