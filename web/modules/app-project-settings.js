import { t, translatePage, onLanguageChange, translateMessage, asUiMessage } from '../i18n/index.js';
import { diagnosticMessage, translateDiagnostic } from '../i18n/diagnostics.js';
import { requestProject } from './app-doc-service.js';
import { renderDocumentLayout } from './app-document-layout.js';
import { serializeSourceDraft } from './app-editor-draft.js';
import { isComposingInput, replaceTextDraft } from './app-keyboard.js';
import { setupProjectCapabilities } from './app-project-capabilities.js';
import { setupTemplateRules } from './project-template-rules.js';

export function setupProjectSettings({ getContext, applied, setBusy, ruleTransfer, ruleTrial }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'projectSettingsDialog'; dialog.className = 'project-settings';
  dialog.setAttribute('aria-labelledby', 'projectSettingsTitle');
  dialog.innerHTML = `<header><div><h2 id="projectSettingsTitle" data-i18n="项目类型与模板"></h2><p id="projectSettingsName"></p></div><button type="button" id="projectSettingsClose" data-i18n="返回编辑器"></button></header>
    <p id="projectSettingsMessage" role="status" aria-live="polite"></p>
    <div class="project-settings-body"><p data-i18n="先定义文档类型与模板，再新建内容、关联故事和素材，最后导出整个项目。"></p>
    <div id="projectCapabilitiesContainer"></div>
    <div class="project-settings-grid"><aside><label for="projectTypeList" data-i18n="文档类型"></label><select id="projectTypeList" size="9"></select><button type="button" id="projectTypeAdd" data-i18n="新增类型"></button></aside>
    <form id="projectTypeForm"><fieldset id="projectTypeFields">
      <div class="project-type-properties"><label><span data-i18n="类型名称"></span><input id="projectTypeLabel" maxlength="120" required></label><label><span data-i18n="类型标识"></span><input id="projectTypeId" pattern="[a-z][a-z0-9_-]{0,63}" maxlength="64" required placeholder="species"></label>
      <label><span data-i18n="默认子目录"></span><input id="projectTypeDirectory" placeholder="species"></label><label><span data-i18n="解析方式"></span><select id="projectTypeProfile"><option value="structured" data-i18n="字段与段落"></option><option value="prose" data-i18n="叙事正文"></option></select></label></div>
      <p data-i18n="类型标识创建后固定。子目录相对于项目正文目录；已有文档的位置和归属保持原样。"></p>
      <label for="projectTemplateFormat" data-i18n="模板格式"></label><select id="projectTemplateFormat"><option value="md">Markdown</option><option value="txt" data-i18n="纯文本"></option><option value="json">JSON</option><option value="yaml">YAML</option><option value="yml">YML</option></select>
      <label for="projectTemplateContent" data-i18n="模板正文"></label><textarea id="projectTemplateContent" rows="12" spellcheck="false"></textarea>
      <p data-i18n="标题决定默认分区；字段名自由填写。修改模板只影响之后新建的文档。"></p>
      <details><summary data-i18n="字段解析与展示规则"></summary><p data-i18n="规则作用于这个类型的所有文档。每行填写一个字段名，按名称精确匹配。"></p>
        <label><span data-i18n="作为标题的字段（可选）"></span><input id="projectTitleField" maxlength="120"></label>
        <div class="project-type-properties"><label><span data-i18n="叙事中仍需识别的字段"></span><textarea id="projectAllowedFields" rows="4"></textarea></label><label><span data-i18n="可包含子字段的长文本字段"></span><textarea id="projectMultilineFields" rows="4"></textarea></label><label><span data-i18n="结束长文本的字段"></span><textarea id="projectBoundaryFields" rows="4"></textarea></label></div>
        <p data-i18n="字段分组可重新安排展示顺序；未列出的内容仍会保留。"></p><div id="projectFieldGroups"></div><button type="button" id="projectGroupAdd" data-i18n="添加字段分组"></button>
      </details>
      <details id="projectTemplateRules"></details>
    </fieldset></form></div>
    <section id="projectTemplatePreviewPanel" hidden><h3 data-i18n="模板预览"></h3><div id="projectTemplatePreviewContent" class="project-template-preview"></div></section></div>
    <footer class="project-settings-actions"><button type="button" id="projectTypeCancel" data-i18n="取消新增" hidden></button><button type="button" id="projectTemplatePreview" data-i18n="预览解析结果"></button><button type="submit" form="projectTypeForm" id="projectTemplateSave" data-i18n="保存并应用"></button></footer>`;
  document.body.appendChild(dialog);
  const el = (id) => dialog.querySelector(`#${id}`);
  const message = el('projectSettingsMessage');
  const capabilities = setupProjectCapabilities({ container: el('projectCapabilitiesContainer'),
    getContext: () => ({ ...getContext(), open: dialog.open }) });
  // Native close events are queued and may arrive after a new session opens.
  dialog.addEventListener('close', () => { if (!dialog.open) capabilities.closed(); });
  let configuration, selected = '', returnType = '', original = '', busy = false, changed = false;
  let draftSuccess = false, templateSource = '';
  const selectedEntry = () => configuration?.entries.find(entry => entry.type.id === selected);
  // A failed read can supply an empty placeholder. A successfully read empty
  // template and a visible template with a parse error remain ordinary edits.
  const unread = entry => Boolean(entry?.problem && !entry.content);
  function status(text = '', warning = false) {
    const entry = selectedEntry();
    message.classList.toggle('is-warning', warning || unread(entry));
    if (!unread(entry)) { message.textContent = text; return; }
    const problem = diagnosticMessage(entry.problemMessage, entry.problem);
    message.textContent = text ? t('{0}\n{1}', problem, asUiMessage(text)) : t(problem);
  }
  const rulePanel = el('projectTemplateRules');
  const rules = setupTemplateRules({ container: rulePanel, transfer: ruleTransfer, service: ruleTrial, t, changed: () => track(),
    snapshot: () => dialog.open && configuration && !busy ? { ...payload(), workspaceId: configuration.workspace.id } : null,
    preview: (value, signal) => requestProject('preview', value, { signal }),
    async readSlots(done) {
      if (!configuration || busy) return;
      let slots;
      await run(async () => {
        const value = payload();
        // Incomplete rule edits must not prevent the author from discovering
        // fields to repair the binding. Save checks the full declaration.
        delete value.type.fieldRules;
        slots = (await requestProject('preview', { ...value, includeRuleSlots: true })).ruleSlots;
        status(slots ? '' : t('当前后端不支持模板联动。'));
      });
      if (slots && dialog.open) done(slots);
    },
  });
  const lines = (id) => el(id).value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const payload = () => {
    const entry = selectedEntry();
    const previous = entry?.type || {};
    const parserOptions = {
      allowedFieldKeys: lines('projectAllowedFields'), multilineFieldKeys: lines('projectMultilineFields'), boundaryFieldKeys: lines('projectBoundaryFields'),
    };
    if (el('projectTitleField').value.trim()) parserOptions.titleField = el('projectTitleField').value.trim();
    const fieldRules = rules.value();
    return { revision: configuration?.revision, create: !selected, type: { ...previous,
      ...(previous.fieldRules || fieldRules.length ? { fieldRules } : {}),
      id: el('projectTypeId').value.trim(), label: el('projectTypeLabel').value.trim(), directory: el('projectTypeDirectory').value.trim(), parserProfile: el('projectTypeProfile').value,
      parserOptions, fieldGroups: [...el('projectFieldGroups').children].map((row) => ({ title: row.querySelector('input').value.trim(), fields: row.querySelector('textarea').value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) })),
    }, format: el('projectTemplateFormat').value, content: serializeSourceDraft(templateSource, el('projectTemplateContent').value) };
  };
  const dirty = () => configuration && JSON.stringify(payload()) !== original;
  function updateActions() {
    const creating = Boolean(configuration && !selected);
    const unsaved = Boolean(dirty());
    dialog.dataset.dirty = String(unsaved);
    const cancel = el('projectTypeCancel');
    cancel.dataset.i18n = creating ? '取消新增' : '放弃修改';
    cancel.textContent = t(cancel.dataset.i18n);
    cancel.hidden = !creating && !unsaved;
    cancel.disabled = busy || !configuration;
    el('projectTypeAdd').disabled = busy || !configuration || creating;
  }
  const track = event => {
    rules.stopTrial();
    if (event && !rulePanel.contains(event.target)) rules.invalidate();
    updateActions(); el('projectTemplatePreviewPanel').hidden = true;
    if (draftSuccess) { status(); draftSuccess = false; }
  };
  const canDiscard = () => !dirty() || window.confirm(t('类型或模板有未保存的修改，确定丢弃？'));
  function addGroup(group = { title: '', fields: [] }) {
    const row = document.createElement('div'); row.className = 'project-field-group';
    const name = document.createElement('input'); name.value = group.title; name.maxLength = 120; name.placeholder = t('分组名称'); name.setAttribute('aria-label', t('分组名称'));
    name.dataset.i18nPlaceholder = '分组名称'; name.dataset.i18nAriaLabel = '分组名称';
    const fields = document.createElement('textarea'); fields.rows = 3; fields.value = group.fields.join('\n'); fields.placeholder = t('每行一个字段名'); fields.setAttribute('aria-label', t('每行一个字段名'));
    fields.dataset.i18nPlaceholder = '每行一个字段名'; fields.dataset.i18nAriaLabel = '每行一个字段名';
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = t('移除分组');
    remove.addEventListener('click', () => {
      const next = row.nextElementSibling?.querySelector('input') || el('projectGroupAdd');
      row.remove(); rules.invalidate(); track();
      next.focus();
    });
    remove.dataset.i18n = '移除分组';
    row.append(name, fields, remove); el('projectFieldGroups').appendChild(row);
    return name;
  }
  function showGroups(groups, saved) {
    const list = el('projectFieldGroups'), rows = list.children;
    // Replacing even an identical row drops the caret and the control's
    // native history. A type switch or a normalized definition starts fresh.
    if (saved && rows.length === groups.length && groups.every((group, index) =>
      rows[index].querySelector('input').value === group.title
      && rows[index].querySelector('textarea').value === group.fields.join('\n'))) return;
    list.replaceChildren();
    groups.forEach(addGroup);
  }
  function choose(id, { saved = false } = {}) {
    draftSuccess = false;
    selected = id;
    const entry = selectedEntry();
    if (entry) returnType = id;
    const type = entry?.type || { id: '', label: '', directory: '', parserProfile: 'structured' };
    const loadText = (field, value) => {
      const input = el(field);
      if (saved && entry && input.value === value) return;
      // Single-line properties and multiline text share the same boundary.
      replaceTextDraft(input, value);
    };
    loadText('projectTypeId', type.id); el('projectTypeId').readOnly = !!entry;
    loadText('projectTypeLabel', type.label); loadText('projectTypeDirectory', type.directory);
    el('projectTypeProfile').value = type.parserProfile; el('projectTemplateFormat').value = entry?.format || 'md';
    const editor = el('projectTemplateContent');
    // A verified save updates the project revision. The textarea still
    // owns an undo history whose line endings come from its initial text.
    if (!saved || !entry || (!unread(entry) && serializeSourceDraft(templateSource, editor.value) !== entry.content)) {
      templateSource = entry?.content ?? '# 新建文档\n\n## 内容\n\n';
      replaceTextDraft(editor, templateSource);
    }
    loadText('projectTitleField', type.parserOptions?.titleField || '');
    for (const [field, key] of [['projectAllowedFields', 'allowedFieldKeys'], ['projectMultilineFields', 'multilineFieldKeys'], ['projectBoundaryFields', 'boundaryFieldKeys']]) {
      loadText(field, (type.parserOptions?.[key] || (key === 'allowedFieldKeys' ? ['_header'] : [])).join('\n'));
    }
    showGroups(type.fieldGroups || [], saved && entry);
    rules.load(configuration.workspace.id, type, configuration.entries);
    const typeList = el('projectTypeList');
    typeList.value = id;
    // An unreadable save supplies no verified baseline, even if the author
    // later clears the body and it looks just like the empty placeholder.
    original = saved && unread(entry) ? null : JSON.stringify(payload());
    updateActions();
    el('projectTemplatePreviewPanel').hidden = true;
    status(unread(entry) ? '' : translateDiagnostic(entry?.problemMessage, entry?.problem || ''), Boolean(entry?.problem));
    // Keep keyboard navigation in the list. Snapping the outer pane to
    // its intro can put the newly selected name behind the action bar.
    if (document.activeElement === typeList) typeList.scrollIntoView({ block: 'nearest' });
    else dialog.querySelector('.project-settings-body').scrollTop = 0;
  }
  function list() {
    el('projectTypeList').replaceChildren();
    for (const entry of configuration.entries) {
      const option = document.createElement('option'); option.value = entry.type.id; option.textContent = entry.type.label; el('projectTypeList').appendChild(option);
    }
    el('projectSettingsName').textContent = configuration.workspace.name + (configuration.workspace.example?.id ? ` · ${t('官方示范')}` : '');
  }
  async function run(action) {
    if (busy) return;
    draftSuccess = false;
    rules.stopTrial();
    busy = true; setBusy(true); dialog.setAttribute('aria-busy', 'true');
    el('projectTemplatePreview').disabled = true; el('projectTemplateSave').disabled = true;
    el('projectTypeFields').disabled = true; el('projectTypeList').disabled = true; el('projectSettingsClose').disabled = true; updateActions();
    status(t('正在处理项目配置…'));
    try { await action(); }
    catch (error) { status(error.message || String(error), true); }
    finally {
      busy = false; setBusy(false); dialog.setAttribute('aria-busy', 'false');
      el('projectTypeFields').disabled = !configuration; el('projectTypeList').disabled = !configuration;
      el('projectSettingsClose').disabled = false; el('projectTemplatePreview').disabled = !configuration;
      el('projectTemplateSave').disabled = !configuration;
      updateActions(); rules.refreshTrial();
    }
  }
  const showPreview = (preview) => { el('projectTemplatePreviewContent').replaceChildren(...renderDocumentLayout(preview)); el('projectTemplatePreviewPanel').hidden = false; el('projectTemplatePreviewPanel').scrollIntoView({ block: 'nearest' }); };
  async function open() {
    const context = getContext();
    if (!context.editable || !context.workspace?.configurable) { window.alert(t('请在已登记项目的编辑模式下管理模板。')); return; }
    if (context.dirty || context.creating || context.busy) { window.alert(t('请先保存或结束当前文档草稿，再调整项目模板。')); return; }
    configuration = undefined; selected = ''; returnType = ''; changed = false; updateActions();
    // A slow or failed read must not present the previous session's draft.
    el('projectSettingsName').textContent = '';
    el('projectTypeList').replaceChildren();
    el('projectTypeForm').hidden = true;
    el('projectTemplatePreviewPanel').hidden = true;
    dialog.showModal(); capabilities.opened(context.workspace);
    await run(async () => {
      configuration = await requestProject(); changed = false; list(); choose(configuration.entries[0]?.type.id || '');
      el('projectTypeForm').hidden = false;
      const entry = selectedEntry();
      const warnings = configuration.warnings.flatMap((warning, index) => unread(entry) && warning === entry.problem
        ? [] : [diagnosticMessage(configuration.warningMessages?.[index], warning)]);
      status(t(warnings.map((_, index) => `{${index}}`).join('\n'), ...warnings), warnings.length > 0);
    });
  }
  async function close() {
    if (busy || !canDiscard()) return;
    const finish = () => { capabilities.closed(); rules.stopTrial(); configuration = undefined; dialog.dataset.dirty = 'false'; dialog.close(); };
    if (changed) await run(async () => { await applied(); changed = false; finish(); });
    else finish();
  }
  function cancelChanges() {
    if (busy || !configuration) return;
    const target = selected || returnType || configuration.entries[0]?.type.id;
    if (!target) { void close(); return; }
    if (!canDiscard()) return;
    choose(target);
    el('projectTypeList').focus();
  }
  document.getElementById('projectSettingsBtn')?.addEventListener('click', () => void open());
  const shortcut = document.createElement('button'); shortcut.type = 'button'; shortcut.dataset.i18n = '项目类型与模板'; shortcut.textContent = t('项目类型与模板');
  document.getElementById('settingsDialog')?.querySelector('form')?.appendChild(shortcut);
  shortcut.addEventListener('click', () => { document.getElementById('settingsDialog').close(); void open(); });
  el('projectSettingsClose').addEventListener('click', () => void close());
  el('projectTypeCancel').addEventListener('click', cancelChanges);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); if (configuration && !selected) cancelChanges(); else void close(); });
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.defaultPrevented || isComposingInput(event) || event.altKey) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault(); if (!event.repeat && !busy && configuration) el('projectTypeForm').requestSubmit();
    }
  });
  el('projectTypeList').addEventListener('change', () => { if (busy || !configuration) return; if (canDiscard()) choose(el('projectTypeList').value); else el('projectTypeList').value = selected; });
  el('projectTypeAdd').addEventListener('click', () => { if (busy || !configuration || !selected) return; if (canDiscard()) { choose(''); el('projectTypeLabel').focus(); } });
  el('projectGroupAdd').addEventListener('click', () => {
    const name = addGroup();
    rules.invalidate(); track(); name.focus();
  });
  el('projectTypeForm').addEventListener('input', track);
  el('projectTypeForm').addEventListener('viento-edit-incomplete', event => status(t(event.detail), true));
  el('projectTypeForm').addEventListener('change', track);
  el('projectTemplatePreview').addEventListener('click', () => void run(async () => {
    const value = payload();
    const preview = await requestProject('preview', value);
    if (JSON.stringify(value) !== JSON.stringify(payload())) { status(); return; }
    showPreview(preview);
    draftSuccess = true;
    if (value.type.fieldRules?.length) status(t('字段路径和类型匹配。Lese 源码将在开启本地预览时检查。'));
    else if (unread(selectedEntry())) status(value.content.trim()
      ? t('当前草稿解析通过。保存将替换原模板。') : t('空白草稿解析通过。保存将用空白模板替换原模板。'));
    else status(t('模板解析通过。'));
  }));
  function rememberTextPosition() {
    const editor = document.activeElement, form = el('projectTypeForm');
    if (!['INPUT', 'TEXTAREA'].includes(editor?.tagName) || !form.contains(editor)
      || rulePanel.contains(editor) || editor.selectionStart == null) return;
    const body = dialog.querySelector('.project-settings-body');
    const { value, selectionStart, selectionEnd, selectionDirection, scrollTop, scrollLeft } = editor;
    // A short window moves the scrollable area from the form to the
    // entire dialog. Revealing the saved preview can move either viewport.
    const top = body.scrollTop, outerTop = dialog.scrollTop;
    // Disabling the fieldset for a keyboard save blurs its active control.
    // Rebuilt rows, changed text and later focus choices take precedence.
    return () => {
      if (!dialog.open || !form.contains(editor) || editor.value !== value
        || ![document.body, dialog, editor].includes(document.activeElement)) return;
      editor.focus({ preventScroll: true });
      if (document.activeElement !== editor || editor.value !== value) return;
      editor.setSelectionRange?.(selectionStart, selectionEnd, selectionDirection);
      editor.scrollTop = scrollTop; editor.scrollLeft = scrollLeft;
      body.scrollTop = top; dialog.scrollTop = outerTop;
      editor.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
  }
  el('projectTypeForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !configuration || !dialog.open) return;
    const restore = rememberTextPosition();
    const entry = selectedEntry();
    let approved;
    if (unread(entry)) {
      // Ask before disabling the form so cancelling preserves the preview.
      // One decision covers only the selected type and this exact draft.
      approved = payload();
      const reviewed = JSON.stringify(approved);
      const question = approved.content.trim()
        ? t`确定用当前正文替换类型“${entry.type.id}”的原模板并保存吗？`
        : t`当前正文为空。确定用空白模板替换类型“${entry.type.id}”的原模板并保存吗？`;
      const control = document.activeElement;
      const accepted = window.confirm(translateDiagnostic(entry.problemMessage, entry.problem) + '\n' + question);
      if (busy || !dialog.open || entry !== selectedEntry() || approved.type.id !== selected || reviewed !== JSON.stringify(payload())) return;
      if (accepted !== true) {
        if (restore) restore();
        else if (dialog.contains(control) && [document.body, dialog].includes(document.activeElement)) control.focus({ preventScroll: true });
        return;
      }
    }
    await run(async () => {
      const value = approved || payload();
      configuration = await requestProject('save', value); changed = true; rules.saved();
      list(); choose(value.type.id, { saved: true }); showPreview(configuration.preview); capabilities.refresh();
      draftSuccess = !configuration.indexWarning && !unread(selectedEntry());
      status(configuration.indexWarning ? translateDiagnostic(configuration.indexWarningMessage, configuration.indexWarning)
        : draftSuccess ? t('已保存。新建文档将使用这份模板。') : '', Boolean(configuration.indexWarning));
    });
    restore?.();
  });
  onLanguageChange(() => {
    rules.relabel();
    translatePage(); message.textContent = translateMessage(message.textContent);
    if (configuration) el('projectSettingsName').textContent = configuration.workspace.name + (configuration.workspace.example?.id ? ` · ${t('官方示范')}` : '');
  });
  translatePage();
}
