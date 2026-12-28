// Project assembly editing is independent of the build UI, storage and game
// backends. The author session supplies a saved catalog and owns dispatch.
import {
  inspectProjectAssembly, validateProjectAssembly, PROJECT_ASSEMBLY_FORMAT, PROJECT_ASSEMBLY_MAX_SCENES,
} from './project-assembly.mjs';
import { inputImpactRequest, reviewInputImpact } from './assembly-input-impact.mjs';
import { renderProjectAssembly } from './project-assembly-source.mjs';
import { getCreatePathError } from './document-contract.mjs';

export { PROJECT_ASSEMBLY_MAX_SCENES };
export const validId = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const version = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const validWorld = value => typeof value === 'string' && /^world:[a-f0-9]{64}$/.test(value);
const copy = value => JSON.parse(JSON.stringify(value));

function validRows(rows) {
  return Array.isArray(rows) && rows.every(row => validId(row?.id) && version(row.version)
    && typeof row.path === 'string' && typeof row.title === 'string')
    && new Set(rows.map(row => row.id)).size === rows.length;
}

export function checkedCatalog(value) {
  if (!validWorld(value?.worldId) || !version(value.baseRevision)
    || typeof value.defaults?.documentsPath !== 'string' || !Array.isArray(value.defaults.documentTypes)
    || !validRows(value.scenes) || !validRows(value.documents)
    || value.inputMaps !== undefined && !validRows(value.inputMaps)) throw Error('Invalid assembly catalog.');
  return copy(value);
}

export function checkedDocument(value, expectedId) {
  const parsed = inspectProjectAssembly(value?.content);
  if (!validId(value?.id) || expectedId && value.id !== expectedId || !version(value.version)
    || !version(value.baseRevision) || !validWorld(value.worldId)
    || typeof value.path !== 'string' || typeof value.documentType !== 'string'
    || !parsed.recognized || !parsed.ok) throw Error('Invalid assembly document.');
  const { title, sceneIds, entrySceneId, inputMapId = '' } = parsed.value;
  return { value: copy(value),
    row: { id: value.id, path: value.path, version: value.version, documentType: value.documentType, title, valid: value.valid === true },
    draft: { title, sceneIds, entrySceneId, inputMapId, path: value.path, type: value.documentType } };
}

export function newDraft(catalog, title, scene = null) {
  const base = catalog.defaults.documentsPath + '/projects/assembly' + (scene ? '-' + scene.id : '');
  let path = base + '.json';
  const taken = new Set(catalog.documents.map(row => row.path));
  for (let suffix = 2; taken.has(path); suffix++) path = base + '-' + suffix + '.json';
  return { title: title.slice(0, 160).replace(/[\uD800-\uDBFF]$/, ''), sceneIds: scene ? [scene.id] : [],
    entrySceneId: scene?.id || '', inputMapId: '', path, type: catalog.defaults.documentType };
}

// Incomplete drafts are allowed. Removing the entry requires an explicit
// replacement and moving a member never changes which scene starts the game.
export function changeMember(draft, catalog, action, id) {
  const sceneIds = [...draft.sceneIds];
  const index = sceneIds.indexOf(id);
  let { entrySceneId } = draft, selectedMember = id;
  if (action === 'add') {
    if (index >= 0 || sceneIds.length >= PROJECT_ASSEMBLY_MAX_SCENES || !catalog.scenes.some(scene => scene.id === id)) return null;
    sceneIds.push(id);
    if (sceneIds.length === 1) entrySceneId = id;
  } else if (index < 0) return null;
  else if (action === 'remove') {
    sceneIds.splice(index, 1);
    selectedMember = sceneIds[0] || '';
    if (entrySceneId === id) entrySceneId = '';
  } else {
    const next = index + (action === 'up' ? -1 : action === 'down' ? 1 : 0);
    if (next === index || next < 0 || next >= sceneIds.length) return null;
    [sceneIds[index], sceneIds[next]] = [sceneIds[next], sceneIds[index]];
  }
  return { draft: { ...draft, sceneIds, entrySceneId }, selectedMember };
}

// Only saved scene membership can be inspected. Use the refreshed catalog
// revision after an input-map creation handoff, retaining the reviewed source.
export function inputReview(catalog, loaded, draft) {
  if (!loaded?.valid || catalog?.inputInspection !== true) return null;
  const before = checkedDocument(loaded).draft;
  if (before.inputMapId === draft.inputMapId) return null;
  if (before.sceneIds.length !== draft.sceneIds.length || before.sceneIds.some(id => !draft.sceneIds.includes(id))) return { membersChanged: true };
  function map(id) {
    if (!id) return null;
    const row = catalog.inputMaps?.find(item => item.id === id);
    if (!row) throw Error('Input map no longer listed.');
    const { path, version } = row;
    return { id, path, version };
  }
  const previous = map(before.inputMapId), next = map(draft.inputMapId);
  const request = inputImpactRequest({ ...loaded, baseRevision: catalog.baseRevision }, next?.id ?? null);
  return { request, accept: raw => reviewInputImpact(raw, request, { previous, next }) };
}

export function reviewDraft({ catalog, draft, loaded }) {
  const { title, entrySceneId, inputMapId, path, type } = draft;
  if (inputMapId && !catalog.inputMaps?.some(row => row.id === inputMapId)) {
    throw Object.assign(Error('Unavailable input map.'), { reason: 'inputMap' });
  }
  const value = validateProjectAssembly({ format: PROJECT_ASSEMBLY_FORMAT, schemaVersion: inputMapId ? 2 : 1,
    title, sceneIds: [...draft.sceneIds], entrySceneId, ...(inputMapId && { inputMapId }) });
  if (value.sceneIds.some(id => !catalog.scenes.some(row => row.id === id))
    || getCreatePathError(path) || !path.startsWith(catalog.defaults.documentsPath + '/') || !/\.json$/i.test(path)
    || !catalog.defaults.documentTypes.some(row => row.id === type)
    || loaded && (loaded.worldId !== catalog.worldId || loaded.path !== path || loaded.documentType !== type)) {
    throw Error('Invalid assembly location or membership.');
  }
  const signature = JSON.stringify(draft);
  const content = renderProjectAssembly(value, loaded?.content);
  const { worldId, baseRevision } = catalog;
  const payload = { action: 'assembly-save', worldId, baseRevision, content,
    ...(loaded ? { documentId: loaded.id, expectedVersion: loaded.version } : { sourcePath: path, documentType: type }) };
  return Object.freeze({ signature, content, path, type, payload: Object.freeze(payload) });
}

// Bind the write and its receipt to the same reviewed bytes. If the reply
// is lost, refresh may confirm this receipt but must never resend the write.
export async function prepareSave(preview, draft, catalog) {
  const { payload, signature, path, type, content } = preview;
  if (signature !== JSON.stringify(draft) || payload.worldId !== catalog.worldId
    || payload.baseRevision !== catalog.baseRevision) throw Error('Stale assembly review.');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  const hash = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
  return { payload, pending: { id: payload.documentId || null, path, type, content,
    version: 'sha256:' + hash, worldId: payload.worldId } };
}

export function matchesSave(pending, document) {
  return (!pending.id || pending.id === document.id) && document.worldId === pending.worldId
    && document.path === pending.path && document.documentType === pending.type
    && document.content === pending.content && document.version === pending.version;
}

export function saveRejected(failure) {
  const code = failure?.errorCode || failure?.payload?.errorCode || failure?.payload?.data?.errorCode;
  return ['project_assembly_document_conflict', 'project_assembly_document_exists', 'project_assembly_document_invalid',
    'project_assembly_document_path', 'project_assembly_document_type', 'registry_busy'].includes(code);
}

export function sameReturnDependencies(held, next) {
  const before = held.catalog;
  if (next.worldId !== before.worldId || next.defaults.documentsPath !== before.defaults.documentsPath
    || next.defaults.documentType !== before.defaults.documentType
    || JSON.stringify(next.defaults.documentTypes) !== JSON.stringify(before.defaults.documentTypes)
    || !next.defaults.documentTypes.some(type => type.id === held.draft.type)) return false;
  const same = (old, value) => Boolean(old && value && ['id', 'path', 'version'].every(key => old[key] === value[key]));
  for (const sceneId of new Set([...held.draft.sceneIds, ...(held.selectedSceneId ? [held.selectedSceneId] : [])])) {
    if (!same(before.scenes.find(row => row.id === sceneId), next.scenes.find(row => row.id === sceneId))) return false;
  }
  if (held.loaded) {
    const row = next.documents.find(row => row.id === held.loaded.id);
    if (!same(held.loaded, row) || held.loaded.documentType !== row.documentType) return false;
  }
  if (held.draft.inputMapId && !same((before.inputMaps || []).find(row => row.id === held.draft.inputMapId),
    (next.inputMaps || []).find(row => row.id === held.draft.inputMapId))) return false;
  return true;
}
