import { t } from '/i18n/index.js';
import { changedRuns, firstExternalRun } from '../../engine/source-workspace.mjs';
import { changeRegion, sourceReviewFormat } from '../../engine/source-text.mjs';

const el = id => document.getElementById(id);

// A single dialog owns the reviewed set. Changing the visible diff cannot
// add, remove or reorder targets on the host's one-use ticket.
export function setupEditReview({ publish, rebase, focus, reviewAction }) {
  const dialog = el('editReview'), list = el('reviewFiles');
  let pending;
  function show({ files, comparison, plan, active, complete, changed = new Map() }) {
    const comparing = Boolean(comparison), multiple = files.length > 1;
    const diffs = files.map(file => file.content === file.text ? [] : changedRuns(changeRegion(file.content, file.text)));
    const formats = files.map(file => sourceReviewFormat(file.content, file.text));
    const buttons = [];
    function select(i, run = firstExternalRun(diffs[i], changed.get(files[i].path))) {
      const file = files[i], options = diffs[i], diff = options[run];
      if (comparing) pending.focus = { path: file.path, line: diff?.line };
      el('changeNav').hidden = options.length < 2;
      el('changeIndex').textContent = diff ? t('修改 {0} / {1}', run + 1, options.length) : '';
      el('previousChange').onclick = !diff ? null : () => select(i, (run + options.length - 1) % options.length);
      el('nextChange').onclick = !diff ? null : () => select(i, (run + 1) % options.length);
      buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(i === index)));
      el('reviewPath').textContent = file.path;
      const { originalFormat: before, candidateFormat: after, lineEndings } = formats[i];
      dialog.querySelector('.changes').hidden = !diff;
      if (!diff) {
        el('editSummary').textContent = t('与磁盘一致') + ' · ' + before;
        el('sourceBefore').textContent = el('sourceAfter').textContent = '';
        return;
      }
      el('editSummary').textContent = t('从第 {0} 行开始，原文 {1} 行，草稿 {2} 行', diff.line, diff.removed, diff.added)
        + ' · ' + before + (before === after ? '' : ' → ' + after)
        + (lineEndings ? ' · ' + t('按行号比较，{0} 处换行符不同，首处在第 {1} 行末（{2} → {3}）。',
          lineEndings.count, lineEndings.line, lineEndings.before, lineEndings.after) : '');
      el('sourceBefore').textContent = diff.removed ? diff.before : t('（无）');
      el('sourceAfter').textContent = diff.added ? diff.after : t('（无）');
      el('sourceBefore').scrollTop = el('sourceAfter').scrollTop = 0;
    }
    // Only the host extension can offer a follow-up action. It must see
    // an exact plan that accounts for every unsaved file in the editor.
    const action = reviewAction(complete ? plan : null);
    pending = { files, comparison, plan, active, action };
    el('reviewTitle').textContent = comparing ? t('对比磁盘版本')
      : multiple ? t('审阅 {0} 个文件的修改', files.length) : t('审阅源码修改');
    list.hidden = !multiple;
    if (multiple) files.forEach((file, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = file.path;
      const removed = diffs[i].reduce((n, diff) => n + diff.removed, 0);
      const added = diffs[i].reduce((n, diff) => n + diff.added, 0);
      if (changed.has(file.path)) button.className = 'disk-changed';
      button.textContent = !diffs[i].length ? t('与磁盘一致') + ' · ' + file.path
        : (button.className ? t('磁盘已修改') + ' · ' : '') + file.path + '   −' + removed + '  +' + added;
      button.onclick = () => select(i);
      buttons.push(button);
    });
    list.replaceChildren(...buttons);
    if (comparing) {
      el('reviewMode').textContent = diffs.every(runs => !runs.length)
        ? t('所有草稿均与磁盘一致。确认后会重新核对并更新基准，不会写入文件。')
        : t('保留草稿会更新比较基准，不会合并或写入。请检查外部修改，再次审阅后才能保存。');
    } else {
      el('reviewMode').textContent = multiple
        ? t('确认后会保存上面列出的全部 {0} 个文件。可在本次会话中整批撤销。', files.length)
        : t('确认后会替换原工程中的这个文件。可在本次会话中撤销最近一次保存。');
    }
    el('confirmRebase').hidden = !comparing;
    el('confirmSave').hidden = comparing;
    el('confirmSave').classList.toggle('accent', !action);
    el('confirmSave').textContent = multiple ? t('保存全部 {0} 个文件', files.length) : t('确认保存');
    const selected = Math.max(0, files.findIndex(file => file.path === active));
    select(selected);
    dialog.showModal();
    buttons[selected]?.scrollIntoView({ block: 'nearest' });
  }
  function release() {
    pending = null;
    el('previousChange').onclick = el('nextChange').onclick = null;
    el('sourceBefore').textContent = el('sourceAfter').textContent = '';
    list.replaceChildren();
  }
  dialog.oncancel = release;
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const item = pending;
    release();
    dialog.close();
    if (!item) return;
    if (event.submitter === el('confirmRebase') && item.comparison) return void rebase(item);
    if (item.plan && (event.submitter === el('confirmSave') || item.action && event.submitter === item.action)) {
      void publish(item, event.submitter === item.action);
    } else focus();
  };
  return { show, get open() { return dialog.open; } };
}
