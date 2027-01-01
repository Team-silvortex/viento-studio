import { matchesBuildReview } from './build-review.mjs';
import { reviewedSceneChanges } from './build-scene-changes.mjs';
import { captureObjectActions } from './object-actions.mjs';
import { isDiagnosticSourcePath } from './project-problems.mjs';
import { savedTargetIdentity } from './saved-target.mjs';

// A comparison row contains no path and grants no permission to edit. Rejoin
// the live catalog and the reviewed World before asking for a member revision.
export function prepareReviewedScene(review, status, sceneId, previousJobId = review?.fromSource ? review.previousJobId : undefined) {
  if (review?.kind !== 'project' || status?.selectionCurrent !== true || !Array.isArray(status.scenes)
    || review.jobId !== status.job?.id || !matchesBuildReview(review, status)) return null;
  const { job } = status;
  const changes = reviewedSceneChanges(job);
  if (!changes || !changes.scenes.some(row => row.sceneId === sceneId && row.change !== 'removed')
    || previousJobId && previousJobId !== changes.previousJobId) return null;
  const targets = status.scenes.filter(row => row.id === job.targetId);
  const members = status.scenes.filter(row => row.id === sceneId);
  if (targets.length !== 1 || members.length !== 1 || members[0].frozenOnly || (members[0].kind ?? 'scene2d') !== 'scene2d'
    || !isDiagnosticSourcePath(members[0].sourcePath) || members[0].sourcePath === review.path
    || status.scenes.some(row => row.id !== sceneId && row.sourcePath === members[0].sourcePath)) return null;
  const selection = savedTargetIdentity(job.selection);
  const query = Object.freeze({ command: 'object.actions', objectId: sceneId, expectedRevision: selection.revision });
  const origin = { kind: 'plan', jobId: job.id, backendId: job.backendId, targetId: job.targetId, targetKind: 'project',
    selection, memberId: sceneId, sourcePath: members[0].sourcePath };
  const title = job.plan.title, targetPath = review.path;
  return Object.freeze({ query, bind(input) {
    const action = captureObjectActions(input, { worldId: selection.worldId, revision: selection.revision, objectId: sceneId });
    if (action.targetKind !== 'scene2d') return null;
    const member = Object.freeze({ ...origin, sourceRevision: action.sourceRevision });
    // A moved document can be absent from the editor's older display index.
    // Only a fresh registration from this exact World can supply a new row.
    function registration(data) {
      const object = data?.object, record = object?.provenance?.descriptor;
      const refs = object?.documentRefs;
      if (data?.worldId !== selection.worldId || data.revision !== selection.revision
        || object?.worldId !== selection.worldId || object.id !== sceneId || object.provenance?.identity !== 'registered'
        || record?.id !== sceneId || record.sourcePath !== member.sourcePath
        || typeof record.documentType !== 'string' || !record.documentType || typeof object.name !== 'string'
        || !Array.isArray(record.relations) || !Array.isArray(record.assetBindings)
        || !Array.isArray(refs) || refs.length !== 1 || refs[0]?.sourcePath !== member.sourcePath
        || refs[0].sourceRevision !== member.sourceRevision) return null;
      return { id: sceneId, sourcePath: member.sourcePath, category: record.documentType, name: object.name,
        relations: record.relations, assetRefs: record.assetBindings.map(item => item.assetId) };
    }
    return Object.freeze({ member, title, targetPath, registration });
  } });
}
