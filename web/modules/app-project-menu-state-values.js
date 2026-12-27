import { PROJECT_MENU_LIMITS } from '../../engine/project-menu.mjs';
import { projectSharedStateKey, projectSharedStateScalar } from '../../engine/project-shared-state.mjs';
import { menuValuesSource } from '../../engine/project-menu-recovery.mjs';
import { createStateValueRows } from './app-state-value-rows.js';
import { setupMenuRecovery } from './app-project-menu-recovery.js';
import { t } from '../i18n/index.js';

// Local scalar drafts only. The parent rechecks saved sources before contributing
// one items_json proposal to the ordinary review/apply/save workflow.
export function setupProjectMenuStateValues({ container, prefix, getContext, onUse, onDirtyChange = () => {}, translate = t }) {
  const document = container.ownerDocument;
  const node = (tag, suffix = '') => { const value = document.createElement(tag); if (suffix) value.id = prefix + suffix; return value; };
  const title = node('h4'), note = node('p'), selector = node('select', 'Select'), choices = node('label'), caption = node('span');
  const load = node('button', 'Load'), add = node('button', 'Add'), clear = node('button', 'Clear'), apply = node('button', 'Apply'), list = node('div'), status = node('p', 'Status');
  const discard = node('button', 'Discard'), recoveryBox = node('section');
  choices.append(caption, selector); container.append(title, note, choices, load, recoveryBox, list, add, clear, discard, apply, status);
  container.className = 'project-menu-state-values'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  for (const button of [load, add, clear, discard, apply]) { button.type = 'button'; button.className = 'doc-btn doc-btn-ghost'; }
  let disposed = false, epoch = 0, selected = '', loaded = null, busy = false, pendingCurrent = null, message = '';
  const context = () => getContext() || {};
  const items = () => (context().items || []).filter(item => ['retry', 'restart'].includes(item.command));
  const currentItem = () => loaded !== null && loaded === selected ? items().find(item => item.id === loaded) : undefined;
  const rowState = () => JSON.stringify(rows.map(row => [row.key.input.value, row.type.input.value, row.value.input.value]));
  let base = '[]', previousDirty = false, loadedSource = '';
  const dirty = () => !disposed && loaded !== null && rowState() !== base;
  const source = () => {
    const { members, sceneId } = context(), item = currentItem();
    const target = item?.command === 'retry' ? item.targetSceneId : sceneId;
    return JSON.stringify([item, members?.find(member => member.objectId === target)]);
  };
  const { rows, field, addRow, replaceRows, refreshRows } = createStateValueRows({
    node, list, translate, enabled: () => enabled() && Boolean(currentItem()) && loadedSource === source(),
    onEdit(action) { epoch++; if (action === 'remove') message = ''; if (!busy) refresh(); },
  });
  const recovery = setupMenuRecovery({ container: recoveryBox, node, field, translate, currentItem, context, valuesJson,
    changed() { epoch++; message = ''; refresh(); },
    stage(next) {
      if (!enabled() || !currentItem() || loadedSource !== source()) return;
      epoch++;
      replaceRows(next);
      message = '复活设置已加入草稿，确认后请填入按钮状态值。'; refresh();
    },
  });
  const connected = () => document.body.contains(container) && recovery.connected() && [selector, load, add, clear, discard, recoveryBox, apply, list, ...rows.flatMap(row => [row.wrapper, row.key.input, row.type.input, row.value.input, row.remove])].every(element => container.contains(element));
  const fingerprint = () => JSON.stringify([selected, selector.value, loaded, source(), recovery.fingerprint(), items(), rows.map(row => [row.serial, row.key.input.value, row.type.input.value, row.value.input.value])]);
  const enabled = () => !disposed && !busy && context().enabled === true && connected();
  function valuesJson() {
    if (loaded !== selected || loadedSource !== source() || !items().some(item => item.id === selected) || rows.length > PROJECT_MENU_LIMITS.valueKeys) return null;
    const output = Object.create(null); let bytes = 0;
    for (const row of rows) {
      const key = row.key.input.value, type = row.type.input.value, text = row.value.input.value;
      if (!projectSharedStateKey(key) || Object.hasOwn(output, key) || !['boolean', 'number', 'string'].includes(type)) return null;
      if (type === 'boolean' && !['true', 'false'].includes(text) || type === 'number' && !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text)) return null;
      const value = type === 'boolean' ? text === 'true' : type === 'number' ? Number(text) : text;
      if (typeof value === 'string' && /[\u0000-\u001f\u007f-\u009f]/u.test(value)) return null;
      try { bytes += key.length + projectSharedStateScalar(value).bytes; } catch { return null; }
      output[key] = value;
    }
    return bytes <= PROJECT_MENU_LIMITS.valueBytes ? JSON.stringify(output) : null;
  }
  selector.addEventListener('change', () => { epoch++; if (!enabled()) return; selected = selector.value; message = ''; refresh(); });
  load.addEventListener('click', () => {
    epoch++; if (!enabled()) return;
    const item = items().find(item => item.id === selected); if (!item) return;
    if (dirty()) return;
    loaded = selected; loadedSource = source(); recovery.reset();
    replaceRows(item.values || {}); base = rowState();
    message = ''; refresh();
  });
  discard.addEventListener('click', () => {
    if (disposed || busy || !connected() || !dirty()) return;
    epoch++; loaded = null; loadedSource = ''; recovery.reset(); replaceRows({}); base = rowState();
    message = ''; refresh();
  });
  add.addEventListener('click', () => { epoch++; if (!enabled() || loaded !== selected || rows.length >= PROJECT_MENU_LIMITS.valueKeys) return; addRow(); message = ''; refresh(); });
  clear.addEventListener('click', () => { epoch++; if (!enabled() || loaded !== selected) return; rows.splice(0).forEach(row => row.wrapper.remove()); message = ''; refresh(); });
  apply.addEventListener('click', async () => {
    if (!enabled()) return; const json = valuesJson(); if (json === null) return;
    const request = ++epoch, signature = fingerprint(), nodes = rows.map(row => [row.key.input, row.type.input, row.value.input]);
    const isCurrent = () => !disposed && request === epoch && connected() && fingerprint() === signature
      && rows.length === nodes.length && rows.every((row, i) => [row.key.input, row.type.input, row.value.input].every((value, at) => value === nodes[i][at]));
    busy = true; pendingCurrent = isCurrent; message = ''; refresh();
    try {
      const values = menuValuesSource(context().itemsJson, selected, JSON.parse(json));
      const applied = await onUse({ itemId: selected, valuesJson: values }, { isCurrent });
      if (applied && isCurrent()) base = rowState();
    }
    catch { if (isCurrent()) message = '状态值未填入；原参数与审阅保持不变。'; }
    finally { if (!disposed) { busy = false; pendingCurrent = null; refresh(); } }
  });
  function refresh() {
    if (disposed) return;
    if (busy && pendingCurrent && !pendingCurrent()) epoch++;
    const available = items(), signature = JSON.stringify(available.map(item => [item.id, item.label, item.command]));
    if (selector.__stateChoices !== signature) {
      selector.replaceChildren(); for (const [value, text] of [['', translate('请选择重试或重开按钮')], ...available.map(item => [item.id, `${item.label} · ${item.id}${item.command === item.id ? '' : ' · ' + item.command}`])]) { const option = node('option'); option.value = value; option.textContent = text; selector.append(option); }
      selector.__stateChoices = signature; selector.value = available.some(item => item.id === selected) ? selected : '';
    }
    // Translate captions in place; uncommitted or invalid author input stays put.
    selector.children[0].textContent = translate('请选择重试或重开按钮');
    title.textContent = translate('菜单状态初始化值'); note.textContent = translate('仅重试与原地重开按钮可设置。只覆盖明确列出的共享状态，不推断初始值；填入后仍需审阅并保存。'); caption.textContent = translate('初始化值所属按钮');
    for (const [button, key] of [[load, '读取按钮当前值'], [add, '添加状态值'], [clear, '清空本次值草稿'], [apply, '填入按钮状态值']]) button.textContent = translate(key);
    const locked = !enabled(), loadedCurrent = Boolean(currentItem()) && loadedSource === source();
    const pending = dirty();
    discard.textContent = translate('放弃状态草稿'); discard.hidden = !pending; discard.disabled = busy;
    recovery.refresh(!locked && loadedCurrent);
    selector.disabled = locked; load.disabled = locked || pending || !available.some(item => item.id === selected); add.disabled = locked || !loadedCurrent || rows.length >= PROJECT_MENU_LIMITS.valueKeys; clear.disabled = locked || !loadedCurrent; apply.disabled = locked || valuesJson() === null;
    refreshRows(locked || !loadedCurrent);
    if (pending !== previousDirty) { previousDirty = pending; onDirtyChange(pending); }
    status.textContent = translate(pending && !loadedCurrent ? '请返回原按钮继续编辑，或放弃状态草稿后重新读取。' : message || (!loadedCurrent ? '明确选择按钮并读取当前值；选择不会替换已有草稿。' : valuesJson() === null ? '请检查状态键、重复项、值类型、有限数值及16键／4096字节限制；草稿保持不变。' : rows.length ? '值草稿尚未填入。只有点击填入才修改菜单参数。' : '当前覆盖为空；填入空对象会明确移除该按钮的全部覆盖值。'));
  }
  refresh(); return Object.freeze({ refresh, dirty, dispose() { disposed = true; epoch++; rows.splice(0); container.replaceChildren(); } });
}
