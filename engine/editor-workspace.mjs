// A catalog path identifies a row in one index. The source path identifies
// the author's document across rebuilds, including its first real catalog ID.
const trimmed = value => (value ?? '').toString().trim();

export function getSourcePath(doc) {
  return trimmed(doc?.source?.path || doc?.meta?.source || doc?.sourcePath);
}

// Only for matching editor references. Storage applies its own path rules.
export function canonicalizeSourcePath(rawPath) {
  return trimmed(rawPath).replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/').replace(/^docs-standard\//, '');
}

export function getSourcePathKey(doc) {
  return canonicalizeSourcePath(getSourcePath(doc));
}

// Match the editor row and its registered source before a tool reads or
// returns a draft. A catalog refresh can retain the path with a new row.
export function editorSourceSelection({ document, source, editPath, editing, creating, mode, canEdit, mismatch }) {
  const sourcePath = editing && !creating ? canonicalizeSourcePath(source) : '';
  const registered = getSourcePathKey(document);
  const editable = Boolean(canEdit && !mismatch && sourcePath && mode === 'source' && document
    && editPath === document.path && (!registered || registered === sourcePath));
  return { sourcePath, editable };
}

// Keep the original row references for stale-response checks. Replacing
// this index leaves any previous lookup and the active editor untouched.
export function createWorkspaceIndex(docs = []) {
  const paths = new Map(), sources = new Map();
  if (Array.isArray(docs)) {
    for (const doc of docs) {
      if (!doc || typeof doc !== 'object') continue;
      if (doc.path) paths.set(String(doc.path), doc);
      const source = getSourcePathKey(doc);
      if (source) sources.set(source, doc);
    }
  }
  return {
    byPath(path) {
      const key = trimmed(path);
      return key ? paths.get(key) || paths.get(path) || null : null;
    },
    bySourcePath(sourcePath) {
      return sources.get(canonicalizeSourcePath(sourcePath)) || null;
    },
  };
}

// Replace only the registered row for the verified source. An old path must
// never shadow a different document or transfer its cached text and version.
export function replaceRegisteredRow(docs, row) {
  const path = getSourcePathKey(row);
  if (!path || path !== row.path || !row.id || docs.some(doc => doc.path === path || getSourcePathKey(doc) === path)) return null;
  const previous = docs.filter(doc => doc.id === row.id);
  if (previous.length > 1) return null;
  const next = previous.length ? docs.map(doc => doc === previous[0] ? row : doc) : [...docs, row];
  return { docs: next, index: createWorkspaceIndex(next) };
}

// Prepare the whole replacement before the host changes settings or caches.
// The first row matching the edited source supplies the new catalog ID.
// It must still resolve to that source when looked up by ID. Other views
// may legitimately refer to the same file through a different ID.
export function prepareWorkspaceRefresh(docs, { editingSource, activePath, activeEditPath, blockDraftSourcePath } = {}) {
  const index = createWorkspaceIndex(docs);
  const source = canonicalizeSourcePath(editingSource);
  const first = source ? docs.find(doc => getSourcePathKey(doc) === source) : null;
  const editingDoc = first && index.byPath(first.path);
  if (source && (!editingDoc || getSourcePathKey(editingDoc) !== source)) return null;
  const selection = editingDoc && activePath === activeEditPath ? {
    activePath: editingDoc.path,
    activeEditPath: editingDoc.path,
    activeEditSource: getSourcePath(editingDoc),
    blockDraftSourcePath: blockDraftSourcePath === activeEditPath ? editingDoc.path : blockDraftSourcePath,
  } : null;
  return { index, editingDoc, selection };
}

// A filter may hide the selected child of a visible ancestor. Keep that
// child reachable, and never replace a draft just because its row vanished.
export function workspaceSelection(index, filtered, {
  activePath, preferredPath, preferredSourcePath, preserveSelection, keepEditorSelection,
  children = row => row.ownedDocuments || [],
} = {}) {
  if (preserveSelection) return null;
  if (keepEditorSelection) return activePath;
  if (!filtered.length) return null;

  const visible = new Set(filtered.map(doc => doc.path));
  const pending = [...filtered];
  while (pending.length) {
    for (const child of children(pending.pop())) {
      if (visible.has(child.path)) continue;
      visible.add(child.path);
      const row = index.byPath(child.path);
      if (row) pending.push(row);
    }
  }
  const fromSource = index.bySourcePath(preferredSourcePath);
  if (fromSource && visible.has(fromSource.path)) return fromSource.path;
  if (preferredPath && visible.has(preferredPath)) return preferredPath;
  if (activePath && visible.has(activePath)) return activePath;
  const active = index.byPath(activePath);
  return active && visible.has(active.path) ? active.path : filtered[0].path;
}

// Match both lookups before opening a recovery target. A different document
// may legitimately contain identical template text.
export function recoveryTarget(index, draft) {
  const source = index.bySourcePath(draft.path);
  if (!source) return draft.creating ? { action: 'create' } : null;
  const row = index.byPath(source.path);
  if (!row || getSourcePathKey(row) !== canonicalizeSourcePath(draft.path)) return null;
  return { action: draft.creating ? 'check-creation' : 'open', path: row.path };
}

// A legacy catalog may have no stable workspace ID. Once the editor knows
// an ID, an active draft cannot cross to a different or unidentified owner.
export function sameEditorWorkspace(current, incoming) {
  return !current?.id || current.id === incoming?.id;
}
