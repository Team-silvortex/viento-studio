import { createListErrors } from './app-document-list-errors.js';
import { projectCategories } from '../../engine/document-catalog.mjs';

const PAGE_SIZE = 120;

// Render document rows in batches. Even a catalog with one category and
// thousands of files can yield between rows. Retired frames own no buttons.
export function createDocumentList(host) {
  const { document, elements, text, labels, state, buttons, canEdit, editing, frame, cancelFrame } = host;
  const { listEl, leftTotalStatEl, leftVisibleStatEl, leftLegendBodyEl } = elements;
  const ui = text.list;
  let pending = null, generation = 0, summary = '', previousPermissions = null;
  const renderedGroups = new Map();

  function snapshot() {
    const open = new Map();
    for (const [key, node] of renderedGroups) open.set(key, node.open);
    return { open, scroll: listEl?.scrollTop || 0 };
  }

  function reset() {
    generation++;
    renderedGroups.clear();
    if (pending !== null) cancelFrame(pending);
    pending = null;
    summary = '';
    previousPermissions = null;
    buttons.reset();
  }

  function message(value) {
    reset();
    if (listEl) listEl.textContent = value;
  }

  function skeleton(value) {
    reset();
    if (!listEl) return;
    listEl.innerHTML = `<div class="doc-list-skeleton" role="status" aria-live="polite">
      <div class="doc-list-skeleton-message"></div>
      ${'<div class="doc-skeleton-row"><span class="doc-skeleton-line doc-skeleton-line-title"></span><span class="doc-skeleton-line doc-skeleton-line-sub"></span></div>'.repeat(4)}
    </div>`;
    const label = listEl.querySelector('.doc-list-skeleton-message');
    if (label) label.textContent = value || ui.status.skeleton;
  }

  function stats(groups, visible) {
    if (leftTotalStatEl) leftTotalStatEl.textContent = String(state.docs.length);
    if (leftVisibleStatEl) leftVisibleStatEl.textContent = String(visible);
    if (!leftLegendBodyEl) return;
    leftLegendBodyEl.replaceChildren();
    const entries = [...groups].map(([key, group]) => [labels[key] || key, total(group)]);
    if (!entries.length) entries.push([text.listMeta.noMatchStatus, 0]);
    for (const [label, count] of entries.sort((a, b) => b[1] - a[1])) {
      const pill = document.createElement('span');
      pill.className = 'left-legend-item';
      pill.textContent = count ? `${label} (${count})` : label;
      leftLegendBodyEl.appendChild(pill);
    }
  }

  function total(group) {
    let count = 0;
    for (const rows of group.values()) if (Array.isArray(rows)) count += rows.length;
    return count;
  }

  function permissions() {
    const enabled = editing();
    const key = [enabled, buttons.version(), host.language()].join(':');
    if (previousPermissions === key) return;
    previousPermissions = key;
    for (const button of buttons.all()) {
      const path = button.dataset.path;
      const meta = buttons.meta(path);
      if (!meta?.textWrap) continue;
      const row = enabled && host.lookup(button.dataset.pathKey || path);
      const editable = row && canEdit(row);
      const next = row ? editable ? 'editable' : 'readonly' : 'hidden';
      button.dataset.editPermission = next;
      button.classList.toggle('doc-item-editable', next === 'editable');
      button.classList.toggle('doc-item-readonly', next === 'readonly');
      if (!row) {
        meta.permissionTag?.remove();
        meta.permissionTag = null;
      } else {
        if (!meta.permissionTag) {
          meta.permissionTag = document.createElement('div');
          meta.textWrap.appendChild(meta.permissionTag);
        }
        meta.permissionTag.className = 'doc-item-edit-access is-' + next;
        meta.permissionTag.textContent = editable ? text.listMeta.permissionEditable : text.listMeta.permissionReadonly;
      }
      meta.editPermissionState = next;
    }
  }

  function* rows(groups, errors, restore) {
    const categories = projectCategories(state.workspace)
      ? (state.workspace.documentTypes || []).map(type => type.id) : host.order;
    const order = new Map(categories.map((id, i) => [id, i]));
    const compare = (a, b) => a.localeCompare(b, host.language());
    const rank = key => order.get(key) ?? Number.MAX_SAFE_INTEGER;
    function group(identity, label, count) {
      // Locale affects both translated labels and ordering. Neither can
      // identify a group when two categories share the same group name.
      const key = JSON.stringify(identity);
      const node = buttons.group(label, count, restore?.open.get(key) ?? true);
      renderedGroups.set(key, node);
      return node;
    }
    for (const key of [...groups.keys()].sort((a, b) => rank(a) - rank(b) || compare(a, b))) {
      const buckets = groups.get(key);
      const title = ui.status.categoryPrefix + ' ' + (labels[key] || key);
      if (!(buckets instanceof Map)) {
        errors.append(listEl, title, new Error(text.runtimeContext.dataCategoryInvalid));
        continue;
      }
      const category = group([key], title, total(buckets));
      listEl.appendChild(category);
      for (const name of [...buckets.keys()].sort(compare)) {
        const documents = buckets.get(name);
        if (!Array.isArray(documents)) {
          errors.append(category, ui.status.groupPrefix + ' ' + name, new Error(text.runtimeContext.dataGroupInvalid));
          continue;
        }
        const node = group([key, name], name || ui.ungrouped, documents.length);
        category.appendChild(node);
        for (const doc of documents) {
          try {
            node.appendChild(buttons.create(doc, host.select, { showEditAccess: editing(), isEditable: canEdit(doc) }));
            const children = host.owned(doc);
            if (children) node.appendChild(children);
          } catch (error) {
            errors.append(node, doc?.name || doc?.path || ui.errors.unknownEntry, error);
          }
          yield;
        }
      }
    }
  }

  function render(groups, keyword, report, restore) {
    reset();
    const owner = generation;
    if (!listEl) return report();
    listEl.replaceChildren();
    if (!groups.size) {
      const empty = document.createElement('div');
      empty.className = 'doc-group';
      empty.textContent = keyword ? ui.status.noDataByKeyword : ui.status.noDataByTab;
      listEl.appendChild(empty);
      return report();
    }
    const errors = createListErrors(host);
    const stream = rows(groups, errors, restore);
    let remaining = totalRows(groups);
    function flush() {
      if (owner !== generation) return;
      pending = null;
      try {
        for (let i = 0; i < PAGE_SIZE; i++) {
          if (stream.next().done) { remaining = 0; break; }
          remaining--;
        }
        if (owner !== generation) return;
        if (remaining > 0) pending = frame(flush);
        else {
          summary = errors.summary();
          const details = errors.details();
          if (details) listEl.prepend(details);
          if (restore) listEl.scrollTop = restore.scroll;
        }
        buttons.mark();
        report(summary);
      } catch (error) {
        host.log(text.runtimeContext.listRender, error);
        const failure = ui.errors.renderFailureText + '：' + host.describe(error);
        message(failure);
        host.status(failure);
      }
    }
    flush();
  }

  function totalRows(groups) {
    let count = 0;
    for (const group of groups.values()) if (group instanceof Map) count += total(group);
    return count;
  }

  return { reset, message, skeleton, permissions, render, stats, snapshot, mark: buttons.mark, summary: () => summary };
}
