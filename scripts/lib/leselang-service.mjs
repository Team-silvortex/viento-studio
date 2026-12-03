// Leselang controls a frozen saved World through declared scalar operations.
// VM callbacks may prepare one ordinary World proposal; only apply() writes.
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { captureSceneAnimationClipDirectory, captureSceneBehaviorCreateAnimation, proposeSceneBehaviorCreateAnimation } from '../../engine/scene-behavior-create-animation.mjs';
import { inspectSceneBehaviors } from '../../engine/scene-behaviors.mjs';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { createNodeLeselangRuntime, captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { describeLeselangControl } from '../../engine/leselang-control-manifest.mjs';
import { LESELANG_PROFILE, LESELANG_LIMITS, LESELANG_OPERATIONS, LESELANG_READ_CAPABILITY,
  LESELANG_PROPOSE_CAPABILITY, LESELANG_BEHAVIOR_PROPOSE_CAPABILITY, captureLeselangRun, captureLeselangApply, leselangError,
  leselangText, leselangObject, leselangPage, leselangWorldSummary, leselangObjectSummary, leselangJson, leselangCreationSummary } from '../../engine/leselang-control.mjs';

const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) {
  Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const copy = value => structuredClone(value);
const cancelled = () => leselangError('leselang_cancelled', 'Leselang execution was cancelled.', 409);
const conflict = () => leselangError('leselang_world_changed', 'Saved World changed; reload and run again.', 409);
const checkSignal = signal => { if (signal.aborted) throw cancelled(); };
const diagnostic = error => ({ code: typeof error?.errorCode === 'string' && error.errorCode ? error.errorCode : 'leselang_worker_failed',
  message: String(error?.message || 'The Leselang worker failed.').slice(0, 1024) });

export function createLeselangService({ queryWorld, executeWorldCommand, inspectBehaviorCreation, inspectAnimationDirectory, canPropose = () => true,
  runtime = createNodeLeselangRuntime(), now = Date.now, timeoutMs = 15000 } = {}) {
  if ([queryWorld, executeWorldCommand, canPropose, now].some(value => typeof value !== 'function')
    || !runtime || typeof runtime.describe !== 'function' || typeof runtime.createHost !== 'function') {
    throw new TypeError('Leselang requires trusted saved-World host ports.');
  }
  if ([inspectBehaviorCreation, inspectAnimationDirectory].some(value => value !== undefined && typeof value !== 'function')) {
    throw new TypeError('Leselang domain inspection ports must be trusted functions.');
  }
  const lifetime = new AbortController(), proposals = new Map();
  let active = null, disposed = false;
  const allowed = () => !disposed && canPropose() === true;
  const assertOpen = () => { if (disposed) throw leselangError('leselang_closed', 'The Leselang host is closed.', 409); };
  const closeHost = owner => { const host = owner?.host; if (host) { owner.host = null; host.close(); } };
  const prune = () => { const timestamp = now(); for (const [id, entry] of proposals) if (entry.expiresAt <= timestamp) proposals.delete(id); };
  async function snapshot() {
    const result = await queryWorld({ command: 'world.inspect' });
    if (!result || typeof result.worldId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(result.revision)
      || !Array.isArray(result.objects)) throw leselangError('leselang_world_unavailable', 'Saved World is unavailable.', 422);
    return freeze(copy(result));
  }
  const sameWorld = (view, id, revision) => { if (view.worldId !== id || view.revision !== revision) throw conflict(); };
  const publicProposal = entry => {
    const { command, preview, id, expiresAt } = entry;
    if (command.command === 'behavior.create') return { id, expiresAt, command: 'behavior.create',
      objectId: command.objectId, sceneObjectId: command.sceneObjectId, documentType: command.documentType,
      sourcePath: command.sourcePath, content: command.content, baseRevision: command.baseRevision,
      sceneObjectRevision: command.sceneObjectRevision, sceneSourceRevision: command.sceneSourceRevision, changes: copy(preview.changes) };
    return { id, expiresAt, command: 'property.set', objectId: command.objectId,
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
  return Object.freeze({
    // Local CLI port only. The HTTP adapter exposes catalog/run/apply, and this
    // exports the exact verified command rather than rebuilding it from a view.
    proposalApplyRequest(raw) { return { ...copy(proposalEntry(raw).command), mode: 'apply' }; },
    async catalog() {
      assertOpen(); prune();
      const [description, view] = await Promise.all([runtime.describe(), snapshot()]);
      assertOpen();
      const execution = captureLeselangRuntimeDescription(description), canPropose = allowed();
      return { supported: true, available: execution.available, runtime: execution,
        profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null, operations: copy(LESELANG_OPERATIONS),
        control: describeLeselangControl({ runtimeAvailable: execution.available, canPropose,
          behaviorCreationAvailable: typeof inspectBehaviorCreation === 'function',
          animationDirectoryAvailable: typeof inspectAnimationDirectory === 'function' }),
        world: { id: view.worldId, revision: view.revision }, canPropose, limits: { ...LESELANG_LIMITS } };
    },
    async run(raw, { signal: externalSignal } = {}) {
      const request = captureLeselangRun(raw);
      assertOpen(); prune();
      if (active) throw leselangError('leselang_busy', 'Another Leselang request is active.', 409);
      const controller = new AbortController(), signal = AbortSignal.any([controller.signal, lifetime.signal,
        ...(externalSignal ? [externalSignal] : [])]);
      const owner = { controller, host: null }; active = owner;
      let staged = null, calls = 0, callbackDiagnostic = null;
      try {
        checkSignal(signal);
        const view = await snapshot();
        checkSignal(signal); sameWorld(view, request.expectedWorldId, request.expectedRevision);
        const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
        checkSignal(signal);
        if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The trusted Leselang execution runtime is unavailable.', 422);
        const grantProposal = () => request.allowProposals && allowed();
        const creationReads = new Map(), animationReads = new Map();
        const domainScene = (raw, sceneId, revisionKey) => {
          sameWorld({ worldId: raw?.worldId, revision: raw?.[revisionKey] }, view.worldId, view.revision);
          const object = leselangObject(view, sceneId), ref = object.documentRefs[0];
          if (raw?.scene?.objectId !== sceneId || raw.scene.sourcePath !== ref?.sourcePath
            || raw.scene.sourceRevision !== ref?.sourceRevision
            || revisionKey === 'baseRevision' && raw.scene.objectRevision !== object.revision) throw conflict();
        };
        async function creation(sceneId) {
          leselangText(sceneId);
          if (typeof inspectBehaviorCreation !== 'function') throw leselangError('leselang_domain_unavailable', 'Behavior creation inspection is unavailable.', 422);
          if (!creationReads.has(sceneId)) creationReads.set(sceneId, (async () => {
            const raw = await inspectBehaviorCreation({ sceneObjectId: sceneId }); checkSignal(signal);
            domainScene(raw, sceneId, 'baseRevision');
            if (raw?.format !== 'viento-behavior-creation-context' || raw.schemaVersion !== 1
              || !Array.isArray(raw.scene.instances) || !Array.isArray(raw.sources) || !Array.isArray(raw.documentTypes)) {
              throw leselangError('leselang_domain_invalid', 'The behavior creation directory is invalid.', 422);
            }
            for (const source of raw.sources) {
              const object = leselangObject(view, source.objectId), ref = object.documentRefs[0];
              if (source.sourcePath !== ref?.sourcePath || source.sourceRevision !== ref?.sourceRevision) throw conflict();
            }
            return freeze(copy(raw));
          })());
          return creationReads.get(sceneId);
        }
        async function animation(sceneId) {
          leselangText(sceneId);
          if (typeof inspectAnimationDirectory !== 'function') throw leselangError('leselang_domain_unavailable', 'Animation directory inspection is unavailable.', 422);
          if (!animationReads.has(sceneId)) animationReads.set(sceneId, (async () => {
            const raw = await inspectAnimationDirectory({ sceneObjectId: sceneId }); checkSignal(signal);
            domainScene(raw, sceneId, 'revision');
            return { raw: freeze(copy(raw)), directory: captureSceneAnimationClipDirectory(raw, sceneId) };
          })());
          return (await animationReads.get(sceneId)).directory;
        }
        const selected = (rows, key, id) => {
          const value = rows.find(item => item[key] === id);
          if (!value) throw leselangError('leselang_directory_entry_missing', 'The saved directory entry is unavailable.', 404);
          return value;
        };
        const prepareProposal = async (command, context) => {
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
          if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
          const preview = await executeWorldCommand(copy(command)); checkSignal(context.signal);
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are no longer granted.', 403);
          const { mode, ...input } = command;
          if (preview?.status !== 'preview' || preview.baseRevision !== view.revision
            || preview.worldId !== view.worldId
            || command.command === 'property.set' && !preview.change
            || command.command === 'behavior.create' && (!Array.isArray(preview.changes) || preview.changes.length !== 2
              || preview.changes[0].kind !== 'behavior.create' || preview.changes[0].objectId !== command.objectId
              || preview.changes[0].afterText !== command.content || preview.changes[0].sourcePath !== command.sourcePath
              || preview.changes[1].kind !== 'relation.add' || preview.changes[1].objectId !== command.sceneObjectId
              || preview.changes[1].targetObjectId !== command.objectId
              || !isDeepStrictEqual(preview.proposal?.commands, [{ id: command.command, input }]))) {
            throw leselangError('leselang_preview_invalid', 'The World command preview was not accepted.', 422);
          }
          return context.commit(() => {
            if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
            const id = randomUUID(); staged = freeze({ id, command, preview: copy(preview) }); return id;
          });
        };
        const handlers = {
          'studio.world.summary': () => leselangWorldSummary(view),
          'studio.world.valid': () => !(view.diagnostics || []).some(item => item.severity === 'error'),
          'studio.objects.page': ({ search, type_ref, offset }) => {
            const needle = search.toLowerCase();
            return leselangPage(view.objects.filter(object => (!type_ref || object.typeRef === type_ref)
              && (!needle || [object.id, object.name, object.documentRefs[0]?.sourcePath || '']
                .some(value => value.toLowerCase().includes(needle)))).map(object => object.id), offset);
          },
          'studio.object.summary': ({ object_id }) => leselangObjectSummary(view, object_id),
          'studio.properties.page': ({ object_id, offset }) =>
            leselangPage(Object.keys(leselangObject(view, object_id).properties).map(key => `/properties/${key}`), offset),
          'studio.property.read': ({ object_id, property_path }) => {
            const object = leselangObject(view, object_id);
            if (!/^\/properties\/field-[0-9]{1,4}$/.test(property_path)) return null;
            const field = object.properties[property_path.slice('/properties/'.length)];
            return field ? leselangText(field.value) : null;
          },
          'studio.property.propose_set': async ({ object_id, property_path, value }, context) => {
            const object = leselangObject(view, object_id);
            return prepareProposal(freeze({ command: 'property.set', mode: 'preview', worldId: view.worldId, baseRevision: view.revision,
              objectId: object.id, objectRevision: object.revision, sourceRevision: object.documentRefs[0].sourceRevision,
              propertyPath: property_path, value, actorRef: { kind: 'tool', id: 'viento-leselang' } }), context);
          },
          'studio.animation.clips.page': async ({ scene_object_id, offset }) =>
            leselangPage((await animation(scene_object_id)).clips.map(item => item.clipId), offset),
          'studio.animation.clip.summary': async ({ scene_object_id, clip_id }) => {
            const directory = await animation(scene_object_id);
            return leselangJson({ ...selected(directory.clips, 'clipId', clip_id), scene: directory.scene, manifest: directory.manifest });
          },
          'studio.behavior.creation.summary': async ({ scene_object_id }) => leselangCreationSummary(await creation(scene_object_id)),
          'studio.behavior.creation.instances.page': async ({ scene_object_id, offset }) =>
            leselangPage((await creation(scene_object_id)).scene.instances.map(item => item.instanceId), offset),
          'studio.behavior.creation.instance.summary': async ({ scene_object_id, instance_id }) =>
            leselangJson(selected((await creation(scene_object_id)).scene.instances, 'instanceId', instance_id)),
          'studio.behavior.creation.sources.page': async ({ scene_object_id, offset }) =>
            leselangPage((await creation(scene_object_id)).sources.map(item => item.objectId), offset),
          'studio.behavior.creation.source.summary': async ({ scene_object_id, source_object_id }) =>
            leselangJson(selected((await creation(scene_object_id)).sources, 'objectId', source_object_id)),
          'studio.behavior.creation.animation.fill': async ({ scene_object_id, parameters, parameter, clip_id }) => {
            const context = await creation(scene_object_id); await animation(scene_object_id);
            const origin = { worldId: context.worldId, baseRevision: context.baseRevision,
              scene: Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].map(key => [key, context.scene[key]])) };
            const raw = (await animationReads.get(scene_object_id)).raw;
            const catalog = captureSceneBehaviorCreateAnimation(origin, raw);
            const result = proposeSceneBehaviorCreateAnimation({ content: parameters, catalog, origin, parameter, clipId: clip_id });
            try { return leselangText(result.content, LESELANG_LIMITS.scalarBytes); }
            catch { throw leselangError('leselang_scalar_limit', 'The complete parameter fragment exceeds the 4096-byte operation budget.', 413); }
          },
          'studio.behavior.propose_create': async ({ scene_object_id, document_type, source_path, content }, context) => {
            if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
            if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
            leselangText(content, LESELANG_LIMITS.scalarBytes, { nonempty: true });
            const catalog = await creation(scene_object_id), checked = inspectSceneBehaviors(content);
            if (!catalog.documentTypes.some(item => item.id === document_type) || !checked.ok || !checked.value
              || checked.value.sceneObjectId !== scene_object_id
              || checked.value.bindings.some(binding => !catalog.scene.instances.some(item => item.instanceId === binding.instanceId)
                || !catalog.sources.some(item => item.objectId === binding.implementation.sourceObjectId))) {
              throw leselangError('leselang_behavior_create_invalid', 'Behavior content must use this saved creation directory and explicit binding IDs.', 422);
            }
            return prepareProposal(freeze({ command: 'behavior.create', mode: 'preview', worldId: view.worldId, baseRevision: view.revision,
              actorRef: { kind: 'tool', id: 'viento-leselang' }, objectId: randomUUID(), documentType: document_type,
              sourcePath: source_path, content, sceneObjectId: scene_object_id,
              sceneObjectRevision: catalog.scene.objectRevision, sceneSourceRevision: catalog.scene.sourceRevision }), context);
          },
        };
        const registry = createOperationRegistry(LESELANG_OPERATIONS.map(schema => ({ ...schema,
          async handle(args, context) {
            try { checkSignal(context.signal); const value = await handlers[schema.name](args, context); calls++; return value; }
            catch (error) { callbackDiagnostic = diagnostic(error); throw error; }
          } })));
        const plan = freeze({ summary: 'Run Studio saved-World control program', source: request.source,
          arguments: request.arguments, inputMode: 'named_strings' });
        const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, timeoutMs, signal,
          grants: () => signal.aborted || disposed ? [] : [LESELANG_READ_CAPABILITY,
            ...(grantProposal() ? [LESELANG_PROPOSE_CAPABILITY,
              ...(inspectBehaviorCreation ? [LESELANG_BEHAVIOR_PROPOSE_CAPABILITY] : [])] : [])],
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
        const latest = await snapshot();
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
        return { status: 'verified', world: { id: view.worldId, revision: view.revision }, report, proposals: published };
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
        // Consume before entering the ordinary World publisher. A lost reply or
        // later exception cannot safely authorize another dispatch of this ID.
        proposals.delete(proposalId); dispatched = true;
        const result = await executeWorldCommand({ ...copy(entry.command), mode: 'apply' });
        if (signal.aborted || !['applied', 'unchanged'].includes(result?.status)) throw new Error('The application result is not confirmed.');
        return { status: result.status, proposalId, result };
      } catch (error) {
        if (dispatched) throw leselangError('leselang_apply_unknown', 'Application may have completed; refresh the saved World before taking another action.', 409,
          { proposalId, outcome: 'unknown', diagnostics: [diagnostic(error)] });
        if (error?.errorCode === 'leselang_world_changed') proposals.delete(proposalId);
        if (signal.aborted || disposed) throw cancelled();
        throw error;
      } finally { if (active === owner) active = null; }
    },
    dispose() { if (disposed) return; disposed = true; lifetime.abort(); active?.controller.abort(); closeHost(active); proposals.clear(); },
  });
}
