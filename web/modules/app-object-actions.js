import { t } from '../i18n/index.js';
import { fetchJsonApiRequest } from './app-services.js';
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { savedTargetIdentity } from '../../engine/saved-target.mjs';
import { captureObjectActions } from '../../engine/object-actions.mjs';

// Discovery stays read-only. A separate editor owns each explicit review.
export function setupObjectActions({ dialog, getContext, node, renderAuthoring, canShare }) {
  let view = null, exportDocument, reviewBuild;
  function clear() {
    view?.pending?.abort();
    view?.button.remove(); view?.panel.remove();
    view = null;
  }
  function sync() {
    if (view && (!dialog.open || view.workspace !== getContext().workspace)) clear();
  }
  function paint({ button, panel, pending, result, error, object }) {
    button.textContent = t('操作与输出');
    panel.hidden = !(pending || result || error);
    button.setAttribute('aria-expanded', String(!panel.hidden));
    panel.setAttribute('aria-busy', String(Boolean(pending)));
    panel.replaceChildren();
    if (pending) panel.append(node('p', t('正在读取操作清单…')));
    if (error) panel.append(node('p', t(error)));
    if (!result) return;
    const owns = () => view?.panel === panel && view.result === result && dialog.open
      && !panel.hidden && view.workspace === getContext().workspace;
    const share = exportDocument && result.actions.some(row => row.id === 'document.html' && row.status === 'available');
    const current = () => owns() && canShare() && !getContext().dirty && !getContext().creating;
    const ready = () => current() && !getContext().busy;
    const review = reviewBuild && result.actions.some(row => row.id === 'build.plan' && row.status === 'available');
    const reviewPort = reviewBuild;
    const reviewReady = () => ready() && getContext().editable && reviewBuild === reviewPort;
    panel.append(node('p', review && !current() ? t('请先保存或结束编辑草稿，再检查、构建或运行。当前草稿会保留。')
      : review && !getContext().editable ? t('请切换到编辑模式后审查构建计划。')
      : share && !current() ? t('当前有未保存的草稿，请先保存，再导出。')
      : result.authoring.length ? t('打开工具不会写入工程。请核对修改后再保存。')
      : share ? t('选择分享格式，核对文档后再导出。') : t('仅查看已保存版本，不会授权或执行操作。')));
    renderAuthoring?.(panel, result, owns);
    const list = node('ul', '', 'world-output-list');
    for (const { id, output, status, reason } of result.actions) {
      const row = node('li', '');
      Object.assign(row.dataset, { actionId: id, actionOutput: output, actionStatus: status, actionReason: reason || '' });
      const action = t({ 'document.html': '导出离线网页（HTML ZIP）', 'document.markdown': '导出 Markdown（ZIP）',
        'workspace.archive': '备份整个工程（.viento.zip）', 'build.plan': '生成构建计划',
        'build.generate': '生成引擎工程', 'build.run': '启动运行会话' }[id]);
      const state = t({ available: '可用', blocked: '暂不可用', 'check-required': '待检查' }[status]);
      const detail = reason && t({ 'export-unavailable': '未启用导出', 'build-unavailable': '未启用构建',
        'local-access-required': '仅限本机编辑器', 'tool-missing': '缺少引擎工具', 'tool-unverified': '引擎工具尚未验证' }[reason]);
      const format = id === 'document.html' ? 'html' : id === 'document.markdown' ? 'markdown' : null;
      if (id === 'build.plan' && review) {
        const open = node('button', t('审查构建计划'), 'doc-btn doc-btn-ghost');
        open.type = 'button'; open.dataset.buildReview = result.targetKind; open.disabled = !reviewReady();
        open.setAttribute('aria-haspopup', 'dialog');
        open.addEventListener('click', () => {
          if (!reviewReady() || !panel.contains(open)) return;
          const accepted = reviewPort({ receipt: result, title: object.name, path: object.documentRefs[0].sourcePath,
            isCurrent: () => current() && getContext().editable && Boolean(reviewBuild),
            leave() { if (!owns()) return false; dialog.close(); return true; },
            focus() { if (owns()) (panel.querySelector('[data-build-review]') || button).focus(); } });
          if (!accepted) row.querySelector('strong').textContent = t('构建面板正忙，请稍后重试。');
        });
        row.append(open);
      } else if (format && exportDocument && status === 'available') {
        const open = node('button', action, 'doc-btn doc-btn-ghost');
        open.type = 'button'; open.dataset.exportFormat = format; open.disabled = !ready();
        open.setAttribute('aria-haspopup', 'dialog');
        open.addEventListener('click', () => {
          if (!ready() || !panel.contains(open)) return;
          exportDocument({ format, path: object.documentRefs[0].sourcePath, title: object.name,
            selection: savedTargetIdentity(result), isCurrent: current });
        });
        row.append(open);
      } else row.append(node('span', action));
      row.append(node('strong', detail ? t('{0} · {1}', state, detail) : state));
      list.append(row);
    }
    panel.append(list);
    if (result.actions.some(item => item.id === 'build.run')) panel.append(node('p', t('运行前需要有效的构建。')));
  }
  async function toggle(owner) {
    sync();
    if (view !== owner) return;
    if (!owner.panel.hidden) {
      owner.pending?.abort();
      owner.pending = owner.result = owner.error = null;
      paint(owner);
      return;
    }
    const pending = new AbortController();
    owner.pending = pending;
    paint(owner);
    const { objectId, revision } = owner.expected;
    const query = new URLSearchParams({ command: 'object.actions', objectId, expectedRevision: revision });
    try {
      const { payload } = await fetchJsonApiRequest(`${WORLD_API_PATH}?${query}`,
        { cache: 'no-store', signal: pending.signal }, 45000, t('操作与输出'));
      if (!pending.signal.aborted) owner.result = captureObjectActions(payload, owner.expected);
    } catch (error) {
      if (pending.signal.aborted) return;
      const code = error?.payload?.errorCode || error?.payload?.data?.errorCode;
      owner.error = ['world_revision_conflict', 'world_read_conflict'].includes(code) || error?.status === 409
        ? '已保存版本有变化。请先保留草稿，再刷新世界。'
        : error?.status === 403 ? '无权查看此对象的操作清单。' : '无法读取操作清单。请收起后重试。';
    } finally {
      sync();
      if (view === owner && owner.pending === pending) { owner.pending = null; paint(owner); }
    }
  }
  function render(inspector, projection, object) {
    sync();
    const { world, commands } = projection;
    if (view && (view.world !== world || view.object !== object)) clear();
    const workspace = getContext().workspace, sourceRevision = object.documentRefs[0].sourceRevision;
    if (!sourceRevision || workspace && workspace.id !== world.projectId || !commands?.some(item => item.id === 'object.actions')) return;
    if (!view) {
      const button = node('button', '', 'doc-btn doc-btn-ghost');
      button.type = 'button'; button.id = 'worldObjectActions';
      const panel = node('div', '', 'world-object-actions');
      panel.id = 'worldObjectActionList'; panel.setAttribute('aria-live', 'polite');
      button.setAttribute('aria-controls', panel.id);
      const owner = { world, object, workspace, button, panel,
        expected: { worldId: world.id, revision: world.revision, objectId: object.id, sourceRevision } };
      button.addEventListener('click', () => void toggle(owner));
      view = owner;
    }
    inspector.append(view.button, view.panel);
    paint(view);
  }
  return { render, clear, sync, setBuildReview(open) { reviewBuild = open; }, setDocumentExport(open) { exportDocument = open; }, repaint() { if (view) paint(view); } };
}
