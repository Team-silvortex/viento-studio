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
  let pending = null, sequence = 0, disposed = false, message = '';
  const modal = () => Boolean(document.querySelector('dialog[open]'));
  const context = () => { try { return getContext?.() || {}; } catch { return {}; } };
  const identity = value => JSON.stringify([value.workspaceId, value.sourceToken, value.sourcePath, value.content]);
  const idle = (owner, value) => Boolean(value.editable === true && value.busy === false && value.dirty === false && value.creating === false
    && typeof value.workspaceId === 'string' && value.workspaceId && (!owner || value.workspaceId === owner.workspaceId));
  function refresh() {
    if (disposed) return;
    panel.hidden = !pending; back.textContent = translate('返回项目组装'); discard.textContent = translate('放弃暂存组装');
    if (!pending) return;
    const value = context();
    back.disabled = pending.returning || modal() || !idle(pending, value); discard.disabled = pending.returning || modal();
    status.textContent = translate(message || (value.workspaceId !== pending.workspaceId
      ? '工程已变化；暂存组装不会应用到其他工程。'
      : pending.stage === 'draft' ? '组装设置已暂存；请先保存或取消输入映射原文草稿，再明确返回。'
        : '组装设置已暂存；可创建输入映射，也可取消后返回。返回不会自动选择映射。'));
  }
  function request() {
    const value = context();
    if (disposed || pending || !idle(null, value) || typeof openInputMap !== 'function' || typeof suspendAssembly !== 'function') return false;
    let ticket; try { ticket = suspendAssembly(); } catch { return false; }
    if (!ticket) return false;
    const owner = { ticket, workspaceId: value.workspaceId, generation: ++sequence, returning: false, stage: 'chooser' };
    pending = owner; message = '';
    let opened = false;
    try { opened = openInputMap({
      onCreated() { if (!disposed && pending === owner) { owner.stage = 'draft'; refresh(); } },
      onCancel() { if (!disposed && pending === owner) refresh(); },
    }) === true; } catch {}
    if (!opened) message = '未打开输入映射；暂存组装仍可明确返回。';
    refresh(); return true;
  }
  async function returnToAssembly() {
    const owner = pending, before = context();
    if (disposed || !owner || owner.returning || modal() || !idle(owner, before) || typeof resumeAssembly !== 'function') return false;
    const generation = ++sequence, signature = identity(before); owner.generation = generation; owner.returning = true;
    const owns = () => !disposed && pending === owner && owner.generation === generation;
    const isCurrent = () => { const value = context(); return owns() && value.editable === true && value.dirty === false && value.creating === false
      && value.nonWorldBusy !== true && identity(value) === signature; };
    message = '正在重新核对组装成员与输入映射目录…'; refresh();
    try {
      const restored = await resumeAssembly(owner.ticket, { isCurrent });
      if (!isCurrent()) return false;
      if (restored !== true) { message = '未能恢复组装；暂存设置仍保留，请核对来源后重试或明确放弃。'; return false; }
      pending = null; message = ''; return true;
    } catch {
      if (owns()) message = '未能恢复组装；暂存设置仍保留，请核对来源后重试或明确放弃。'; return false;
    } finally { if (owns()) { owner.returning = false; if (!isCurrent()) message = '作者状态已变化；暂存组装仍保留，请核对后重试。'; } refresh(); }
  }
  function discardPending() {
    if (disposed || !pending || pending.returning || modal() || typeof discardAssembly !== 'function') return false;
    if (!window.confirm(translate('放弃暂存的组装设置？输入映射原文仍由编辑器保存或取消。'))) return false;
    let discarded = false; try { discarded = discardAssembly(pending.ticket) === true; } catch {}
    if (!discarded) return false; pending = null; sequence++; message = ''; refresh(); return true;
  }
  back.addEventListener('click', () => void returnToAssembly()); discard.addEventListener('click', discardPending);
  const unsubscribe = onLanguageChange(refresh); refresh();
  return Object.freeze({ request, refresh, dispose() { if (disposed) return; disposed = true; sequence++; unsubscribe?.(); panel.remove(); } });
}
