// Durable progress reads use an independent registry and grant. They never
// expose author World, runtime sessions, host jobs or storage paths.
import { LESELANG_LIMITS, captureLeselangRecord, captureLeselangArguments,
  leselangText, leselangError } from './leselang-control.mjs';
import { GAME_PROGRESS_LIMITS, validateGameProgressIdentity, validateGameProgressSnapshot } from './game-progress.mjs';
import { projectRuntimeUuid } from './project-runtime-contracts.mjs';

export const LESELANG_PROGRESS_SCOPE = 'game-progress';
export const LESELANG_PROGRESS_READ_CAPABILITY = 'studio.progress.read';
const operation = (name, parameters, result) => Object.freeze({ name, parameters: Object.freeze(parameters),
  result, capability: LESELANG_PROGRESS_READ_CAPABILITY });
export const LESELANG_PROGRESS_RECOVERY = 'studio.progress.recovery.review';
export const LESELANG_PROGRESS_OPERATIONS = Object.freeze([
  operation('studio.progress.summary', {}, 'string'),
  operation('studio.progress.keys.page', { offset: 'integer' }, 'string_list'),
  operation('studio.progress.value.read', { key: 'string' }, 'optional_string'),
  operation(LESELANG_PROGRESS_RECOVERY, {}, 'string'),
]);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const invalid = () => leselangError('leselang_request_invalid', 'Invalid Leselang progress read request.');
const identity = value => { try { return validateGameProgressIdentity(value); } catch { throw invalid(); } };
export function isLeselangProgressScope(value) {
  if (!value || typeof value !== 'object') return false;
  const scope = Object.getOwnPropertyDescriptor(value, 'scope');
  return Boolean(scope && Object.hasOwn(scope, 'value') && scope.value === LESELANG_PROGRESS_SCOPE);
}
export function captureLeselangProgressCatalog(input) {
  const data = captureLeselangRecord(input, ['scope', 'identity']);
  if (data.scope !== LESELANG_PROGRESS_SCOPE) throw invalid();
  return Object.freeze({ scope: LESELANG_PROGRESS_SCOPE, identity: identity(data.identity) });
}
export function captureLeselangProgressRun(input) {
  const data = captureLeselangRecord(input, ['scope', 'source', 'arguments', 'expectedIdentity', 'expectedRevision'], ['expectedStatus']);
  // A bare null still pins missing. A blocked slot needs its own explicit pin.
  if (data.scope !== LESELANG_PROGRESS_SCOPE || data.expectedRevision !== null && !revision(data.expectedRevision)
    || Object.hasOwn(data, 'expectedStatus') && (data.expectedRevision !== null || !['busy', 'interrupted'].includes(data.expectedStatus))) throw invalid();
  return Object.freeze({ scope: LESELANG_PROGRESS_SCOPE, expectedIdentity: identity(data.expectedIdentity),
    ...(data.expectedStatus ? { expectedStatus: data.expectedStatus } : {}),
    expectedRevision: data.expectedRevision, source: leselangText(data.source, LESELANG_LIMITS.sourceBytes, { nonempty: true }),
    arguments: captureLeselangArguments(data.arguments) });
}
export function leselangProgressSummary(snapshot) {
  return Object.freeze({ format: 'viento-game-progress-summary', schemaVersion: 1, identity: snapshot.identity,
    status: snapshot.status, revision: snapshot.revision, generation: snapshot.generation,
    keyCount: snapshot.status === 'ready' ? snapshot.entries.length : null, diagnostics: snapshot.diagnostics });
}
// Keep the full validated observation private. Only bounded slot and transaction
// metadata enter the VM, never candidate values, paths or host error messages.
export function captureLeselangProgressRecovery(input) {
  const data = captureLeselangRecord(input, ['format', 'schemaVersion', 'snapshot', 'recoverable', 'reason',
    'action', 'evidence', 'commitId', 'generation', 'revision']);
  if (data.format !== 'viento-game-progress-recovery-review' || data.schemaVersion !== 1
    || typeof data.recoverable !== 'boolean') throw invalid();
  const snapshot = validateGameProgressSnapshot(data.snapshot);
  leselangText(data.reason, 1024, { nonempty: true });
  if (data.recoverable) {
    if (snapshot.status !== 'busy' || snapshot.revision !== null || !['publish', 'acknowledge'].includes(data.action)
      || !revision(data.evidence) || !revision(data.revision) || !projectRuntimeUuid(data.commitId)
      || !Number.isSafeInteger(data.generation) || data.generation < 1 || data.generation > GAME_PROGRESS_LIMITS.generation) throw invalid();
  } else if ([data.action, data.evidence, data.revision, data.commitId, data.generation].some(value => value !== null)) throw invalid();
  return Object.freeze({ ...data, snapshot });
}
export function leselangRecoverySummary(review) {
  const { snapshot, recoverable, action, evidence, commitId, generation, revision: candidateRevision } = review;
  return Object.freeze({ format: 'viento-game-progress-recovery-summary', schemaVersion: 1, identity: snapshot.identity,
    status: snapshot.status, revision: snapshot.revision, recoverable, action, evidence, commitId, generation, candidateRevision });
}
export function describeLeselangProgressControl({ runtimeAvailable = false, progressSnapshotAvailable = false,
  progressRecoveryAvailable = false, canReadProgress = false, progressStatus = null } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_PROGRESS_SCOPE, snapshot: 'durable-game-progress',
    operations: LESELANG_PROGRESS_OPERATIONS.map(({ name }) => {
      const unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (progressSnapshotAvailable !== true) unavailableReasons.push('progress_snapshot_unavailable');
      if (canReadProgress !== true) unavailableReasons.push('progress_read_policy_denied');
      if (name === LESELANG_PROGRESS_RECOVERY) {
        if (progressRecoveryAvailable !== true) unavailableReasons.push('progress_recovery_unavailable');
      } else if (name !== 'studio.progress.summary' && progressStatus !== null && progressStatus !== 'ready') unavailableReasons.push('progress_not_ready');
      return { name, effect: 'read', available: unavailableReasons.length === 0, unavailableReasons };
    }),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['progress-writes', 'progress-recovery-apply', 'runtime-continue', 'author-world', 'host-tasks'],
  };
}
