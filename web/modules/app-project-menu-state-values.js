import { PROJECT_MENU_LIMITS } from '../../engine/project-menu.mjs';
import { projectSharedStateKey, projectSharedStateScalar } from '../../engine/project-shared-state.mjs';
import { menuValuesSource } from '../../engine/project-menu-recovery.mjs';
import { setupMenuRecovery } from './app-project-menu-recovery.js';
import { t } from '../i18n/index.js';

// Local scalar drafts only. The parent rechecks saved sources before contributing
// one items_json proposal to the ordinary review/apply/save workflow.
export function setupProjectMenuStateValues({ container, prefix, getContext, onUse, onDirtyChange = () => {}, translate = t }) {
  const document = container.ownerDocument, rows = [];
  const node = (tag, suffix = '') => { const value = document.createElement(tag); if (suffix) value.id = prefix + suffix; return value; };
  const title = node('h4'), note = node('p'), selector = node('select', 'Select'), choices = node('label'), caption = node('span');
  const load = node('button', 'Load'), add = node('button', 'Add'), clear = node('button', 'Clear'), apply = node('button', 'Apply'), list = node('div'), status = node('p', 'Status');
  const discard = node('button', 'Discard'), recoveryBox = node('section');
  choices.append(caption, selector); container.append(title, note, choices, load, recoveryBox, list, add, clear, discard, apply, status);
  container.className = 'project-menu-state-values'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  for (const button of [load, add, clear, discard, apply]) { button.type = 'button'; button.className = 'doc-btn doc-btn-ghost'; }
  let disposed = false, serial = 0, epoch = 0, selected = '', loaded = null, busy = false, pendingCurrent = null, message = '';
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
  function field(wrapper, suffix, tag = 'input') {
    const label = node('label'), caption = node('span'), input = node(tag, suffix); label.append(caption, input); wrapper.append(label); return { caption, input };
  }
  function addRow(key = '', value, type = '') {
    const index = serial++, wrapper = node('div'); wrapper.className = 'project-menu-state-row';
    const row = { serial: index, wrapper, key: field(wrapper, `Row${index}Key`), type: field(wrapper, `Row${index}Type`, 'select'), value: field(wrapper, `Row${index}Value`, type === 'boolean' ? 'select' : 'input'), remove: node('button', `Row${index}Remove`) };
    for (const [value, label] of [['', '请选择值类型'], ['boolean', '布尔值'], ['number', '数值'], ['string', '文本']]) { const option = node('option'); option.value = value; option.dataset.label = label; row.type.input.append(option); }
    row.type.input.value = type; row.key.input.value = key; row.key.input.maxLength = 64;
    function configureValue(nextType, nextValue = '') {
      const replacement = node(nextType === 'boolean' ? 'select' : 'input', `Row${index}Value`);
      if (nextType === 'boolean') for (const value of ['', 'true', 'false']) { const option = node('option'); option.value = value; option.textContent = value || translate('请选择布尔值'); replacement.append(option); }
      else { replacement.type = 'text'; replacement.spellcheck = false; replacement.maxLength = 4096; }
      const previous = row.value.input; previous.parentElement.replaceChildren(row.value.caption, replacement); row.value.input = replacement; replacement.value = nextValue;
      replacement.addEventListener(nextType === 'boolean' ? 'change' : 'input', () => { epoch++; if (!busy) refresh(); });
    }
    configureValue(type, value === undefined ? '' : String(value));
    row.remove.type = 'button'; row.remove.className = 'doc-btn doc-btn-ghost'; wrapper.append(row.remove); list.append(wrapper); rows.push(row);
    row.key.input.addEventListener('input', () => { epoch++; if (!busy) refresh(); });
    row.type.input.addEventListener('change', () => { epoch++; if (!enabled()) return; configureValue(row.type.input.value); refresh(); });
    row.remove.addEventListener('click', () => { epoch++; if (!enabled() || !rows.includes(row) || !container.contains(row.wrapper)) return; rows.splice(rows.indexOf(row), 1); wrapper.remove(); message = ''; refresh(); });
  }
  function replaceRows(values) {
    rows.splice(0).forEach(row => row.wrapper.remove());
    for (const [key, value] of Object.entries(values)) addRow(key, value, typeof value);
  }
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
    for (const row of rows) {
      row.key.caption.textContent = translate('状态键'); row.type.caption.textContent = translate('值类型'); row.value.caption.textContent = translate('状态值'); row.remove.textContent = translate('移除此值');
      for (const option of row.type.input.children) option.textContent = translate(option.dataset.label);
      if (row.value.input.tagName === 'SELECT') row.value.input.children[0].textContent = translate('请选择布尔值');
      for (const element of [row.key.input, row.type.input, row.value.input, row.remove]) element.disabled = locked || !loadedCurrent;
    }
    if (pending !== previousDirty) { previousDirty = pending; onDirtyChange(pending); }
    status.textContent = translate(pending && !loadedCurrent ? '请返回原按钮继续编辑，或放弃状态草稿后重新读取。' : message || (!loadedCurrent ? '明确选择按钮并读取当前值；选择不会替换已有草稿。' : valuesJson() === null ? '请检查状态键、重复项、值类型、有限数值及16键／4096字节限制；草稿保持不变。' : rows.length ? '值草稿尚未填入。只有点击填入才修改菜单参数。' : '当前覆盖为空；填入空对象会明确移除该按钮的全部覆盖值。'));
  }
  refresh(); return Object.freeze({ refresh, dirty, dispose() { disposed = true; epoch++; rows.splice(0); container.replaceChildren(); } });
}
