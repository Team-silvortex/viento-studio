import { createAssemblyInputMapReturn } from '../../engine/assembly-input-map-return.mjs';
import { t, onLanguageChange } from '../i18n/index.js';

// Transient navigation only. Each editor keeps its own draft; ordinary document
// Save and the assembly service retain all publication and revision authority.
export function setupAssemblyInputMapReturn({ getContext, openInputMap, suspendAssembly, resumeAssembly, discardAssembly, translate = t } = {}) {
  const actions = document.getElementById('docEditActions');
  if (!actions) return Object.freeze({ request: () => false, refresh() {}, dispose() {} });
  const panel = document.createElement('section'); panel.id = 'assemblyInputMapTools'; panel.hidden = true; panel.style.flexBasis = '100%';
  const status = document.createElement('p'); status.id = 'assemblyInputMapStatus'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const back = document.createElement('button'); back.id = 'assemblyInputMapReturn'; back.type = 'button'; back.className = 'doc-btn doc-btn-ghost';
  const discard = document.createElement('button'); discard.id = 'assemblyInputMapDiscard'; discard.type = 'button'; discard.className = 'doc-btn doc-btn-ghost';
  const controls = document.createElement('div'); controls.style.display = 'flex'; controls.style.flexWrap = 'wrap'; controls.style.gap = '8px';
  controls.append(back, discard); panel.append(status, controls); actions.append(panel);
  const messages = {
    workspace: '工程已变化；暂存组装不会应用到其他工程。',
    draft: '组装设置已暂存；请先保存或取消输入映射原文草稿，再明确返回。',
    chooser: '组装设置已暂存；可创建输入映射，也可取消后返回。返回不会自动选择映射。',
    unopened: '未打开输入映射；暂存组装仍可明确返回。',
    checking: '正在重新核对组装成员与输入映射目录…',
    retry: '未能恢复组装；暂存设置仍保留，请核对来源后重试或明确放弃。',
    changed: '作者状态已变化；暂存组装仍保留，请核对后重试。',
  };
  const handoff = createAssemblyInputMapReturn({
    getContext, openInputMap, suspendAssembly, resumeAssembly, discardAssembly,
    modal: () => Boolean(document.querySelector('dialog[open]')),
    confirmDiscard: () => window.confirm(translate('放弃暂存的组装设置？输入映射原文仍由编辑器保存或取消。')),
    present(view) {
      panel.hidden = !view;
      if (!view) return;
      back.textContent = translate('返回项目组装');
      discard.textContent = translate('放弃暂存组装');
      back.disabled = !view.canReturn;
      discard.disabled = !view.canDiscard;
      status.textContent = translate(messages[view.status]);
    },
  });
  back.addEventListener('click', () => void handoff.resume());
  discard.addEventListener('click', handoff.discard);
  const unsubscribe = onLanguageChange(handoff.refresh);
  handoff.refresh();
  return Object.freeze({
    request: handoff.request, refresh: handoff.refresh,
    dispose() { handoff.dispose(); unsubscribe?.(); panel.remove(); },
  });
}
