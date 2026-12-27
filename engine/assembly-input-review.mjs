// One reviewed change to one saved assembly. The normal assembly editor and
// its document service own source generation, revision checks and publication.
import { checkedDocument, validId, reviewDraft, prepareSave, matchesSave } from './project-assembly-editor.mjs';
import { inspectProjectAssembly } from './project-assembly.mjs';
import { renderProjectAssembly } from './project-assembly-source.mjs';
import { inputImpactRequest, reviewInputImpact } from './assembly-input-impact.mjs';
import { canonicalJson } from './canonical-json.mjs';

const invalid = () => { throw Error('The assembly or its input selection differs from the review.'); };
const revision = value => typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);
const jsonPath = value => typeof value === 'string' && /\.json$/i.test(value);
const mapIdentity = ({ id, path, version }) => ({ id, path, version });

function read(content) {
  const result = inspectProjectAssembly(content);
  if (!result.recognized || !result.ok) invalid();
  return result.value;
}

function matchesSource(value) {
  return value.valid === true && Array.isArray(value.diagnostics) && value.diagnostics.length === 0
    && value.definition?.title === value.title && canonicalJson(value.definition) === canonicalJson(read(value.content));
}

function checkMap(map, assembly) {
  if (map === null) return;
  if (!validId(map?.id) || map.id === assembly.objectId || !jsonPath(map.path) || map.path === assembly.sourcePath
    || !revision(map.version) || canonicalJson(mapIdentity(map)) !== canonicalJson(map)) invalid();
}

export function assemblyInputComparison(p) {
  const { worldId, previous, next, impact } = p.inputSelection;
  const request = inputImpactRequest({ worldId, baseRevision: p.baseRevision, id: p.objectId, version: p.sourceRevision }, next?.id ?? null);
  return reviewInputImpact(impact, request, { previous, next });
}

export function validateAssemblyInputReview(p, world) {
  const link = p?.inputSelection;
  if (!link || p.command !== 'assembly.input_map' || !validId(p.objectId) || !jsonPath(p.sourcePath)
    || typeof p.documentType !== 'string' || !p.documentType || typeof link.worldId !== 'string' || !link.worldId
    || link.worldId !== world?.id || !revision(p.baseRevision) || p.baseRevision !== world.revision
    || !revision(p.sourceRevision) || !revision(link.afterSourceRevision) || link.afterSourceRevision === p.sourceRevision) invalid();
  const { previous, next } = link;
  checkMap(previous, p);
  checkMap(next, p);
  const before = read(p.beforeText);
  if (before.inputMapId !== previous?.id || previous?.id === next?.id || next && next.path === previous?.path) invalid();
  const { inputMapId, ...base } = before;
  const value = next ? { ...base, schemaVersion: 2, inputMapId: next.id } : { ...base, schemaVersion: 1 };
  if (renderProjectAssembly(value, p.beforeText) !== p.content) invalid();
  return assemblyInputComparison(p);
}

// A missing key is not a request to detach. Only an explicit null clears.
export async function planAssemblyInput(catalog, loaded, mapId, impact) {
  if (mapId !== null && !validId(mapId)) invalid();
  const { draft, value } = checkedDocument(loaded);
  const row = catalog.documents.find(item => item.id === loaded.id);
  if (!row?.valid || row.version !== loaded.version || row.path !== loaded.path || !matchesSource(value)
    || loaded.worldId !== catalog.worldId || loaded.baseRevision !== catalog.baseRevision) invalid();
  const find = id => id ? mapIdentity(catalog.inputMaps.find(item => item.id === id) ?? invalid()) : null;
  const previous = find(draft.inputMapId), next = find(mapId);
  const updated = { ...draft, inputMapId: mapId ?? '' };
  const preview = reviewDraft({ catalog, draft: updated, loaded });
  const { payload, pending } = await prepareSave(preview, updated, catalog);
  const review = { command: 'assembly.input_map', objectId: loaded.id, documentType: loaded.documentType,
    sourcePath: loaded.path, sourceRevision: loaded.version, baseRevision: loaded.baseRevision,
    beforeText: loaded.content, content: preview.content,
    inputSelection: { worldId: loaded.worldId, previous, next, impact, afterSourceRevision: pending.version } };
  const comparison = validateAssemblyInputReview(review, { id: loaded.worldId, revision: catalog.baseRevision });
  return { review, payload, comparison };
}

function change(p) {
  return { kind: p.command, objectId: p.objectId, sourcePath: p.sourcePath,
    beforeSourceRevision: p.sourceRevision, afterSourceRevision: p.inputSelection.afterSourceRevision,
    beforeText: p.beforeText, afterText: p.content };
}

export function validateAssemblyInputResult(p, result) {
  validateAssemblyInputReview(p, { id: result?.worldId, revision: result?.baseRevision });
  if (result.status !== 'applied' || !revision(result.revision) || result.revision === result.baseRevision
    || canonicalJson(result.changes) !== canonicalJson([change(p)])) invalid();
}

export function assemblyInputResult(p, result) {
  const { value } = checkedDocument(result, p.objectId);
  const pending = { worldId: p.inputSelection.worldId, id: p.objectId, path: p.sourcePath,
    type: p.documentType, content: p.content, version: p.inputSelection.afterSourceRevision };
  if (!matchesSource(value) || !matchesSave(pending, value)) invalid();
  const receipt = { status: 'applied', worldId: value.worldId, baseRevision: p.baseRevision,
    revision: value.baseRevision, changes: [change(p)] };
  validateAssemblyInputResult(p, receipt);
  return receipt;
}
