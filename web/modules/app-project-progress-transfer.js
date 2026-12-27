import { saveDesktopProgress } from './desktop-progress-export.js';
import { t } from '../i18n/index.js';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { GAME_PROGRESS_TRANSFER_BYTES, parseGameProgressTransfer, progressTransferFileName } from '../../engine/game-progress-transfer.mjs';
import { validatePreviewImport, validatePreviewImportReceipt, verifyPreviewExport } from '../../engine/project-progress-transfer.mjs';

const digest = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
  .map(byte => byte.toString(16).padStart(2, '0')).join('');
const actions = {
  create: '将在空槽位创建存档。',
  replace: '将替换当前槽位的所有内容。请核对以下变化。',
  unchanged: '字段和值完全相同，无需导入。',
  blocked: '槽位已达到版本上限，无法导入。',
};
const changeLabels = { added: '新增 {0}', changed: '改动 {0}', removed: '移除 {0}', unchanged: '不变 {0}' };
const short = revision => revision.slice(7, 19);
const discarded = '文件或槽位已变化。请重新审查后再导入。';
const unknown = '无法确认是否已导入。请先复查槽位，不要重复导入。';
const failed = '无法完成迁移审查。请重新审查此槽位。';
const invalid = '请选择完整且与当前配置匹配的迁移文件（最大 72 KiB）。';

async function readFile(file, review) {
  if (!Number.isSafeInteger(file?.size) || file.size < 1 || file.size > GAME_PROGRESS_TRANSFER_BYTES) throw Error();
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength !== file.size) throw Error();
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const incoming = await parseGameProgressTransfer(text, { digest });
  if (canonicalJson(incoming.transfer.profile) !== canonicalJson(review.profile)) throw Error();
  return incoming;
}

function download(file) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([file.text], { type: 'application/json;charset=utf-8' }));
  try {
    link.href = url;
    link.download = progressTransferFileName(file.summary);
    document.body.appendChild(link);
    link.click();
  } finally {
    if (link.parentElement) link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function describeChanges(changes) {
  return Object.entries(changeLabels).flatMap(([key, label]) => {
    const fields = changes[key];
    if (!fields.length) return [];
    return [t(label, fields.length) + ' · ' + fields.join(', ')];
  }).join('\n');
}

// A file choice only changes this view. Transmit it on explicit review,
// and re-read both inputs before spending the single-use import decision.
export function setupProjectProgressTransfer(el, { getReview, request, checkProfile, refresh, finish, reject, back }) {
  const get = suffix => el('projectBuildProgress' + suffix);
  const panel = get('Transfer'), save = get('Export'), select = get('Select'), picker = get('File');
  const name = get('Filename'), message = get('TransferMessage'), diff = get('Diff');
  const checksum = get('Digest'), hash = get('Hash');
  const title = get('Decision'), source = get('Source'), destination = get('Destination'), changes = get('Changes');
  const confirmation = get('Confirmation'), confirm = get('Confirm');
  const inspect = get('Inspect'), apply = get('Apply'), cancel = get('Back');
  const desktop = new URL(location.href).searchParams.get('desktop') === '1';
  let exported = null, pickerRequest;
  let epoch = 0, phase = '', file = null, choice = null, approval = null, note = '', dispatched = false;
  const body = (action, review) => ({ action, buildId: review.buildId, progressReviewId: review.reviewId });
  function reset() {
    pickerRequest?.abort(); pickerRequest = null;
    if (approval && !dispatched) void request(body('progress-discard', approval)).catch(() => {});
    epoch++; phase = ''; note = ''; file = choice = approval = null; dispatched = false;
    panel.open = checksum.open = false;
    exported = null;
    picker.value = ''; confirm.checked = false;
    render(null, false);
  }
  function render(review, ready) {
    panel.hidden = !review?.reviewId;
    const usable = ready && !panel.hidden && !phase;
    save.disabled = !usable || Boolean(file) || review.status !== 'ready';
    select.disabled = picker.disabled = !usable || Boolean(choice);
    name.textContent = file?.name || '';
    inspect.hidden = !file || Boolean(choice);
    inspect.disabled = !usable || inspect.hidden;
    cancel.hidden = !file;
    cancel.disabled = !ready || Boolean(phase);
    const plan = choice?.plan, replace = plan?.action === 'replace';
    const revision = plan?.transferRevision ?? exported;
    checksum.hidden = !revision;
    hash.textContent = revision?.slice(7) || '';
    diff.hidden = !plan;
    title.textContent = plan ? t(actions[plan.action]) : '';
    source.textContent = plan ? t('来源 · 第 {0} 版 · {1}', plan.sourceGeneration, short(plan.sourceRevision)) : '';
    destination.textContent = plan ? plan.targetRevision ? t('目标 · 第 {0} 版 · {1}', plan.targetGeneration, short(plan.targetRevision))
      : t('目标 · 空槽位') : '';
    changes.textContent = plan ? describeChanges(plan.changes) : '';
    confirmation.hidden = !replace;
    confirm.disabled = !usable || !replace;
    apply.hidden = !choice?.importReviewId;
    apply.textContent = apply.hidden ? '' : t(replace ? '确认替换' : '导入到空槽位');
    apply.disabled = !usable || apply.hidden || replace && !confirm.checked;
    message.textContent = phase === 'save' ? t('正在等待选择存档的保存位置…') : phase ? t(phase === 'apply' ? '正在导入，请勿重复操作…' : '正在核对存档与迁移文件…') : note ? t(...note) : '';
    message.hidden = !message.textContent;
  }

  async function perform(action) {
    refresh();
    const review = getReview(), selected = file, decision = choice;
    if (!review?.reviewId || phase || ({ export: save, review: inspect, apply })[action].disabled) return;
    const token = ++epoch;
    const current = () => token === epoch && getReview() === review;
    phase = action; note = ''; refresh();
    try {
      const matches = await checkProfile(review);
      if (!current()) return;
      if (!matches) return finish('配置已变化，请重新选择并审查。');
      if (action === 'export') {
        const result = await request(body('progress-export', review));
        if (!current()) return;
        const verified = await verifyPreviewExport(result, review, { digest });
        if (!current()) return;
        if (desktop) {
          const matching = await checkProfile(review);
          if (!current()) return;
          if (!matching) return finish('配置已变化，请重新选择并审查。');
          const revision = verified.summary.transferRevision;
          phase = 'save'; exported = null;
          const controller = pickerRequest = new AbortController();
          refresh();
          const outcome = await saveDesktopProgress(review, revision, { signal: controller.signal });
          if (pickerRequest === controller) pickerRequest = null;
          if (!current()) return;
          if (outcome === 'rejected') return finish('无法准备桌面导出。请重新审查槽位后再试。');
          if (outcome === 'unknown') return finish('无法确认文件是否已保存。请先检查目标位置，不要重复导出。');
          if (outcome === 'saved') {
            exported = revision;
            note = ['试玩存档已保存 · {0}。', short(revision)];
          } else note = [outcome === 'cancelled' ? '已取消导出，存档未改变。'
            : '未能保存迁移文件。请选择工程、素材和试玩存档目录之外的位置。'];
          return;
        }
        download(verified);
        exported = verified.summary.transferRevision;
        note = ['已请求下载 · {0}。请检查浏览器的下载记录。', short(verified.summary.transferRevision)];
        return;
      }
      let incoming;
      try { incoming = await readFile(selected, review); }
      catch {
        if (!current()) return;
        if (decision) return finish(discarded);
        note = [invalid]; return;
      }
      if (!current()) return;
      if (picker.files?.[0] !== selected) return finish(discarded);
      if (action === 'review') {
        approval = review;
        const result = await request({ ...body('progress-import-review', review), text: incoming.text });
        if (!current()) return;
        choice = validatePreviewImport(result, review, incoming);
        confirm.checked = false;
        return;
      }
      if (incoming.summary.transferRevision !== decision.plan.transferRevision) return finish(discarded);
      const replace = decision.plan.action === 'replace';
      if (replace && !confirm.checked) return;
      dispatched = true;
      const result = await request({ ...body('progress-import-apply', review), text: incoming.text,
        importReviewId: decision.importReviewId, ...(replace ? { replaceRevision: decision.plan.targetRevision } : {}) });
      if (!current()) return;
      const receipt = validatePreviewImportReceipt(result, decision);
      if (receipt.outcome === 'saved') finish('已导入为第 {0} 版 · {1}。请复查槽位后试玩。', receipt.generation, short(receipt.revision));
      else finish(unknown);
    } catch (cause) {
      if (!current()) return;
      reject(cause, code => {
        const conflict = ['game_progress_transfer_changed', 'game_progress_conflict', 'game_progress_replace_required',
          'game_progress_storage_changed', 'game_progress_busy', 'game_progress_blocked'].includes(code);
        return conflict ? discarded : dispatched ? unknown : failed;
      });
    } finally {
      if (token === epoch) { phase = ''; refresh(); }
    }
  }

  save.addEventListener('click', () => void perform('export'));
  select.addEventListener('click', () => { if (!select.disabled) picker.click(); });
  picker.addEventListener('change', () => {
    if (!getReview() || choice || phase) return;
    file = picker.files?.length === 1 ? picker.files[0] : null;
    note = ''; exported = null; checksum.open = false; confirm.checked = false; refresh();
  });
  confirm.addEventListener('change', refresh);
  inspect.addEventListener('click', () => void perform('review'));
  apply.addEventListener('click', () => void perform('apply'));
  cancel.addEventListener('click', () => { if (!phase && file) back(); });
  return { reset, render, busy: () => Boolean(phase), selected: () => Boolean(file), writing: () => phase === 'apply' || phase === 'save' };
}
