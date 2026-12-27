import { createError } from './service-error.mjs';
import { projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { isSavedTargetIdentity } from './saved-target.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';

const invalidRequest = message => createError(400, message, {}, 'build_request_invalid');
const actions = new Map();
function action(name, fields = [], document = null) {
  actions.set(name, { allowed: new Set(['action', ...fields]), document: document && Object.freeze(document) });
}

// Scene authoring and progress use their own request contracts at the entry.
// Keep each remaining action and its exact fields in one place.
action('plan', ['sceneId', 'targetId', 'selection']);
action('build', ['sceneId', 'targetId', 'expectedSnapshotId']);
action('run', ['buildId', 'mode', 'progressReviewId', 'controlProgram', 'physicsControlProgram', 'physicsReplayCase',
  'physicsReplaySceneId', 'runtimeCase', 'runtimeCaseSceneId', 'expectedSnapshotId']);
action('cancel', ['jobId']);
action('inspect', ['jobId', 'instanceId', 'objectId']);
action('inspect-project', ['buildId']);
action('select-project', ['buildId']);
action('tool-check');
action('suite-run', ['buildId', 'suiteDocumentId', 'expectedVersion', 'expectedSnapshotId', 'runtimeCaseSceneId']);
action('suite-report', ['jobId', 'documentId']);

for (const family of ['case', 'suite', 'physics-replay', 'physics-case', 'assembly']) {
  const assembly = family === 'assembly';
  action(family + '-list', assembly ? [] : ['sceneId'], { family, operation: 'list' });
  action(family + '-load', ['documentId'], { family, operation: 'load' });
  action(family + '-save', [...(assembly ? ['worldId', 'baseRevision'] : ['sceneId', 'sceneVersion']),
    'content', 'documentId', 'expectedVersion', 'sourcePath', 'documentType'], { family, operation: 'save' });
}
action('assembly-input-inspect', ['worldId', 'baseRevision', 'documentId', 'expectedVersion', 'inputMapId'],
  { family: 'assembly', operation: 'inspectInputs' });

export function checkBuildRequest(payload) {
  const spec = payload && typeof payload === 'object' && !Array.isArray(payload) && actions.get(payload.action);
  if (!spec) throw invalidRequest('Invalid build action.');
  if (Object.hasOwn(payload, 'selection')) {
    const invalid = () => invalidRequest('Review one registered target with its saved World identity.');
    payload = captureSavedQueryData(payload, invalid);
    if (payload.action !== 'plan' || Object.hasOwn(payload, 'sceneId') || !uuid(payload.targetId)
      || !isSavedTargetIdentity(payload.selection) || payload.targetId !== payload.selection.objectId) throw invalid();
  }
  if (Object.keys(payload).some(key => !spec.allowed.has(key))) throw invalidRequest('Unknown build request field.');
  return { payload, document: spec.document };
}
