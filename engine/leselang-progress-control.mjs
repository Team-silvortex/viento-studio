// Durable progress reads use an independent registry and grant. They never
// expose author World, runtime sessions, host jobs or storage paths.
import { LESELANG_LIMITS, captureLeselangRecord, captureLeselangArguments,
  leselangText, leselangError } from './leselang-control.mjs';
import { validateGameProgressIdentity } from './game-progress.mjs';

export const LESELANG_PROGRESS_SCOPE = 'game-progress';
export const LESELANG_PROGRESS_READ_CAPABILITY = 'studio.progress.read';
const operation = (name, parameters, result) => Object.freeze({ name, parameters: Object.freeze(parameters),
  result, capability: LESELANG_PROGRESS_READ_CAPABILITY });
export const LESELANG_PROGRESS_OPERATIONS = Object.freeze([
  operation('studio.progress.summary', {}, 'string'),
  operation('studio.progress.keys.page', { offset: 'integer' }, 'string_list'),
  operation('studio.progress.value.read', { key: 'string' }, 'optional_string'),
]);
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
  const data = captureLeselangRecord(input, ['scope', 'source', 'arguments', 'expectedIdentity', 'expectedRevision']);
  if (data.scope !== LESELANG_PROGRESS_SCOPE || data.expectedRevision !== null
    && (typeof data.expectedRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(data.expectedRevision))) throw invalid();
  return Object.freeze({ scope: LESELANG_PROGRESS_SCOPE, expectedIdentity: identity(data.expectedIdentity),
    expectedRevision: data.expectedRevision, source: leselangText(data.source, LESELANG_LIMITS.sourceBytes, { nonempty: true }),
    arguments: captureLeselangArguments(data.arguments) });
}
export function leselangProgressSummary(snapshot) {
  return Object.freeze({ format: 'viento-game-progress-summary', schemaVersion: 1, identity: snapshot.identity,
    status: snapshot.status, revision: snapshot.revision, generation: snapshot.generation,
    keyCount: snapshot.status === 'ready' ? snapshot.entries.length : null, diagnostics: snapshot.diagnostics });
}
export function describeLeselangProgressControl({ runtimeAvailable = false, progressSnapshotAvailable = false, canReadProgress = false, progressStatus = null } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_PROGRESS_SCOPE, snapshot: 'durable-game-progress',
    operations: LESELANG_PROGRESS_OPERATIONS.map(({ name }) => {
      const unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (progressSnapshotAvailable !== true) unavailableReasons.push('progress_snapshot_unavailable');
      if (canReadProgress !== true) unavailableReasons.push('progress_read_policy_denied');
      if (name !== 'studio.progress.summary' && progressStatus !== null && progressStatus !== 'ready') unavailableReasons.push('progress_not_ready');
      return { name, effect: 'read', available: unavailableReasons.length === 0, unavailableReasons };
    }),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['progress-writes', 'progress-recovery', 'runtime-continue', 'author-world', 'host-tasks'],
  };
}
