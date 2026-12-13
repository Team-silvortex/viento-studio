// Only startup may replace the document placeholders. Relabeling an open
// page leaves the selection, draft, rendered document and retry state intact.
export function renderEditorLabels(document, text, initial = false) {
  const ui = text.pageShell;
  function label(id, value) {
    const el = document.getElementById(id);
    if (el && value != null) el.textContent = value;
  }
  function attr(id, name, value) {
    const el = document.getElementById(id);
    if (!el) return;
    if (value) el.setAttribute(name, value);
    else el.removeAttribute(name);
  }

  if (ui.documentTitle) document.title = ui.documentTitle;
  label('siteTitle', ui.siteTitle);
  label('siteSubtitle', ui.siteSubtitle);
  attr('topbarNav', 'aria-label', ui.topbarNavAriaLabel);
  label('navCatalogLink', ui.navCatalog);
  label('navHeroLink', ui.navHero);
  label('navItemLink', ui.navItem);
  label('navUnitLink', ui.navUnit);
  attr('modeSwitch', 'aria-label', ui.modeSwitchAriaLabel);
  label('modeBrowseBtn', ui.modeBrowseBtn || text.modeState.browse);
  label('modeEditBtn', ui.modeEditBtn || text.editButtons.editText);

  attr('searchInput', 'placeholder', ui.searchPlaceholder);
  attr('searchClear', 'aria-label', ui.searchClearAria || ui.searchClearText);
  attr('searchClear', 'title', ui.searchClearText);
  attr('categoryTabs', 'aria-label', ui.categoryTabsAriaLabel);
  label('runtimeErrorPanelTitle', ui.runtimeErrorTitle);
  label('runtimeErrorClearBtn', ui.runtimeErrorClearText);
  attr('runtimeErrorClearBtn', 'aria-label', ui.runtimeErrorClearAria || ui.runtimeErrorClearText);
  attr('leftStats', 'aria-label', ui.leftPanelAriaLabel);
  label('leftTotalStatLabel', ui.totalDocsLabel);
  label('leftVisibleStatLabel', ui.visibleDocsLabel);
  attr('leftLegend', 'aria-label', ui.legendAriaLabel);
  label('leftLegendTitle', ui.legendTitle);

  label('docCreateBtn', ui.createButtonText);
  label('docEditBtn', ui.editButtonText);
  label('docSaveBtn', ui.saveButtonText);
  label('docCancelBtn', ui.cancelButtonText);
  label('docRebuildBtn', ui.rebuildIndexButtonText);
  label('docCreateTypeLabel', ui.createTypeLabelText);
  label('docCreatePathLabel', ui.createPathLabelText);
  attr('docCreatePathInput', 'placeholder', ui.createPathPlaceholder);
  label('docEditSourceModeBtn', ui.sourceModeText);
  label('docEditBlockModeBtn', ui.blockModeText);
  attr('docSourceEditor', 'placeholder', ui.editorPlaceholderText);
  label('docSaveConflictDialogTitle', ui.conflictDialogTitle);
  label('docSaveConflictReloadBtn', ui.conflictReloadActionText);
  label('docSaveConflictKeepBtn', ui.conflictKeepActionText);
  label('docSaveConflictForceBtn', ui.conflictForceActionText);
  label('docSaveConflictCancelBtn', ui.conflictCancelActionText);

  if (!initial) return;
  label('modeStateChip', text.modeState.browse);
  label('docTypeChip', ui.docTypeChipPlaceholder);
  label('docGroupChip', ui.docGroupChipPlaceholder);
  label('docPathChip', `${ui.docPathChipPrefix || text.list.status.pathChipPrefix}：${ui.docPathChipSuffix || '—'}`);
  label('docTitle', ui.docTitlePlaceholder);
  label('docSubtitle', ui.docSubtitlePlaceholder);
  label('docEditPath', ui.editableSourcePrefixPlaceholder);
  label('docEditDirtyIndicator', ui.unsavedIndicatorText);
  label('docContent', ui.contentPlaceholderText);
}
