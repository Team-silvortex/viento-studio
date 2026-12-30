import { t } from '/i18n/index.js';
import { languageExtension } from '../../engine/source-language.mjs';
import { node } from './syntax.js';

const el = id => document.getElementById(id);
const severity = { error: () => t('错误'), warning: () => t('警告'), hint: () => t('提示'), info: () => t('信息') };
const stale = () => Object.assign(Error(), { code: 'workspace_language_expired' });
const same = (record, snapshot) => record.reviewId === snapshot.reviewId && record.snapshotId === snapshot.snapshotId
  && record.revision === snapshot.revision;

export function setupLanguagePanel({ reader, state, editor, post, request, errorText, showPane }) {
  const rows = el('languageRows'), status = el('languageStatus');
  const buttons = [...el('languageActions').children];
  let open = false, active, result, error;
  const caret = () => editor.active ? editor.caret() : reader.caret();
  const moved = ({ query }) => {
    if (query.action !== 'definition') return false;
    const { line, column } = caret();
    return query.line !== line || query.column !== column;
  };
  const blocked = () => state().busy || state().running || editor.busy || editor.unresolved || window.__vientoCloseGuard;
  function cancel() {
    active?.controller.abort();
    active = null;
  }
  function clear() {
    cancel();
    result = error = null;
    rows.replaceChildren();
  }
  function statusText(file, capabilities) {
    if (!file) return t('请选择源码文件。');
    if (active) return t('正在分析…');
    if (error) return errorText(error);
    if (!capabilities.length) return t('此文件没有可用的语言服务，请检查工具配置。');
    if (!result) return capabilities.some(c => c.provider === 'declarations')
      ? t('按名称匹配声明。将光标放在标识符上，按 F12 查找。') : t('选择操作以分析当前文件和相关草稿。');
    if (result.edits) return result.edits.length ? t('检查格式化建议后填入草稿。') : t('内容未变更。');
    if (result.truncated) return t('仅显示前 {0} 项。', result.items.length);
    if (result.items.length) return t('{0} 项 · 分析了 {1} 个文件', result.items.length, result.documents);
    if (result.query.action === 'diagnostics') return t('本次分析未报告问题。');
    return t('未找到匹配的符号。');
  }
  function render() {
    const file = reader.selection(), snapshot = editor.snapshot();
    const invalid = record => !same(record, snapshot) || file && record.query.index !== file.index;
    if (result && invalid(result) || active && (invalid(active) || blocked())) clear();
    if (!open) return;
    const extension = file && languageExtension(file.path);
    const capabilities = state().languages.filter(c => c.extension === extension);
    const providers = [...new Set(capabilities.map(c => c.provider))];
    el('languageProvider').textContent = providers.map(id => id === 'declarations' ? t('声明索引') : id).join(' · ');
    el('languageFile').textContent = file?.path ?? '';
    for (const button of buttons) {
      const action = button.dataset.languageAction;
      button.hidden = !capabilities.some(c => c.action === action) || action === 'format' && !state().canEdit;
      button.disabled = Boolean(blocked() || active);
      button.setAttribute('aria-pressed', String((active ?? result)?.query.action === action));
    }
    status.textContent = statusText(file, capabilities);
    status.classList.toggle('warning', Boolean(error));
    el('cancelLanguage').hidden = !active;
    rows.hidden = !file;
    el('languageProposal').hidden = !file || !result?.edits?.length || !state().canEdit;
    el('stageFormat').disabled = el('leseFormat').disabled = Boolean(blocked() || active);
    el('leseFormat').hidden = Boolean(snapshot.drafts.length);
  }
  function draw() {
    rows.replaceChildren();
    if (!result) return;
    if (result.change) {
      for (const key of ['before', 'after']) {
        const text = result.change[key];
        rows.append(node('strong', key === 'before' ? t('修改前') : t('修改后')),
          node('pre', text.slice(0, 4096) + (text.length > 4096 ? '…' : ''), key));
      }
    }
    for (const item of result.items ?? []) {
      const { line, column } = item.range.start;
      const button = node('button', '', 'quiet');
      button.dataset.severity = item.severity ?? '';
      const location = item.path + ':' + line + ':' + column;
      const label = item.severity ? severity[item.severity]() + ' · ' + item.label : item.label;
      button.append(node('span', label), node('code', location));
      button.onclick = () => use(item);
      rows.append(button);
    }
  }
  async function perform(query, task, follow = false) {
    if (active || !open || blocked() || !reader.owns(query.index, reader.selection()?.path)) return;
    const snapshot = editor.snapshot(), controller = new AbortController();
    const owner = active = { ...snapshot, query, controller, follow };
    error = null;
    render();
    try {
      const commit = await task(snapshot, controller.signal);
      if (active !== owner || blocked()) return;
      if (follow && moved(owner)) return;
      if (!same(owner, editor.snapshot()) || reader.selection()?.index !== query.index) throw stale();
      active = null;
      commit();
    } catch (reason) {
      if (!controller.signal.aborted) {
        const code = reason.code || reason.errorCode || 'workspace_language_failed';
        if (code !== 'leselang_worker_unavailable') clear();
        error = code;
      }
    } finally {
      if (active === owner) active = null;
      render();
    }
  }
  function analyze(action, jump = false) {
    const file = reader.selection();
    if (!file || blocked() || active) return;
    clear();
    const query = { index: file.index, action, ...caret() };
    return perform(query, async (snapshot, signal) => {
      const answer = await post('language', { ...snapshot, query }, signal);
      if (!same(answer, snapshot) || answer.document.index !== query.index || answer.document.path !== file.path
        || answer.query.action !== action) throw stale();
      return () => {
        result = answer;
        draw();
        if (jump && result.items?.length === 1 && !result.truncated) void use(result.items[0], false, true);
        else if (jump) rows.querySelector('button')?.focus();
      };
    }, jump);
  }
  function use(item, lese = false, follow = false) {
    const selected = result;
    if (!selected) return;
    const { query, resultId } = selected;
    return perform(query, async (snapshot, signal) => {
      if (!same(selected, snapshot)) throw stale();
      if (lese) {
        if (snapshot.drafts.length || query.action !== 'format') throw stale();
        const reply = await request('/api/leselang/run', { scope: 'source-language', query,
          expectedReviewId: snapshot.reviewId, expectedSnapshotId: snapshot.snapshotId, allowProposals: true,
          source: 'fn main() = studio.language.propose_format()', arguments: {} }, signal);
        const [proposal] = reply.proposals;
        if (reply.scope !== 'source-language' || reply.status !== 'verified' || reply.proposals.length !== 1
          || proposal.reviewId !== snapshot.reviewId || proposal.snapshotId !== snapshot.snapshotId
          || proposal.version !== selected.document.version || proposal.provider !== selected.provider
          || JSON.stringify(proposal.edits) !== JSON.stringify(selected.edits)) throw stale();
      } else if ((await post('language/check', { ...snapshot, resultId }, signal)).resultId !== resultId) throw stale();
      return () => {
        if (selected !== result) throw stale();
        if (!item) return editor.stage(selected, snapshot.revision);
        if (!reader.owns(item.index, item.path)) throw stale();
        const { line, column } = item.range.start;
        reader.reveal(item.path, line, false, { line, offset: column - 1, length: item.length });
      };
    }, follow);
  }
  for (const button of buttons) button.onclick = () => analyze(button.dataset.languageAction);
  el('cancelLanguage').onclick = () => { cancel(); render(); };
  el('stageFormat').onclick = () => use();
  el('leseFormat').onclick = () => use(null, true);
  // An automatic F12 jump belongs to its original caret even if the bytes
  // do not change. Clicking a listed result remains an explicit navigation.
  function movedCaret() {
    if (active?.follow && moved(active)) { clear(); render(); }
  }
  // Capture non-bubbling caret changes on the current tab's control.
  document.addEventListener('selectionchange', movedCaret, true);
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229 || event.altKey || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (open && key === 'escape' && (active || el('languagePanel').contains(event.target))) {
      event.preventDefault();
      if (active) { cancel(); render(); }
      else { showPane('explorer'); if (editor.active) editor.focus(); else el('showLanguage').focus(); }
      return;
    }
    const action = key === 'f12' && !event.shiftKey && !event.ctrlKey && !event.metaKey ? 'definition'
      : (event.ctrlKey || event.metaKey) && event.shiftKey && (key === 'o' ? 'symbols' : key === 'm' && 'diagnostics');
    if (!action || !reader.selection() || blocked()) return;
    event.preventDefault();
    showPane('languagePanel');
    void analyze(action, action === 'definition');
  });
  function navigate(index) {
    // Keep the list for another jump in the same file. A different target
    // or a failed read has no claim on the previous file's results.
    if (result && result.query.index !== index) return clear();
    cancel();
    error = null;
  }
  return { cancel, render, navigate, translate: draw, show(value) {
    open = value;
    if (!value) cancel();
    render();
  } };
}
