// Only assembly, layout and version identities cross the review request.
// Recompute the displayed change list from the two bounded input declarations.
import { canonicalJson } from './canonical-json.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { validateProjectInputMap } from './project-input-map.mjs';
import { CHECKPOINT_INPUT_ACTIONS, checkpointInputMapping, checkpointSharedKeys } from './checkpoint-input.mjs';

const fail = () => Error('Invalid or stale assembly input comparison.');
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const count = n => Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000;
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const exact = (v, keys) => v && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).length === keys.length && keys.every(key => Object.hasOwn(v, key));
const names = (before, after) => new Set([...before.map(row => row.name), ...after.map(row => row.name), ...CHECKPOINT_INPUT_ACTIONS]);

export function captureInputImpactRequest(raw) {
  const r = captureSavedQueryData(raw, fail);
  if (!exact(r, ['action', 'worldId', 'baseRevision', 'documentId', 'expectedVersion', 'inputMapId'])
    || r.action !== 'assembly-input-inspect' || typeof r.worldId !== 'string' || !/^world:[a-f0-9]{64}$/.test(r.worldId)
    || !revision(r.baseRevision) || !revision(r.expectedVersion) || !uuid(r.documentId)
    || r.inputMapId !== null && (!uuid(r.inputMapId) || r.inputMapId === r.documentId)) throw fail();
  return Object.freeze(r);
}

export function inputImpactRequest(loaded, mapId) {
  return captureInputImpactRequest({ action: 'assembly-input-inspect', worldId: loaded.worldId, baseRevision: loaded.baseRevision,
    documentId: loaded.id, expectedVersion: loaded.version, inputMapId: mapId });
}

function checkedMap(value, identity) {
  if (value === null && identity === null) return [];
  if (!exact(value, ['id', 'path', 'version', 'actions']) || !uuid(value.id) || !revision(value.version)
    || typeof value.path !== 'string' || !/\.json$/i.test(value.path)
    || !same(identity, { id: value.id, path: value.path, version: value.version })) throw fail();
  return validateProjectInputMap({ format: 'viento-input-map', schemaVersion: 1, actions: value.actions }).actions;
}

function checkedUsage(data, relevant) {
  if (data === null) return null;
  if (!exact(data, ['unexaminedBindings', 'checkpointBindings', 'references']) || !count(data.unexaminedBindings)
    || !count(data.checkpointBindings) || !Array.isArray(data.references) || data.references.length > relevant.size) throw fail();
  const used = new Map();
  for (const row of data.references) {
    if (!Array.isArray(row) || row.length !== 2 || !relevant.has(row[0]) || used.has(row[0]) || !count(row[1]) || !row[1]) throw fail();
    used.set(row[0], row[1]);
  }
  if (CHECKPOINT_INPUT_ACTIONS.some(name => (used.get(name) ?? 0) < data.checkpointBindings)) throw fail();
  return used;
}

function keys(actions, name, exclusive) {
  if (exclusive) return checkpointInputMapping(actions, name);
  const row = actions.find(item => item.name === name);
  return { keys: row?.keys ?? [], status: row ? 'ready' : 'missing' };
}

export function reviewInputImpact(raw, request, { previous, next }) {
  const data = captureSavedQueryData(raw, fail);
  if (!exact(data, ['request', 'previous', 'next', 'usage']) || !same(captureInputImpactRequest(data.request), request)
    || (next?.id ?? null) !== request.inputMapId || previous?.id === next?.id) throw fail();
  const before = checkedMap(data.previous, previous), after = checkedMap(data.next, next);
  const relevant = names(before, after), used = checkedUsage(data.usage, relevant);
  const changes = [];
  let checkpoint = used ? 'not-used' : 'unavailable';
  if (data.usage?.checkpointBindings) checkpoint = 'ready';
  for (const name of relevant) {
    const exclusive = Boolean(data.usage?.checkpointBindings) && CHECKPOINT_INPUT_ACTIONS.includes(name);
    const old = keys(before, name, exclusive), current = keys(after, name, exclusive);
    const changed = !same(old.keys, current.keys) || old.status !== current.status;
    if (exclusive && current.status !== 'ready') checkpoint = 'blocked';
    else if (!changed) continue;
    changes.push({ name, before: old.keys, after: current.keys, previousStatus: old.status, status: current.status,
      references: used ? used.get(name) ?? 0 : null, exclusive, changed,
      ...(current.status === 'shared' ? { sharedKeys: checkpointSharedKeys(after, name, current.keys) } : {}) });
  }
  const rank = row => row.exclusive && row.status !== 'ready' ? 0 : row.status === 'missing' ? 1 : 2;
  changes.sort((a, b) => rank(a) - rank(b));
  const summary = { rowCount: changes.length, changeCount: changes.filter(x => x.changed).length,
    removedCount: changes.filter(x => x.changed && !x.after.length).length,
    changedReferences: used ? changes.reduce((n, x) => n + (x.changed ? x.references : 0), 0) : null,
    unexaminedBindings: data.usage?.unexaminedBindings ?? null,
    checkpointBindings: data.usage?.checkpointBindings ?? null, checkpoint };
  return { summary, changes };
}
