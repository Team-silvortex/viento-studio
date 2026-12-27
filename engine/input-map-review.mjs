// The narrow input-map review must describe the same key in both the
// author's JSON and the ordinary versioned property.set command.
import { canonicalJson } from './canonical-json.mjs';
import { PROJECT_INPUT_MAP_KEYS, PROJECT_INPUT_MAP_FILE_MAX_BYTES, isProjectInputActionName } from './project-input-map.mjs';

const invalid = () => { throw new Error('The input-map change differs from its reviewed key.'); };
const revision = value => typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);
const present = value => typeof value === 'string' && value.length > 0;

export function validateInputKeyReview(p, world) {
  const b = p?.inputBinding;
  if (!b || p.command !== 'property.set' || !present(p.objectId) || !present(p.label) || !present(p.sourcePath)
    || !/\.json$/i.test(p.sourcePath) || !present(p.propertyPath) || !/^\/properties\/field-[0-9]{1,4}$/.test(p.propertyPath)
    || !present(b.worldId) || b.worldId !== world?.id || p.baseRevision !== world.revision
    || ![p.baseRevision, p.objectRevision, p.sourceRevision, b.revision, b.afterSourceRevision].every(revision)
    || p.baseRevision === b.revision || p.sourceRevision === b.afterSourceRevision
    || !present(b.proposalId) || !/^proposal:[0-9a-f]{64}$/.test(b.proposalId) || !isProjectInputActionName(b.actionName)
    || !PROJECT_INPUT_MAP_KEYS.includes(p.beforeValue) || !PROJECT_INPUT_MAP_KEYS.includes(p.afterValue)
    || p.beforeValue === p.afterValue || !Array.isArray(b.sharedWith) || b.sharedWith.length > 63
    || !b.sharedWith.every(isProjectInputActionName) || new Set(b.sharedWith).size !== b.sharedWith.length
    || b.sharedWith.includes(b.actionName)) invalid();
  const r = b.sourceRange;
  if (!r || r.exact !== true || !present(r.propertyPath) || r.encoding !== 'utf-16' || !/^\/actions\/(?:[0-9]|[1-5][0-9]|6[0-3])\/keys\/(?:[0-9]|1[0-5])$/.test(r.propertyPath)
    || !Number.isSafeInteger(r.start) || r.start < 0 || !Number.isSafeInteger(r.end)
    || r.end > PROJECT_INPUT_MAP_FILE_MAX_BYTES || !present(b.beforeText)
    || r.end - r.start !== b.beforeText.length || JSON.parse(b.beforeText) !== p.beforeValue) invalid();
}

export function validateInputKeyResult(p, result, status) {
  const b = p.inputBinding;
  validateInputKeyReview(p, { id: result?.worldId, revision: result?.baseRevision });
  const { start, end } = b.sourceRange;
  const input = { worldId: b.worldId, baseRevision: p.baseRevision, objectId: p.objectId, objectRevision: p.objectRevision,
    sourceRevision: p.sourceRevision, propertyPath: p.propertyPath, value: p.afterValue,
    actorRef: { kind: 'tool', id: 'viento-leselang' } };
  const change = { objectId: p.objectId, propertyPath: p.propertyPath, sourcePath: p.sourcePath, label: p.label,
    beforeValue: p.beforeValue, afterValue: p.afterValue, beforeText: b.beforeText, afterText: JSON.stringify(p.afterValue),
    beforeSourceRevision: p.sourceRevision, afterSourceRevision: b.afterSourceRevision, range: { start, end, unit: 'utf16' } };
  if (result.status !== status || result.revision !== b.revision || result.proposal?.id !== b.proposalId
    || canonicalJson(result.proposal.commands) !== canonicalJson([{ id: 'property.set', input }])
    || canonicalJson(result.change) !== canonicalJson(change)) invalid();
}
