// Saved-selection discovery. An offered output is never a job, a validated
// build or permission to execute an operation.
import { SCENE_AUTHOR_COMMANDS, sceneAuthoringAvailability } from './scene-authoring-availability.mjs';
import { isSavedTargetIdentity, savedTargetIdentity } from './saved-target.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { createError } from './service-error.mjs';

const invalid = () => createError(422, 'Invalid object action directory.', {}, 'object_actions_invalid');
const buildReasons = Object.freeze({
  disabled: 'build-unavailable', 'local-only': 'local-access-required',
  missing: 'tool-missing', unchecked: 'tool-unverified',
});

function row(id, output, reason = null) {
  const status = reason === null ? 'available' : reason === 'tool-unverified' ? 'check-required' : 'blocked';
  return Object.freeze({ id, output, status, reason });
}

export function createObjectActions({ worldId, revision, objectId, sourceRevision, targetKind }, { share, archive, build, authoring }) {
  if (!isSavedTargetIdentity({ worldId, revision, objectId, sourceRevision })
    || !['document', 'scene2d', 'project'].includes(targetKind)
    || typeof share !== 'boolean' || typeof archive !== 'boolean') throw invalid();
  const actions = [
    row('document.html', 'html-zip', share ? null : 'export-unavailable'),
    row('document.markdown', 'markdown-zip', share ? null : 'export-unavailable'),
    row('workspace.archive', 'author-zip', archive ? null : 'export-unavailable'),
  ];
  if (targetKind !== 'document') {
    if (typeof build !== 'string' || !Object.hasOwn(buildReasons, build)) throw invalid();
    const reason = buildReasons[build];
    actions.push(row('build.plan', 'build-plan', ['disabled', 'local-only'].includes(build) ? reason : null),
      row('build.generate', 'engine-project', reason), row('build.run', 'runtime-session', reason));
  }
  const entries = authoring ?? (targetKind === 'scene2d' ? sceneAuthoringAvailability(null) : []);
  if (!Array.isArray(entries) || entries.length !== (targetKind === 'scene2d' ? SCENE_AUTHOR_COMMANDS.length : 0)) throw invalid();
  const tools = entries.map((entry, index) => {
    const command = SCENE_AUTHOR_COMMANDS[index];
    if (entry?.command !== command || ![null, 'command-unavailable', 'service-unavailable', 'local-access-required'].includes(entry.reason)
      || entry.reason === 'local-access-required' && !['camera2d.create', 'hud2d.create'].includes(command)) throw invalid();
    return Object.freeze({ command, reason: entry.reason });
  });
  return Object.freeze({ format: 'viento-object-actions', schemaVersion: 1, worldId, revision, objectId,
    sourceRevision, targetKind, actions: Object.freeze(actions), authoring: Object.freeze(tools) });
}

// At the UI and VM boundary, reconstruct the only legal ordered rows for
// this selection. Extra fields, changed output types and invented grants fail.
export function captureObjectActions(input, expected = {}) {
  const value = captureSavedQueryData(input, invalid);
  if (!Array.isArray(value?.actions) || value.actions.length !== (value.targetKind === 'document' ? 3 : 6)) throw invalid();
  for (const key of ['worldId', 'revision', 'objectId', 'sourceRevision']) {
    if (Object.hasOwn(expected, key) && expected[key] !== value[key]) throw invalid();
  }
  const facts = {
    authoring: value.authoring,
    share: value.actions[0]?.status === 'available',
    archive: value.actions[2]?.status === 'available',
    build: Object.keys(buildReasons).find(key => buildReasons[key] === value.actions[4]?.reason),
  };
  const result = createObjectActions(value, facts);
  if (canonicalJson(value) !== canonicalJson(result)) throw invalid();
  return result;
}

// Both the inspector and Lese can prepare the same pinned planning request.
// Only the Build host may accept it and allocate a job after a fresh read.
export function createBuildReviewRequest(receipt, expected = {}) {
  const target = captureObjectActions(receipt, expected);
  if (!['scene2d', 'project'].includes(target.targetKind)
    || !target.actions.some(row => row.id === 'build.plan' && row.status === 'available')) {
    throw createError(422, 'Build review is unavailable for this saved selection.', {}, 'build_review_unavailable');
  }
  return Object.freeze({ action: 'plan', targetId: target.objectId, selection: savedTargetIdentity(target) });
}
