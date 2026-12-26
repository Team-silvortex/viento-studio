import { t } from '/i18n/index.js';
import { displaySource, replaceSourceLine } from '../../engine/source-text.mjs';

const el = id => document.getElementById(id);

// The VM receives one indexed selection with explicit read/propose grants.
// A returned edit only populates the ordinary source editor.
export function setupSourceControl({ reader, state, editor, request, update, errorText, profile }) {
  const result = el('taskResult'), dialog = el('lineProposal'), field = el('lineContent');
  let active, selected;
  function capture() {
    const file = reader.selection(), host = state();
    if (!file || host.snapshotId !== file.snapshotId || editor.active || editor.busy || host.busy) return null;
    return { ...file, reviewId: host.reviewId, original: displaySource(file.content).split('\n')[file.line - 1] };
  }
  function cancel() {
    if (active) {
      active.abort();
      active = null;
      result.textContent = '';
    }
  }
  function render() {
    const current = reader.selection(), host = state();
    const blocked = !current || editor.active || editor.busy || active || host.busy || host.reading;
    el('sourceInfo').disabled = Boolean(blocked);
    el('proposeLine').disabled = Boolean(blocked || !host.canEdit || host.running);
  }
  async function perform(file, replacement) {
    if (!file || active) return;
    const proposing = replacement !== undefined;
    const { reviewId, snapshotId, index, path, original, line } = file;
    const current = active = new AbortController();
    result.textContent = t('正在读取…');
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
        result.textContent = JSON.stringify(JSON.parse(reply.report.result.value), null, 2);
        result.scrollTop = 0;
        return;
      }
      const [proposal] = reply.proposals;
      if (reply.proposals.length !== 1 || proposal.reviewId !== reviewId || proposal.snapshotId !== snapshotId
        || proposal.path !== path || proposal.index !== index || target.line !== line || proposal.line !== line
        || proposal.expected !== original || proposal.replacement !== replacement) throw Error();
      const content = replaceSourceLine(target.content, line, original, replacement);
      active = null;
      editor.begin(content, line);
      result.textContent = t('已生成第 {0} 行的草稿。请检查内容并审阅保存。', line);
    } catch (error) {
      if (active === current) result.textContent = error.code ? errorText(error.code) : t('无法生成结果，请核对当前源码和 Lese 运行环境。');
    } finally {
      if (active === current) active = null;
      update();
    }
  }
  el('sourceInfo').onclick = () => perform(capture());
  el('proposeLine').onclick = () => {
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
