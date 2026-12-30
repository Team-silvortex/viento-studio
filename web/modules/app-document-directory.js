import { createDocumentCatalog, projectCategories } from '../../engine/document-catalog.mjs';
import { workspaceSelection } from '../../engine/editor-workspace.mjs';
import { isComposingInput } from './app-keyboard.js';
import { resetHistoryTool } from './app-editor-history.js';

// One accepted snapshot per host. Changing project policy must invalidate
// the catalog even when a host happens to reuse the same array of rows.
export function createCatalogReader() {
  let previous, owner, catalog;
  return (docs, workspace, reset = false) => {
    if (reset || docs !== previous || owner !== workspace) {
      catalog = createDocumentCatalog({ docs, workspace });
      previous = docs;
      owner = workspace;
    }
    return catalog;
  };
}

export function renderDirectoryTabs({ document, element, state, t, defaults, counts, change }) {
  if (!element) return;
  const tabs = projectCategories(state.workspace)
    ? [{ id: 'all', label: t('全部') }, ...(state.workspace.documentTypes || []).map(type => ({ id: 'type:' + type.id, label: type.label }))]
    : defaults;
  const refocus = element.contains(document.activeElement);
  element.replaceChildren();
  let active;
  for (const [index, tab] of tabs.entries()) {
    const button = document.createElement('button');
    const selected = tab.id === state.activeTab;
    if (selected) active = button;
    button.type = 'button';
    button.className = selected ? 'tab-btn is-active' : 'tab-btn';
    button.textContent = `${tab.label}（${counts[tab.id] || 0}）`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(selected));
    button.setAttribute('tabindex', selected ? '0' : '-1');
    button.addEventListener('click', () => {
      if (state.activeTab !== tab.id) change(tab.id);
    });
    button.addEventListener('keydown', event => {
      if (event.defaultPrevented || isComposingInput(event) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const last = tabs.length - 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
        : event.key === 'ArrowLeft' ? (index || tabs.length) - 1
        : event.key === 'ArrowRight' ? (index + 1) % tabs.length : null;
      if (next === null || !element.contains(button)) return;
      event.preventDefault();
      if (next !== index) change(tabs[next].id);
    });
    element.appendChild(button);
  }
  if (refocus) active?.focus();
}

export function createDocumentDirectory({ state, elements, text, catalog, index, list, select, status, tabs,
  schedule, cancel, search, loading }) {
  const { searchClearEl } = elements;
  let composing = false, committed = '', timer = null, previous = null;
  const query = () => composing ? committed : elements.searchInput.value.trim().toLowerCase();
  const current = () => catalog(state.docs, state.workspace);

  function cancelSearch() {
    if (timer !== null) cancel(timer);
    timer = null;
  }

  function clearState() {
    searchClearEl?.classList.toggle('is-visible', Boolean(elements.searchInput.value.trim()));
  }

  function input(event, force = false) {
    clearState();
    if (composing || event?.isComposing) return;
    const value = query();
    if (!force && committed === value) return;
    committed = value;
    cancelSearch();
    timer = schedule(() => {
      timer = null;
      search();
    }, 180);
  }

  function clear() {
    cancelSearch();
    composing = false;
    committed = '';
    resetHistoryTool(elements.searchInput);
    clearState();
  }

  function renderTabs() {
    tabs(current().counts(), tab => {
      state.activeTab = tab;
      render();
    });
  }

  function render(preferredPath = '', options = {}) {
    if (loading()) return;
    const model = current(), keyword = query();
    // A project may drop a type during a refresh without changing its ID.
    if (!Object.hasOwn(model.counts(), state.activeTab)) state.activeTab = 'all';
    const filtered = model.filter(keyword, state.activeTab);
    const keepEditorSelection = Boolean(state.isEditing || state.isCreating || state.isLoadingSource
      || (state.isRebuilding && options.allowDuringWrite));
    const target = workspaceSelection(index(), filtered, {
      activePath: state.activePath, children: model.children, preferredPath, preferredSourcePath: options.preferredSourcePath,
      preserveSelection: options.preserveSelection, keepEditorSelection,
    });
    const report = (summary = '') => {
      const count = filtered.length ? text.visibleCountTemplate(filtered.length, state.docs.length)
        : keyword ? text.noDataByKeyword : text.noDataByTab;
      status([count, keyword && filtered.length ? text.filteredTagText : '', state.generatedStatus, summary].filter(Boolean).join(' '));
    };
    if (previous !== filtered) {
      previous = filtered;
      const groups = model.groups(filtered);
      list.stats(groups, filtered.length);
      list.render(groups, keyword, report, options.restore);
    } else {
      list.mark();
      report(list.summary());
    }
    if (target !== null) select(target, { allowDuringWrite: options.allowDuringWrite === true, preserveSidebar: true });
    if (!options.skipTabs) renderTabs();
    clearState();
  }

  function relabel(showLoading) {
    const restore = list.snapshot();
    previous = null;
    if (!showLoading()) render(state.activePath, { preserveSelection: true, restore });
  }

  function reset(switched) {
    previous = null;
    list.reset();
    if (switched) clear();
    else if (!composing) {
      cancelSearch();
      committed = query();
    }
  }

  return { query, input, render, renderTabs, relabel, reset, clear, clearState,
    begin() { composing = true; cancelSearch(); },
    end() { composing = false; input(null, true); },
    clearSearch() { clear(); search(); elements.searchInput.focus(); },
    visible: () => current().filter(query(), state.activeTab),
  };
}
