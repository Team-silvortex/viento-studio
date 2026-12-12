import { canonicalJson } from './canonical-json.mjs';
import { isSavedTargetIdentity } from './saved-target.mjs';

// Status is shared with other clients. Only the selected live target and the
// acknowledged job can supply a plan, diagnostics or a cancellation handle.
export function matchesBuildReview({ body, kind, path, jobId, backend }, state) {
  const { job, scenes } = state;
  const target = scenes.find(item => item.id === body.targetId);
  if (!target || target.frozenOnly || state.catalogDiagnostic || target.sourcePath !== path
    || (target.kind ?? 'scene2d') !== kind || job?.kind !== 'plan'
    || !job.id || typeof job.id !== 'string' || jobId && jobId !== job.id
    || !job.backendId || job.backendId !== state.backend?.id
    || backend && canonicalJson(backend) !== canonicalJson(state.backend)
    || job.sceneId !== body.targetId || (job.targetKind ?? 'scene2d') !== kind
    || kind === 'project' && job.targetId !== body.targetId
    || !isSavedTargetIdentity(job.selection) || canonicalJson(job.selection) !== canonicalJson(body.selection)) return false;
  if (job.status !== 'succeeded') return ['running', 'failed', 'cancelled', 'timeout'].includes(job.status) && !job.plan;
  const plan = job.plan;
  return /^sha256:[0-9a-f]{64}$/.test(plan?.snapshotId) && (plan.kind ?? 'scene2d') === kind
    && (kind !== 'project' || Boolean(plan.entrySceneId && plan.entrySceneId === target.entrySceneId));
}
