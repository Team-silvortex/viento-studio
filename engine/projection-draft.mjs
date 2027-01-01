import { canonicalJson } from './canonical-json.mjs';

// The editor keeps numeric input as text, including unfinished input. Compare
// typed values for valid numbers without turning a blank into a zero.
export function sameProjectionValue(type, a, b) {
  return a === b || (type === 'number' && String(a).trim() !== '' && String(b).trim() !== ''
    && Number.isFinite(Number(a)) && Number(a) === Number(b));
}

// A configuration key may drive two axes. Count each occurrence once even
// when it inherits several of the changed keys. A held override is not a use.
export function affectedProjectionInstances(changes, directory) {
  const changed = new Set(changes.map(row => row.id));
  const affected = [];
  for (const instance of directory.instances) {
    const keys = instance.keys.filter(key => changed.has(key));
    if (keys.length) affected.push({ ...instance, keys });
  }
  return affected;
}

// The title is outside configuration. A template may itself have a "title" field.
export function projectionDraftChanges(draft, saved) {
  const changes = [];
  if (draft.title !== saved.title) {
    changes.push({ id: null, path: '/title', before: saved.title, after: draft.title });
  }
  for (const { id, type, label } of draft.snapshot.fields) {
    const before = saved.configuration[id], after = draft.configuration[id];
    if (!sameProjectionValue(type, before, after)) changes.push({ id, type, label, controls: id === draft.snapshot.runtime?.controls,
      path: '/configuration/' + id, before, after });
  }
  return changes;
}

// A field summary must describe the same preview the author is being asked
// to approve. The host may preserve different whitespace and key ordering.
export function matchesProjectionPreview(result, request, sourcePath, changes) {
  const change = result?.changes?.[0];
  if (result?.status !== 'preview' || result.worldId !== request.worldId || result.baseRevision !== request.baseRevision
    || !Array.isArray(result.changes) || result.changes.length !== 1 || change?.kind !== 'projection.update'
    || change.objectId !== request.objectId || change.beforeSourceRevision !== request.sourceRevision
    || change.sourcePath !== sourcePath || !Array.isArray(change.changedPaths) || change.changedPaths.length !== changes.length) return false;
  const paths = new Set(change.changedPaths);
  if (!changes.every(row => paths.has(row.path))) return false;
  try { return canonicalJson(JSON.parse(change.afterText.replace(/^\uFEFF/, ''))) === canonicalJson(JSON.parse(request.content)); }
  catch { return false; }
}

// Run only after the host has matched the world, identity, template and path.
// A second read of the same saved version cannot resolve a pending choice.
export function reconcileProjectionDraft(draft, base, saved, pending) {
  const local = new Set(projectionDraftChanges(draft, base).map(row => row.path));
  const result = { ...draft, configuration: { ...draft.configuration } };
  const conflicts = new Set(), refreshed = [];
  for (const { id, path, after } of projectionDraftChanges(saved, base)) {
    if (local.has(path)) conflicts.add(path);
    else {
      if (id === null) result.title = after;
      else result.configuration[id] = after;
      refreshed.push(path);
    }
  }
  const changes = projectionDraftChanges(result, saved);
  return { draft: result, refreshed, changes,
    conflicts: changes.filter(row => conflicts.has(row.path) || pending.has(row.path)) };
}
