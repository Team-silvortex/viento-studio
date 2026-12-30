import { PLAYER_KIND, PLAYER_TARGET } from '../../engine/standalone-player.mjs';
import { planPlayerDelivery, supportsPlayer } from '../adapters/node-player-delivery.mjs';
import { createPlayerTask } from './project-player-task.mjs';
import { isPreviewRecoveryAction } from '../../engine/project-progress-recovery.mjs';
import { isPreviewTransferAction } from '../../engine/project-progress-transfer.mjs';
import { createProjectProgressPreview } from './project-progress-preview.mjs';
import { capturePreviewProgressRun } from '../../engine/project-progress-preview.mjs';
import { createPreviewProgressState, observePreviewProgress } from '../../engine/project-progress-task.mjs';
import { PLAYTEST } from '../../engine/project-playtest.mjs';
import { createJobRetention, retainJobOutput, retainJobEvent } from './project-task-output.mjs';
import { captureDiagnosticBaseline } from '../../engine/build-diagnostic-changes.mjs';
import { captureSceneBaseline, compareSceneBaselines } from '../../engine/build-scene-changes.mjs';
import { captureBuildStatusJob, createProjectBuildReads } from '../../engine/project-build-reads.mjs';
import { checkBuildRequest } from '../../engine/project-build-request.mjs';
import { captureBuildTask, bindBuildRun } from '../../engine/project-build-run.mjs';
import { createBuildDocumentRouter } from './project-build-documents.mjs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createError } from '../../engine/service-error.mjs';
import { readWorldSnapshot } from '../adapters/node-world-snapshot.mjs';
import { assertBuildSelection, matchesBuildSelection, buildSelectionConflict, captureBuildSnapshot, buildHash } from '../adapters/node-build-snapshot.mjs';
import { buildProject, runProjectBuild, readFrozenProjectBuild, projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { executeRuntimeCaseSuite } from '../adapters/node-runtime-case-suite.mjs';
import { checkExecutionBackendSupport } from '../../engine/backend-capabilities.mjs';
import { DEFAULT_EXECUTION_BACKEND, createExecutionBackendRegistry } from '../adapters/node-execution-backends.mjs';
import { readExecutionToolCandidate, probeExecutionTool } from '../adapters/node-execution-tool-probe.mjs';
import { createExecutionToolStatus } from '../../engine/execution-tool-status.mjs';
import { inspectSceneComposition } from '../../engine/scene-composition-document.mjs';
import { querySceneRuntimeObservation } from '../../engine/scene-runtime-query.mjs';
import { queryProjectRuntimeObservation } from '../../engine/project-runtime-query.mjs';
import { evaluateProjectPhysics2DReplayCase } from '../../engine/project-physics2d-replay-case.mjs';
import { evaluateRuntimeCase } from '../../engine/runtime-verification-case.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { buildTargetIdentity, summarizeBuildTargetPlan, entryScenePlan, isProjectControlEntryEligible } from '../../engine/build-target.mjs';
import { inspectBuildDocument } from '../../engine/build-target-document.mjs';
import { isInputActionWarning } from '../../engine/project-input-action-diagnostics.mjs';
import { isSceneAuthorDocumentAction } from '../../engine/scene-author-document-contract.mjs';
import { createSceneAuthorDocumentService } from './scene-author-documents.mjs';
import { captureRuntimeCaseSuite } from './runtime-case-suites.mjs';
import { summarizeRuntimeCaseSuite } from '../../engine/runtime-case-suite.mjs';
import { readRuntimeCaseReport } from './runtime-case-reports.mjs';
import { createProjectBuildArtifacts } from './project-build-artifacts.mjs';

import { projectRuntimeUuid as uuid } from '../../engine/project-runtime-contracts.mjs';

const services = new Set();
const fail = (code, message, status = 400) => createError(status, message, {}, code);
const clone = value => JSON.parse(JSON.stringify(value));
const terminal = new Set(['succeeded', 'failed', 'cancelled', 'timeout']);

export async function stopProjectBuildServices() {
  await Promise.all([...services].map(service => service.close()));
}

// This service owns jobs across HTTP requests. Only the host can select a tool
// or cache root; HTTP receives opaque IDs and never supplies executable paths.
export function createProjectBuildService(root, {
  progressPreviewEnabled = false, previewRoot,
  enabled = process.platform === 'linux', godot = process.env.VIENTO_GODOT_BIN,
  tool = godot, backendId = DEFAULT_EXECUTION_BACKEND, backendRegistry = createExecutionBackendRegistry(), cacheRoot = projectBuildCacheRoot(), onAuthorWrite, deliveryEnabled = false, executionTimeoutMs = Number(process.env.VIENTO_EXECUTION_TIMEOUT_MS || 30000),
} = {}) {
  if (!Number.isSafeInteger(executionTimeoutMs) || executionTimeoutMs < 1 || executionTimeoutMs > 300000) throw fail('build_timeout_invalid', 'Execution phase timeout must be 1–300000 ms.');
  const adapter = backendRegistry.resolve(backendId);
  const playerEnabled = enabled && deliveryEnabled && supportsPlayer(backendId);
  const routeDocument = createBuildDocumentRouter(root, { onWrite: onAuthorWrite, invalidateCatalog: () => { catalogAt = 0; } });
  const sceneAuthorDocuments = createSceneAuthorDocumentService(root, {
    onWrite: onAuthorWrite, invalidRequest: () => fail('build_request_invalid', 'Unknown build request field.'),
  });
  const caseOperations = new Set();
  const caseOperation = async operation => {
    const pending = operation(); caseOperations.add(pending);
    try { return await pending; } finally { caseOperations.delete(pending); }
  };
  let closed = false, closePromise, job = null, active = null;
  // Only the immediately preceding plan may be compared. Keep the detached
  // diagnostic keys and member digests private, never the old job or logs.
  let previousPlan = null, planWorkspaceId = null, sceneBaseline = null;
  let probe = null, candidateKey, deliveryOperation = null;
  let toolStatus = createExecutionToolStatus({ backendId, status: 'unchecked' });
  let scenes = [], previewDocuments = [], catalogAt = 0, catalogRead, workspaceId = null, catalogDiagnostic = null;
  const memberReports = new Map();
  const artifacts = createProjectBuildArtifacts(root, {
    cacheRoot, backendId, backendRegistry, descriptor: adapter.descriptor, readFrozen: readFrozenProjectBuild,
    isClosed: () => closed, isHeld: () => Boolean(active || deliveryOperation || progressPreview.busy()), getWorkspaceId: () => workspaceId,
    deliveryEnabled: enabled && deliveryEnabled,
  });

  const progressPreview = createProjectProgressPreview({ enabled: enabled && progressPreviewEnabled,
    root, cacheRoot, descriptor: adapter.descriptor, artifacts, previewRoot,
    isIdle: () => !closed && !active && !probe && !deliveryOperation });

  const taskBusy = () => Boolean(active || probe || deliveryOperation || progressPreview.busy());
  async function toolState() {
    const candidate = await readExecutionToolCandidate(adapter, { toolPath: tool, enabled, platform: process.platform });
    // Discovery only observes the configured host file. A replaced tool must
    // lose its cached identity without starting a process during polling.
    if (!probe && candidate.candidateKey !== candidateKey) {
      candidateKey = candidate.candidateKey;
      toolStatus = createExecutionToolStatus({ backendId, status: 'unchecked' });
    }
    const rejected = toolStatus.status === 'unavailable';
    return { supported: candidate.supported, available: candidate.available && !rejected,
      reason: rejected ? toolStatus.reason : candidate.reason, toolStatus: clone(toolStatus) };
  }

  async function readScenes({ refresh = false, selection } = {}) {
    if (!refresh && Date.now() - catalogAt < 3000) return;
    // The read proving a selection must start after this request arrived.
    if ((selection || refresh && job?.selection) && catalogRead) await catalogRead;
    if (!catalogRead) catalogRead = (async () => {
      const observed = await readWorldSnapshot(root);
      workspaceId = observed.source.workspace.id;
      const result = [], previews = [];
      for (const document of observed.source.documents) {
        const declaration = inspectBuildDocument(document);
        if (!declaration) continue;
        const { kind, value, parsed, assembly } = declaration;
        if (kind === 'project' || !parsed && scenes.some(item => item.id === document.record.id && item.kind === 'project')) {
          result.push({ id: document.record.id, sourcePath: document.sourcePath, kind: 'project',
            title: assembly.value?.title || path.basename(document.sourcePath),
            ...(assembly.ok && assembly.value ? { entrySceneId: assembly.value.entrySceneId, sceneCount: assembly.value.sceneIds.length } : {}) });
          continue;
        }
        const composition = inspectSceneComposition(document.content);
        if (composition.recognized || !parsed && previewDocuments.some(item => item.id === document.record.id && item.kind === 'composition')) {
          previews.push({ id: document.record.id, sourcePath: document.sourcePath, kind: 'composition',
            title: typeof value?.scene?.title === 'string' ? value.scene.title.slice(0, 160) : path.basename(document.sourcePath) });
          continue;
        }
        if (kind !== 'scene2d' && !scenes.some(scene => scene.id === document.record.id)) continue;
        const scene = { id: document.record.id, sourcePath: document.sourcePath,
          title: typeof value?.title === 'string' ? value.title.slice(0, 160) : path.basename(document.sourcePath) };
        result.push(scene); previews.push({ ...scene, kind: 'scene' });
      }
      scenes = result; previewDocuments = previews; catalogAt = Date.now();
      catalogDiagnostic = null;
      return observed;
    })().finally(() => { catalogRead = null; });
    const observed = await catalogRead;
    if (selection) assertBuildSelection(observed, selection);
    return observed;
  }

  async function status({ refresh = false, raw = true } = {}) {
    if (typeof raw !== 'boolean') throw fail('build_request_invalid', 'Select a valid output mode.');
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    await artifacts.readCatalog({ refresh });
    const tool = await toolState();
    let observed;
    if (tool.supported) {
      try { observed = await readScenes({ refresh }); }
      catch (error) {
        // Already-owned frozen artifacts and runtime observations remain usable
        // if the author source goes offline. Cached discovery cannot authorize
        // a new author build; command admission below always reads afresh.
        if (!artifacts.hasProjects()) throw error;
        catalogDiagnostic = { code: 'build_catalog_unavailable' };
      }
    }
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    // Validate the live task against the very same author read that supplied
    // this catalog. A cached poll conveys no proof of a saved revision.
    const verified = refresh && job?.selection
      ? { selectionCurrent: Boolean(observed && matchesBuildSelection(observed, job.selection)) } : {};
    return { ...tool, ...verified, ...(progressPreview.available ? { progressPreview: true } : {}), ...(playerEnabled ? { playerTarget: PLAYER_TARGET } : {}), ...(adapter.preparePlaytest ? { playtest: { timeoutMs: PLAYTEST.timeoutMs } } : {}), assemblyDocuments: enabled, platform: process.platform, backend: clone(adapter.descriptor),
      ...artifacts.status(scenes, tool.supported), previewDocuments: clone(previewDocuments), catalogDiagnostic: clone(catalogDiagnostic),
      job: captureBuildStatusJob(job, raw) };
  }

  async function checkTool() {
    if (taskBusy()) throw fail('build_busy', 'A build task or tool check is already active.', 409);
    const owner = { controller: new AbortController(), promise: null };
    probe = owner;
    toolStatus = createExecutionToolStatus({ backendId, status: 'checking' });
    owner.promise = probeExecutionTool(adapter, { toolPath: tool, enabled, platform: process.platform,
      signal: owner.controller.signal });
    try {
      const result = await owner.promise;
      if (closed || probe !== owner) throw fail('build_service_closed', 'Build service is closing.', 503);
      candidateKey = result.candidateKey;
      toolStatus = result.toolStatus;
    } finally {
      if (probe === owner) probe = null;
    }
    // The check owns no build task or author state. Execution still identifies
    // the tool afresh against its frozen build record.
    return status();
  }

  function progress(event) {
    if (!job || !active) return;
    if (event.suite) job.suite = clone(event.suite);
    if (event.caseReport && job.kind==='suite') {
      const {documentId,pin,receiptDirectory}=event.caseReport;
      const row=job.suite?.entries.find(item=>item.documentId===documentId),context=pin?.context;
      if(row?.reportAvailable===true&&context?.documentId===documentId&&context.buildId===job.buildId
        &&context.snapshotId===job.snapshotId&&context.backendId===job.backendId&&context.sceneObjectId===job.suite.sceneObjectId
        &&context.suiteDocumentId===job.suite.documentId&&context.suiteSourceVersion===job.suite.sourceVersion
        &&context.sourceVersion===row.sourceVersion&&context.sessionId===row.sessionId) {
        memberReports.set(documentId,{pin,receiptDirectory});
      }
    }
    if (event.caseStarted) {
      job.runtime=null; job.control=clone(event.control); job.verification=clone(event.verification); job.events=[];
      job.retention.events.retained = 0; job.retention.events.dropped = job.retention.events.total;
    }
    // Keep the admitted object view independently of the bounded raw-event
    // ring, including frames observed while cancellation terminates the tool.
    if (event.runtime) job.runtime = clone(event.runtime);
    if (event.physics && job.kind === 'run') job.physics = clone(event.physics);
    if (event.previewProgressReceipts && job.progressPreview) {
      job.progressPreview = observePreviewProgress(job.progressPreview, event.previewProgressReceipts);
    }
    if (event.playtest && job.kind === 'run' && !active.controller.signal.aborted) job.playtest = clone(event.playtest);
    if (event.pause && job.kind === 'run') job.pause = clone(event.pause);
    if (event.executionClock && job.kind === 'run') job.executionClock = clone(event.executionClock);
    if (event.executionFrames && job.kind === 'run') job.executionFrames = clone(event.executionFrames);
    if (event.eventPositions && job.kind === 'run') job.eventPositions = clone(event.eventPositions);
    if (event.audioRequests && job.kind === 'run') job.audioRequests = clone(event.audioRequests);
    if (event.animationRequests && job.kind === 'run') job.animationRequests = clone(event.animationRequests);
    if (event.causalAnchors && job.kind === 'run') job.causalAnchors = clone(event.causalAnchors);
    if (event.verification && job.verification) job.verification = clone(event.verification);
    if (event.controlSample && job.control && job.control.samples.length < job.control.program.steps.length) {
      job.control.samples.push(clone(event.controlSample));
    }
    // Output and accepted-event totals also include pipe drainage after cancel.
    // Retention describes the visible buffers; it never changes job status.
    if (event.output) retainJobOutput(job, event.output.text);
    if (event.event) retainJobEvent(job, event.event);
    if (active.controller.signal.aborted) return;
    if (event.phase) job.phase = event.phase;
  }

  async function runJob(payload, controller, previewGrant, previousScenes) {
    const owner = job;
    const ownedProgress = event => { if (job === owner && active?.controller === controller) progress(event); };
    try {
      let result, assembly;
      const sceneId = job.sceneId;
      if (payload.action === 'suite-run') {
        const entry=artifacts.runnable(payload.buildId);
        await artifacts.verify(entry);
        result=await executeRuntimeCaseSuite({capture:payload.capture,plan:payload.frozenPlan,authorRoot:root,buildDirectory:entry.directory,
          buildId:entry.id,snapshotId:entry.snapshotId,tool,backendId,backendRegistry,cacheRoot,signal:controller.signal,onProgress:ownedProgress});
        job.suite=clone(result.record.suite);
        if(result.lastRecord?.runtime)job.runtime=clone(result.lastRecord.runtime);
        if(result.lastRecord?.control)job.control=clone(result.lastRecord.control);
        if(result.lastRecord?.verification)job.verification=clone(result.lastRecord.verification);
      } else if (payload.action === 'plan') {
        const captured = await captureBuildSnapshot(root, sceneId, { signal: controller.signal, selection: payload.selection });
        controller.signal.throwIfAborted();
        const diagnostics = captured.ok ? [...captured.diagnostics, ...checkExecutionBackendSupport(adapter.descriptor, { operation: 'build', platform: process.platform, plan: captured.plan })] : captured.diagnostics;
        const errors = diagnostics.some(item => item.severity !== 'warning');
        result = { ok: !errors, status: errors ? 'failed' : 'succeeded', diagnostics };
        if (result.ok) {
          job.plan = { snapshotId: captured.snapshotId, ...summarizeBuildTargetPlan(captured.plan) };
          if (captured.plan.kind === 'project') assembly = captured.plan;
        }
      } else if (payload.action === 'build') {
        const output = artifacts.outputDirectory(job.id);
        result = await buildProject({ root, targetId: sceneId, tool, backendId, backendRegistry, output, signal: controller.signal,
          expectedSnapshotId: payload.expectedSnapshotId, timeoutMs: executionTimeoutMs, onProgress: ownedProgress });
        const id = await artifacts.record(result, { sceneId, targetKind: job.targetKind, createdAt: job.createdAt,
          title: scenes.find(scene => scene.id === sceneId)?.title || sceneId, signal: controller.signal });
        if (id) job.buildId = id;
        await artifacts.prune();
      } else {
        const entry = artifacts.runnable(payload.buildId);
        await artifacts.verify(entry);
        if (previewGrant && (previewGrant.entry !== entry || !artifacts.isSelected(entry))) {
          throw fail('game_progress_review_stale', 'Review the selected assembly again.', 409);
        }
        result = await runProjectBuild({ buildDirectory: entry.directory, tool, backendId, backendRegistry, signal: controller.signal,
          expectedBuildId:entry.id,expectedSnapshotId:entry.snapshotId,
          ...(previewGrant ? { gameProgress: previewGrant.configuration } : {}),
          headless: payload.mode === 'headless', smoke: payload.mode === 'headless',
          ...(payload.mode === 'playtest' ? { playtest: true, timeoutMs: PLAYTEST.timeoutMs }
            : { timeoutMs: payload.mode === 'window' || previewGrant ? 300000 : executionTimeoutMs }),
          ...(payload.controlProgram !== undefined ? { controlProgram: payload.controlProgram } : {}),
          ...(payload.physicsControlProgram !== undefined ? { physicsControlProgram: payload.physicsControlProgram } : {}),
          ...(payload.physicsReplayCase !== undefined ? { physicsReplayCase: payload.physicsReplayCase } : {}),
          ...(payload.physicsReplaySceneId !== undefined ? { physicsReplaySceneId: payload.physicsReplaySceneId } : {}),
          ...(payload.runtimeCase !== undefined ? { runtimeCase: payload.runtimeCase } : {}),
          ...(payload.runtimeCaseSceneId ? { runtimeCaseSceneId: payload.runtimeCaseSceneId } : {}), onProgress: ownedProgress });
        if (result.record?.runtime) job.runtime = clone(result.record.runtime);
        if (previewGrant && result.record?.progress) {
          const state = job.progressPreview, receipts = result.record.progress.receipts;
          // Live receipts are in commit order. Persisted receipts are ordered
          // by request ID, so only use them if a notification was missed.
          if (!state.opened || state.saved + state.rejected + state.unknown < receipts.length) {
            job.progressPreview = observePreviewProgress(state, receipts);
          }
        }
        if (result.record?.playtest) job.playtest = clone(result.record.playtest);
        if (result.record?.physics) job.physics = clone(result.record.physics);
        if (result.record?.physicsControl) job.physicsControl = clone(result.record.physicsControl);
        if (result.record?.physicsVerification) job.physicsVerification = clone(result.record.physicsVerification);
        if (result.record?.pause) job.pause = clone(result.record.pause);
        if (result.record?.executionClock) job.executionClock = clone(result.record.executionClock);
        if (result.record?.executionFrames) job.executionFrames = clone(result.record.executionFrames);
        if (result.record?.eventPositions) job.eventPositions = clone(result.record.eventPositions);
        if (result.record?.audioRequests) job.audioRequests = clone(result.record.audioRequests);
        if (result.record?.animationRequests) job.animationRequests = clone(result.record.animationRequests);
        if (result.record?.causalAnchors) job.causalAnchors = clone(result.record.causalAnchors);
        if (result.record?.control) job.control = clone(result.record.control);
        if (result.record?.verification) job.verification = clone(result.record.verification);
      }
      // A verification session commits its execution/evaluation status while
      // saving the final record. A later cancel cannot rewrite that result.
      job.status = (payload.mode === 'playtest' || payload.runtimeCase || payload.physicsControlProgram || payload.physicsReplayCase || payload.action==='suite-run') && result.record ? result.record.status
        : controller.signal.aborted ? 'cancelled' : terminal.has(result.status) ? result.status : 'failed';
      if (payload.action!=='suite-run' && job.verification && job.status !== 'succeeded') job.verification.evaluation = clone(evaluateRuntimeCase(
        artifacts.runnable(payload.buildId).controlPlan, job.verification.definition, job.control?.samples || [], { complete: false }));
      if (job.physicsVerification && job.status !== 'succeeded') job.physicsVerification.evaluation = { status: 'incomplete', checks: [] };
      const reported = result.record?.diagnostics || result.diagnostics || [];
      // Keep blocking errors visible when optional suggestions fill the UI
      // budget. Preserve upstream omission notices when they are present.
      job.diagnostics = reported.length <= 256 ? reported : [
        ...reported.filter(item => item.severity !== 'warning' && item.severity !== 'info'),
        ...reported.filter(item => item.severity === 'warning' && item.code?.endsWith('_limit')),
        ...reported.filter(item => item.severity === 'warning' && !item.code?.endsWith('_limit')),
        ...reported.filter(item => item.severity === 'info'),
      ].slice(0, 256);
      if (job.kind === 'plan' && (reported.length > 256 || reported.some(row => row.omittedCount > 0))) {
        job.diagnosticsIncomplete = true;
      }
      if (reported.length > 256) {
        const action = isInputActionWarning;
        const limitCode = 'build_input_action_unmapped_limit';
        const upstream = reported.find(item => item.code === limitCode && item.severity === 'warning');
        const total = reported.filter(action).length + (upstream?.omittedCount || 0);
        let retained = job.diagnostics.filter(action).length;
        let limitIndex = job.diagnostics.findIndex(item => item.code === limitCode && item.severity === 'warning');
        if (limitIndex < 0 && total > retained) {
          // Reserve one slot for the notice without displacing an error.
          limitIndex = job.diagnostics.findLastIndex(action);
          if (limitIndex >= 0) retained--;
        }
        if (limitIndex >= 0) job.diagnostics[limitIndex] = { ...job.diagnostics[limitIndex],
          severity: 'warning', code: limitCode,
          message: 'Further input action suggestions were omitted. Check the reported behavior bindings.', omittedCount: total - retained };
      }
      if (assembly && job === owner && !closed && !controller.signal.aborted && !job.diagnosticsIncomplete) {
        sceneBaseline = captureSceneBaseline(job, assembly, buildHash);
        const changes = compareSceneBaselines(previousScenes, sceneBaseline);
        if (changes) job.plan.sceneChanges = changes;
      }
    } catch (error) {
      job.status = controller.signal.aborted ? 'cancelled' : 'failed';
      if (job.kind === 'plan') job.diagnosticsIncomplete = true;
      if (payload.action==='suite-run' && job.suite) {
        for (const row of job.suite.entries) if(row.state==='queued')row.state='not-run';else if(row.state==='running')row.state='incomplete';
        job.suite.summary=summarizeRuntimeCaseSuite(job.suite.entries.map(row=>row.state));
      }
      if (payload.action!=='suite-run' && job.verification) job.verification.evaluation = clone(evaluateRuntimeCase(
        artifacts.runnable(payload.buildId).controlPlan, job.verification.definition, [], { complete: false }));
      if (job.physicsVerification) job.physicsVerification.evaluation = { status: 'incomplete', checks: [] };
      job.diagnostics = [{ severity: 'error', code: controller.signal.aborted ? 'build_cancelled' : error.errorCode || 'build_failed',
        message: controller.signal.aborted ? 'Build operation cancelled.' : 'Cannot complete this build operation.',
        objectId: job.sceneId, sourcePath: scenes.find(scene => scene.id === job.sceneId)?.sourcePath || '', propertyPath: '' }];
    } finally {
      if (job.playtest && job.status !== 'succeeded') job.playtest.phase = 'incomplete';
      job.phase = 'completed'; job.finishedAt = new Date().toISOString(); active = null;
    }
  }

  async function startSuite(raw) {
    const request={buildId:raw.buildId,suiteDocumentId:raw.suiteDocumentId,expectedVersion:raw.expectedVersion,
      expectedSnapshotId:raw.expectedSnapshotId,runtimeCaseSceneId:raw.runtimeCaseSceneId};
    if(!uuid(request.buildId)||!uuid(request.suiteDocumentId)||typeof request.expectedVersion!=='string'
      ||!/^sha256:[a-f0-9]{64}$/.test(request.expectedVersion))throw fail('runtime_suite_document_request','Select an owned build and a saved suite revision.');
    if(taskBusy())throw fail('build_busy','A build task or tool check is already active.',409);
    const state=await toolState();
    if(!state.supported)throw fail('build_platform_unsupported','Project builds are not enabled on this host.',403);
    if(!state.available)throw fail('build_tool_required','Configure the selected backend tool before running.',422);
    const entry=artifacts.runnable(request.buildId);
    if(!entry)throw fail('build_artifact_missing','This build is no longer available.',404);
    await artifacts.verify(entry);
    const frozen=await readFrozenProjectBuild(entry.directory,{backendId,backendRegistry});
    if(frozen.build.buildId!==entry.id||frozen.build.snapshotId!==entry.snapshotId||buildTargetIdentity(frozen.plan)?.objectId!==entry.sceneId) {
      throw fail('runtime_build_invalid','The owned frozen build changed.',422);
    }
    if (frozen.plan.kind === 'project' && request.expectedSnapshotId !== frozen.build.snapshotId)
      throw fail('runtime_case_snapshot_mismatch', 'Select the current frozen project snapshot.', 422);
    if (frozen.plan.kind === 'project' && request.runtimeCaseSceneId !== frozen.plan.entrySceneId)
      throw fail('runtime_case_scene_mismatch', 'Select the frozen project entry scene.', 422);
    if (frozen.plan.kind !== 'project' && (request.expectedSnapshotId !== undefined || request.runtimeCaseSceneId !== undefined))
      throw fail('runtime_suite_document_request', 'Scene suite runs do not accept project entry bindings.', 400);
    if (frozen.plan.kind === 'project' && (!isProjectControlEntryEligible(frozen.plan)
      || !['project.runtime-case-suite', 'project.runtime-case', 'project.control-replay'].every(cap => adapter.descriptor.capabilities.includes(cap)
        && Array.isArray(frozen.build.backend.capabilities) && frozen.build.backend.capabilities.includes(cap))))
      throw fail('runtime_case_unsupported', 'This project backend does not support entry case suites.', 422);
    const diagnostics=checkExecutionBackendSupport(adapter.descriptor,{operation:'headlessLogic',platform:process.platform,plan:frozen.plan});
    if(diagnostics.length)throw fail(diagnostics[0].code,diagnostics[0].message,422);
    const capture=await captureRuntimeCaseSuite(root,{documentId:request.suiteDocumentId,expectedVersion:request.expectedVersion,plan:entryScenePlan(frozen.plan)});
    if(!adapter.descriptor.capabilities.includes('runtime.control-replay')
      ||capture.cases.some(item=>item.document.case.program.schemaVersion===2)&&!adapter.descriptor.capabilities.includes('runtime.control-replay.instances')) {
      throw fail('runtime_case_unsupported','This backend does not support the suite programs.',422);
    }
    // All member identities, budgets and definitions are detached before a slot
    // is allocated. Competing requests and a concurrent close recheck here.
    if(closed)throw fail('build_service_closed','Build service is closing.',503);
    if(taskBusy())throw fail('build_busy','A build task or tool check is already active.',409);
    if(artifacts.runnable(request.buildId)!==entry)throw fail('build_artifact_missing','This build is no longer available; rebuild the scene.',404);
    const controller=new AbortController(),entries=capture.cases.map(item=>({documentId:item.documentId,title:item.title,
      sourceVersion:item.sourceVersion,state:'queued',executionStatus:null,sessionId:null,checkCount:item.document.case.checks.length,
      reportAvailable:false,passedChecks:0,failedChecks:0,unavailableChecks:0}));
    memberReports.clear();
    previousPlan = null; planWorkspaceId = null; sceneBaseline = null;
    job={id:randomUUID(),kind:'suite',sceneId:entry.sceneId,backendId,buildId:entry.id,snapshotId:entry.snapshotId,
      status:'running',phase:'tool',createdAt:new Date().toISOString(),diagnostics:[],events:[],logs:'',retention:createJobRetention(),plan:null,runtime:null,
      suite:{documentId:capture.documentId,sourceVersion:capture.sourceVersion,sceneObjectId:capture.sceneObjectId,
        entries,summary:summarizeRuntimeCaseSuite(entries.map(row=>row.state))}};
    progressPreview.invalidate();
    active={controller,promise:null};
    active.promise=Promise.resolve().then(()=>runJob({action:'suite-run',buildId:entry.id,capture,frozenPlan:frozen.plan},controller));
    return status();
  }

  async function command(payload) {
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    if (isPreviewRecoveryAction(payload?.action)) return caseOperation(() => progressPreview.recover(payload));
    if (isPreviewTransferAction(payload?.action)) return caseOperation(() => progressPreview.transfer(payload));
    if (payload?.action === 'progress-review') return caseOperation(() => progressPreview.review(payload));
    if (payload?.mode === 'progress' || payload && Object.hasOwn(payload, 'progressReviewId')) {
      payload = capturePreviewProgressRun(payload);
    }
    if (isSceneAuthorDocumentAction(payload?.action)) {
      const result = await sceneAuthorDocuments.command(payload);
      if (payload.action.endsWith('-save')) catalogAt = 0;
      return result;
    }
    const checked = checkBuildRequest(payload);
    payload = checked.payload;
    if (checked.document) return caseOperation(() => routeDocument(checked.document, payload));
    if (payload.action === 'inspect-project' || payload.action === 'select-project') {
      const requestId = payload.buildId, selecting = payload.action === 'select-project';
      if (!uuid(requestId)) throw fail('build_request_invalid', 'Select a recorded backend project.');
      await artifacts.readCatalog();
      if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
      const selectedJob = job;
      const guard = () => {
        if (taskBusy()) throw fail('build_busy', 'A build task or tool check is already active.', 409);
        if (selectedJob !== job) throw fail('backend_project_selection_changed', 'The runtime project selection changed during verification.', 409);
      };
      return caseOperation(async () => {
        const inspection = await artifacts.review(requestId, selecting ? guard : undefined);
        if (selecting) progressPreview.invalidate();
        return selecting ? status() : inspection;
      });
    }
    if (payload.action === 'suite-run') return caseOperation(()=>startSuite(payload));
    if (payload.action === 'suite-report') {
      const request={jobId:payload.jobId,documentId:payload.documentId};
      if(!uuid(request.jobId)||!uuid(request.documentId))throw fail('build_request_invalid','Invalid member report identity.');
      const owner=job;
      if(owner?.id!==request.jobId||owner.kind!=='suite')throw fail('runtime_report_job_missing','This batch is no longer available.',404);
      const row=owner.suite?.entries.find(item=>item.documentId===request.documentId);
      if(!row)throw fail('runtime_report_job_missing','This member does not belong to the current batch.',404);
      const stored=memberReports.get(request.documentId);
      if(row.reportAvailable!==true||!stored)throw fail('runtime_report_not_ready','This member report is not available yet.',409);
      return caseOperation(async()=>{
        const report=await readRuntimeCaseReport(stored.receiptDirectory,stored.pin);
        if(closed)throw fail('build_service_closed','Build service is closing.',503);
        if(job!==owner||memberReports.get(request.documentId)!==stored)throw fail('runtime_report_job_missing','This batch is no longer available.',404);
        if(report.executionStatus!==row.executionStatus)throw fail('runtime_report_changed','The member report changed.',409);
        return report;
      });
    }
    payload = captureBuildTask(payload);
    if (payload.action === 'tool-check') return checkTool();
    if (payload.action === 'inspect') {
      if (!uuid(payload.jobId) || Object.hasOwn(payload, 'instanceId') && !uuid(payload.instanceId)
        || Object.hasOwn(payload, 'objectId') && !uuid(payload.objectId)) throw fail('build_request_invalid', 'Invalid runtime query identity.');
      if (payload.jobId !== job?.id || !['run','suite'].includes(job.kind)) throw fail('runtime_query_job_missing', 'This runtime task is not available.', 404);
      if (!job.runtime) throw fail('runtime_query_unavailable', 'Runtime object observation is not available yet.', 409);
      const selection = { ...(payload.instanceId !== undefined ? { instanceId: payload.instanceId } : {}),
        ...(payload.objectId !== undefined ? { objectId: payload.objectId } : {}) };
      let view;
      try { view = job.targetKind === 'project' ? queryProjectRuntimeObservation(job.runtime, selection)
        : querySceneRuntimeObservation(job.runtime, selection); }
      catch { throw fail('build_request_invalid', 'Invalid runtime query.'); }
      return { ...view, jobId: job.id, buildId: job.buildId, snapshotId: job.snapshotId, backendId: job.backendId, status: job.status };
    }
    if (payload.action === 'cancel') {
      if (!uuid(payload.jobId) || payload.jobId !== job?.id) throw fail('build_job_missing', 'Build task is not available.', 404);
      if (active) { job.phase = 'cancelling'; active.controller.abort(); }
      if (deliveryOperation?.task?.job === job) deliveryOperation.controller.abort();
      return status();
    }
    if (taskBusy()) throw fail('build_busy', 'A build task or tool check is already active.', 409);
    const tool = await toolState();
    if (!tool.supported) throw fail('build_platform_unsupported', 'Project builds are not enabled on this host.', 403);
    if (payload.action !== 'plan' && !tool.available) throw fail('build_tool_required', 'Configure the selected backend tool on the local host before building.', 422);
    const controlBuild = payload.action === 'run' ? artifacts.runnable(payload.buildId) : undefined;
    let replay;
    if (payload.action === 'run') {
      replay = bindBuildRun(payload, { build: controlBuild, descriptor: adapter.descriptor, backendId,
        platform: process.platform, playtest: Boolean(adapter.preparePlaytest) });
      if (replay.physicsReplayCase) payload.physicsReplayCase = replay.physicsReplayCase;
    } else {
      if (Object.hasOwn(payload, 'targetId') === Object.hasOwn(payload, 'sceneId') || !uuid(payload.targetId ?? payload.sceneId)
        || payload.expectedSnapshotId !== undefined && (typeof payload.expectedSnapshotId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(payload.expectedSnapshotId))) {
        throw fail('build_request_invalid', 'Select exactly one target or legacy scene identity and a valid snapshot.');
      }
      try { await readScenes({ refresh: true, selection: payload.selection }); }
      catch (error) {
        if (payload.selection && error.errorCode === 'world_read_conflict') throw buildSelectionConflict();
        throw error;
      }
      const target = scenes.find(scene => scene.id === (payload.targetId ?? payload.sceneId));
      if (!target) throw fail('build_scene_required', 'Select a registered scene or project assembly.', 404);
      if (target.kind === 'project' && payload.targetId === undefined) throw fail('build_request_invalid', 'A project assembly requires targetId.');
      payload.sceneId = target.id;
      if (target.kind === 'project') payload.targetKind = 'project';
      if (payload.action === 'build') {
        const diagnostics = checkExecutionBackendSupport(adapter.descriptor, { operation: 'build', platform: process.platform });
        if (diagnostics.length) throw fail(diagnostics[0].code, diagnostics[0].message, 422);
      }
    }
    // Recheck after await: simultaneous POSTs cannot both acquire the slot.
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    if (taskBusy()) throw fail('build_busy', 'A build task or tool check is already active.', 409);
    const previewGrant = payload.mode === 'progress' ? progressPreview.claim(payload, controlBuild) : null;
    progressPreview.invalidate();
    const { physicsControlProgram, controlProgram, physicsReplayCase, runtimeCase } = replay ?? {};
    const controller = new AbortController();
    memberReports.clear();
    previousPlan = payload.action === 'plan' && job?.kind === 'plan' && job.backendId === backendId
      && planWorkspaceId === workspaceId && job.sceneId === payload.sceneId && job.targetKind === payload.targetKind
      && (!job.selection || !payload.selection || job.selection.worldId === payload.selection.worldId)
      ? captureDiagnosticBaseline(job) : null;
    const previousScenes = previousPlan && previousPlan.jobId === sceneBaseline?.jobId ? sceneBaseline : null;
    sceneBaseline = null;
    planWorkspaceId = payload.action === 'plan' ? workspaceId : null;
    job = { id: randomUUID(), kind: payload.action, sceneId: payload.sceneId || controlBuild.sceneId,
      ...(previousPlan ? { previousPlanJobId: previousPlan.jobId } : {}),
      backendId,
      ...(payload.selection ? { selection: payload.selection } : {}),
      ...((payload.targetKind || controlBuild?.targetKind) === 'project' ? { targetKind: 'project', targetId: payload.sceneId || controlBuild.sceneId } : {}),
      ...(payload.mode === 'playtest' ? { mode: 'playtest' } : {}),
      ...(previewGrant ? { mode: 'progress', progressPreview: createPreviewProgressState(previewGrant.review) } : {}),
      ...(payload.action === 'run' ? { buildId: controlBuild.id, snapshotId: controlBuild.snapshotId } : {}),
      status: 'running', phase: payload.action === 'run' ? 'tool' : 'snapshot', createdAt: new Date().toISOString(),
      diagnostics: [], events: [], logs: '', retention: createJobRetention(), plan: null, runtime: null,
      ...(physicsControlProgram ? { physicsControl: { program: clone(physicsControlProgram),
        sha256: `sha256:${buildHash(canonicalJson(physicsControlProgram))}`, complete: false } } : {}),
      ...(controlProgram || runtimeCase ? { control: { program: clone(controlProgram || runtimeCase.program),
        sha256: `sha256:${buildHash(canonicalJson(controlProgram || runtimeCase.program))}`, samples: [] } } : {}),
      ...(physicsReplayCase ? { physicsVerification: { definition: clone(physicsReplayCase), sha256: `sha256:${buildHash(canonicalJson(physicsReplayCase))}`,
        evaluation: { status: 'incomplete', checks: [] } } } : {}),
      ...(runtimeCase ? { verification: { definition: clone(runtimeCase), sha256: `sha256:${buildHash(canonicalJson(runtimeCase))}`,
        evaluation: clone(evaluateRuntimeCase(controlBuild.controlPlan, runtimeCase, [], { complete: false })) } } : {}) };
    // Start on a microtask after registering the owner; normal HTTP completion
    // does not cancel this task. Reopening the panel resumes observing it.
    active = { controller, promise: null };
    active.promise = Promise.resolve().then(() => runJob(payload, controller, previewGrant, previousScenes));
    return status();
  }

  // Delivery owns the same host task slot through the ZIP writer's final check.
  // Retention cannot prune its source, and close cancels and awaits its streams.
  async function deliveryPlan(payload, signal) {
    signal?.throwIfAborted();
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    if (!enabled || !deliveryEnabled) throw fail('backend_project_delivery_unavailable', 'Project delivery is unavailable on this host.', 403);
    const keys = ['kind', 'buildId', 'expectedSnapshotId', 'expectedManifestSha256'];
    if (!payload || Object.getPrototypeOf(payload) !== Object.prototype || Object.keys(payload).length !== keys.length
      || keys.some(key => !Object.hasOwn(payload, key) || !Object.hasOwn(Object.getOwnPropertyDescriptor(payload, key), 'value'))
      || !['backend-project', PLAYER_KIND].includes(payload.kind) || !uuid(payload.buildId)
      || typeof payload.expectedSnapshotId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(payload.expectedSnapshotId)
      || typeof payload.expectedManifestSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(payload.expectedManifestSha256)) {
      throw fail('build_request_invalid', 'Select a verified backend project delivery.');
    }
    const request = { ...payload };
    if (request.kind === PLAYER_KIND && !playerEnabled) throw fail('player_unsupported', 'This host does not export Linux players.', 422);
    if (taskBusy()) throw fail('build_busy', 'A build task, tool check or delivery is already active.', 409);
    const controller = new AbortController();
    let finish;
    const owner = { controller, promise: new Promise(resolve => { finish = resolve; }) };
    progressPreview.invalidate();
    deliveryOperation = owner;
    const cancel = () => controller.abort(signal.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    let plan;
    const dispose = async () => {
      try {
        owner.task?.reject();
        await plan?.dispose?.();
      } finally {
        signal?.removeEventListener('abort', cancel);
        if (deliveryOperation === owner) deliveryOperation = null;
        finish();
      }
    };
    const preparePlayer = async options => {
      if (options.inspection.project.schemaVersion !== 2) throw fail('player_unsupported', 'Choose a verified Godot assembly.', 422);
      controller.signal.throwIfAborted();
      owner.task = createPlayerTask(options.inspection, controller.signal);
      job = owner.task.job;
      previousPlan = null; planWorkspaceId = null; sceneBaseline = null;
      return planPlayerDelivery({ ...options, scratchRoot: cacheRoot, onPhase: owner.task.onPhase });
    };
    try {
      plan = await artifacts.deliveryPlan(request, controller.signal, request.kind === PLAYER_KIND ? preparePlayer : undefined);
      return { ...plan, signal: controller.signal, dispose,
        ...(owner.task ? { publish: owner.task.publish, reject: owner.task.reject } : {}) };
    } catch (error) {
      owner.task?.reject(error);
      await dispose();
      if (controller.signal.aborted && !signal?.aborted && request.kind === PLAYER_KIND) {
        throw fail('player_cancelled', 'Standalone player preparation was cancelled.', 409);
      }
      throw error;
    }
  }

  const reads = createProjectBuildReads(() => ({ closed, job, previousPlan }));
  const service = { status, ...reads,
    ...(progressPreview.available ? { observePreviewTransfer: progressPreview.observeTransfer, observePreviewRecovery: progressPreview.observeRecovery } : {}),
    command, deliveryPlan, close() {
    if (closePromise) return closePromise;
    closed = true; previousPlan = null; sceneBaseline = null;
    progressPreview.invalidate();
    if (active) { job.phase = 'cancelling'; active.controller.abort(); }
    if (probe) probe.controller.abort();
    if (deliveryOperation) deliveryOperation.controller.abort();
    closePromise = Promise.allSettled([active?.promise, probe?.promise, deliveryOperation?.promise, artifacts.pending(), sceneAuthorDocuments.close(), ...caseOperations]).finally(() => { memberReports.clear();services.delete(service); });
    return closePromise;
  } };
  services.add(service);
  return service;
}
