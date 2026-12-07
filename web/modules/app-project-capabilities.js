import { t, onLanguageChange } from '../i18n/index.js';
import { fetchJsonApiRequest } from './app-services.js';
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { captureProjectCapabilities } from '../../engine/project-capabilities.mjs';

async function querySavedWorld(query, { signal } = {}) {
  const { payload } = await fetchJsonApiRequest(`${WORLD_API_PATH}?${new URLSearchParams(query)}`,
    { cache: 'no-store', signal }, 45000, t('读取工程能力要求'));
  return payload;
}

// The controller owns only a saved read receipt. It cannot alter the template
// form, source buffers, project declarations or execution permissions.
export function createProjectCapabilitiesController({ getContext, query = querySavedWorld,
  capture = captureProjectCapabilities, onChange = () => {} }) {
  let session = 0, owner = null, pending = null;
  let state = Object.freeze({ phase: 'idle', value: null, errorCode: null });
  const emit = (phase, value = null, errorCode = null) => { state = Object.freeze({ phase, value, errorCode }); onChange(state); };
  const cancel = () => { pending?.abort(); pending = null; };
  const current = ticket => owner === ticket && ticket.session === session && getContext().open === true
    && getContext().workspace === ticket.workspace;
  function opened(workspace) { cancel(); owner = { workspace, session: ++session }; emit('idle'); }
  function closed() { cancel(); owner = null; session++; emit('idle'); }
  async function refresh() {
    const ticket = owner;
    if (!ticket || !current(ticket)) { closed(); return; }
    cancel(); const controller = new AbortController(); pending = controller;
    const valid = () => current(ticket) && pending === controller && !controller.signal.aborted;
    emit('loading');
    try {
      const view = await query({ command: 'world.inspect' }, { signal: controller.signal });
      if (!valid()) return;
      const worldId = view?.world?.id, revision = view?.world?.revision, projectId = ticket.workspace?.id;
      if (typeof worldId !== 'string' || !worldId || typeof revision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(revision)
        || typeof projectId !== 'string' || !projectId || view.world.projectId !== projectId) throw new TypeError('Invalid saved World identity.');
      const raw = await query({ command: 'project.capabilities', expectedRevision: revision }, { signal: controller.signal });
      if (!valid()) return;
      const value = capture(raw, { worldId, revision, projectId });
      if (!valid()) return;
      emit('ready', value);
    } catch (error) {
      if (valid()) emit('failed', null, typeof error?.errorCode === 'string' ? error.errorCode : 'project_capabilities_unavailable');
    } finally {
      if (pending === controller) {
        pending = null;
        // A replaced workspace cannot keep a previous project's receipt or
        // loading state, including when a transport ignores cancellation.
        if (!current(ticket)) emit('idle');
      }
    }
  }
  return Object.freeze({ opened, closed, refresh, snapshot: () => state });
}

export function setupProjectCapabilities({ container, getContext, query, capture } = {}) {
  const details = document.createElement('details'); details.id = 'projectCapabilities'; details.className = 'project-capabilities';
  const summary = document.createElement('summary'); summary.dataset.i18n = '工程能力要求'; details.append(summary);
  const note = document.createElement('p'); note.dataset.i18n = '只读查看已保存工程声明的能力要求。注册支持不代表引擎工具、运行环境或当前视图已经就绪。'; details.append(note);
  const refresh = document.createElement('button'); refresh.id = 'projectCapabilitiesRefresh'; refresh.type = 'button'; refresh.dataset.i18n = '刷新能力要求'; details.append(refresh);
  const status = document.createElement('p'); status.id = 'projectCapabilitiesStatus'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); details.append(status);
  const list = document.createElement('ul'); list.id = 'projectCapabilitiesRequests'; details.append(list);
  const origin = document.createElement('p'); origin.id = 'projectCapabilitiesOrigin'; origin.className = 'project-capabilities-origin'; details.append(origin);
  container.append(details);
  let controller;
  const node = (tag, text) => { const value = document.createElement(tag); value.textContent = text; return value; };
  const labels = { supported: '已注册支持', missing: '尚未注册此能力', version_unsupported: '所需接口版本尚不支持', inactive: '提供此能力的模块未启用' };
  function render(state = controller.snapshot()) {
    summary.textContent = t(summary.dataset.i18n); note.textContent = t(note.dataset.i18n); refresh.textContent = t(refresh.dataset.i18n);
    refresh.disabled = state.phase === 'loading'; details.setAttribute('aria-busy', String(state.phase === 'loading'));
    list.replaceChildren(); origin.textContent = '';
    if (state.phase !== 'ready') {
      status.textContent = t(state.phase === 'loading' ? '正在读取工程能力要求…' : state.phase === 'failed'
        ? '无法读取能力要求。模板编辑保持可用，请刷新重试。' : '展开后读取已保存的工程能力要求。');
      return;
    }
    const value = state.value;
    if (value.profileState === 'absent') status.textContent = t('工程未声明能力要求；继续使用现有编辑功能。');
    else if (value.profileState === 'invalid') status.textContent = t('工程能力声明无效或版本尚不支持；声明原文保留，模板编辑仍可使用。');
    else status.textContent = value.plan.satisfied ? t('必需能力均已注册支持。') : t('部分必需能力尚不满足，请查看以下要求。');
    for (const request of value.plan.requests) {
      const item = node('li', ''); item.dataset.status = request.status;
      const code = node('code', request.capability); item.append(code, node('span', t('接口版本 {0}', request.apiVersion)),
        node('strong', t(request.required ? '必需' : '可选')), node('span', t(labels[request.status])));
      list.append(item);
    }
    if (value.profileState === 'valid' && !value.plan.requests.length) list.append(node('li', t('工程声明没有列出必需或可选要求。')));
    origin.textContent = t('来源修订：{0}', value.revision);
  }
  controller = createProjectCapabilitiesController({ getContext, ...(query ? { query } : {}), ...(capture ? { capture } : {}), onChange: render });
  details.addEventListener('toggle', () => { if (details.open && controller.snapshot().phase === 'idle') void controller.refresh(); });
  refresh.addEventListener('click', () => void controller.refresh());
  onLanguageChange(() => render()); render();
  return Object.freeze({ opened(workspace) { details.open = false; controller.opened(workspace); },
    closed() { details.open = false; controller.closed(); },
    refresh() { if (details.open) void controller.refresh(); }, snapshot: controller.snapshot });
}
