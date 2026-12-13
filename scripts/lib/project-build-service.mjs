import { captureDiagnosticBaseline, compareDiagnosticBaselines, diagnosticSourceSummary } from '../../engine/build-diagnostic-changes.mjs';
import { captureBuildDiagnostic } from '../../engine/build-diagnostic.mjs';
import { captureDiagnosticIndices } from '../../engine/build-diagnostic-navigation.mjs';
import { captureProjectJobTask, captureProjectJobOutput, captureProjectJobOutputRequest } from '../../engine/project-job-output.mjs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createError } from '../../engine/service-error.mjs';
import { readWorldSnapshot } from '../adapters/node-world-projection.mjs';
import { assertBuildSelection, matchesBuildSelection, buildSelectionConflict, captureBuildSnapshot, buildHash } from '../adapters/node-build-snapshot.mjs';
import { isSavedTargetIdentity } from '../../engine/saved-target.mjs';
import { captureSavedQueryData } from '../../engine/saved-query-data.mjs';
import { buildProject, runProjectBuild, readFrozenProjectBuild, projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { executeRuntimeCaseSuite } from '../adapters/node-runtime-case-suite.mjs';
import { checkExecutionBackendSupport } from '../../engine/backend-capabilities.mjs';
import { DEFAULT_EXECUTION_BACKEND, createExecutionBackendRegistry } from '../adapters/node-execution-backends.mjs';
import { readExecutionToolCandidate, probeExecutionTool } from '../adapters/node-execution-tool-probe.mjs';
import { createExecutionToolStatus } from '../../engine/execution-tool-status.mjs';
import { inspectSceneComposition } from '../../engine/scene-composition-document.mjs';
import { querySceneRuntimeObservation } from '../../engine/scene-runtime-query.mjs';
import { queryProjectRuntimeObservation } from '../../engine/project-runtime-query.mjs';
import { validateSceneControlProgram, validateSceneControlPlan } from '../../engine/scene-control-program.mjs';
import { validateProjectPhysics2DInputReplay } from '../../engine/project-physics2d-input-replay.mjs';
import { validateProjectPhysics2DReplayCase, evaluateProjectPhysics2DReplayCase } from '../../engine/project-physics2d-replay-case.mjs';
import { validateProjectPhysics2DReplayPlan } from '../../engine/project-physics2d-replay-contract.mjs';
import { validateRuntimeCase, validateRuntimeCasePlan, evaluateRuntimeCase } from '../../engine/runtime-verification-case.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { buildTargetIdentity, summarizeBuildTargetPlan, entryScenePlan, isProjectControlEntryEligible } from '../../engine/build-target.mjs';
import { inspectBuildDocument } from '../../engine/build-target-document.mjs';
import { createProjectAssemblyDocumentService } from './project-assembly-documents.mjs';
import { createRuntimeCaseDocumentService } from './runtime-case-documents.mjs';
import { createPhysicsReplayDocumentService } from './physics-replay-documents.mjs';
import { isSceneAuthorDocumentAction } from '../../engine/scene-author-document-contract.mjs';
import { createSceneAuthorDocumentService } from './scene-author-documents.mjs';
import { createPhysicsReplayCaseDocumentService } from './physics-replay-case-documents.mjs';
import { createRuntimeCaseSuiteDocumentService, captureRuntimeCaseSuite } from './runtime-case-suites.mjs';
import { summarizeRuntimeCaseSuite } from '../../engine/runtime-case-suite.mjs';
import { readRuntimeCaseReport } from './runtime-case-reports.mjs';
import { createProjectBuildArtifacts } from './project-build-artifacts.mjs';

const services = new Set();
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const fail = (code, message, status = 400) => createError(status, message, {}, code);
const clone = value => JSON.parse(JSON.stringify(value));
const terminal = new Set(['succeeded', 'failed', 'cancelled', 'timeout']);
const logRetentionLimit = 32768, eventRetentionLimit = 128;
const createJobRetention = () => ({
  logs: { unit: 'utf16-code-units', limit: logRetentionLimit, total: 0, retained: 0, dropped: 0 },
  events: { unit: 'records', limit: eventRetentionLimit, total: 0, retained: 0, dropped: 0 },
});

function retainJobOutput(job, text) {
  const logs = job.logs + text;
  let start = Math.max(0, logs.length - logRetentionLimit);
  // Keep the newest complete characters within the existing UTF-16 budget.
  // A boundary inside a surrogate pair drops both code units, never one half.
  if (start > 0 && logs.charCodeAt(start - 1) >= 0xd800 && logs.charCodeAt(start - 1) <= 0xdbff
    && logs.charCodeAt(start) >= 0xdc00 && logs.charCodeAt(start) <= 0xdfff) start++;
  job.logs = logs.slice(start);
  const retention = job.retention.logs;
  retention.total += text.length; retention.retained = job.logs.length;
  retention.dropped = retention.total - retention.retained;
}

function retainJobEvent(job, event) {
  job.events.push(event);
  if (job.events.length > eventRetentionLimit) job.events.shift();
  const retention = job.retention.events;
  retention.total++; retention.retained = job.events.length;
  retention.dropped = retention.total - retention.retained;
}

export async function stopProjectBuildServices() {
  await Promise.all([...services].map(service => service.close()));
}

// This service owns jobs across HTTP requests. Only the host can select a tool
// or cache root; HTTP receives opaque IDs and never supplies executable paths.
export function createProjectBuildService(root, {
  enabled = process.platform === 'linux', godot = process.env.VIENTO_GODOT_BIN,
  tool = godot, backendId = DEFAULT_EXECUTION_BACKEND, backendRegistry = createExecutionBackendRegistry(), cacheRoot = projectBuildCacheRoot(), onAuthorWrite, deliveryEnabled = false, executionTimeoutMs = Number(process.env.VIENTO_EXECUTION_TIMEOUT_MS || 30000),
} = {}) {
  if (!Number.isSafeInteger(executionTimeoutMs) || executionTimeoutMs < 1 || executionTimeoutMs > 300000) throw fail('build_timeout_invalid', 'Execution phase timeout must be 1–300000 ms.');
  const adapter = backendRegistry.resolve(backendId);
  const assemblyDocuments = createProjectAssemblyDocumentService(root, { onWrite: onAuthorWrite });
  const sceneAuthorDocuments = createSceneAuthorDocumentService(root, {
    onWrite: onAuthorWrite, invalidRequest: () => fail('build_request_invalid', 'Unknown build request field.'),
  });
  const caseDocuments = createRuntimeCaseDocumentService(root, { onWrite: onAuthorWrite });
  const physicsReplayDocuments = createPhysicsReplayDocumentService(root, { onWrite: onAuthorWrite });
  const physicsReplayCaseDocuments = createPhysicsReplayCaseDocumentService(root, { onWrite: onAuthorWrite });
  const suiteDocuments = createRuntimeCaseSuiteDocumentService(root, { onWrite:onAuthorWrite });
  const caseOperations = new Set();
  const caseOperation = async operation => {
    const pending = operation(); caseOperations.add(pending);
    try { return await pending; } finally { caseOperations.delete(pending); }
  };
  let closed = false, closePromise, job = null, active = null;
  // Only the immediately preceding plan may be compared. Keep the detached
  // diagnostic keys private, never the old job, source or execution logs.
  let previousPlan = null, planWorkspaceId = null;
  let probe = null, candidateKey, deliveryOperation = null;
  let toolStatus = createExecutionToolStatus({ backendId, status: 'unchecked' });
  let scenes = [], previewDocuments = [], catalogAt = 0, catalogRead, workspaceId = null, catalogDiagnostic = null;
  const memberReports = new Map();
  const artifacts = createProjectBuildArtifacts(root, {
    cacheRoot, backendId, backendRegistry, descriptor: adapter.descriptor, readFrozen: readFrozenProjectBuild,
    isClosed: () => closed, isHeld: () => Boolean(active || deliveryOperation), getWorkspaceId: () => workspaceId,
    deliveryEnabled: enabled && deliveryEnabled,
  });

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
    return { ...tool, ...verified, assemblyDocuments: enabled, platform: process.platform, backend: clone(adapter.descriptor),
      ...artifacts.status(scenes, tool.supported), previewDocuments: clone(previewDocuments), catalogDiagnostic: clone(catalogDiagnostic),
      job: raw || job === null ? clone(job) : clone({ ...Object.fromEntries(Object.entries(job).filter(([key]) => !['logs', 'events'].includes(key))),
        output: { format: 'viento-project-job-output-reference', schemaVersion: 1 } }) };
  }

  function currentTask() {
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    return captureProjectJobTask(job);
  }
  function assertCurrentJob(jobId) {
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    if (!uuid(jobId) || jobId !== job?.id) throw fail('build_job_missing', 'Build task is not available.', 404);
  }
  function readDiagnostic(jobId, index) {
    assertCurrentJob(jobId);
    return captureBuildDiagnostic(job, index);
  }
  function readComparedPlan(jobId, previousJobId) {
    assertCurrentJob(jobId);
    const current = previousPlan?.jobId === previousJobId && captureDiagnosticBaseline(job);
    const changes = current && compareDiagnosticBaselines(previousPlan, current);
    if (!changes) throw fail('build_diagnostic_changes_unavailable', 'Choose consecutive completed plans for the same target.', 422);
    return { current, changes };
  }
  function readDiagnosticChanges(jobId, previousJobId) {
    return readComparedPlan(jobId, previousJobId).changes;
  }
  function readDiagnosticSources(jobId, previousJobId) {
    const { current, changes } = readComparedPlan(jobId, previousJobId);
    return diagnosticSourceSummary(changes, previousPlan.rows, current.rows);
  }
  function readDiagnosticIndices(jobId, filters) {
    assertCurrentJob(jobId);
    // Choose the comparison without invoking accessors before the engine
    // validates the complete filter record.
    const change = Object.getOwnPropertyDescriptor(filters ?? {}, 'change')?.value;
    const changes = change === 'added' || change === 'remaining'
      ? readDiagnosticChanges(jobId, Object.getOwnPropertyDescriptor(filters, 'previousJobId')?.value) : undefined;
    return captureDiagnosticIndices(job, filters, changes);
  }
  function readOutput(request) {
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    let input;
    try { input = captureProjectJobOutputRequest(request); }
    catch { throw fail('build_request_invalid', 'Invalid build output request.'); }
    if (input.jobId !== job?.id) throw fail('build_job_missing', 'Build task is not available.', 404);
    return captureProjectJobOutput(job, input);
  }

  async function checkTool() {
    if (active || probe || deliveryOperation) throw fail('build_busy', 'A build task or tool check is already active.', 409);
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

  async function runJob(payload, controller) {
    const owner = job;
    const ownedProgress = event => { if (job === owner && active?.controller === controller) progress(event); };
    try {
      let result;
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
        const diagnostics = captured.ok ? [...captured.diagnostics, ...checkExecutionBackendSupport(adapter.descriptor, { operation: 'build', platform: process.platform, plan: captured.plan })] : captured.diagnostics;
        const errors = diagnostics.some(item => item.severity !== 'warning');
        result = { ok: !errors, status: errors ? 'failed' : 'succeeded', diagnostics };
        if (result.ok) job.plan = { snapshotId: captured.snapshotId, ...summarizeBuildTargetPlan(captured.plan) };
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
        result = await runProjectBuild({ buildDirectory: entry.directory, tool, backendId, backendRegistry, signal: controller.signal,
          expectedBuildId:entry.id,expectedSnapshotId:entry.snapshotId,
          headless: payload.mode === 'headless', smoke: payload.mode === 'headless',
          timeoutMs: payload.mode === 'window' ? 300000 : executionTimeoutMs,
          ...(payload.controlProgram !== undefined ? { controlProgram: payload.controlProgram } : {}),
          ...(payload.physicsControlProgram !== undefined ? { physicsControlProgram: payload.physicsControlProgram } : {}),
          ...(payload.physicsReplayCase !== undefined ? { physicsReplayCase: payload.physicsReplayCase } : {}),
          ...(payload.physicsReplaySceneId !== undefined ? { physicsReplaySceneId: payload.physicsReplaySceneId } : {}),
          ...(payload.runtimeCase !== undefined ? { runtimeCase: payload.runtimeCase } : {}),
          ...(payload.runtimeCaseSceneId ? { runtimeCaseSceneId: payload.runtimeCaseSceneId } : {}), onProgress: ownedProgress });
        if (result.record?.runtime) job.runtime = clone(result.record.runtime);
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
      job.status = (payload.runtimeCase || payload.physicsControlProgram || payload.physicsReplayCase || payload.action==='suite-run') && result.record ? result.record.status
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
        const action = item => item.severity === 'warning' && ['build_input_action_unmapped', 'build_input_action_unconfigured'].includes(item.code);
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
      job.phase = 'completed'; job.finishedAt = new Date().toISOString(); active = null;
    }
  }

  async function startSuite(raw) {
    const request={buildId:raw.buildId,suiteDocumentId:raw.suiteDocumentId,expectedVersion:raw.expectedVersion,
      expectedSnapshotId:raw.expectedSnapshotId,runtimeCaseSceneId:raw.runtimeCaseSceneId};
    if(!uuid(request.buildId)||!uuid(request.suiteDocumentId)||typeof request.expectedVersion!=='string'
      ||!/^sha256:[a-f0-9]{64}$/.test(request.expectedVersion))throw fail('runtime_suite_document_request','Select an owned build and a saved suite revision.');
    if(active||probe||deliveryOperation)throw fail('build_busy','A build task or tool check is already active.',409);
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
    if(active||probe||deliveryOperation)throw fail('build_busy','A build task or tool check is already active.',409);
    if(artifacts.runnable(request.buildId)!==entry)throw fail('build_artifact_missing','This build is no longer available; rebuild the scene.',404);
    const controller=new AbortController(),entries=capture.cases.map(item=>({documentId:item.documentId,title:item.title,
      sourceVersion:item.sourceVersion,state:'queued',executionStatus:null,sessionId:null,checkCount:item.document.case.checks.length,
      reportAvailable:false,passedChecks:0,failedChecks:0,unavailableChecks:0}));
    memberReports.clear();
    previousPlan = null; planWorkspaceId = null;
    job={id:randomUUID(),kind:'suite',sceneId:entry.sceneId,backendId,buildId:entry.id,snapshotId:entry.snapshotId,
      status:'running',phase:'tool',createdAt:new Date().toISOString(),diagnostics:[],events:[],logs:'',retention:createJobRetention(),plan:null,runtime:null,
      suite:{documentId:capture.documentId,sourceVersion:capture.sourceVersion,sceneObjectId:capture.sceneObjectId,
        entries,summary:summarizeRuntimeCaseSuite(entries.map(row=>row.state))}};
    active={controller,promise:null};
    active.promise=Promise.resolve().then(()=>runJob({action:'suite-run',buildId:entry.id,capture,frozenPlan:frozen.plan},controller));
    return status();
  }

  async function command(payload) {
    if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
    if (isSceneAuthorDocumentAction(payload?.action)) {
      const result = await sceneAuthorDocuments.command(payload);
      if (payload.action.endsWith('-save')) catalogAt = 0;
      return result;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || !['plan', 'build', 'run', 'cancel', 'inspect', 'inspect-project', 'select-project', 'tool-check', 'case-list', 'case-load', 'case-save', 'physics-replay-list', 'physics-replay-load', 'physics-replay-save', 'physics-case-list', 'physics-case-load', 'physics-case-save', 'suite-list', 'suite-load', 'suite-save', 'suite-run', 'suite-report', 'assembly-list', 'assembly-load', 'assembly-save'].includes(payload.action)) throw fail('build_request_invalid', 'Invalid build action.');
    if (Object.hasOwn(payload, 'selection')) {
      const invalid = () => fail('build_request_invalid', 'Review one registered target with its saved World identity.');
      payload = captureSavedQueryData(payload, invalid);
      if (payload.action !== 'plan' || Object.hasOwn(payload, 'sceneId') || !uuid(payload.targetId)
        || !isSavedTargetIdentity(payload.selection) || payload.targetId !== payload.selection.objectId) throw invalid();
    }
    const allowed = { plan: ['action', 'sceneId', 'targetId', 'selection'], build: ['action', 'sceneId', 'targetId', 'expectedSnapshotId'], run: ['action', 'buildId', 'mode', 'controlProgram', 'physicsControlProgram', 'physicsReplayCase', 'physicsReplaySceneId', 'runtimeCase', 'runtimeCaseSceneId', 'expectedSnapshotId'], cancel: ['action', 'jobId'],
      inspect: ['action', 'jobId', 'instanceId', 'objectId'], 'inspect-project': ['action', 'buildId'], 'select-project': ['action', 'buildId'], 'tool-check': ['action'],
      'physics-case-list': ['action', 'sceneId'], 'physics-case-load': ['action', 'documentId'],
      'physics-case-save': ['action', 'sceneId', 'sceneVersion', 'content', 'documentId', 'expectedVersion', 'sourcePath', 'documentType'],
      'physics-replay-list': ['action', 'sceneId'], 'physics-replay-load': ['action', 'documentId'],
      'physics-replay-save': ['action', 'sceneId', 'sceneVersion', 'content', 'documentId', 'expectedVersion', 'sourcePath', 'documentType'],
      'case-list': ['action', 'sceneId'], 'case-load': ['action', 'documentId'],
      'case-save': ['action', 'sceneId', 'sceneVersion', 'content', 'documentId', 'expectedVersion', 'sourcePath', 'documentType'],
      'suite-list':['action','sceneId'],'suite-load':['action','documentId'],
      'suite-save':['action','sceneId','sceneVersion','content','documentId','expectedVersion','sourcePath','documentType'],
      'suite-run':['action','buildId','suiteDocumentId','expectedVersion','expectedSnapshotId','runtimeCaseSceneId'],
      'assembly-list': ['action'], 'assembly-load': ['action', 'documentId'],
      'assembly-save': ['action', 'worldId', 'baseRevision', 'content', 'documentId', 'expectedVersion', 'sourcePath', 'documentType'],
      'suite-report':['action','jobId','documentId'] }[payload.action];
    if (Object.keys(payload).some(key => !allowed.includes(key))) throw fail('build_request_invalid', 'Unknown build request field.');
    if (payload.action === 'inspect-project' || payload.action === 'select-project') {
      const requestId = payload.buildId, selecting = payload.action === 'select-project';
      if (!uuid(requestId)) throw fail('build_request_invalid', 'Select a recorded backend project.');
      await artifacts.readCatalog();
      if (closed) throw fail('build_service_closed', 'Build service is closing.', 503);
      const selectedJob = job;
      const guard = () => {
        if (active || probe || deliveryOperation) throw fail('build_busy', 'A build task or tool check is already active.', 409);
        if (selectedJob !== job) throw fail('backend_project_selection_changed', 'The runtime project selection changed during verification.', 409);
      };
      return caseOperation(async () => {
        const inspection = await artifacts.review(requestId, selecting ? guard : undefined);
        return selecting ? status() : inspection;
      });
    }
    if (payload.action === 'assembly-list') return caseOperation(() => assemblyDocuments.list());
    if (payload.action === 'assembly-load') return caseOperation(() => assemblyDocuments.load(payload.documentId));
    if (payload.action === 'assembly-save') return caseOperation(async () => {
      const result = await assemblyDocuments.save(payload); catalogAt = 0; return result;
    });
    if (payload.action === 'physics-case-list') return caseOperation(() => physicsReplayCaseDocuments.list(payload.sceneId));
    if (payload.action === 'physics-case-load') return caseOperation(() => physicsReplayCaseDocuments.load(payload.documentId));
    if (payload.action === 'physics-case-save') return caseOperation(() => physicsReplayCaseDocuments.save(payload));
    if (payload.action === 'physics-replay-list') return caseOperation(() => physicsReplayDocuments.list(payload.sceneId));
    if (payload.action === 'physics-replay-load') return caseOperation(() => physicsReplayDocuments.load(payload.documentId));
    if (payload.action === 'physics-replay-save') return caseOperation(() => physicsReplayDocuments.save(payload));
    if (payload.action === 'case-list') return caseOperation(() => caseDocuments.list(payload.sceneId));
    if (payload.action === 'case-load') return caseOperation(() => caseDocuments.load(payload.documentId));
    if (payload.action === 'case-save') return caseOperation(() => caseDocuments.save(payload));
    if (payload.action === 'suite-list') return caseOperation(() => suiteDocuments.list(payload.sceneId));
    if (payload.action === 'suite-load') return caseOperation(() => suiteDocuments.load(payload.documentId));
    if (payload.action === 'suite-save') return caseOperation(() => suiteDocuments.save(payload));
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
    if (Object.hasOwn(payload, 'runtimeCaseSceneId') && (!uuid(payload.runtimeCaseSceneId) || !Object.hasOwn(payload, 'runtimeCase'))) {
      throw fail('runtime_case_scene_mismatch', 'A scene binding requires a runtime case and a valid scene identity.', 422);
    }
    if (Object.hasOwn(payload, 'physicsReplaySceneId') && (!uuid(payload.physicsReplaySceneId) || !Object.hasOwn(payload, 'physicsControlProgram') && !Object.hasOwn(payload, 'physicsReplayCase'))) {
      throw fail('runtime_physics_replay_scene_mismatch', 'A physics replay scene binding requires its input program and a valid scene identity.', 422);
    }
    let controlProgram, runtimeCase, physicsControlProgram, physicsReplayCase;
    if (Object.hasOwn(payload, 'physicsReplayCase')) {
      if (['physicsControlProgram', 'controlProgram', 'runtimeCase'].some(key => Object.hasOwn(payload, key)))
        throw fail('runtime_physics2d_case_invalid', 'Select only one replay or verification program.');
      try { physicsReplayCase = validateProjectPhysics2DReplayCase(payload.physicsReplayCase); }
      catch (error) { throw fail(error.errorCode || 'runtime_physics2d_case_invalid', 'Invalid physics verification case.'); }
      if (payload.mode !== 'headless') throw fail('runtime_physics2d_input_unsupported', 'Physics verification requires headless mode.', 422);
      physicsControlProgram = physicsReplayCase.program;
    }
    if (Object.hasOwn(payload, 'physicsControlProgram')) {
      if (Object.hasOwn(payload, 'controlProgram') || Object.hasOwn(payload, 'runtimeCase'))
        throw fail('runtime_physics2d_input_invalid', 'Select only one replay or verification program.');
      try { physicsControlProgram = validateProjectPhysics2DInputReplay(payload.physicsControlProgram); }
      catch { throw fail('runtime_physics2d_input_invalid', 'Invalid physics input replay program.'); }
      if (payload.mode !== 'headless') throw fail('runtime_physics2d_input_unsupported', 'Physics input replay requires a finite headless run.', 422);
    }
    if (Object.hasOwn(payload, 'runtimeCase')) {
      try { runtimeCase = validateRuntimeCase(payload.runtimeCase); }
      catch (error) { throw fail(error.errorCode || 'runtime_case_invalid', 'Invalid runtime verification case.', error.errorCode === 'runtime_case_limit' ? 422 : 400); }
      if (Object.hasOwn(payload, 'controlProgram')) throw fail('runtime_case_invalid', 'Select either a verification case or a control program.');
      if (payload.mode !== 'headless') throw fail('runtime_case_unsupported', 'Runtime verification requires headless mode.', 422);
    }
    if (Object.hasOwn(payload, 'controlProgram')) {
      try { controlProgram = validateSceneControlProgram(payload.controlProgram); }
      catch (error) {
        throw fail(error.errorCode === 'runtime_control_limit' ? 'runtime_control_limit' : 'runtime_control_invalid',
          'Invalid finite control replay program.', error.errorCode === 'runtime_control_limit' ? 422 : 400);
      }
      if (payload.mode !== 'headless') throw fail('runtime_control_mode', 'Control replay requires headless mode.', 422);
    }
    // Capture request scalars and validated values before awaiting host state.
    // Callers cannot change the job after ownership admission begins.
    payload = { ...payload, ...(controlProgram ? { controlProgram } : {}), ...(runtimeCase ? { runtimeCase } : {}),
      ...(physicsControlProgram && !physicsReplayCase ? { physicsControlProgram } : {}),
      ...(physicsReplayCase ? { physicsReplayCase } : {}) };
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
      return status();
    }
    if (active || probe || deliveryOperation) throw fail('build_busy', 'A build task or tool check is already active.', 409);
    const tool = await toolState();
    if (!tool.supported) throw fail('build_platform_unsupported', 'Project builds are not enabled on this host.', 403);
    if (payload.action !== 'plan' && !tool.available) throw fail('build_tool_required', 'Configure the selected backend tool on the local host before building.', 422);
    const controlBuild = payload.action === 'run' ? artifacts.runnable(payload.buildId) : undefined;
    if (payload.action === 'run') {
      if (!uuid(payload.buildId) || !controlBuild) throw fail('build_artifact_missing', 'This build is no longer available; rebuild the scene.', 404);
      if (!['headless', 'window'].includes(payload.mode)) throw fail('build_request_invalid', 'Invalid runtime mode.');
      const diagnostics = checkExecutionBackendSupport(adapter.descriptor, { operation: payload.mode === 'headless' ? 'headlessLogic' : 'windowPreview', platform: process.platform });
      if (diagnostics.length) throw fail(diagnostics[0].code, diagnostics[0].message, 422);
      if (physicsControlProgram && payload.physicsReplaySceneId && payload.physicsReplaySceneId !== controlBuild.entrySceneId) {
        throw fail('runtime_physics_replay_scene_mismatch', 'The physics replay belongs to a different frozen entry scene.', 422);
      }
      if (physicsControlProgram && !controlBuild.physicsReplayAvailable) {
        throw fail('runtime_physics2d_input_unsupported', 'This frozen project does not support physics input replay.', 422);
      }
      if (physicsControlProgram) {
        try { validateProjectPhysics2DReplayPlan(controlBuild.physicsReplayPlan,
          { backendId, capabilities: adapter.descriptor.capabilities, program: physicsControlProgram }); }
        catch (error) { throw fail(error.errorCode || 'runtime_physics2d_input_unsupported', 'Physics input does not match this frozen build.', 422); }
      }
      if (physicsReplayCase) {
        try { physicsReplayCase = validateProjectPhysics2DReplayCase(physicsReplayCase, controlBuild.physicsReplayPlan); }
        catch (error) { throw fail(error.errorCode || 'runtime_physics2d_case_invalid', 'Physics verification does not match this frozen build.', 422); }
        payload.physicsReplayCase = physicsReplayCase;
      }
      const projectControl = controlBuild.targetKind === 'project';
      if (runtimeCase && projectControl && (controlBuild.planSchemaVersion !== 1
        || !adapter.descriptor.capabilities.includes('project.runtime-case')
        || !adapter.descriptor.capabilities.includes('project.control-replay') || !controlBuild.controlReplayAvailable)) {
        throw fail('runtime_case_unsupported', 'This project build does not support entry-scene runtime verification.', 422);
      }
      if (Object.hasOwn(payload, 'expectedSnapshotId') && (!runtimeCase || !projectControl
        || typeof payload.expectedSnapshotId !== 'string' || payload.expectedSnapshotId !== controlBuild.snapshotId)) {
        throw fail('runtime_case_snapshot_mismatch', 'The verification does not match this frozen project snapshot.', 422);
      }
      if (runtimeCase && projectControl && payload.expectedSnapshotId !== controlBuild.snapshotId) {
        throw fail('runtime_case_snapshot_mismatch', 'Select the frozen project snapshot for verification.', 422);
      }
      if (controlProgram && projectControl && (!adapter.descriptor.capabilities.includes('project.control-replay') || !controlBuild.controlReplayAvailable)) {
        throw fail('runtime_control_unsupported', 'This project build does not support entry-scene control replay.', 422);
      }
      if (controlProgram && (!adapter.descriptor.capabilities.includes('runtime.control-replay')
        || controlProgram.schemaVersion === 2 && !adapter.descriptor.capabilities.includes('runtime.control-replay.instances')
        || ![1, 2].includes(projectControl ? controlBuild.controlPlanSchemaVersion : controlBuild.planSchemaVersion))) {
        throw fail('runtime_control_unsupported', 'This build does not support finite control replay.', 422);
      }
      if (controlProgram) {
        try { controlProgram = validateSceneControlPlan(controlBuild.controlPlan, controlProgram); }
        catch (error) { throw fail(error.errorCode || 'runtime_control_invalid', 'Control replay does not match this frozen build.', 422); }
      }
      if (runtimeCase) {
        if (projectControl ? payload.runtimeCaseSceneId !== controlBuild.controlSceneId
          : payload.runtimeCaseSceneId && payload.runtimeCaseSceneId !== controlBuild.sceneId) {
          throw fail('runtime_case_scene_mismatch', 'The case belongs to a different frozen scene.', 422);
        }
        if (!adapter.descriptor.capabilities.includes('runtime.control-replay')
          || runtimeCase.program.schemaVersion === 2 && !adapter.descriptor.capabilities.includes('runtime.control-replay.instances')) {
          throw fail('runtime_case_unsupported', 'This backend does not support this verification program.', 422);
        }
        try { runtimeCase = validateRuntimeCasePlan(controlBuild.controlPlan, runtimeCase); }
        catch (error) { throw fail(error.errorCode || 'runtime_case_invalid', 'Runtime verification does not match this frozen build.', 422); }
      }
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
    if (active || probe || deliveryOperation) throw fail('build_busy', 'A build task or tool check is already active.', 409);
    const controller = new AbortController();
    memberReports.clear();
    previousPlan = payload.action === 'plan' && job?.kind === 'plan' && job.backendId === backendId
      && planWorkspaceId === workspaceId && job.sceneId === payload.sceneId && job.targetKind === payload.targetKind
      && (!job.selection || !payload.selection || job.selection.worldId === payload.selection.worldId)
      ? captureDiagnosticBaseline(job) : null;
    planWorkspaceId = payload.action === 'plan' ? workspaceId : null;
    job = { id: randomUUID(), kind: payload.action, sceneId: payload.sceneId || controlBuild.sceneId,
      ...(previousPlan ? { previousPlanJobId: previousPlan.jobId } : {}),
      backendId,
      ...(payload.selection ? { selection: payload.selection } : {}),
      ...((payload.targetKind || controlBuild?.targetKind) === 'project' ? { targetKind: 'project', targetId: payload.sceneId || controlBuild.sceneId } : {}),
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
    active.promise = Promise.resolve().then(() => runJob(payload, controller));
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
      || payload.kind !== 'backend-project' || !uuid(payload.buildId)
      || typeof payload.expectedSnapshotId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(payload.expectedSnapshotId)
      || typeof payload.expectedManifestSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(payload.expectedManifestSha256)) {
      throw fail('build_request_invalid', 'Select a verified backend project delivery.');
    }
    const request = { ...payload };
    if (active || probe || deliveryOperation) throw fail('build_busy', 'A build task, tool check or delivery is already active.', 409);
    const controller = new AbortController();
    let finish;
    const owner = { controller, promise: new Promise(resolve => { finish = resolve; }) };
    deliveryOperation = owner;
    const cancel = () => controller.abort(signal.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    const dispose = () => {
      signal?.removeEventListener('abort', cancel);
      if (deliveryOperation === owner) deliveryOperation = null;
      finish();
    };
    try {
      const plan = await artifacts.deliveryPlan(request, controller.signal);
      return { ...plan, signal: controller.signal, dispose };
    } catch (error) { dispose(); throw error; }
  }

  const service = { status, currentTask, readOutput, readDiagnostic, readDiagnosticChanges, readDiagnosticSources, readDiagnosticIndices, command, deliveryPlan, close() {
    if (closePromise) return closePromise;
    closed = true; previousPlan = null;
    if (active) { job.phase = 'cancelling'; active.controller.abort(); }
    if (probe) probe.controller.abort();
    if (deliveryOperation) deliveryOperation.controller.abort();
    closePromise = Promise.allSettled([active?.promise, probe?.promise, deliveryOperation?.promise, artifacts.pending(), sceneAuthorDocuments.close(), ...caseOperations]).finally(() => { memberReports.clear();services.delete(service); });
    return closePromise;
  } };
  services.add(service);
  return service;
}
