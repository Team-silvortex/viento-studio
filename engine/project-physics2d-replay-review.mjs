// The editor may have a bounded observation but never the entire trusted run.
// Recompute only the visible checks. Navigation still needs a current owner.
import { canonicalJson } from './canonical-json.mjs';
import { validateProjectPhysics2DObservation } from './project-physics2d-trace.mjs';
import { validateProjectPhysics2DInputReplay } from './project-physics2d-input-replay.mjs';
import { validateProjectPhysics2DReplayCase, scoreProjectPhysics2DChecks } from './project-physics2d-replay-case.mjs';

export function samplePhysicsReplayCase({ job, build, targetId, input }) {
  if (!job || job.status !== 'succeeded' || job.physicsControl?.complete !== true) return null;
  try {
    const program = validateProjectPhysics2DInputReplay(job.physicsControl.program);
    if (canonicalJson(program) !== canonicalJson(input)) return null;
    const observation = validateProjectPhysics2DObservation(job.physics);
    if (observation.phase !== 'finished' || observation.limited || observation.assemblyId !== targetId) return null;
    const rows = observation.samples.filter(row => row.stepIndex === 30 && row.sceneId === build.entrySceneId);
    if (!rows.length || rows.length > 128) return null;
    return validateProjectPhysics2DReplayCase({ format: 'viento-physics2d-replay-case', schemaVersion: 1, program,
      checks: rows.map(row => ({ instanceId: row.instanceId, stepIndex: 30,
        positionAfter: { value: row.positionAfter, tolerance: [0.01, 0.01] } })) });
  } catch { return null; }
}

// A stale draft or a contradictory verdict hides the result. A missing or
// ambiguous observation is shown as unavailable, without a navigation target.
export function reviewPhysicsReplayCase({ job, build, targetId, draft, input }) {
  const verification = job?.physicsVerification;
  if (!verification) return null;
  try {
    const definition = validateProjectPhysics2DReplayCase(verification.definition);
    if (canonicalJson(definition) !== canonicalJson(draft) || canonicalJson(definition.program) !== canonicalJson(input)
      || canonicalJson(definition.program) !== canonicalJson(validateProjectPhysics2DInputReplay(job.physicsControl?.program))
      || !/^sha256:[a-f0-9]{64}$/.test(verification.sha256 || '') || !/^sha256:[a-f0-9]{64}$/.test(job.physicsControl?.sha256 || '')) return null;
    const evaluation = verification.evaluation;
    if (!evaluation || !['passed', 'failed', 'incomplete'].includes(evaluation.status) || !Array.isArray(evaluation.checks)
      || evaluation.status !== 'incomplete' && (job.status !== 'succeeded' || job.physicsControl?.complete !== true)
      || evaluation.status === 'incomplete' && evaluation.checks.length !== 0) return null;
    let observation = null, samples = [];
    if (evaluation.status !== 'incomplete') {
      try { observation = validateProjectPhysics2DObservation(job.physics); }
      catch { return { unlocatable: true }; }
      if (observation.phase !== 'finished' || observation.limited || observation.assemblyId !== targetId) return { unlocatable: true };
      const byStep = new Map();
      for (const row of observation.samples) {
        if (row.visitIndex !== 1 || row.sceneId !== build.entrySceneId) continue;
        const key = `${row.instanceId}:${row.stepIndex}`;
        byStep.set(key, byStep.has(key) ? null : row);
      }
      samples = definition.checks.map(check => byStep.get(`${check.instanceId}:${check.stepIndex}`));
      if (samples.some(sample => !sample)) return { unlocatable: true };
      if (canonicalJson(evaluation) !== canonicalJson(scoreProjectPhysics2DChecks(definition.checks, samples))) return null;
    }
    return { definition, evaluation, samples, observation };
  } catch { return null; }
}
