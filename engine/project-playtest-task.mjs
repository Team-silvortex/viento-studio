// An observation is a bounded summary of the host's current run. No engine
// handles, file paths, state values, event payloads or executable inputs.
import { projectRuntimeUuid as uuid, projectRuntimeExact as exact } from './project-runtime-contracts.mjs';
import { PLAYTEST, PLAYTEST_LIMITS, PLAYTEST_MAX_PENDING, PLAYTEST_PENDING, PLAYTEST_QUEUE_SIZE } from './project-playtest.mjs';

const counters = ['wallMs', 'gameMs', 'visits', 'events', 'stateChanges', 'handled', 'skipped',
  'audioApplied', 'animationApplied', 'pending', 'samples', 'retained', 'queuePeak', 'targetPeak'];
const fields = ['jobId', 'backendId', 'buildId', 'snapshotId', 'kind', 'status', 'assemblyId', 'sessionId',
  'phase', 'sceneId', 'lastEvent', 'lastState', 'rejected', ...counters];
const invalid = () => { throw new TypeError('Invalid host playtest observation.'); };
const label = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(value)
  && !['constructor', 'prototype', '__proto__'].includes(value);

export function validatePlaytestTask(input) {
  if (!input || typeof input !== 'object' || ![null, Object.prototype].includes(Object.getPrototypeOf(input))
    || Reflect.ownKeys(input).length !== fields.length) invalid();
  const row = {};
  for (const key of fields) {
    const property = Object.getOwnPropertyDescriptor(input, key);
    if (!property?.enumerable || !Object.hasOwn(property, 'value')) invalid();
    row[key] = property.value;
  }
  if (!uuid(row.jobId) || !uuid(row.buildId) || !uuid(row.assemblyId) || row.kind !== 'run'
    || typeof row.backendId !== 'string' || !/^[a-zA-Z0-9_.-]{1,128}$/.test(row.backendId)
    || typeof row.snapshotId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(row.snapshotId)
    || row.sessionId !== null && !uuid(row.sessionId) || row.sceneId !== null && !uuid(row.sceneId)
    || !['running', 'succeeded', 'failed', 'cancelled', 'timeout'].includes(row.status)
    || !['waiting', 'playing', 'paused', 'stopping', 'finished', 'incomplete'].includes(row.phase)
    || row.status === 'running' && row.phase === 'finished'
    || row.status === 'succeeded' && (row.phase !== 'finished' || row.pending || !row.sceneId)
    || !['running', 'succeeded'].includes(row.status) && row.phase !== 'incomplete'
    || counters.some(key => !Number.isSafeInteger(row[key]) || row[key] < 0 || row[key] > 1e10)
    || row.wallMs > PLAYTEST.timeoutMs + PLAYTEST.stallMs || row.pending > PLAYTEST_MAX_PENDING
    || row.queuePeak > PLAYTEST_QUEUE_SIZE || row.targetPeak > row.animationApplied
    || row.samples > Math.floor(row.wallMs / PLAYTEST.heartbeatMs) + 2
    || row.retained !== Math.min(row.samples, PLAYTEST.retainedSamples)
    || (!row.samples && (counters.some(key => row[key]) || !['waiting', 'incomplete'].includes(row.phase)))
    || (row.samples > 0 && (!row.sessionId || row.phase === 'waiting'))
    || Boolean(row.sceneId) !== Boolean(row.visits) || row.visits && row.samples < 2
    || (row.events ? !label(row.lastEvent) : row.lastEvent !== null)
    || (row.stateChanges ? !label(row.lastState) : row.lastState !== null)
    || row.rejected !== '' && (row.phase !== 'incomplete' || typeof row.rejected !== 'string' || !Object.hasOwn(PLAYTEST_LIMITS, row.rejected))) invalid();
  return Object.freeze(row);
}

export function capturePlaytestTask(job) {
  if (job?.mode !== 'playtest' || job.kind !== 'run' || job.targetKind !== 'project') return null;
  const view = job.playtest, frame = view?.latest;
  if (job.sceneId !== job.targetId || view && view.assemblyId !== job.targetId
    || view && !uuid(view.sessionId)
    || frame && (frame.assemblyId !== job.targetId || frame.sessionId !== view.sessionId
      || !exact(view.pending, Object.keys(PLAYTEST_PENDING))
      || Object.entries(view.pending).some(([key, value]) => !Number.isSafeInteger(value) || value < 0 || value > PLAYTEST_PENDING[key])
      || !view.retention?.total || !frame.counts || !frame.totals || !frame.peaks)
    || !frame && (view?.retention?.total || view?.retention?.retained)) invalid();
  return validatePlaytestTask({
    jobId: job.id, backendId: job.backendId, buildId: job.buildId, snapshotId: job.snapshotId, kind: job.kind,
    status: job.status, assemblyId: job.targetId, sessionId: view?.sessionId ?? null,
    phase: view?.phase ?? (job.status === 'running' ? 'waiting' : 'incomplete'),
    sceneId: frame?.sceneId ?? null, wallMs: frame?.wallMs ?? 0, gameMs: frame?.gameMs ?? 0,
    visits: frame?.totals.sceneVisits ?? 0, events: frame?.totals.eventPublishes ?? 0,
    stateChanges: frame?.counts.stateRevision ?? 0, handled: frame?.counts.handled ?? 0,
    skipped: frame?.counts.skipped ?? 0, audioApplied: frame?.counts.audioApplied ?? 0,
    animationApplied: frame?.counts.animationApplied ?? 0, rejected: frame?.rejected ?? '',
    lastEvent: frame?.lastEvent?.label ?? null, lastState: frame?.lastState?.label ?? null,
    pending: frame ? Object.values(view.pending).reduce((sum, count) => sum + count, 0) : 0,
    queuePeak: frame ? Math.max(frame.peaks.event, frame.peaks.completion, frame.peaks.audio, frame.peaks.animation) : 0,
    targetPeak: frame?.peaks.targets ?? 0,
    samples: view?.retention.total ?? 0, retained: view?.retention.retained ?? 0,
  });
}
