// Independent scalar scopes control saved World, discover actions, inspect film and menu drafts,
// or observe a host task or one durable progress slot.
// Only the default World scope can prepare proposals; only apply() writes.
import { randomUUID, createHash } from 'node:crypto';
import { isLeselangProgressScope } from '../../engine/leselang-progress-control.mjs';
import { createLeselangFilmHandlers } from './leselang-film-service.mjs';
import { createLeselangProgressService } from './leselang-progress-service.mjs';
import { captureScenePhysics2DCreationContext, createScenePhysics2DCreationRequest, validateScenePhysics2DCreationResult } from '../../engine/scene-physics2d-creation-contract.mjs';
import { SCENE_PHYSICS2D_FEATURE_VERSIONS } from '../../engine/scene-physics2d-authoring.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { isDeepStrictEqual } from 'node:util';
import { captureSceneAnimationClipDirectory, captureSceneBehaviorCreateAnimation, proposeSceneBehaviorCreateAnimation } from '../../engine/scene-behavior-create-animation.mjs';
import { captureSceneBehaviorCreateReferences } from '../../engine/scene-behavior-create-references.mjs';
import { proposeSceneBehaviorCreateMenuTarget, proposeSceneBehaviorCreateMenuAppend,
  proposeSceneBehaviorCreateMenuValues, proposeSceneBehaviorCreateMenuMove } from '../../engine/scene-behavior-create-menu.mjs';
import { proposeSceneBehaviorCreateMenuRecovery } from '../../engine/project-menu-recovery.mjs';
import { inspectSceneBehaviors } from '../../engine/scene-behaviors.mjs';
import { proposeSceneBehaviorCreateScalarSet, proposeSceneBehaviorCreateScalarRemove } from '../../engine/scene-behavior-create-scalar-parameters.mjs';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { createNodeLeselangRuntime, captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { captureProjectCapabilities } from '../../engine/project-capabilities.mjs';
import { captureObjectActions, createBuildReviewRequest } from '../../engine/object-actions.mjs';
import { describeLeselangControl, describeLeselangActionControl, describeLeselangMenuControl, describeLeselangFilmControl } from '../../engine/leselang-control-manifest.mjs';
import { LESELANG_PROFILE, LESELANG_LIMITS, LESELANG_OPERATIONS, LESELANG_READ_CAPABILITY,
  leselangWorldReadOperations, LESELANG_MENU_SCOPE, LESELANG_FILM_MOTION_SCOPE, isLeselangFilmScope,
  LESELANG_TASK_SCOPE, captureLeselangCatalog, captureLeselangRecord,
  LESELANG_PROPOSE_CAPABILITY, LESELANG_BEHAVIOR_PROPOSE_CAPABILITY, LESELANG_PHYSICS2D_PROPOSE_CAPABILITY, captureLeselangRun, captureLeselangApply, leselangError,
  leselangText, leselangObject, leselangPage, leselangWorldSummary, leselangObjectSummary, leselangJson, leselangCreationSummary } from '../../engine/leselang-control.mjs';

import { createLeselangTaskService } from './leselang-task-service.mjs';
import { freeze, copy, checkSignal, cancelled, diagnostic } from './leselang-execution.mjs';

const conflict = () => leselangError('leselang_world_changed', 'Saved World changed; reload and run again.', 409);

// Only summarize a captured, native-validated directory. A saved declaration
// can retain its higher schema even when none of its bodies still use motion.
function physicsCreationSummary(catalog) {
  const { worldId, baseRevision, status, documentRoot, documentTypes, scene, manifest } = catalog;
  const base = { worldId, baseRevision, status, documentRoot, documentTypes, scene, targetCount: catalog.targets.length,
    manifest: manifest ? Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision', 'documentType', 'parserProfile', 'bodyCount']
      .map(key => [key, manifest[key]])) : null };
  const summary = { ...base, featureVersions: SCENE_PHYSICS2D_FEATURE_VERSIONS };
  if (manifest) {
    if ('sha256:' + createHash('sha256').update(manifest.content).digest('hex') !== manifest.sourceRevision) throw conflict();
    const { schemaVersion, bodies } = parseJsonSource(manifest.content).value;
    const motionCounts = { characterMotion: 0, oneWay: 0, horizontal: 0, vertical: 0 };
    for (const body of bodies) {
      if (body.characterMotion) motionCounts.characterMotion++;
      if (body.oneWay) motionCounts.oneWay++;
      if (body.platformMotion) motionCounts[body.platformMotion.kind]++;
    }
    summary.manifest = { ...base.manifest, schemaVersion, motionCounts };
  }
  // Preserve the complete existing result for directories near the scalar cap.
  // Optional motion metadata travels together. A too-large base still fails.
  try { return leselangJson(summary); }
  catch (error) {
    if (error.errorCode !== 'leselang_scalar_limit') throw error;
    return leselangJson(base);
  }
}

export function createLeselangService({ queryWorld, executeWorldCommand, filmEpisode, filmRenderStatus, inspectBehaviorCreation, inspectAnimationDirectory, inspectBehaviorReferences, inspectPhysics2DCreation, canPropose = () => true,
  canReadFilmRenderStatus = () => true, queryTaskOutput, canReadTasks = () => false, queryProgressSnapshot, queryProgressRecovery, canReadProgress = () => false,
  runtime = createNodeLeselangRuntime(), now = Date.now, timeoutMs = 15000 } = {}) {
  if ([queryWorld, executeWorldCommand, canPropose, canReadTasks, canReadFilmRenderStatus, now].some(value => typeof value !== 'function')
    || !runtime || typeof runtime.describe !== 'function' || typeof runtime.createHost !== 'function') {
    throw new TypeError('Leselang requires trusted saved-World host ports.');
  }
  if ([filmEpisode, filmRenderStatus, inspectBehaviorCreation, inspectAnimationDirectory, inspectBehaviorReferences, inspectPhysics2DCreation, queryTaskOutput].some(value => value !== undefined && typeof value !== 'function')) {
    throw new TypeError('Leselang domain inspection ports must be trusted functions.');
  }
  // Resolve availability only for the scope that can inspect render jobs.
  const statusPort = scope => scope === LESELANG_FILM_MOTION_SCOPE && filmRenderStatus
    && canReadFilmRenderStatus() === true ? filmRenderStatus : undefined;
  const progress = createLeselangProgressService({ queryProgressSnapshot, queryProgressRecovery, canReadProgress, runtime, timeoutMs });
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
    if (['behavior.create', 'physics2d.create'].includes(command.command)) return { id, expiresAt, command: command.command,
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
    proposalApplyRequest(raw) { return { ...copy(proposalEntry(raw).command), mode: 'apply' }; },
    async catalog(options, { signal } = {}) {
      if (isLeselangProgressScope(options)) { assertOpen(); return progress.catalog(options, { signal }); }
      const request = captureLeselangCatalog(options);
      if (request.scope === LESELANG_TASK_SCOPE) return tasks.catalog(signal
        ? AbortSignal.any([lifetime.signal, signal]) : lifetime.signal);
      assertOpen(); prune();
      if (signal) checkSignal(signal);
      const [description, view] = await Promise.all([runtime.describe({ signal }), snapshot()]);
      if (signal) checkSignal(signal);
      assertOpen();
      const execution = captureLeselangRuntimeDescription(description);
      const operations = leselangWorldReadOperations(request.scope);
      if (operations) {
        const menu = request.scope === LESELANG_MENU_SCOPE, film = isLeselangFilmScope(request.scope);
        const { sourceBytes, argumentBytes, argumentTotalBytes, arguments: count, scalarBytes } = LESELANG_LIMITS;
        return { supported: true, scope: request.scope, available: execution.available, runtime: execution,
          profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null,
          operations: copy(operations),
          control: menu ? describeLeselangMenuControl({ runtimeAvailable: execution.available,
            behaviorCreationAvailable: typeof inspectBehaviorCreation === 'function',
            behaviorReferencesAvailable: typeof inspectBehaviorReferences === 'function' })
            : film ? describeLeselangFilmControl({ scope: request.scope, runtimeAvailable: execution.available,
              filmEpisodeAvailable: Boolean(filmEpisode), filmRenderStatusAvailable: Boolean(statusPort(request.scope)) })
              : describeLeselangActionControl({ runtimeAvailable: execution.available }),
          world: { id: view.worldId, revision: view.revision }, canPropose: false,
          limits: { sourceBytes, argumentBytes, argumentTotalBytes, arguments: count, scalarBytes, ...(menu || film ? { page: LESELANG_LIMITS.page } : {}) } };
      }
      const canPropose = allowed();
      return { supported: true, available: execution.available, runtime: execution,
        profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null, operations: copy(LESELANG_OPERATIONS),
        control: describeLeselangControl({ runtimeAvailable: execution.available, canPropose,
          behaviorCreationAvailable: typeof inspectBehaviorCreation === 'function',
          physics2DCreationAvailable: typeof inspectPhysics2DCreation === 'function',
          behaviorReferencesAvailable: typeof inspectBehaviorReferences === 'function',
          animationDirectoryAvailable: typeof inspectAnimationDirectory === 'function' }),
        world: { id: view.worldId, revision: view.revision }, canPropose, limits: { ...LESELANG_LIMITS } };
    },
    async run(raw, { signal: externalSignal } = {}) {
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
        const view = await snapshot();
        checkSignal(signal); sameWorld(view, request.expectedWorldId, request.expectedRevision);
        const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
        checkSignal(signal);
        if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The trusted Leselang execution runtime is unavailable.', 422);
        const scopedRead = leselangWorldReadOperations(request.scope);
        const grantProposal = () => !scopedRead && request.allowProposals && allowed();
        const creationReads = new Map(), animationReads = new Map(), referenceReads = new Map(), physicsCreationReads = new Map();
        // This run owns one captured requirement plan. It does not cache a
        // completed World read or replace the fresh final revision check.
        let capabilityRead;
        async function projectCapabilities() {
          if (!capabilityRead) capabilityRead = (async () => {
            const raw = await queryWorld({ command: 'project.capabilities', expectedRevision: view.revision });
            checkSignal(signal);
            try {
              if (typeof view.world?.projectId !== 'string' || !view.world.projectId) throw new TypeError('Missing project identity.');
              return captureProjectCapabilities(raw, { worldId: view.worldId, revision: view.revision,
                projectId: view.world.projectId });
            } catch { throw leselangError('leselang_project_capabilities_invalid', 'The trusted project capability receipt is invalid.', 422); }
          })();
          return capabilityRead;
        }
        const capabilityOrigin = value => ({ worldId: value.worldId, revision: value.revision, projectId: value.projectId,
          scope: value.scope, hostAvailabilityVerified: value.hostAvailabilityVerified, profileState: value.profileState });
        const capabilityIds = value => [...new Set([...value.plan.capabilities.map(row => row.capability),
          ...value.plan.requests.map(row => row.capability)])].sort();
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
        async function physicsCreation(sceneId) {
          leselangText(sceneId);
          if (typeof inspectPhysics2DCreation !== 'function') throw leselangError('leselang_domain_unavailable', 'Physics2D creation inspection is unavailable.', 422);
          if (!physicsCreationReads.has(sceneId)) physicsCreationReads.set(sceneId, (async () => {
            const raw = await inspectPhysics2DCreation({ sceneObjectId: sceneId }); checkSignal(signal);
            domainScene(raw, sceneId, 'baseRevision');
            let catalog;
            try { catalog = captureScenePhysics2DCreationContext(raw, sceneId); }
            catch { throw leselangError('leselang_domain_invalid', 'The Physics2D creation directory is invalid.', 422); }
            for (const entry of [...catalog.targets, ...(catalog.manifest ? [catalog.manifest] : [])]) {
              const object = leselangObject(view, entry.objectId), ref = object.documentRefs[0];
              if (entry.sourcePath !== ref?.sourcePath || entry.sourceRevision !== undefined && entry.sourceRevision !== ref.sourceRevision
                || entry.objectRevision !== undefined && entry.objectRevision !== object.revision) throw conflict();
            }
            return catalog;
          })());
          return physicsCreationReads.get(sceneId);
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
        const creationOrigin = catalog => ({ worldId: catalog.worldId, baseRevision: catalog.baseRevision,
          scene: Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].map(key => [key, catalog.scene[key]])) });
        async function references(sceneId, assemblyId = null) {
          leselangText(sceneId); if (assemblyId !== null) leselangText(assemblyId);
          if (typeof inspectBehaviorReferences !== 'function') throw leselangError('leselang_domain_unavailable', 'Behavior reference inspection is unavailable.', 422);
          const key = JSON.stringify([sceneId, assemblyId]);
          if (!referenceReads.has(key)) referenceReads.set(key, (async () => {
            // Both domains read the same saved state; the trusted backend may
            // coalesce their concurrent capture. Observe both rejections, retain
            // creation's error precedence, and keep cancellation consumer-local.
            const [created, inspected] = await Promise.allSettled([
              creation(sceneId),
              Promise.resolve().then(() => inspectBehaviorReferences({ sceneObjectId: sceneId, assemblyObjectId: assemblyId })),
            ]);
            checkSignal(signal);
            if (created.status === 'rejected') throw created.reason;
            if (inspected.status === 'rejected') throw inspected.reason;
            const origin = creationOrigin(created.value), raw = inspected.value;
            domainScene(raw, sceneId, 'revision');
            const catalog = captureSceneBehaviorCreateReferences(origin, raw);
            if (assemblyId !== null && catalog.selectedAssembly?.objectId !== assemblyId
              || assemblyId === null && catalog.selectedAssembly !== null) throw conflict();
            const entries = [...catalog.instances, ...catalog.assemblies,
              ...(catalog.selectedAssembly ? [catalog.selectedAssembly, ...catalog.selectedAssembly.members,
                ...(catalog.selectedAssembly.inputMap ? [catalog.selectedAssembly.inputMap] : [])] : [])];
            for (const entry of entries) {
              const object = view.objects.find(item => item.id === entry.objectId), ref = object?.documentRefs[0];
              if (entry.sourcePath !== ref?.sourcePath || entry.sourceRevision !== ref?.sourceRevision) throw conflict();
            }
            return { catalog, origin };
          })());
          return referenceReads.get(key);
        }
        const menuAssembly = directory => {
          const { members, inputMap, actions, ...assembly } = directory.selectedAssembly;
          return assembly;
        };
        const menuContent = value => {
          try { return leselangText(value.content, LESELANG_LIMITS.scalarBytes); }
          catch { throw leselangError('leselang_scalar_limit', 'The complete menu parameter fragment exceeds the 4096-byte operation budget.', 413); }
        };
        const scalarParametersContent = value => {
          try { return leselangText(value.content, LESELANG_LIMITS.scalarBytes); }
          catch { throw leselangError('leselang_scalar_limit', 'The complete parameter fragment exceeds the 4096-byte operation budget.', 413); }
        };
        const selected = (rows, key, id) => {
          const value = rows.find(item => item[key] === id);
          if (!value) throw leselangError('leselang_directory_entry_missing', 'The saved directory entry is unavailable.', 404);
          return value;
        };
        const prepareProposal = async (command, context, validatePreview) => {
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
          if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
          const preview = await executeWorldCommand(copy(command)); checkSignal(context.signal);
          if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are no longer granted.', 403);
          const { mode, ...input } = command;
          if (preview?.status !== 'preview' || preview.baseRevision !== view.revision
            || preview.worldId !== view.worldId
            || command.command === 'property.set' && !preview.change
            || ['behavior.create', 'physics2d.create'].includes(command.command) && (!Array.isArray(preview.changes) || preview.changes.length !== 2
              || preview.changes[0].kind !== command.command || preview.changes[0].objectId !== command.objectId
              || preview.changes[0].afterText !== command.content || preview.changes[0].sourcePath !== command.sourcePath
              || preview.changes[1].kind !== 'relation.add' || preview.changes[1].objectId !== command.sceneObjectId
              || preview.changes[1].targetObjectId !== command.objectId
              || command.command === 'physics2d.create' && (preview.changes[1].relation?.kind !== 'references' || preview.changes[1].relation.slot !== 'physics2d'
                || preview.changes[1].relation.targetId !== command.objectId)
              || !isDeepStrictEqual(preview.proposal?.commands, [{ id: command.command, input }]))) {
            throw leselangError('leselang_preview_invalid', 'The World command preview was not accepted.', 422);
          }
          if (validatePreview) {
            try { validatePreview(preview); }
            catch { throw leselangError('leselang_preview_invalid', 'The complete World command preview was not accepted.', 422); }
          }
          return context.commit(() => {
            if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
            const id = randomUUID(); staged = freeze({ id, command, preview: copy(preview) }); return id;
          });
        };
        async function readObjectActions({ object_id }, context, select) {
          const object = leselangObject(view, object_id), sourceRevision = object.documentRefs?.[0]?.sourceRevision;
          if (typeof sourceRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(sourceRevision)) {
            throw leselangError('leselang_source_unavailable', 'The saved object has no readable source identity.', 422);
          }
          const raw = await queryWorld({ command: 'object.actions', objectId: object.id, expectedRevision: view.revision });
          checkSignal(context.signal);
          let result;
          try {
            result = select(raw, { worldId: view.worldId, revision: view.revision, objectId: object.id, sourceRevision });
          } catch (error) {
            if (error?.errorCode === 'build_review_unavailable') {
              throw leselangError('leselang_build_review_unavailable', 'Select a saved scene or assembly with Build planning available.', 422);
            }
            throw leselangError('leselang_object_actions_invalid', 'The trusted object action receipt is invalid.', 422);
          }
          return leselangJson(result);
        }
        const handlers = isLeselangFilmScope(request.scope) ? createLeselangFilmHandlers({
          scope: request.scope, filmEpisode, filmRenderStatus: statusPort(request.scope), view, signal,
        }) : {
          'studio.world.summary': () => leselangWorldSummary(view),
          'studio.project.capabilities.summary': async () => {
            const value = await projectCapabilities();
            return leselangJson({ ...capabilityOrigin(value), satisfied: value.plan.satisfied,
              moduleCount: value.plan.modules.length, registeredCapabilityCount: value.plan.capabilities.length,
              requestedCapabilityCount: value.plan.requests.length, availableDirectoryCount: capabilityIds(value).length,
              diagnosticCount: value.plan.diagnostics.length });
          },
          'studio.project.capabilities.page': async ({ offset }) => {
            const value = await projectCapabilities();
            // This directory has a narrower count bound than existing World
            // pages while retaining their unsigned offset and UTF-8 budget.
            return leselangPage(capabilityIds(value), offset).slice(0, 16);
          },
          'studio.project.capability.summary': async ({ capability }) => {
            leselangText(capability, 192, { nonempty: true });
            const value = await projectCapabilities(), provider = value.plan.capabilities.find(row => row.capability === capability),
              requests = value.plan.requests.filter(row => row.capability === capability);
            if (!provider && !requests.length) throw leselangError('leselang_capability_missing', 'The project capability directory entry is unavailable.', 404);
            return leselangJson({ ...capabilityOrigin(value), capability, registered: Boolean(provider),
              provider: provider ? { moduleId: provider.moduleId, apiVersion: provider.apiVersion, domain: provider.domain, active: provider.active } : null,
              requests, diagnostics: value.plan.diagnostics.filter(row => row.capability === capability) });
          },
          'studio.world.valid': () => !(view.diagnostics || []).some(item => item.severity === 'error'),
          'studio.objects.page': ({ search, type_ref, offset }) => {
            const needle = search.toLowerCase();
            return leselangPage(view.objects.filter(object => (!type_ref || object.typeRef === type_ref)
              && (!needle || [object.id, object.name, object.documentRefs[0]?.sourcePath || '']
                .some(value => value.toLowerCase().includes(needle)))).map(object => object.id), offset);
          },
          'studio.object.summary': ({ object_id }) => leselangObjectSummary(view, object_id),
          'studio.object.actions': (args, context) => readObjectActions(args, context, captureObjectActions),
          'studio.object.build_review': (args, context) => readObjectActions(args, context, createBuildReviewRequest),
          'studio.object.source_location': async ({ object_id, property_path }, context) => {
            const object = leselangObject(view, object_id), ref = object.documentRefs[0];
            leselangText(property_path);
            const pointer = value => typeof value === 'string' && (value === '' || value.startsWith('/')) && !/~(?:[^01]|$)/.test(value);
            if (property_path.length > 1024 || !pointer(property_path)) throw leselangError('leselang_request_invalid', 'Use a valid JSON Pointer for source location.');
            if (!ref || typeof ref.sourcePath !== 'string' || typeof ref.sourceRevision !== 'string') {
              throw leselangError('leselang_source_unavailable', 'The saved object has no readable source identity.', 422);
            }
            const raw = await queryWorld({ command: 'object.locate', objectId: object.id,
              propertyPath: property_path, expectedRevision: view.revision });
            checkSignal(context.signal);
            let data, location;
            try {
              data = captureLeselangRecord(raw, ['worldId', 'revision', 'objectId', 'objectRevision',
                'sourcePath', 'sourceRevision', 'propertyPath', 'location']);
              location = data.location === null ? null : captureLeselangRecord(data.location,
                ['start', 'end', 'encoding', 'propertyPath', 'exact']);
              if (location && (!Number.isSafeInteger(location.start) || location.start < 0
                || !Number.isSafeInteger(location.end) || location.end <= location.start
                || location.end > 131072 || location.encoding !== 'utf-16' || !pointer(location.propertyPath)
                || typeof location.exact !== 'boolean' || location.exact !== (location.propertyPath === property_path)
                || location.propertyPath !== property_path && !property_path.startsWith(location.propertyPath + '/'))) {
                throw new TypeError('Invalid source location.');
              }
            } catch { throw leselangError('leselang_source_location_invalid', 'The trusted source location receipt is invalid.', 422); }
            sameWorld(data, view.worldId, view.revision);
            if (data.objectId !== object.id || data.objectRevision !== object.revision
              || data.sourcePath !== ref.sourcePath || data.sourceRevision !== ref.sourceRevision
              || data.propertyPath !== property_path) throw conflict();
            return leselangJson({ ...data, location });
          },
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
          'studio.behavior.creation.menu.assemblies.page': async ({ scene_object_id, offset }) =>
            leselangPage((await references(scene_object_id)).catalog.assemblies.map(item => item.objectId), offset),
          'studio.behavior.creation.menu.assembly.summary': async ({ scene_object_id, assembly_object_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return leselangJson({ ...menuAssembly(catalog), worldId: catalog.worldId, baseRevision: catalog.revision,
              scene: origin.scene, memberCount: catalog.selectedAssembly.members.length });
          },
          'studio.behavior.creation.menu.members.page': async ({ scene_object_id, assembly_object_id, offset }) =>
            leselangPage((await references(scene_object_id, assembly_object_id)).catalog.selectedAssembly.members.map(item => item.objectId), offset),
          'studio.behavior.creation.menu.member.summary': async ({ scene_object_id, assembly_object_id, member_scene_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            // Recovery is a separate paged directory and may exceed the scalar budget.
            const { recovery, ...member } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
            return leselangJson({ ...member,
              worldId: catalog.worldId, baseRevision: catalog.revision, scene: origin.scene, assembly: menuAssembly(catalog) });
          },
          'studio.behavior.creation.menu.recovery.page': async ({ scene_object_id, assembly_object_id, member_scene_id, offset }) => {
            const { catalog } = await references(scene_object_id, assembly_object_id);
            const { recovery = [] } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
            return leselangPage(recovery.map(actor => actor.instanceId), offset);
          },
          'studio.behavior.creation.menu.recovery.summary': async ({ scene_object_id, assembly_object_id, member_scene_id, instance_id }) => {
            const { catalog } = await references(scene_object_id, assembly_object_id);
            const { recovery = [] } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
            return leselangJson(selected(recovery, 'instanceId', instance_id));
          },
          'studio.behavior.creation.menu.move': async ({ scene_object_id, assembly_object_id, parameters, item_id, direction }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuMove({ content: parameters, catalog, origin, itemId: item_id, direction }));
          },
          'studio.behavior.creation.menu.recover': async ({ scene_object_id, assembly_object_id, parameters, item_id, instance_id, mode }) => {
            if (!['health', 'checkpoint', 'both'].includes(mode)) {
              throw leselangError('leselang_menu_option_invalid', 'Recovery mode must be health, checkpoint or both.', 422);
            }
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuRecovery({ content: parameters, catalog, origin, itemId: item_id,
              instanceId: instance_id, health: mode !== 'checkpoint', checkpoint: mode !== 'health' }));
          },
          'studio.behavior.creation.menu.set_target': async ({ scene_object_id, assembly_object_id, parameters, item_id, target_scene_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuTarget({ content: parameters, catalog, origin,
              itemId: item_id, targetSceneId: target_scene_id }));
          },
          'studio.behavior.creation.menu.append': async ({ scene_object_id, assembly_object_id, parameters, item_id, label, command, target_scene_id }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuAppend({ content: parameters, catalog, origin,
              id: item_id, label, command, targetSceneId: target_scene_id }));
          },
          'studio.behavior.creation.menu.set_values': async ({ scene_object_id, assembly_object_id, parameters, item_id, values_json }) => {
            const { catalog, origin } = await references(scene_object_id, assembly_object_id);
            return menuContent(proposeSceneBehaviorCreateMenuValues({ content: parameters, catalog, origin,
              itemId: item_id, valuesJson: values_json }));
          },
          'studio.behavior.creation.parameters.set': async ({ scene_object_id, parameters, parameter, value_type, value }) => {
            await creation(scene_object_id);
            return scalarParametersContent(proposeSceneBehaviorCreateScalarSet({ content: parameters, name: parameter, type: value_type, value }));
          },
          'studio.behavior.creation.parameters.remove': async ({ scene_object_id, parameters, parameter }) => {
            await creation(scene_object_id);
            return scalarParametersContent(proposeSceneBehaviorCreateScalarRemove({ content: parameters, name: parameter }));
          },
          'studio.physics2d.creation.summary': async ({ scene_object_id }) =>
            physicsCreationSummary(await physicsCreation(scene_object_id)),
          'studio.physics2d.creation.targets.page': async ({ scene_object_id, offset }) =>
            leselangPage((await physicsCreation(scene_object_id)).targets.map(target => JSON.stringify(target)), offset),
          'studio.physics2d.propose_create': async ({ scene_object_id, document_type, source_path, content }, context) => {
            if (!grantProposal()) throw leselangError('leselang_proposal_forbidden', 'World proposals are not granted.', 403);
            if (staged) throw leselangError('leselang_proposal_limit', 'A program may prepare only one World proposal.', 422);
            leselangText(content, LESELANG_LIMITS.scalarBytes, { nonempty: true });
            const catalog = await physicsCreation(scene_object_id);
            let command;
            try { command = createScenePhysics2DCreationRequest(catalog, { objectId: randomUUID(), documentType: document_type, sourcePath: source_path, content }); }
            catch { throw leselangError('leselang_physics2d_create_invalid', 'Check the saved scene and body IDs, declaration version and motion settings. Gravity requires a sliding character. One-way and moving platforms require static boxes.', 422); }
            const actorRef = { kind: 'tool', id: 'viento-leselang' }, requested = freeze({ ...command, actorRef });
            const sourceRevision = `sha256:${createHash('sha256').update(content).digest('hex')}`;
            return prepareProposal(requested, context, preview => validateScenePhysics2DCreationResult(
              preview, requested, catalog, sourceRevision, { actorRef }));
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
        const operations = scopedRead ?? LESELANG_OPERATIONS;
        const registry = createOperationRegistry(operations.map(schema => ({ ...schema,
          async handle(args, context) {
            try { checkSignal(context.signal); const value = await handlers[schema.name](args, context); calls++; return value; }
            catch (error) { callbackDiagnostic = diagnostic(error); throw error; }
          } })));
        const plan = freeze({ summary: 'Run Studio saved-World control program', source: request.source,
          arguments: request.arguments, inputMode: 'named_strings' });
        const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, timeoutMs, signal,
          grants: () => signal.aborted || disposed ? [] : [LESELANG_READ_CAPABILITY,
            ...(grantProposal() ? [LESELANG_PROPOSE_CAPABILITY,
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
        return { status: 'verified', ...(scopedRead ? { scope: request.scope } : {}),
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
    dispose() { if (disposed) return; disposed = true; lifetime.abort(); active?.controller.abort(); closeHost(active); progress.dispose(); proposals.clear(); },
  });
}
