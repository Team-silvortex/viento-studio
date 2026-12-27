import { randomUUID } from 'node:crypto';
import { PLAYER_TARGET, playerSource, validatePlayerReceipt } from '../../engine/standalone-player.mjs';
import { createJobRetention } from './project-task-output.mjs';

// The download id is a short-lived capability. It must never become a task
// id, appear in the build status, or be exposed to a task reader.
export function createPlayerTask(inspection, signal) {
  const source = playerSource(inspection.project, inspection.inspection.manifestSha256);
  const { buildId, snapshotId, backendId, assemblyId } = source;
  const player = { source, target: PLAYER_TARGET, result: null, errorCode: null };
  const job = { id: randomUUID(), kind: 'standalone', buildId, snapshotId, backendId,
    targetKind: 'project', targetId: assemblyId, sceneId: assemblyId, createdAt: new Date().toISOString(),
    status: 'running', phase: 'verify', diagnostics: [], events: [], logs: '', retention: createJobRetention(),
    plan: null, runtime: null, player };
  const cancel = () => { job.phase = 'cancelling'; };
  signal.addEventListener('abort', cancel, { once: true });
  const finish = (status, phase) => {
    signal.removeEventListener('abort', cancel);
    job.status = status; job.phase = phase; job.finishedAt = new Date().toISOString();
  };
  function reject(error) {
    if (job.status !== 'running') return;
    const code = error?.errorCode;
    const status = signal.aborted ? 'cancelled' : code === 'player_export_timeout' ? 'timeout' : 'failed';
    player.errorCode = signal.aborted ? 'player_cancelled' : typeof code === 'string' && /^[a-z][a-z0-9_]{1,79}$/.test(code)
      ? code : 'player_export_failed';
    if (!signal.aborted) job.diagnostics.push({ severity: 'error', code: player.errorCode,
      message: 'Could not prepare a verified standalone player.', objectId: assemblyId, sourcePath: inspection.project.source.sourcePath,
      sourceRevision: source.sourceRevision, propertyPath: '' });
    finish(status, status);
  }
  return { job, reject,
    onPhase(phase) { signal.throwIfAborted(); job.phase = phase; },
    publish(delivery) {
      signal.throwIfAborted();
      player.result = validatePlayerReceipt(delivery, source);
      finish('succeeded', 'ready');
    },
  };
}
