import { t } from '../i18n/index.js';
import { MAX_WORKLOAD_FIELDS } from '../../engine/workload-fields.mjs';
import { propertyWhitespace, setupComparisonPane, showPropertyChange } from './world-property-comparison.js';

function node(tag, className = '', text = '') {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}
const kindName = kind => ({ number: t('数值'), boolean: t('开关'), string: t('文本') })[kind];

export function fieldNames(workload) {
  return workload.fields.map(field => {
    const item = node('span', 'assistant-slot');
    item.append(node('small', '', field.slot), document.createTextNode([field.group, field.label].filter(Boolean).join(' / ')),
      node('small', '', kindName(field.kind)));
    return item;
  });
}

export function workloadReview(workload, values, current, changesOnly = false) {
  const table = node('table', 'assistant-batch-review');
  table.tabIndex = -1;
  const common = workload.fields.every(field => field.group === workload.fields[0].group);
  const title = common && workload.fields[0].group;
  const headers = [t('当前草稿'), current ? t('建议值（未采用）') : t('历史建议')];
  table.setAttribute('aria-label', t('逐项核对草稿和建议'));
  const head = table.createTHead().insertRow();
  for (const text of [title || t('字段'), ...headers]) {
    const cell = node('th', '', text);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = table.createTBody();
  workload.fields.forEach((field, i) => {
    if (changesOnly && workload.original[i] === values[i]) return;
    const row = body.insertRow();
    const heading = node('th'), name = [!common && field.group, field.label].filter(Boolean).join(' / ');
    heading.scope = 'row';
    heading.append(node('small', '', field.slot), document.createTextNode(name));
    row.append(heading);
    const panes = headers.map(label => {
      const cell = row.insertCell(), pane = node('pre');
      setupComparisonPane(pane, [field.slot, name, label].join(' · '));
      cell.append(pane, node('small', 'world-property-space'));
      return pane;
    });
    showPropertyChange(...panes, workload.original[i], values[i]);
  });
  return table;
}

// This selector is local. Even previously filled values are never included in
// the card. Show the names and groups exactly as a driver will receive them.
export function chooseWorkload({ draft, current, onSelect, onCancel }) {
  const dialog = node('dialog', 'studio-assistant assistant-chooser');
  dialog.id = 'assistantFieldsDialog';
  dialog.setAttribute('aria-labelledby', 'assistantFieldsTitle');
  dialog.setAttribute('data-viento-close-guard', 'true');
  const title = node('h2', '', t('选择要填写的字段'));
  title.id = 'assistantFieldsTitle';
  const note = node('p', 'assistant-caption', t('仅分享所选字段的名称、分组、类型和你的目标。当前值留在本机。'));
  const header = node('header', 'assistant-chooser-header');
  const toolbar = node('div', 'assistant-chooser-toolbar'), search = node('input');
  search.type = 'search';
  search.placeholder = t('筛选字段名或分组');
  search.setAttribute('aria-label', search.placeholder);
  const all = node('button', '', t('选择可见项'));
  all.id = 'assistantFieldsAll';
  toolbar.append(search, all);
  header.append(title, note, toolbar);
  const list = node('div', 'assistant-choice-list');
  const empty = node('p', 'assistant-caption');
  const rows = [], groups = new Map(), selected = new Set();
  for (const field of draft.choices) {
    if (!field.available) continue;
    if (!groups.has(field.group)) {
      const group = node('fieldset');
      group.append(node('legend', '', field.group || t('字段')));
      groups.set(field.group, group);
      list.append(group);
    }
    const row = node('label', 'assistant-choice');
    const input = node('input');
    input.type = 'checkbox';
    input.value = String(field.index);
    const info = node('span', '');
    const value = propertyWhitespace(field.value) || field.value;
    info.append(node('strong', '', field.label), node('span', 'assistant-caption', value));
    row.append(input, info, node('span', 'assistant-caption', kindName(field.kind)));
    groups.get(field.group).append(row);
    rows.push({ input, row, match: (field.group + ' ' + field.label).toLocaleLowerCase() });
    input.addEventListener('change', () => {
      if (input.checked) selected.add(field.index);
      else selected.delete(field.index);
      refresh();
    });
  }
  list.append(empty);
  const footer = node('footer', 'assistant-bottom');
  const count = node('span', 'assistant-caption');
  count.setAttribute('role', 'status');
  const cancel = node('button', '', t('取消'));
  const proceed = node('button', 'assistant-primary', t('下一步'));
  proceed.id = 'assistantFieldsConfirm';
  footer.append(count, cancel, proceed);
  dialog.append(header, list, footer);
  document.body.append(dialog);
  let closed = false;
  function finish(selection, restore = true) {
    if (closed) return;
    closed = true;
    dialog.close();
    dialog.remove();
    if (selection) onSelect(selection);
    else onCancel(restore);
  }
  function refresh() {
    if (closed) return;
    const query = search.value.trim().toLocaleLowerCase();
    const visible = rows.filter(item => {
      item.input.disabled = !item.input.checked && selected.size >= MAX_WORKLOAD_FIELDS;
      item.row.hidden = !item.match.includes(query);
      return !item.row.hidden;
    });
    for (const group of groups.values()) group.hidden = !group.querySelector('label:not([hidden])');
    const more = visible.filter(item => !item.input.checked).length;
    all.disabled = visible.length === 0 || selected.size + more > MAX_WORKLOAD_FIELDS;
    all.textContent = visible.length && !more ? t('取消选择可见项') : t('选择可见项');
    count.textContent = t('已选 {0} 项，最多 {1} 项', selected.size, MAX_WORKLOAD_FIELDS);
    empty.hidden = visible.length > 0;
    empty.textContent = rows.length ? t('没有匹配的字段。') : t('当前模板没有可填写的普通字段。');
    proceed.disabled = !selected.size || selected.size > MAX_WORKLOAD_FIELDS;
    if (!current() || !draft.current()) {
      proceed.disabled = true;
      count.textContent = t('草稿已变化，请重新选择字段。');
    }
  }
  search.addEventListener('input', refresh);
  all.addEventListener('click', () => {
    if (all.disabled) return;
    const visible = rows.filter(item => !item.row.hidden);
    const choose = visible.some(item => !item.input.checked);
    for (const { input } of visible) {
      input.checked = choose;
      if (choose) selected.add(Number(input.value));
      else selected.delete(Number(input.value));
    }
    refresh();
  });
  proceed.addEventListener('click', () => {
    refresh();
    if (!proceed.disabled) finish(draft.select([...selected]));
  });
  cancel.addEventListener('click', () => finish());
  dialog.addEventListener('cancel', event => { event.preventDefault(); finish(); });
  dialog.addEventListener('close', () => finish());
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault();
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  });
  refresh();
  dialog.showModal();
  (rows.length ? search : cancel).focus();
  return { refresh, close: () => finish(null, false) };
}
