import { t } from '../i18n/index.js';
import { previewRecoveryRequest, validatePreviewRecoveryReceipt } from '../../engine/project-progress-recovery.mjs';

const uncertain = '无法确认恢复结果。请先复查槽位，不要重复恢复。';
const changed = '恢复依据已改变或槽位仍在使用。请复查槽位。';
const rejected = ['game_progress_recovery_changed', 'game_progress_recovery_unavailable',
  'game_progress_storage_changed', 'game_progress_busy', 'build_busy'];

// Only the exact candidate proven by the store is actionable. Selecting a
// profile, reading the proposal or leaving the panel cannot recover a save.
export function setupProjectProgressRecovery(el, { getReview, request, checkProfile, refresh, finish, reject }) {
  const get = suffix => el('projectBuildProgressRecovery' + suffix);
  const box = get(''), detail = get('Detail'), mode = get('Action'), commit = get('Commit');
  const digest = get('Revision'), proof = get('Evidence'), info = get('Info');
  const label = get('Consent'), enabled = get('Check'), apply = get('Apply'), cancel = get('Cancel');
  let selection = null, pending = false, dispatched = false, epoch = 0;

  function render(review, ready) {
    const p = review?.recovery;
    const publish = p?.action === 'publish';
    selection = p ? review : null;
    box.hidden = !p;
    detail.textContent = p ? t('已核实第 {0} 版 · {1}', p.generation, p.candidateRevision.slice(7, 19)) : '';
    mode.textContent = p ? t(publish
      ? '上次保存已经写好，但尚未生效。恢复将用这一版替换原来的进度。'
      : '上次保存已经生效，仅需补确认。内容和版本号会保持不变。') : '';
    commit.textContent = p ? t('保存编号 {0}', p.commitId) : '';
    digest.textContent = p ? t('存档摘要 {0}', p.candidateRevision) : '';
    proof.textContent = p ? t('恢复依据 {0}', p.evidence) : '';
    label.textContent = p ? t(publish ? '我已核对版本，同意恢复这次保存。' : '我已核对版本，同意补确认。') : '';
    enabled.disabled = cancel.disabled = !ready || !p || pending;
    apply.disabled = enabled.disabled || !enabled.checked;
    apply.textContent = !p ? '' : pending ? t('正在恢复…') : t(publish ? '恢复这次保存' : '补确认');
  }
  function reset() {
    if (selection && !dispatched) {
      void request({ action: 'progress-recovery-discard', buildId: selection.buildId,
        recoveryReviewId: selection.recovery.recoveryReviewId }).catch(() => {});
    }
    epoch++; pending = dispatched = enabled.checked = info.open = false;
    render(null, false);
  }

  async function restore() {
    refresh();
    const review = selection;
    if (!review || pending || apply.disabled || !enabled.checked || getReview() !== review) return;
    const token = ++epoch;
    const valid = () => token === epoch && selection === review && getReview() === review;
    pending = true; refresh();
    try {
      const matches = await checkProfile(review);
      if (!valid()) return;
      if (!matches) return finish('配置已变化，请重新选择并审查。');
      if (!enabled.checked) return;
      const body = previewRecoveryRequest(review);
      dispatched = true;
      const result = await request(body);
      if (!valid()) return;
      const receipt = validatePreviewRecoveryReceipt(result, review);
      if (receipt.outcome !== 'recovered') return finish(uncertain);
      finish(receipt.action === 'publish' ? '已恢复第 {0} 版 · {1}。请复查槽位后试玩。' : '已补确认第 {0} 版 · {1}。请复查槽位后试玩。',
        receipt.generation, receipt.revision.slice(7, 19));
    } catch (error) {
      if (!valid()) return;
      reject(error, code => !dispatched || rejected.includes(code) ? changed : uncertain);
    } finally {
      if (token === epoch) { pending = false; refresh(); }
    }
  }
  enabled.addEventListener('change', refresh);
  apply.addEventListener('click', () => void restore());
  cancel.addEventListener('click', () => {
    if (!pending && selection) finish('已保留中断的保存。复查槽位后可重新选择。');
  });
  return { reset, render, busy: () => pending, writing: () => pending };
}
