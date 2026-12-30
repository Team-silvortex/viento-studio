import { t } from '../i18n/index.js';
import { fieldValueValid, restoreFieldDraft, serializeFieldDraft } from './app-field-draft.js';
import { restoreInputBreaks } from '../../engine/source-text.mjs';
import { insertNativeText } from './app-native-text.js';
import { bindTextControl } from './app-keyboard.js';
import { releaseHistoryTool, resetHistoryTool } from './app-editor-history.js';
import { MEDIA_KINDS } from '../../engine/media-format.mjs';
import { mountFieldRule } from './field-rule-preview.js';
import { openTemplateRulePicker } from './template-rule-picker.js';
import { portableRule } from '../../engine/template-rule-binding.mjs';

// Number duplicates in the complete group. Filtering rows must not change
// which input or Reset the author can identify by its accessible name.
function fieldLabels(fields) {
  const occurrences = new Map();
  const labels = fields.map(({ group, label }, index) => {
    const key = JSON.stringify([group, label]);
    if (!occurrences.has(key)) occurrences.set(key, []);
    occurrences.get(key).push(index);
    return label;
  });
  for (const indices of occurrences.values()) {
    if (indices.length > 1) indices.forEach((index, i) => { labels[index] += ` (${i + 1}/${indices.length})`; });
  }
  return labels;
}

// After a reparse, neither the old slot number nor the text the author
// selected identifies a row. Only follow an unambiguous named field.
function returningIndex(model, field, next) {
  if (!field || model.format !== next.format || model.layout !== next.layout
    || (model.format !== 'text' && !field.rulePath)) return -1;
  const named = item => item.group === field.group && item.label === field.label;
  if (model.fields.filter(named).length !== 1 || next.fields.filter(named).length !== 1) return -1;
  return next.fields.findIndex(item => named(item) && item.kind === field.kind && item.key === field.key
    && !field.ruleAmbiguous && !item.ruleAmbiguous && item.mediaReference === field.mediaReference
    && JSON.stringify(item.rulePath) === JSON.stringify(field.rulePath));
}

export function createFieldEditor({ document, element, changed, assistant, templateRules, translate = t, filterInput }) {
  const t = translate;
  let source = '', model = null, rows = [], groups = [], busy = false, composing = false;
  let revision = 0, undo = null, rule = null, picker = null, suspendedChoice = null, lastFocus = null;
  const make = (tag, className = '', text = '') => {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
  };
  const toolbar = make('div', 'doc-field-toolbar');
  let search = filterInput || make('input', 'doc-field-search');
  search.hidden = false; search.type = 'search';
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
  // Reserve space for the actual filter bar, including translated buttons
  // wrapping onto extra rows. Native Home/End scrolling uses the same size.
  const Observer = document.defaultView?.ResizeObserver;
  const observer = Observer && new Observer(() => {
    if (toolbar.offsetHeight) toolbar.closest('.doc-editor-surface')?.style.setProperty('--field-toolbar-height', toolbar.offsetHeight + 'px');
  });
  observer?.observe(toolbar);
  // A textarea displays CR and CRLF as LF, including line breaks decoded
  // from JSON/YAML escapes. Keep the scalar behind its original display.
  const fieldValue = row => {
    const value = row.input.value, original = row.field.value;
    if (value === row.initial) return original;
    return row.field.kind === 'string' && original.includes('\r') ? restoreInputBreaks(original, value) : value;
  };
  const values = () => rows.map(fieldValue);
  const modified = row => row.input.value !== row.baseline;
  function filter() {
    const query = search.value.trim().toLocaleLowerCase();
    const focused = document.activeElement;
    let hiddenFocus;
    let visible = 0;
    for (const row of rows) {
      row.node.hidden = (onlyChanged.checked && !modified(row))
        || ![row.field.group, row.label, row.input.value].join(' ').toLocaleLowerCase().includes(query);
      if (!row.node.hidden) visible++;
      else if (row.input === focused) hiddenFocus = row;
    }
    for (const group of groups) group.node.hidden = !group.rows.some(row => !row.node.hidden);
    showCount(visible);
    // Saving or reverting a value can remove its own row. Preserve a
    // newer focus choice if the browser has already moved elsewhere.
    if (hiddenFocus && [focused, document.body].includes(document.activeElement)) focusRow(hiddenFocus);
  }
  function showCount(visible) {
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
    if (row.resetIssue?.value !== row.input.value || !modified(row)) row.resetIssue = null;
    const issue = row.resetIssue?.partial ? t('字段未能完整恢复，请检查内容或撤销后重试。')
      : row.resetIssue ? t('当前浏览器无法保留撤销记录，未恢复字段。') : '';
    row.error.hidden = valid && !issue;
    row.error.textContent = [issue, valid ? '' : t('请输入有效数值，例如 12、-0.5 或 1e3。')].filter(Boolean).join(' ');
    row.reset.disabled = busy || !modified(row);
  }
  // Reset is an edit in this control. Assigning .value on a live text
  // input can leave its previous Undo targeting unrelated characters.
  function resetText(row, index) {
    const { input, baseline } = row;
    const before = input.value, start = revision;
    const { selectionStart, selectionEnd, selectionDirection } = input;
    const ready = () => !busy && revision === start && rows[index] === row && document.activeElement === input
      && !input.readOnly && !input.disabled && input.value === before && row.baseline === baseline;
    input.focus();
    if (!ready()) return false;
    input.select();
    if (!ready() || input.selectionStart !== 0 || input.selectionEnd !== before.length) return false;
    try { insertNativeText(document, input, baseline); } catch { /* Inspect the actual result. */ }
    if (rows[index] !== row || busy || row.baseline !== baseline) return false;
    if (input.value !== baseline) {
      if (ready() && input.selectionStart === 0 && input.selectionEnd === before.length) {
        input.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
      }
      row.resetIssue = { value: input.value, partial: input.value !== before };
      refreshRow(row);
    }
    return true;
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
      : t('直接修改字段值，保存后生效。未列出的正文保持原样。')
        + (model?.omitted ? ' ' + t('复杂引用、空值与空集合请在源码中编辑。') : '');
    for (const group of groups) group.title.textContent = group.name || (sections ? t('章节正文') : t('字段'));
    for (const row of rows) {
      row.kind.textContent = t({ string: '文本', number: '数值', boolean: '开关' }[row.field.kind]);
      row.reset.textContent = t('恢复'); row.reset.title = t('恢复此字段的原值');
      row.reset.setAttribute('aria-label', t`恢复字段：${row.input.getAttribute('aria-label')}`);
      for (const option of row.input.querySelectorAll('option')) option.textContent = option.value === 'true' ? t('是') : t('否');
      refreshRow(row);
    }
    // Language changes can arrive while an edit no longer matches the
    // search, even with a dialog open. Keep the rows that are on screen.
    showCount(rows.filter(row => !row.node.hidden).length);
  }
  function load(nextSource, nextModel, { revisit = false, reuse = false } = {}) {
    stopRule();
    revision++;
    undo = null;
    suspendedChoice = null;
    const previous = rows;
    const restored = reuse ? restoreFieldDraft(source, model, values(), nextSource, nextModel) : null;
    const target = revisit && !lastFocus?.preedit ? returningIndex(model, lastFocus?.field, nextModel) : -1;
    const selected = target >= 0 && fieldValue(lastFocus) === nextModel.fields[target].value ? lastFocus.input : null;
    source = restored?.source ?? nextSource;
    model = restored?.model ?? nextModel;
    // A read-only detour should not discard native history or the author's
    // position. Reuse only a complete, compatible table. The revision above
    // retires captures from the previous visit in either case.
    if (restored && !composing && rows.length === model.fields.length && rows.every((row, index) =>
      restored.retained[index] === index && !row.preedit && row.last === row.input.value)) {
      rows.forEach((row, index) => { row.field = model.fields[index]; });
      filter(); refreshLanguage(); setBusy(busy);
      return;
    }
    rows = []; groups = []; lastFocus = revisit ? 'search' : null;
    resetHistoryTool(search, '', composing);
    composing = false; onlyChanged.checked = false; list.replaceChildren();
    const byName = new Map(), labels = fieldLabels(model.fields);
    model.fields.forEach((field, index) => {
      let group = byName.get(field.group);
      if (!group) {
        const node = make('details', 'doc-field-group'), title = make('summary'), table = make('div', 'doc-field-table');
        node.open = true; node.appendChild(title); node.appendChild(table); list.appendChild(node);
        group = { name: field.group, node, title, table, rows: [] }; groups.push(group); byName.set(field.group, group);
      }
      const node = make('div', 'doc-field-row'), label = make('label', 'doc-field-label', labels[index]);
      const kind = make('small', 'doc-field-kind'), cell = make('div', 'doc-field-cell');
      const input = make(field.kind === 'boolean' ? 'select' : field.kind === 'number' ? 'input' : 'textarea', 'doc-field-input');
      input.id = `docFieldValue-${index}`; input.dataset.fieldIndex = String(index);
      input.setAttribute('aria-label', [field.group, labels[index]].filter(Boolean).join(' / '));
      input.setAttribute('aria-describedby', `docFieldError-${index}`);
      label.setAttribute('for', input.id); label.appendChild(kind);
      if (field.kind === 'boolean') {
        for (const value of ['true', 'false']) { const option = make('option'); option.value = value; input.appendChild(option); }
      } else if (field.kind === 'number') { input.type = 'text'; input.inputMode = 'decimal'; }
      else { input.rows = Math.min(6, Math.max(1, field.value.split('\n').length)); input.spellcheck = false; }
      input.value = nextModel.fields[index].value;
      const reset = make('button', 'doc-btn doc-btn-ghost doc-field-reset'); reset.type = 'button';
      const error = make('span', 'doc-field-error'); error.id = `docFieldError-${index}`; error.setAttribute('aria-live', 'polite');
      cell.appendChild(input); cell.appendChild(reset); cell.appendChild(error); node.appendChild(label); node.appendChild(cell); group.table.appendChild(node);
      const original = previous[restored?.retained[index]];
      const { initial, baseline } = original ?? { initial: input.value, baseline: input.value };
      const row = { field, node, input, kind, reset, error, initial, baseline, label: labels[index], last: input.value, group: group.node };
      rows.push(row); group.rows.push(row);
      if (index === target) {
        lastFocus = row;
        if (selected?.selectionStart != null && selected.value === input.value) {
          input.setSelectionRange(selected.selectionStart, selected.selectionEnd, selected.selectionDirection);
        }
      }
      const update = event => {
        if (rows[index] !== row || row.last === input.value) return false;
        row.last = input.value;
        revision++;
        rule?.changed(row.preedit || event?.isComposing === true);
        if (undo?.some(entry => entry.index === index && entry.after !== input.value)) forgetUndo();
        refreshRow(row);
        changed();
        return true;
      };
      input.addEventListener('focus', () => { if (rows[index] === row) lastFocus = row; });
      input.addEventListener('compositionstart', () => {
        if (rows[index] !== row) return;
        row.preedit = true; revision++; rule?.changed(true);
      });
      input.addEventListener('compositionend', () => {
        if (rows[index] !== row) return;
        row.preedit = false; if (!update()) rule?.changed();
      });
      input.addEventListener('input', update);
      input.addEventListener('change', () => {
        if (rows[index] !== row) return;
        update();
        if (field.kind === 'boolean') filter();
      });
      // Text controls send change before focus reaches Reset. Filtering
      // on that event can remove the button in the middle of a click or Tab.
      // A modal temporarily borrows focus and needs the same row on return.
      if (field.kind !== 'boolean') node.addEventListener('focusout', ({ relatedTarget }) => {
        if (rows[index] === row && relatedTarget && !node.contains(relatedTarget)
          && !relatedTarget.closest?.('dialog[open]')
          && (onlyChanged.checked || search.value.trim())) filter();
      });
      reset.addEventListener('click', () => {
        if (busy || row.preedit || rows[index] !== row || !modified(row)) return;
        if (field.kind === 'boolean') input.value = row.baseline;
        else if (!resetText(row, index)) return;
        update();
        filter();
        if (rows[index] === row && [input, reset, document.body].includes(document.activeElement)) focusRow(row);
      });
    });
    refreshLanguage(); setBusy(busy);
  }
  function forgetUndo() { undo = null; revert.hidden = true; }
  function reveal(indices) {
    resetHistoryTool(search); onlyChanged.checked = false;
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
  function focusRow(row) {
    if (!row.node.hidden) row.input.focus();
    else (onlyChanged.checked && !modified(row) ? onlyChanged : search).focus();
  }
  function setBusy(value) {
    // Select elements have no read-only mode. Disabling one moves focus
    // to the page body until the command ends or the user chooses a target.
    if (value && !busy) suspendedChoice = rows.find(row =>
      row.field.kind === 'boolean' && row.input === document.activeElement);
    busy = value;
    if (busy) stopRule();
    actions();
    picker?.update();
    revert.hidden = !undo;
    fill.disabled = revert.disabled = busy;
    for (const row of rows) {
      row.input.readOnly = busy; row.input.disabled = busy && row.field.kind === 'boolean'; refreshRow(row);
    }
    if (!busy && suspendedChoice) {
      const row = suspendedChoice;
      suspendedChoice = null;
      if (document.activeElement === document.body) focusRow(row);
    }
  }
  function validate(focus = true) {
    const invalid = rows.find(row => !fieldValueValid(row.field, row.input.value));
    if (!invalid) return true;
    if (!focus) return false;
    resetHistoryTool(search); onlyChanged.checked = false; filter();
    const group = groups.find(group => group.rows.includes(invalid)); group.node.open = true;
    refreshRow(invalid); invalid.input.focus(); return false;
  }
  function commit() {
    stopRule();
    revision++;
    forgetUndo();
    for (const row of rows) {
      row.baseline = row.input.value;
      refreshRow(row);
    }
    filter();
  }
  const unbindSearch = bindTextControl(search, next => { search = next; }, {
    focus() { lastFocus = 'search'; },
    compositionstart() { composing = true; },
    compositionend() { composing = false; filter(); },
    input(event) { if (!composing && !event.isComposing) filter(); },
  });
  onlyChanged.addEventListener('focus', () => { lastFocus = 'modified'; });
  onlyChanged.addEventListener('change', filter);
  return { load, setBusy, validate, refreshLanguage, capture, follow, stopRule,
    release() {
      revision++;
      stopRule();
      observer?.disconnect();
      unbindSearch();
      source = ''; model = null; rows = []; groups = [];
      undo = suspendedChoice = lastFocus = null;
      return composing ? null : releaseHistoryTool(search);
    },
    focus() {
      if (!lastFocus) (rows[0]?.input || search).focus();
      else if (lastFocus === 'modified') onlyChanged.focus();
      else if (lastFocus === 'search' || !lastFocus.group.open) search.focus();
      else focusRow(lastFocus);
    },
    refreshValues() {
      const edited = rows.some(row => row.last !== row.input.value);
      for (const row of rows) { row.last = row.input.value; refreshRow(row); }
      if (!edited) return;
      if (undo?.some(({ index, after }) => rows[index].input.value !== after)) forgetUndo();
      revision++;
      rule?.changed();
    },
    content: () => model ? serializeFieldDraft(source, model, values()) : source,
    commit,
    acceptsMedia: input => groups.some(group => group.node.open && group.rows.some(row =>
      row.input === input && !row.node.hidden && row.field.kind === 'string')),
    isMediaReference(input) {
      const field = rows.find(row => row.input === input)?.field;
      if (field?.mediaTypeFieldId == null) return field?.mediaReference || false;
      const type = rows.find(row => row.field.id === field.mediaTypeFieldId)?.input.value;
      return MEDIA_KINDS.includes(type) ? type : false;
    },
  };
}
