import { t } from '../i18n/index.js';
import { fieldValueValid, serializeFieldDraft } from './app-field-draft.js';
import { mountFieldRule } from './field-rule-preview.js';
import { openTemplateRulePicker } from './template-rule-picker.js';
import { portableRule } from '../../engine/template-rule-binding.mjs';

export function createFieldEditor({ document, element, changed, assistant, templateRules, translate = t }) {
  const t = translate;
  let source = '', model = null, rows = [], groups = [], busy = false, composing = false;
  let revision = 0, undo = null, rule = null, picker = null;
  const make = (tag, className = '', text = '') => {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
  };
  const toolbar = make('div', 'doc-field-toolbar');
  const search = make('input', 'doc-field-search'); search.type = 'search';
  const filterLabel = make('label', 'doc-field-modified-filter');
  const onlyChanged = make('input'); onlyChanged.type = 'checkbox';
  const filterText = make('span'); filterLabel.appendChild(onlyChanged); filterLabel.appendChild(filterText);
  const count = make('span', 'doc-field-count'); count.setAttribute('aria-live', 'polite');
  toolbar.appendChild(search); toolbar.appendChild(filterLabel); toolbar.appendChild(count);
  const fill = make('button', 'doc-btn doc-field-fill'), revert = make('button', 'doc-btn doc-btn-ghost doc-field-revert');
  fill.type = revert.type = 'button';
  fill.id = 'docFieldFill'; revert.id = 'docFieldRevert';
  fill.hidden = revert.hidden = true;
  const templates = make('button', 'doc-btn doc-btn-ghost');
  templates.type = 'button'; templates.id = 'docFieldRules'; templates.hidden = true;
  if (templateRules) toolbar.appendChild(templates);
  if (assistant) toolbar.appendChild(fill);
  if (assistant || templateRules) toolbar.appendChild(revert);
  const hint = make('p', 'doc-field-hint'), list = make('div', 'doc-field-groups'), empty = make('p', 'doc-field-empty');
  const panel = make('section', 'doc-field-rule');
  panel.hidden = true;
  element.replaceChildren(toolbar, panel, hint, list, empty);
  // A textarea displays CR and CRLF as LF, including line breaks decoded
  // from JSON/YAML escapes. Keep the scalar behind its original display.
  const fieldValue = row => row.input.value === row.initial ? row.field.value : row.input.value;
  const values = () => rows.map(fieldValue);
  const modified = row => row.input.value !== row.baseline;
  function filter() {
    const query = search.value.trim().toLocaleLowerCase();
    let visible = 0;
    for (const row of rows) {
      row.node.hidden = (onlyChanged.checked && !modified(row))
        || ![row.field.group, row.field.label, row.input.value].join(' ').toLocaleLowerCase().includes(query);
      if (!row.node.hidden) visible++;
    }
    for (const group of groups) group.node.hidden = !group.rows.some(row => !row.node.hidden);
    count.textContent = t`显示 ${visible} / ${rows.length} 个字段`;
    empty.hidden = visible > 0;
    empty.textContent = rows.length ? t('没有匹配的字段。') : model?.format === 'json' || model?.format === 'yaml'
      ? t('暂无可编辑字段。请在源码中添加对象字段或列表项。') : t('暂无可编辑字段。可以在源码中添加“字段名：值”，或使用分段编辑。');
  }
  function refreshRow(row) {
    if (row.field.kind === 'string') row.input.rows = Math.min(6, Math.max(1, row.input.value.split('\n').length));
    row.node.classList.toggle('is-modified', modified(row));
    const valid = fieldValueValid(row.field, row.input.value);
    row.input.setAttribute('aria-invalid', String(!valid));
    row.error.hidden = valid;
    row.error.textContent = valid ? '' : t('请输入有效数值，例如 12、-0.5 或 1e3。');
    row.reset.disabled = busy || !modified(row);
  }
  function refreshLanguage() {
    rule?.relabel();
    picker?.relabel();
    actions();
    templates.textContent = t('模板联动 ({0})', model?.templateRules?.rules.length ?? 0);
    search.placeholder = t('筛选字段名或值'); search.setAttribute('aria-label', t('筛选字段名或值'));
    fill.textContent = t('用助手填写');
    revert.textContent = t('撤销本批填写');
    filterText.textContent = t('只看已修改');
    const sections = model?.layout === 'sections';
    hint.textContent = sections
      ? t('这里列出空章节和单行正文。标题保持原样。多行内容请在源码或分段模式中编辑。')
      : t('直接修改右侧的值，保存后生效。未列出的正文保持原样。')
        + (model?.omitted ? ' ' + t('复杂引用、空值与空集合请在源码中编辑。') : '');
    for (const group of groups) group.title.textContent = group.name || (sections ? t('章节正文') : t('字段'));
    for (const row of rows) {
      row.kind.textContent = t({ string: '文本', number: '数值', boolean: '开关' }[row.field.kind]);
      row.reset.textContent = t('恢复'); row.reset.title = t('恢复此字段的原值');
      row.reset.setAttribute('aria-label', t`恢复字段：${row.field.label}`);
      for (const option of row.input.querySelectorAll('option')) option.textContent = option.value === 'true' ? t('是') : t('否');
      refreshRow(row);
    }
    filter();
  }
  function load(nextSource, nextModel) {
    stopRule();
    revision++;
    undo = null;
    source = nextSource; model = nextModel; rows = []; groups = []; composing = false;
    search.value = ''; onlyChanged.checked = false; list.replaceChildren();
    const byName = new Map();
    model.fields.forEach((field, index) => {
      let group = byName.get(field.group);
      if (!group) {
        const node = make('details', 'doc-field-group'), title = make('summary'), table = make('div', 'doc-field-table');
        node.open = true; node.appendChild(title); node.appendChild(table); list.appendChild(node);
        group = { name: field.group, node, title, table, rows: [] }; groups.push(group); byName.set(field.group, group);
      }
      const node = make('div', 'doc-field-row'), label = make('label', 'doc-field-label', field.label);
      const kind = make('small', 'doc-field-kind'), cell = make('div', 'doc-field-cell');
      const input = make(field.kind === 'boolean' ? 'select' : field.kind === 'number' ? 'input' : 'textarea', 'doc-field-input');
      input.id = `docFieldValue-${index}`; input.dataset.fieldIndex = String(index);
      input.setAttribute('aria-label', [field.group, field.label].filter(Boolean).join(' / '));
      input.setAttribute('aria-describedby', `docFieldError-${index}`);
      label.setAttribute('for', input.id); label.appendChild(kind);
      if (field.kind === 'boolean') {
        for (const value of ['true', 'false']) { const option = make('option'); option.value = value; input.appendChild(option); }
      } else if (field.kind === 'number') { input.type = 'text'; input.inputMode = 'decimal'; }
      else { input.rows = Math.min(6, Math.max(1, field.value.split('\n').length)); input.spellcheck = false; }
      input.value = field.value;
      const reset = make('button', 'doc-btn doc-btn-ghost doc-field-reset'); reset.type = 'button';
      const error = make('span', 'doc-field-error'); error.id = `docFieldError-${index}`; error.setAttribute('aria-live', 'polite');
      cell.appendChild(input); cell.appendChild(reset); cell.appendChild(error); node.appendChild(label); node.appendChild(cell); group.table.appendChild(node);
      const initial = input.value;
      const row = { field, node, input, kind, reset, error, initial, baseline: initial, last: initial };
      rows.push(row); group.rows.push(row);
      let preedit = false;
      const update = event => {
        if (row.last === input.value) return false;
        row.last = input.value;
        revision++;
        rule?.changed(preedit || event?.isComposing === true);
        if (undo?.some(entry => entry.index === index && entry.after !== input.value)) forgetUndo();
        refreshRow(row);
        changed();
        return true;
      };
      input.addEventListener('compositionstart', () => { preedit = true; revision++; rule?.changed(true); });
      input.addEventListener('compositionend', () => { preedit = false; if (!update()) rule?.changed(); });
      input.addEventListener('input', update); input.addEventListener('change', () => { update(); filter(); });
      reset.addEventListener('click', () => { if (busy) return; input.value = row.baseline; update(); filter(); (node.hidden ? search : input).focus(); });
    });
    refreshLanguage(); setBusy(busy);
  }
  function forgetUndo() { undo = null; revert.hidden = true; }
  function reveal(indices) {
    search.value = ''; onlyChanged.checked = false;
    const touched = new Set(indices.map(i => rows[i]));
    for (const row of touched) refreshRow(row);
    for (const group of groups) if (group.rows.some(row => touched.has(row))) group.node.open = true;
    filter();
  }
  function capture({ passive = false } = {}) {
    if (busy || !model || !validate(!passive)) return null;
    const start = revision, before = values();
    const current = () => !busy && revision === start && rows.every((row, i) => fieldValue(row) === before[i]);
    function adopt({ changes, candidate }) {
      if (!current()) return false;
      const edits = changes.filter(({ index, value }) => value !== before[index]);
      if (!edits.length || edits.some(({ index, value }) => !rows[index] || !fieldValueValid(rows[index].field, value))) return false;
      for (const { index, value } of edits) rows[index].input.value = value;
      // A select or textarea can normalize an assignment. Never acknowledge a
      // partial batch or a different draft than the one the author reviewed.
      if (serializeFieldDraft(source, model, values()) !== candidate) {
        for (const { index } of edits) rows[index].input.value = before[index];
        return false;
      }
      revision++;
      for (const { index } of edits) rows[index].last = rows[index].input.value;
      undo = edits.map(({ index, value }) => ({ index, before: before[index], after: value }));
      revert.hidden = false;
      reveal(edits.map(edit => edit.index));
      changed();
      return true;
    }
    function focus() { if (undo) rows[undo[0].index].input.focus(); }
    return { source, model, values: before, current, adopt, focus };
  }
  function stopRule() { picker?.close(); rule?.stop(); }
  function actions() {
    fill.hidden = Boolean(rule) || !assistant?.available() || !rows.length;
    templates.hidden = Boolean(rule) || !model?.templateRules?.rules.length;
    templates.disabled = busy || !templateRules?.()?.available();
    templates.title = templates.disabled ? t('当前环境未启用本机 Lese 字段输入。') : '';
  }
  function follow(binding, create, release) {
    if (busy || rule || picker || !(binding.template ? templateRules : assistant)) return null;
    const stage = !binding.template && model.templateRules && templateRules?.()?.stage;
    const declaration = stage && portableRule(model, binding);
    rule = mountFieldRule({ document, panel, toolbar, rows, binding, create, t,
      ...(declaration ? { stage: () => stage(model.templateRules, declaration) } : {}),
      focusDraft() { if (undo) rows[undo[0].index].input.focus(); },
      close(restore) {
        rule = null;
        release();
        actions();
        const launcher = binding.template ? templates : fill;
        if (restore) (launcher.hidden || launcher.disabled ? search : launcher).focus();
      },
    });
    templates.hidden = fill.hidden = true;
    return rule;
  }
  templates.addEventListener('click', () => {
    if (busy || picker || rule || templates.hidden || templates.disabled) return;
    const visit = templateRules()?.prepare();
    if (!visit) return;
    picker = openTemplateRulePicker({ document, visit, launcher: templates, t, closed() { picker = null; } });
  });
  fill.addEventListener('click', () => {
    if (!busy && !fill.hidden && assistant?.available()) assistant.open(fill);
  });
  revert.addEventListener('click', () => {
    if (busy || !undo) return;
    if (undo.some(({ index, after }) => rows[index].input.value !== after)) { forgetUndo(); return; }
    const indices = undo.map(item => item.index);
    for (const { index, before } of undo) {
      const row = rows[index];
      row.input.value = before;
      row.last = row.input.value;
    }
    revision++;
    rule?.changed();
    forgetUndo();
    reveal(indices);
    changed();
    rows[indices[0]].input.focus();
  });
  function setBusy(value) {
    busy = value;
    if (busy) stopRule();
    actions();
    picker?.update();
    revert.hidden = !undo;
    fill.disabled = revert.disabled = busy;
    for (const row of rows) {
      row.input.readOnly = busy; row.input.disabled = busy && row.field.kind === 'boolean'; refreshRow(row);
    }
  }
  function validate(focus = true) {
    const invalid = rows.find(row => !fieldValueValid(row.field, row.input.value));
    if (!invalid) return true;
    if (!focus) return false;
    search.value = ''; onlyChanged.checked = false; filter();
    const group = groups.find(group => group.rows.includes(invalid)); group.node.open = true;
    refreshRow(invalid); invalid.input.focus(); return false;
  }
  search.addEventListener('compositionstart', () => { composing = true; });
  search.addEventListener('compositionend', () => { composing = false; filter(); });
  search.addEventListener('input', event => { if (!composing && !event.isComposing) filter(); });
  onlyChanged.addEventListener('change', filter);
  return { load, setBusy, validate, refreshLanguage, capture, follow, stopRule,
    focus: () => { (rows[0]?.input || search).focus(); },
    refreshValues() {
      const edited = rows.some(row => row.last !== row.input.value);
      for (const row of rows) { row.last = row.input.value; refreshRow(row); }
      if (!edited) return;
      if (undo?.some(({ index, after }) => rows[index].input.value !== after)) forgetUndo();
      revision++;
      rule?.changed();
    },
    content: () => model ? serializeFieldDraft(source, model, values()) : source,
    commit: () => { stopRule(); revision++; forgetUndo(); rows.forEach(row => { row.baseline = row.input.value; refreshRow(row); }); filter(); },
    textInputs: () => rows.filter(row => row.field.kind === 'string').map(row => row.input),
    isMediaReference: input => rows.find(row => row.input === input)?.field.mediaReference || false,
  };
}
