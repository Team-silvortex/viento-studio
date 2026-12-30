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
    return Object.freeze({ member, title, targetPath });
  } });
}
