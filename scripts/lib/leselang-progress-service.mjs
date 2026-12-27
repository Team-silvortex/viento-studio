// Trusted hosts provide detached durable-progress DTOs, never filesystem
// paths or raw bytes. Consumer cancellation abandons reads only.
import { contentDigest as digest } from './content-revision.mjs';
import { isDeepStrictEqual } from 'node:util';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { createGameProgressTransfer, planGameProgressImport } from '../../engine/game-progress-transfer.mjs';
import { copyProjectRuntimeData } from '../../engine/project-runtime-contracts.mjs';
import { validateGameProgressProfile, validateGameProgressSnapshot } from '../../engine/game-progress.mjs';
import { projectSharedStateKey } from '../../engine/project-shared-state.mjs';
import { LESELANG_PROFILE, LESELANG_LIMITS, captureLeselangRecord, leselangError, leselangJson, leselangPage } from '../../engine/leselang-control.mjs';
import { LESELANG_PROGRESS_SCOPE, LESELANG_PROGRESS_READ_CAPABILITY, LESELANG_PROGRESS_OPERATIONS,
  LESELANG_PREVIEW_TRANSFER_SCOPE, LESELANG_PREVIEW_TRANSFER_GRANT, LESELANG_PREVIEW_TRANSFER_OPERATIONS,
  LESELANG_PREVIEW_RECOVERY_SCOPE, LESELANG_PREVIEW_RECOVERY_GRANT, LESELANG_PREVIEW_RECOVERY_OPERATIONS, captureLeselangPreviewRecovery,
  captureLeselangPreviewTransfer, captureLeselangProgressCatalog, captureLeselangProgressRun, leselangProgressSummary,
  LESELANG_PROGRESS_EXPORT, LESELANG_PROGRESS_IMPORT, LESELANG_PROGRESS_RECOVERY, captureLeselangProgressRecovery, leselangRecoverySummary,
  describeLeselangProgressControl } from '../../engine/leselang-progress-control.mjs';
import { createNodeLeselangRuntime, captureLeselangRuntimeDescription } from './leselang-runtime.mjs';

const cancelled = () => leselangError('leselang_cancelled', 'Leselang execution was cancelled.', 409);
const changed = () => leselangError('leselang_progress_changed', 'Saved progress changed; read its identity and revision again.', 409);
const invalid = () => leselangError('leselang_progress_invalid', 'The trusted progress snapshot is invalid.', 422);
const unavailable = () => leselangError('leselang_progress_unavailable', 'This host does not expose the selected durable progress.', 422);
const diagnostic = error => ({ code: typeof error?.errorCode === 'string' && error.errorCode.startsWith('leselang_') ? error.errorCode : 'leselang_worker_failed',
  message: typeof error?.errorCode === 'string' && error.errorCode.startsWith('leselang_') ? error.message : 'The Leselang progress read did not complete.' });
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const head = snapshot => ({ identity: snapshot.identity, revision: snapshot.revision });
export function createLeselangProgressService(options) {
  return createObserver(options, { scope: LESELANG_PROGRESS_SCOPE, grant: LESELANG_PROGRESS_READ_CAPABILITY,
    operations: LESELANG_PROGRESS_OPERATIONS });
}

function createObserver({ queryProgressSnapshot, queryProgressRecovery, progressProfile, queryProgressTransfer,
  canReadProgress = () => false,
  runtime = createNodeLeselangRuntime(), timeoutMs = 15000 } = {}, { operations, scope, grant }) {
  if (queryProgressSnapshot !== undefined && typeof queryProgressSnapshot !== 'function'
    || queryProgressRecovery !== undefined && typeof queryProgressRecovery !== 'function'
    || queryProgressTransfer !== undefined && typeof queryProgressTransfer !== 'function'
    || typeof canReadProgress !== 'function' || !runtime || typeof runtime.describe !== 'function' || typeof runtime.createHost !== 'function') {
    throw new TypeError('Leselang progress requires trusted snapshot and policy ports.');
  }
  const profile = progressProfile === undefined ? null : validateGameProgressProfile(progressProfile);
  const lifetime = new AbortController(); let disposed = false, active = null;
  const assertOpen = () => { if (disposed) throw leselangError('leselang_closed', 'The Leselang host is closed.', 409); };
  const checkSignal = signal => { if (signal.aborted) throw cancelled(); };
  const allowed = () => { try { return !disposed && typeof queryProgressSnapshot === 'function' && canReadProgress() === true; } catch { return false; } };
  const assertRead = signal => {
    checkSignal(signal); assertOpen();
    if (typeof queryProgressSnapshot !== 'function') throw unavailable();
    if (!allowed()) throw leselangError('leselang_progress_read_forbidden', 'Durable progress observation is not granted.', 403);
  };
  const close = owner => { const host = owner?.host; if (host) { owner.host = null; try { host.close(); } catch { /* Retire a read-only carrier without blocking future admission. */ } } };
  async function read(identity, signal, { recovery = false, transfer = false } = {}) {
    assertRead(signal);
    const query = transfer ? queryProgressTransfer : recovery ? queryProgressRecovery : queryProgressSnapshot;
    if (transfer && !query) throw leselangError('leselang_progress_transfer_unavailable', 'The host has not bound a transfer file.', 422);
    if (!query) throw leselangError('leselang_progress_recovery_unavailable', 'This host does not expose recovery review.', 422);
    const reading = Promise.resolve().then(() => { assertRead(signal); return query(identity, { signal }); });
    reading.catch(() => {});
    let cancel;
    const interrupted = new Promise((_, reject) => { cancel = () => reject(cancelled()); signal.addEventListener('abort', cancel, { once: true }); });
    try {
      let raw;
      try { raw = await Promise.race([reading, interrupted]); }
      catch (error) { if (signal.aborted || error?.errorCode?.startsWith('leselang_')) throw error; throw unavailable(); }
      assertRead(signal);
      let value;
      try {
        if (transfer) return freeze(copyProjectRuntimeData(raw));
        value = recovery ? captureLeselangProgressRecovery(raw) : validateGameProgressSnapshot(raw);
      }
      catch { throw invalid(); }
      if (!isDeepStrictEqual((recovery ? value.snapshot : value).identity, identity)) throw changed();
      return value;
    } finally { signal.removeEventListener('abort', cancel); }
  }
  return Object.freeze({
    async catalog(raw, { signal: externalSignal } = {}) {
      const request = captureLeselangProgressCatalog(raw), signal = AbortSignal.any([lifetime.signal, ...(externalSignal ? [externalSignal] : [])]);
      checkSignal(signal); assertOpen();
      const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal })); checkSignal(signal); assertOpen();
      const canRead = allowed(), snapshot = canRead ? await read(request.identity, signal) : null;
      const control = describeLeselangProgressControl({ runtimeAvailable: execution.available,
        progressSnapshotAvailable: typeof queryProgressSnapshot === 'function', progressRecoveryAvailable: typeof queryProgressRecovery === 'function',
        progressProfileAvailable: Boolean(profile), progressTransferAvailable: typeof queryProgressTransfer === 'function',
        canReadProgress: canRead, progressStatus: snapshot?.status ?? null });
      return { supported: true, scope: LESELANG_PROGRESS_SCOPE, available: execution.available && canRead,
        runtime: execution, profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null,
        operations: structuredClone(LESELANG_PROGRESS_OPERATIONS), control,
        progress: snapshot ? leselangProgressSummary(snapshot) : null, canPropose: false,
        limits: { sourceBytes: LESELANG_LIMITS.sourceBytes, argumentBytes: LESELANG_LIMITS.argumentBytes,
          argumentTotalBytes: LESELANG_LIMITS.argumentTotalBytes, arguments: LESELANG_LIMITS.arguments,
          page: LESELANG_LIMITS.page, scalarBytes: LESELANG_LIMITS.scalarBytes } };
    },
    async run(raw, { signal: externalSignal } = {}) {
      const request = captureLeselangProgressRun(raw); assertOpen();
      if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
      const controller = new AbortController(), signal = AbortSignal.any([controller.signal, lifetime.signal, ...(externalSignal ? [externalSignal] : [])]);
      const owner = { controller, host: null }; active = owner;
      let calls = 0, callbackDiagnostic = null;
      try {
        const origin = await read(request.expectedIdentity, signal);
        if (origin.revision !== request.expectedRevision || request.expectedRevision === null
          && origin.status !== (request.expectedStatus ?? 'missing')) throw changed();
        // A busy slot can keep the same null revision through multiple owners.
        // Pin the exact recovery observation before admitting a blocked read.
        let recovery;
        const observeRecovery = async currentSignal => {
          const next = await read(request.expectedIdentity, currentSignal, { recovery: true });
          if (!isDeepStrictEqual(next.snapshot, origin) || recovery && !isDeepStrictEqual(next, recovery)) throw changed();
          recovery = next;
          return next;
        };
        // The user supplies the file digest, the trusted host chooses its file.
        // Reobserve it after verification as well as on every repeated callback.
        let importPlan;
        const observeTransfer = async (currentSignal, transferRevision) => {
          if (!profile || !/^sha256:[a-f0-9]{64}$/.test(transferRevision)) throw invalid();
          const transfer = await read(request.expectedIdentity, currentSignal, { transfer: true });
          let next;
          try { next = await planGameProgressImport({ profile, snapshot: origin, transfer }, { digest }); }
          catch { throw invalid(); }
          assertRead(currentSignal);
          if (next.transferRevision !== transferRevision || importPlan && !isDeepStrictEqual(next, importPlan)) throw changed();
          importPlan = next;
          return next;
        };
        if (request.expectedStatus && queryProgressRecovery) await observeRecovery(signal);
        const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal })); checkSignal(signal);
        if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The trusted Leselang execution runtime is unavailable.', 422);
        const observed = async currentSignal => {
          const snapshot = await read(request.expectedIdentity, currentSignal);
          if (!isDeepStrictEqual(snapshot, origin)) throw changed();
          return snapshot;
        };
        const handlers = {
          'studio.progress.summary': snapshot => leselangJson(leselangProgressSummary(snapshot)),
          'studio.progress.keys.page': (snapshot, { offset }) => leselangPage(snapshot.entries.map(entry => entry.key), offset),
          'studio.progress.value.read': (snapshot, { key }) => {
            if (!projectSharedStateKey(key)) throw leselangError('leselang_request_invalid', 'Invalid durable progress key.');
            const entry = snapshot.entries.find(entry => entry.key === key);
            return entry ? leselangJson({ key, type: typeof entry.value, value: entry.value }) : null;
          },
        };
        const registry = createOperationRegistry(operations.map(schema => ({ ...schema,
          async handle(args, context) {
            try {
              assertRead(context.signal); const snapshot = await observed(context.signal);
              if (schema.name === LESELANG_PROGRESS_RECOVERY) {
                const result = leselangJson(leselangRecoverySummary(await observeRecovery(context.signal)));
                calls++;
                return result;
              }
              if (schema.name === LESELANG_PROGRESS_IMPORT) {
                const result = leselangJson(await observeTransfer(context.signal, args.transfer_revision));
                calls++;
                return result;
              }
              if (schema.name !== 'studio.progress.summary' && snapshot.status !== 'ready') {
                throw leselangError('leselang_progress_unreadable', 'Only ready progress exposes keys or values; inspect the summary first.', 409);
              }
              if (schema.name === LESELANG_PROGRESS_EXPORT) {
                if (!profile) throw unavailable();
                const file = await createGameProgressTransfer({ profile, snapshot }, { digest });
                assertRead(context.signal);
                const result = leselangJson(file.summary);
                calls++;
                return result;
              }
              const result = handlers[schema.name](snapshot, args); calls++; return result;
            } catch (error) { callbackDiagnostic = diagnostic(error); throw error; }
          } })));
        const plan = freeze({ summary: 'Read one durable game-progress slot', source: request.source, arguments: request.arguments, inputMode: 'named_strings' });
        const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, timeoutMs, signal,
          grants: () => !signal.aborted && allowed() ? [grant] : [],
          observe: () => ({ scope, progress: head(origin), proposals: 0 }),
          verify: ({ report, before, after, signal: verificationSignal }) => !verificationSignal.aborted
            && report.profile === LESELANG_PROFILE && report.effects === calls && before.scope === scope
            && after.scope === scope && before.proposals === 0 && after.proposals === 0
            && canonicalJson(before.progress) === canonicalJson(head(origin)) && canonicalJson(after.progress) === canonicalJson(head(origin)) });
        if (!host || !['execute', 'verify', 'close'].every(key => typeof host[key] === 'function')) {
          try { if (typeof host?.close === 'function') host.close(); } catch { /* Reject an invalid trusted carrier. */ }
          throw leselangError('leselang_runtime_invalid', 'The trusted Leselang execution host is invalid.', 422);
        }
        owner.host = host; checkSignal(signal);
        const result = await host.execute(plan, signal); checkSignal(signal);
        if (await host.verify(result, plan, signal) !== true) throw leselangError('leselang_verification_failed', 'Leselang application verification failed.', 422);
        checkSignal(signal); await observed(signal);
        if (recovery) await observeRecovery(signal);
        if (importPlan) {
          await observeTransfer(signal, importPlan.transferRevision);
          // Reading an external file can take longer than the slot observation.
          // A competing save during that read invalidates the reported diff.
          await observed(signal);
        }
        assertRead(signal);
        return { status: 'verified', scope, progress: head(origin), report: JSON.parse(result), proposals: [] };
      } catch (error) {
        if (signal.aborted || disposed) throw cancelled();
        if (error?.errorCode?.startsWith('leselang_')) throw error;
        throw leselangError('leselang_execution_failed', 'Leselang progress observation did not complete and verify.', 422,
          { diagnostics: [callbackDiagnostic || diagnostic(error)] });
      } finally { close(owner); if (active === owner) active = null; }
    },
    dispose() { if (disposed) return; disposed = true; lifetime.abort(); active?.controller.abort(); close(active); },
  });
}

// Discovery never selects a slot or returns a review ID. The caller gets
// that handle only from an explicit project-build review, outside the VM.
export function createLeselangPreviewTransferService({ observePreviewTransfer, runtime, timeoutMs }) {
  return scopedReview({ observe: observePreviewTransfer, runtime, timeoutMs, capture: captureLeselangPreviewTransfer,
    registry: { scope: LESELANG_PREVIEW_TRANSFER_SCOPE, grant: LESELANG_PREVIEW_TRANSFER_GRANT, operations: LESELANG_PREVIEW_TRANSFER_OPERATIONS } });
}

export function createLeselangPreviewRecoveryService({ observePreviewRecovery, runtime, timeoutMs }) {
  return scopedReview({ observe: observePreviewRecovery, runtime, timeoutMs, capture: captureLeselangPreviewRecovery,
    registry: { scope: LESELANG_PREVIEW_RECOVERY_SCOPE, grant: LESELANG_PREVIEW_RECOVERY_GRANT, operations: LESELANG_PREVIEW_RECOVERY_OPERATIONS } });
}

function scopedReview({ observe, runtime, timeoutMs, capture, registry }) {
  if (observe !== undefined && typeof observe !== 'function') throw new TypeError('Invalid preview-review port.');
  const { scope } = registry;
  return Object.freeze({
    async catalog(raw, { signal }) {
      const data = captureLeselangRecord(raw, ['scope']);
      if (data.scope !== scope) throw leselangError('leselang_request_invalid', 'Invalid preview catalog.');
      if (signal.aborted) throw cancelled();
      const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
      if (signal.aborted) throw cancelled();
      const available = Boolean(observe && execution.available);
      const operations = structuredClone(registry.operations);
      return { supported: Boolean(observe), scope, available, runtime: execution, profile: LESELANG_PROFILE,
        protocolVersion: execution.protocolVersion ?? null, operations, canPropose: false,
        control: { schemaVersion: 1, coverage: 'incremental', scope, snapshot: 'reviewed-studio-slot',
          operations: operations.map(row => ({ name: row.name, effect: 'read', available,
            requires: row.name === LESELANG_PROGRESS_RECOVERY ? ['verified-interrupted-save']
              : row.name === LESELANG_PROGRESS_EXPORT ? ['reviewed-ready-slot'] : ['reviewed-slot', 'reviewed-file'] })),
          proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
          unmapped: ['player-values','file-selection','file-publication','progress-writes','progress-recovery-apply','runtime-continue'] } };
    },
    async run(raw, { signal }) {
      const { expectedReviewId, expectedEvidence, request } = capture(raw);
      if (signal.aborted) throw cancelled();
      if (!observe) throw unavailable();
      let ports;
      try { ports = expectedEvidence ? observe(expectedReviewId, expectedEvidence) : observe(expectedReviewId); }
      catch { throw changed(); }
      if (!ports || typeof ports.canReadProgress !== 'function') throw unavailable();
      const observer = createObserver({ queryProgressSnapshot: ports.queryProgressSnapshot,
        ...(scope === LESELANG_PREVIEW_RECOVERY_SCOPE ? { queryProgressRecovery: ports.queryProgressRecovery }
          : { queryProgressTransfer: ports.queryProgressTransfer, progressProfile: ports.progressProfile }),
        canReadProgress: ports.canReadProgress, runtime, timeoutMs }, registry);
      const release = () => observer.dispose();
      signal.addEventListener('abort', release, { once: true });
      try {
        if (signal.aborted) throw cancelled();
        const result = await observer.run(request, { signal });
        if (signal.aborted) throw cancelled();
        if (ports.canReadProgress() !== true) throw changed();
        return result;
      } finally {
        signal.removeEventListener('abort', release);
        release();
      }
    },
  });
}
