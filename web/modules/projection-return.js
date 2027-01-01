import { SCENE_EDIT_FIELDS } from '../../engine/scene-identity.mjs';
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { fetchJsonApiRequest } from './app-services.js';
import { setupSceneFieldEditor } from './app-scene-field-editor.js';
import { focusProjectionOccurrence } from './projection-review.js';
import { t } from '../i18n/index.js';

const labels = { speed: '速度', color: '颜色', controls: '控制' };
const shownValue = (field, value) => field === 'controls' ? t(value === 'arrows' ? '方向键' : '无内置控制') : value;
const messages = {
  dirty: '保存或撤销场景修改后，再返回投影。',
  busy: '正在更新场景。投影草稿仍在。',
  saved: '场景已保存。返回后将重新预览投影。',
  ready: '返回后将按已保存的场景重新预览。投影尚未保存。',
  retired: '编辑会话已变化。仅可查看和复制原草稿。',
};

async function queryWorld(request, signal) {
  const { payload } = await fetchJsonApiRequest(WORLD_API_PATH + '?' + new URLSearchParams(request),
    { signal, cache: 'no-store' }, 45000, t('读取世界'));
  return payload;
}

// The projection form owns its unsaved values. This view holds only the
// current lookup or a single return handle, never a second copy of the form.
export function setupProjectionReturn({ edit, node, current, allowed, update, suspend, resume, discard }) {
  const actions = document.getElementById('docEditActions');
  if (!actions) return null;
  const panel = node('section');
  panel.id = 'projectionReturnTools'; panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'projectionReturnTitle');
  panel.innerHTML = `<div><strong id="projectionReturnTitle"></strong><span id="projectionReturnField"></span>
    <p id="projectionReturnStatus" role="status"></p></div>
    <button id="projectionReturn" type="button" class="doc-btn" aria-describedby="projectionReturnStatus"></button>
    <button id="projectionDiscard" type="button" class="doc-btn doc-btn-ghost"></button>`;
  actions.append(panel);
  const title = panel.querySelector('strong'), detail = panel.querySelector('span'), status = panel.querySelector('p');
  const back = panel.querySelector('#projectionReturn'), forget = panel.querySelector('#projectionDiscard');
  let selected, editor, parked;
  const localFields = new WeakMap();
  const show = (element, value) => { if (element.textContent !== value) element.textContent = value; };
  function refresh() {
    if (selected && !current(selected.review) && !editor?.retire()) cancel();
    panel.hidden = !parked;
    if (!parked) return;
    const observed = parked.lease.status();
    if (!allowed() || observed === 'retired') parked.retired = true;
    // The edit toolbar itself disappears on a switch to reading mode.
    const host = parked.retired ? document.getElementById('docEditPanel').parentElement : actions;
    if (panel.parentElement !== host) host.append(panel);
    const state = parked.retired ? 'retired' : observed;
    show(title, t('共享草稿 · {0}', parked.title));
    show(detail, t(labels[parked.field]) + ' · ' + t('草稿：{0}', shownValue(parked.field, parked.value)));
    show(status, t(messages[state]));
    show(back, t(parked.retired ? '查看投影草稿' : '返回投影审查'));
    show(forget, t('放弃投影草稿'));
    back.disabled = state === 'busy' || state === 'dirty';
    forget.disabled = state === 'busy';
  }
  function release() {
    parked.lease.release();
    parked = null;
    panel.hidden = true;
    if (panel.parentElement !== actions) actions.append(panel);
    title.textContent = detail.textContent = status.textContent = '';
  }
  function returnToForm() {
    refresh();
    if (!parked || back.disabled || document.querySelector('dialog[open]')) return;
    const { retired } = parked;
    release();
    resume(retired);
  }
  back.addEventListener('click', returnToForm);
  forget.addEventListener('click', () => {
    refresh();
    if (!parked || forget.disabled || document.querySelector('dialog[open]')
      || !window.confirm(t('放弃未保存的投影草稿？场景修改会保留。'))) return;
    release();
    discard();
  });

  function cancel({ stale = false } = {}) {
    const owner = selected;
    if (!owner) return;
    selected = null;
    owner.request.abort();
    editor?.close();
    if (stale) {
      update('工程已变化。投影草稿保留，请重新读取工程并预览。', true);
      return;
    }
    update();
    focusProjectionOccurrence(document.getElementById('objectProjectionImpact'), owner.origin);
  }
  async function choose(review, occurrence, field, button) {
    if (selected || parked || !current(review) || button.disabled) return;
    const request = new AbortController();
    const owner = selected = { request, review, occurrence, field, origin: { ...button.dataset } };
    const isCurrent = () => selected === owner && current(review);
    try {
      update();
      owner.cancel?.focus({ preventScroll: true });
      owner.cancel?.scrollIntoView({ block: 'nearest' });
      const visit = await edit.visit({ world: review.world, projectionId: review.request.objectId, occurrence, field, queryWorld },
        { signal: request.signal, isCurrent });
      if (!isCurrent()) return;
      editor ??= setupSceneFieldEditor();
      const value = review.configuration[review.mapping[field]];
      if (editor.open({ ...visit, isCurrent, onCancel: cancel,
        describeContext: () => t('{0} · 实例 {1}', occurrence.sourcePath, occurrence.actorIndex + 1) + '\n'
          + t('共享草稿 · {0}', t(labels[field]) + ' ' + shownValue(field, value)),
        note: '修改此实例时将保留投影草稿。请先保存或撤销场景修改，再返回审查。',
        apply: (receipt, options) => visit.apply(receipt, { ...options, closeForHandoff() {
          if (!isCurrent()) return false;
          const lease = edit.park({ workspace: review.workspace, sceneId: occurrence.sceneId,
            sourcePath: occurrence.sourcePath, sourceRevision: occurrence.sceneRevision });
          if (!lease) return false;
          if (!options.closeForHandoff()) { lease.release(); return false; }
          selected = null;
          parked = { lease, title: review.title, field, value, retired: false };
          suspend();
          refresh();
          return true;
        } }),
      })) return;
    } catch (error) {
      if (!isCurrent()) return;
      selected = null;
      const local = error?.reason === 'not-inherited';
      if (local) localFields.set(occurrence, field);
      update(local ? '此实例未继承该字段，请核对其他受影响的配置。' : '无法核对这个实例。请重新读取工程并预览。', !local);
      return;
    } finally {
      if (selected === owner && !isCurrent()) cancel();
    }
    cancel();
  }

  function instanceActions(review) {
    return (entry, occurrence) => {
      const group = node('div', '', 'projection-instance-actions');
      const own = selected?.occurrence === occurrence;
      for (const field of SCENE_EDIT_FIELDS) {
        if (!occurrence.keys.includes(review.mapping[field])) continue;
        if (localFields.get(occurrence) === field) {
          group.append(node('span', t('此实例未继承该字段，请核对其他受影响的配置。')));
          continue;
        }
        const sharedKey = Object.values(review.mapping).filter(key => key === review.mapping[field]).length > 1;
        const label = t(sharedKey ? '核对此实例的{0}来源' : '仅修改此实例的{0}', t(labels[field]));
        const button = node('button', label, 'doc-btn doc-btn-ghost');
        button.type = 'button'; button.disabled = Boolean(selected);
        button.setAttribute('aria-label', label + ' · ' + entry.querySelector('b').textContent);
        Object.assign(button.dataset, { projectionField: field, projectionScene: occurrence.sceneId, projectionInstance: occurrence.instanceId });
        button.addEventListener('click', () => void choose(review, occurrence, field, button));
        group.append(button);
      }
      if (own) {
        const stop = selected.cancel = node('button', t('取消读取'), 'doc-btn doc-btn-ghost');
        const visit = selected;
        stop.type = 'button'; stop.dataset.projectionCancel = visit.field;
        stop.addEventListener('click', () => { if (selected === visit) cancel(); });
        group.append(node('span', t('正在核对此实例的已保存设置…')), stop);
      }
      if (group.children.length) entry.append(group);
    };
  }

  return { instanceActions, refresh, cancel, returnToForm,
    get blocked() { return Boolean(parked && back.disabled); },
    get visiting() { return Boolean(selected); }, get parked() { return Boolean(parked); } };
}
