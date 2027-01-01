// Independent scalar scopes control saved World, discover actions, inspect film and menu drafts,
// or observe a host task or one durable progress slot.
// Proposals need a granted command scope. Only apply() writes.
import { randomUUID } from 'node:crypto';
import { isLeselangProgressScope, isLeselangPreviewTransfer, isLeselangPreviewRecovery } from '../../engine/leselang-progress-control.mjs';
import { createLeselangProgressService, createLeselangPreviewTransferService, createLeselangPreviewRecoveryService } from './leselang-progress-service.mjs';
import { isDeepStrictEqual } from 'node:util';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { createNodeLeselangRuntime, captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { inputActionResult, inputBindingResult } from '../../engine/input-action-review.mjs';
import { assemblyInputResult } from '../../engine/assembly-input-review.mjs';
import { validateInputMapCreationResult } from '../../engine/input-map-creation-review.mjs';
import { validateInputKeyResult } from '../../engine/input-map-review.mjs';
import { createLeselangWorldScopes } from './leselang-world-scopes.mjs';
import { LESELANG_PROFILE, LESELANG_LIMITS, LESELANG_READ_CAPABILITY,
  LESELANG_ACTION_SCOPE, LESELANG_INPUT_SCOPE, LESELANG_INPUT_CREATE_SCOPE, LESELANG_TASK_SCOPE, captureLeselangCatalog,
  LESELANG_PROPOSE_CAPABILITY, LESELANG_BEHAVIOR_PROPOSE_CAPABILITY, LESELANG_PHYSICS2D_PROPOSE_CAPABILITY,
  captureLeselangRun, captureLeselangApply, leselangError, leselangObject } from '../../engine/leselang-control.mjs';
import { createLeselangTaskService } from './leselang-task-service.mjs';
import { ASSISTANT_SCOPE } from '../../engine/leselang-assistant.mjs';
import { WORKLOAD_SCOPE } from '../../engine/leselang-workload-inspection.mjs';
import { createAssistantInspector, createWorkloadInspector } from './leselang-assistant.mjs';
import { isPropertyDraft } from '../../engine/leselang-property-draft.mjs';
import { createPropertyDraftInspector } from './leselang-property-draft.mjs';
import { readSelectedProperty, verifyPropertyPreview, matchesPropertyReceipt, propertyReadback } from '../../engine/world-property-review.mjs';
import { freeze, copy, checkSignal, cancelled, diagnostic } from './leselang-execution.mjs';

const conflict = () => leselangError('leselang_world_changed', 'Saved World changed; reload and run again.', 409);

export function createLeselangService({ queryWorld, executeWorldCommand, assemblyDocuments, assemblyReader = assemblyDocuments, publishInputAction, publishInputBinding,
  inspectInputMap, inspectInputMapCreation, filmEpisode, filmRenderStatus, inspectBehaviorCreation, inspectAnimationDirectory,
  inspectBehaviorReferences, inspectPhysics2DCreation, inspectAnimationCreation, canPropose = () => true, canReply = () => false, canFill = () => false, canBindInputs = () => false,
  canReadFilmRenderStatus = () => true, queryTaskOutput, canReadTasks = () => false, observePreviewTransfer, observePreviewRecovery, queryProgressSnapshot, queryProgressRecovery, progressProfile, queryProgressTransfer, canReadProgress = () => false,
  runtime = createNodeLeselangRuntime(), now = Date.now, timeoutMs = 15000 } = {}) {
  if ([queryWorld, executeWorldCommand, canPropose, canReply, canFill, canBindInputs, canReadTasks, canReadFilmRenderStatus, now].some(value => typeof value !== 'function')
    || !runtime || typeof runtime.describe !== 'function' || typeof runtime.createHost !== 'function') {
    throw new TypeError('Leselang requires trusted saved-World host ports.');
  }
  if (assemblyReader !== undefined && !['list', 'load'].every(key => typeof assemblyReader?.[key] === 'function')) {
    throw new TypeError('Save profile drafting requires a saved assembly reader.');
  }
  if (assemblyDocuments !== undefined && !['list', 'load', 'inspectInputs', 'save'].every(key => typeof assemblyDocuments?.[key] === 'function')) {
    throw new TypeError('Leselang assembly selection requires the complete assembly document service.');
  }
  if ([publishInputAction, publishInputBinding, inspectInputMap, inspectInputMapCreation, filmEpisode, filmRenderStatus, inspectBehaviorCreation, inspectAnimationDirectory, inspectBehaviorReferences, inspectPhysics2DCreation, inspectAnimationCreation, queryTaskOutput].some(value => value !== undefined && typeof value !== 'function')) {
    throw new TypeError('Leselang domain inspection ports must be trusted functions.');
  }
  const previewRecovery = createLeselangPreviewRecoveryService({ observePreviewRecovery, runtime, timeoutMs });
  const previewTransfer = createLeselangPreviewTransferService({ observePreviewTransfer, runtime, timeoutMs });
  const progress = createLeselangProgressService({ queryProgressSnapshot, queryProgressRecovery, progressProfile, queryProgressTransfer, canReadProgress, runtime, timeoutMs });
  const lifetime = new AbortController(), proposals = new Map();
  let active = null, disposed = false;
  const allowed = () => !disposed && canPropose() === true;
  const resolveScope = createLeselangWorldScopes({ allowed, queryWorld, assemblyReader, assemblyDocuments, inspectInputMap,
    inspectInputMapCreation, publishInputAction, publishInputBinding, inspectAnimationCreation, inspectAnimationDirectory,
    inspectBehaviorCreation, inspectBehaviorReferences, inspectPhysics2DCreation, filmEpisode, filmRenderStatus, canReadFilmRenderStatus });
  const assertOpen = () => { if (disposed) throw leselangError('leselang_closed', 'The Leselang host is closed.', 409); };
  const closeHost = owner => { const host = owner?.host; if (host) { owner.host = null; host.close(); } };
  const prune = () => { const timestamp = now(); for (const [id, entry] of proposals) if (entry.expiresAt <= timestamp) proposals.delete(id); };
  async function snapshot(scope) {
    let result;
    try { result = await queryWorld({ command: 'world.inspect' }); }
    catch (error) {
      // The same read fence protects discovery, VM admission and final verification.
      if (scope === LESELANG_ACTION_SCOPE && error?.errorCode === 'world_read_conflict') throw conflict();
      throw error;
    }
    if (!result || typeof result.worldId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(result.revision)
      || !Array.isArray(result.objects)) throw leselangError('leselang_world_unavailable', 'Saved World is unavailable.', 422);
    return freeze(copy(result));
  }
  const sameWorld = (view, id, revision) => { if (view.worldId !== id || view.revision !== revision) throw conflict(); };
  const publicProposal = entry => {
    const { command, preview, id, expiresAt } = entry;
    if (entry.inputLayoutReview) return { id, expiresAt, ...copy(entry.inputLayoutReview) };
    if (entry.assemblyReview) return { id, expiresAt, ...copy(entry.assemblyReview) };
    if (entry.inputCreation) return { id, expiresAt, command: command.command, objectId: command.objectId,
      documentType: command.documentType, sourcePath: command.sourcePath, content: command.content,
      baseRevision: command.baseRevision, changes: copy(preview.changes), inputCreation: copy(entry.inputCreation) };
    if (['behavior.create', 'physics2d.create', 'animation.create'].includes(command.command)) return { id, expiresAt, command: command.command,
      objectId: command.objectId, sceneObjectId: command.sceneObjectId, documentType: command.documentType,
      sourcePath: command.sourcePath, content: command.content, baseRevision: command.baseRevision,
      sceneObjectRevision: command.sceneObjectRevision, sceneSourceRevision: command.sceneSourceRevision, changes: copy(preview.changes) };
    return { id, expiresAt, command: 'property.set', objectId: command.objectId,
      ...(entry.inputBinding ? { inputBinding: copy(entry.inputBinding) } : {}),
      propertyPath: command.propertyPath, sourcePath: preview.change.sourcePath, label: preview.change.label,
      beforeValue: preview.change.beforeValue, afterValue: preview.change.afterValue,
      baseRevision: command.baseRevision, objectRevision: command.objectRevision, sourceRevision: command.sourceRevision };
  };
  function proposalEntry(raw) {
    const { proposalId } = captureLeselangApply(raw);
    assertOpen(); const entry = proposals.get(proposalId);
    if (!entry) throw leselangError('leselang_proposal_missing', 'This proposal is unavailable or already consumed.', 404);
    if (entry.expiresAt <= now()) { proposals.delete(proposalId); throw leselangError('leselang_proposal_expired', 'This proposal expired; run again.', 409); }
    return entry;
  }
  const workloadDraft = createWorkloadInspector({ runtime, timeoutMs, canBindInputs, allowed: () => !disposed && canFill() === true });
  const assistantReply = createAssistantInspector({ runtime, timeoutMs, allowed: () => !disposed && canReply() === true });
  const propertyDraft = createPropertyDraftInspector({ runtime, timeoutMs, allowed, snapshot,
    preview: input => executeWorldCommand({ ...input, command: 'property.set', mode: 'preview' }) });
  const tasks = createLeselangTaskService({ queryTaskOutput, canReadTasks, runtime, timeoutMs });
  // All read scopes share the single dispatch slot. Disposing the editor
  // closes the VM even when its pending operation has not settled.
  async function runInspection(externalSignal, inspect) {
    assertOpen();
    if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
    const controller = new AbortController(), owner = { controller, host: null };
    active = owner;
    const signal = AbortSignal.any([controller.signal, lifetime.signal, ...(externalSignal ? [externalSignal] : [])]);
    try { return await inspect({ signal, adopt: host => { owner.host = host; } }); }
    finally { closeHost(owner); if (active === owner) active = null; }
  }
  return Object.freeze({
    // Local CLI port only. The HTTP adapter exposes catalog/run/apply, and this
    // exports the exact verified command rather than rebuilding it from a view.
    proposalApplyRequest(raw) {
      const entry = proposalEntry(raw);
      return entry.assemblyReview || entry.inputLayoutReview ? copy(entry.command) : { ...copy(entry.command), mode: 'apply' };
    },
    async catalog(options, { signal } = {}) {
      if (isLeselangPreviewRecovery(options) || isLeselangPreviewTransfer(options)) {
        assertOpen();
        const selected = isLeselangPreviewRecovery(options) ? previewRecovery : previewTransfer;
        return selected.catalog(options, { signal: AbortSignal.any([lifetime.signal, ...(signal ? [signal] : [])]) });
      }
      if (isLeselangProgressScope(options)) { assertOpen(); return progress.catalog(options, { signal }); }
      const request = captureLeselangCatalog(options);
      if (request.scope === LESELANG_TASK_SCOPE) return tasks.catalog(signal
        ? AbortSignal.any([lifetime.signal, signal]) : lifetime.signal);
      assertOpen(); prune();
      if (signal) checkSignal(signal);
      const [description, view] = await Promise.all([runtime.describe({ signal }), snapshot(request.scope)]);
      if (signal) checkSignal(signal);
      assertOpen();
      const execution = captureLeselangRuntimeDescription(description);
      // Other trusted hosts can serve the same queries without a local core.
      // Probe only when this host advertises the optional readiness check.
      const support = {};
      if (execution.available && request.scope === LESELANG_ACTION_SCOPE) {
        for (const key of ['sceneFieldsAvailable', 'sceneFieldEditAvailable']) {
          if (!Object.hasOwn(queryWorld, key)) continue;
          try { support[key] = await queryWorld[key]() === true; }
          catch { support[key] = false; }
          if (signal) checkSignal(signal);
          assertOpen();
        }
      }
      return resolveScope(request.scope, view).catalog(execution, support);
    },
    async run(raw, { signal: externalSignal } = {}) {
      if (raw != null && Object.getOwnPropertyDescriptor(raw, 'scope')?.value === ASSISTANT_SCOPE) {
        return runInspection(externalSignal, session => assistantReply(raw, session));
      }
      if (raw != null && Object.getOwnPropertyDescriptor(raw, 'scope')?.value === WORKLOAD_SCOPE) {
        return runInspection(externalSignal, session => workloadDraft(raw, session));
      }
      if (isPropertyDraft(raw)) return runInspection(externalSignal, session => propertyDraft(raw, session));
      if (isLeselangPreviewRecovery(raw)) return runInspection(externalSignal, ({ signal }) => previewRecovery.run(raw, { signal }));
      if (isLeselangPreviewTransfer(raw)) return runInspection(externalSignal, ({ signal }) => previewTransfer.run(raw, { signal }));
      if (isLeselangProgressScope(raw)) return runInspection(externalSignal, ({ signal }) => progress.run(raw, { signal }));
      const request = captureLeselangRun(raw);
      if (request.scope === LESELANG_TASK_SCOPE) return runInspection(externalSignal, session => tasks.run(request, session));
      assertOpen(); prune();
      if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
      const controller = new AbortController(), signal = AbortSignal.any([controller.signal, lifetime.signal,
        ...(externalSignal ? [externalSignal] : [])]);
      const owner = { controller, host: null }; active = owner;
      let staged = null, calls = 0, callbackDiagnostic = null;
      try {
        checkSignal(signal);
        const view = await snapshot(request.scope);
        checkSignal(signal); sameWorld(view, request.expectedWorldId, request.expectedRevision);
        const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
        checkSignal(signal);
        if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The trusted Leselang execution runtime is unavailable.', 422);
        const binding = resolveScope(request.scope, view);
        const { operations, proposal } = binding.profile;
        const inputScope = request.scope === LESELANG_INPUT_SCOPE;
        const inputCreateScope = request.scope === LESELANG_INPUT_CREATE_SCOPE;
        const grantProposal = () => request.allowProposals === true && binding.canPropose();
        const domainScene = (raw, sceneId, revisionKey) => {
          sameWorld({ worldId: raw?.worldId, revision: raw?.[revisionKey] }, view.worldId, view.revision);
          const object = leselangObject(view, sceneId), ref = object.documentRefs[0];
          if (raw?.scene?.objectId !== sceneId || raw.scene.sourcePath !== ref?.sourcePath
            || raw.scene.sourceRevision !== ref?.sourceRevision
            || revisionKey === 'baseRevision' && raw.scene.objectRevision !== object.revision) throw conflict();
        };
        const assertProposal = () => {
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
          if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
        };
        const stage = (entry, context) => context.commit(() => {
          checkSignal(signal); checkSignal(context.signal); assertProposal();
          const id = randomUUID(); staged = freeze({ id, ...entry }); return id;
        });
        const prepareProposal = async (command, context, validatePreview, validateApplied) => {
          assertProposal();
          checkSignal(context.signal);
          const preview = await executeWorldCommand(copy(command)); checkSignal(context.signal);
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are no longer granted.', 403);
          const { mode, ...input } = command;
          if (preview?.status !== 'preview' || preview.baseRevision !== view.revision
            || preview.worldId !== view.worldId
            || command.command === 'property.set' && !preview.change
            || ['behavior.create', 'physics2d.create', 'animation.create'].includes(command.command) && (!Array.isArray(preview.changes) || preview.changes.length !== 2
              || preview.changes[0].kind !== command.command || preview.changes[0].objectId !== command.objectId
              || preview.changes[0].afterText !== command.content || preview.changes[0].sourcePath !== command.sourcePath
              || preview.changes[1].kind !== 'relation.add' || preview.changes[1].objectId !== command.sceneObjectId
              || preview.changes[1].targetObjectId !== command.objectId
              || command.command === 'physics2d.create' && (preview.changes[1].relation?.kind !== 'references' || preview.changes[1].relation.slot !== 'physics2d'
                || preview.changes[1].relation.targetId !== command.objectId)
              || !isDeepStrictEqual(preview.proposal?.commands, [{ id: command.command, input }]))) {
            throw leselangError('leselang_preview_invalid', 'The World command preview was not accepted.', 422);
          }
          if (command.command === 'property.set') {
            try { verifyPropertyPreview(readSelectedProperty(view, command), command, preview); }
            catch { throw leselangError('leselang_preview_invalid', 'The selected saved field did not match the preview.', 422); }
          }
          let inputBinding, inputCreation;
          if (validatePreview) {
            try {
              const validated = validatePreview(preview);
              if (inputScope) inputBinding = validated;
              if (inputCreateScope) inputCreation = validated;
            }
            catch { throw leselangError('leselang_preview_invalid', 'The complete World command preview was not accepted.', 422); }
          }
          if (inputScope && !inputBinding) throw leselangError('leselang_preview_invalid', 'A checked key replacement is required.', 422);
          if (inputCreateScope && !inputCreation) throw leselangError('leselang_preview_invalid', 'A checked input map is required.', 422);
          return stage({ command, preview: copy(preview), validateApplied, inputBinding, inputCreation }, context);
        };
        const handlers = binding.handlers({ signal, conflict, sameWorld, assertProposal, stage, prepareProposal, domainScene });
        const registry = createOperationRegistry(operations.map(schema => ({ ...schema,
          async handle(args, context) {
            try { checkSignal(context.signal); const value = await handlers[schema.name](args, context); calls++; return value; }
            catch (error) { callbackDiagnostic = diagnostic(error); throw error; }
          } })));
        const plan = freeze({ summary: 'Run Studio saved-World control program', source: request.source,
          arguments: request.arguments, inputMode: 'named_strings' });
        const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, timeoutMs, signal,
          grants: () => signal.aborted || disposed ? [] : [LESELANG_READ_CAPABILITY,
            ...(grantProposal() ? proposal ? [proposal.capability] : [LESELANG_PROPOSE_CAPABILITY,
              ...(inspectBehaviorCreation ? [LESELANG_BEHAVIOR_PROPOSE_CAPABILITY] : []),
              ...(inspectPhysics2DCreation ? [LESELANG_PHYSICS2D_PROPOSE_CAPABILITY] : [])] : [])],
          observe: () => ({ worldId: view.worldId, revision: view.revision, proposals: staged ? 1 : 0 }),
          verify: ({ report, before, after, signal: verificationSignal }) => !verificationSignal.aborted
            && report.profile === LESELANG_PROFILE && report.effects === calls
            && before.worldId === after.worldId && before.revision === after.revision
            && before.proposals === 0 && after.proposals === (staged ? 1 : 0) });
        if (!host || !['execute', 'verify', 'close'].every(key => typeof host[key] === 'function')) {
          try { if (typeof host?.close === 'function') host.close(); } catch { /* Reject the malformed trusted adapter. */ }
          throw leselangError('leselang_runtime_invalid', 'The trusted Leselang execution host is invalid.', 422);
        }
        owner.host = host;
        checkSignal(signal);
        const result = await host.execute(plan, signal);
        checkSignal(signal);
        if (await host.verify(result, plan, signal) !== true) {
          throw leselangError('leselang_verification_failed', 'Leselang application verification failed.', 422);
        }
        checkSignal(signal);
        const latest = await snapshot(request.scope);
        checkSignal(signal); sameWorld(latest, view.worldId, view.revision);
        if (staged && !grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are no longer granted.', 403);
        const report = JSON.parse(result);
        let published = [];
        if (staged) {
          prune();
          if (proposals.size >= LESELANG_LIMITS.proposals) throw leselangError('leselang_proposal_capacity', 'Earlier proposals remain valid; apply one or wait for expiry.', 409);
          const entry = freeze({ ...staged, expiresAt: now() + LESELANG_LIMITS.proposalTtlMs });
          proposals.set(entry.id, entry); published = [publicProposal(entry)];
        }
        return { status: 'verified', ...(request.scope ? { scope: request.scope } : {}),
          world: { id: view.worldId, revision: view.revision }, report, proposals: published };
      } catch (error) {
        if (signal.aborted || disposed) throw cancelled();
        if (error?.errorCode?.startsWith('leselang_')) throw error;
        const details = callbackDiagnostic || diagnostic(error);
        throw leselangError('leselang_execution_failed', 'Leselang did not complete and verify; no proposal was published.', 422, { diagnostics: [details] });
      } finally {
        closeHost(owner);
        if (active === owner) active = null;
      }
    },
    async apply(raw, { signal: externalSignal } = {}) {
      const { proposalId } = captureLeselangApply(raw);
      assertOpen();
      if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
      const entry = proposals.get(proposalId);
      if (!entry) throw leselangError('leselang_proposal_missing', 'This proposal is unavailable or already consumed.', 404);
      if (entry.expiresAt <= now()) { proposals.delete(proposalId); throw leselangError('leselang_proposal_expired', 'This proposal expired; run again.', 409); }
      if (!allowed()) throw leselangError('leselang_proposal_forbidden', 'World application is unavailable in the current editor state.', 403);
      const controller = new AbortController(), signal = AbortSignal.any([controller.signal, lifetime.signal,
        ...(externalSignal ? [externalSignal] : [])]);
      const owner = { controller, host: null }; active = owner;
      let dispatched = false;
      try {
        checkSignal(signal);
        const latest = await snapshot(); checkSignal(signal);
        sameWorld(latest, entry.command.worldId, entry.command.baseRevision);
        if (entry.expiresAt <= now()) { proposals.delete(proposalId); throw leselangError('leselang_proposal_expired', 'This proposal expired; run again.', 409); }
        if (!allowed()) throw leselangError('leselang_proposal_forbidden', 'World application is no longer available.', 403);
        // Consume before entering the ordinary document or World publisher. A lost reply or
        // later exception cannot safely authorize another dispatch of this ID.
        proposals.delete(proposalId); dispatched = true;
        if (entry.inputLayoutReview) {
          const keys = Boolean(entry.inputLayoutReview.inputKeyChange);
          const publish = keys ? publishInputBinding : publishInputAction;
          const saved = await publish(copy(entry.command), { signal,
            allowed: () => !disposed && allowed() && entry.expiresAt > now() });
          checkSignal(signal);
          const result = (keys ? inputBindingResult : inputActionResult)(entry.inputLayoutReview, saved);
          return { status: result.status, proposalId, result };
        }
        if (entry.assemblyReview) {
          const saved = await assemblyDocuments.save(copy(entry.command));
          checkSignal(signal);
          const result = assemblyInputResult(entry.assemblyReview, saved);
          return { status: result.status, proposalId, result };
        }
        const applying = { ...entry.command, mode: 'apply' };
        const result = await executeWorldCommand(copy(applying));
        if (signal.aborted || !['applied', 'unchanged'].includes(result?.status)) throw new Error('The application result is not confirmed.');
        if (entry.command.command === 'property.set') {
          if (!matchesPropertyReceipt(entry.preview, result) || propertyReadback(entry.preview, await snapshot()) !== 'confirmed') {
            throw Error('The saved field could not be confirmed at the reviewed revision.');
          }
          checkSignal(signal);
        }
        if (entry.inputCreation) validateInputMapCreationResult(publicProposal(entry), result, 'applied');
        if (entry.inputBinding) validateInputKeyResult(publicProposal(entry), result, 'applied');
        if (entry.validateApplied) {
          entry.validateApplied(result, applying);
          if (result.proposal.id !== entry.preview.proposal.id || result.revision !== entry.preview.revision
            || !isDeepStrictEqual(result.changes, entry.preview.changes)) throw Error('The receipt differs from the reviewed proposal.');
        }
        return { status: result.status, proposalId, result };
      } catch (error) {
        if (dispatched) throw leselangError('leselang_apply_unknown', 'Application may have completed; refresh the saved World before taking another action.', 409,
          { proposalId, outcome: 'unknown', diagnostics: [diagnostic(error)] });
        if (error?.errorCode === 'leselang_world_changed') proposals.delete(proposalId);
        if (signal.aborted || disposed) throw cancelled();
        throw error;
      } finally { if (active === owner) active = null; }
    },
    dispose() { if (disposed) return; disposed = true; lifetime.abort(); active?.controller.abort(); closeHost(active); progress.dispose(); proposals.clear(); },
  });
}
