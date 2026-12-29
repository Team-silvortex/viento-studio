import { t } from '/i18n/index.js';
import { displaySource, replaceSourceLine } from '../../engine/source-text.mjs';

const el = id => document.getElementById(id);

// The VM receives one indexed selection with explicit read/propose grants.
// A returned edit only populates the ordinary source editor.
export function setupSourceControl({ reader, state, editor, request, update, errorText, profile }) {
  const result = el('taskResult'), dialog = el('lineProposal'), field = el('lineContent');
  // The Godot task inspector shares this output. Retire only our own text
  // when the selection changes or a draft closes.
  const output = document.createTextNode('');
  let active, selected, message;
  function show(text, kind) {
    message = kind;
    output.data = text;
    result.replaceChildren(output);
    result.scrollTop = 0;
  }
  function capture() {
    const file = reader.selection(), host = state();
    if (!file || host.snapshotId !== file.snapshotId || editor.active || editor.busy || host.busy) return null;
    return { ...file, reviewId: host.reviewId, original: displaySource(file.content).split('\n')[file.line - 1] };
  }
  function cancel() {
    active?.abort();
    active = message = null;
    output.remove();
  }
  function render() {
    const current = reader.selection(), host = state();
    const blocked = !current || editor.active || editor.busy || active || host.busy || host.reading;
    if (message === 'limit' && !editor.atTabLimit || message === 'draft' && !editor.active) output.remove();
    el('sourceInfo').disabled = Boolean(blocked);
    el('proposeLine').disabled = Boolean(blocked || !host.canEdit || host.running || editor.unresolved);
  }
  async function perform(file, replacement) {
    if (!file || active) return;
    const proposing = replacement !== undefined;
    const { reviewId, snapshotId, index, path, original, line } = file;
    const current = active = new AbortController();
    show(t('正在读取…'));
    update();
    try {
      const reply = await request('/api/leselang/run', {
        scope: profile.fileScope, expectedReviewId: reviewId, expectedSnapshotId: snapshotId, index,
        allowProposals: proposing, arguments: proposing ? { original, revised: replacement } : {},
        source: proposing ? 'fn main(original: string, revised: string) = studio.' + profile.namespace + '.propose_line(line: ' + line
          + ', expected: original, replacement: revised)' : 'fn main() = studio.' + profile.namespace + '.' + profile.info + '()',
      }, current.signal);
      if (active !== current) return;
      const target = capture();
      if (!target || reply.scope !== profile.fileScope || reply.status !== 'verified' || [target, reply.source].some(record =>
        record?.reviewId !== reviewId || record.snapshotId !== snapshotId || record.index !== index || record.path !== path)) throw Error();
      if (!proposing) {
        show(JSON.stringify(JSON.parse(reply.report.result.value), null, 2));
        return;
      }
      const [proposal] = reply.proposals;
      if (reply.proposals.length !== 1 || proposal.reviewId !== reviewId || proposal.snapshotId !== snapshotId
        || proposal.path !== path || proposal.index !== index || target.line !== line || proposal.line !== line
        || proposal.expected !== original || proposal.replacement !== replacement) throw Error();
      const content = replaceSourceLine(target.content, line, original, replacement);
      active = null;
      if (editor.begin(content, line)) show(t('已生成第 {0} 行的草稿。请检查内容并审阅保存。', line), 'draft');
      else show(errorText(editor.atTabLimit ? 'workspace_tab_limit' : 'workspace_busy'));
    } catch (error) {
      const code = error.code || error.errorCode;
      if (active === current) show(code ? errorText(code) : t('无法生成结果，请核对当前源码和 Lese 运行环境。'));
    } finally {
      if (active === current) active = null;
      update();
    }
  }
  el('sourceInfo').onclick = () => perform(capture());
  el('proposeLine').onclick = () => {
    if (editor.atTabLimit) return show(errorText('workspace_tab_limit'), 'limit');
    selected = capture();
    if (!selected) return;
    el('lineLocation').textContent = selected.path + ':' + selected.line;
    field.value = selected.original;
    el('confirmLine').disabled = true;
    dialog.showModal();
    field.focus();
    field.setSelectionRange(field.value.search(/\S|$/), field.value.length);
  };
  field.oninput = () => { el('confirmLine').disabled = field.value === selected?.original; };
  dialog.oncancel = () => { selected = null; };
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const file = selected;
    selected = null;
    dialog.close();
    if (event.submitter === el('confirmLine')) void perform(file, field.value);
  };
  return { cancel, render, get busy() { return Boolean(active); } };
}
