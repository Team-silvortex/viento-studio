import { createScenePhysics2DSpaceService } from './scene-physics2d-space-service.mjs';
import { createScriptUsageService } from './script-usage-service.mjs';
import { createSceneAnimationUsageService } from './scene-animation-usage-service.mjs';
import { createScenePhysics2DCreationService } from './scene-physics2d-creation-service.mjs';
import { createSceneAnimationCreationService } from './scene-animation-creation-service.mjs';
import { createSceneAnimationTargetsService } from './scene-animation-targets-service.mjs';
import { createScenePhysics2DTargetsService } from './scene-physics2d-targets-service.mjs';
import { createSceneAudioUsageService } from './scene-audio-usage-service.mjs';
import { createSceneAnimationDirectoryService } from './scene-animation-directory-service.mjs';
import { createSceneAudioDirectoryService } from './scene-audio-directory-service.mjs';
import { createSceneCompositionCreateService } from './scene-composition-create-service.mjs';
import { createSceneBehaviorDirectoryService } from './scene-behavior-directory-service.mjs';
import { createSceneAudioCreationService } from './scene-audio-creation-service.mjs';
import { createStudioWorldReadServices } from './studio-world-read-services.mjs';
import { createSceneBehaviorAuthoringService } from './scene-behavior-authoring-service.mjs';
import {
  EDIT_ROOT_PREFIXES,
  normalizeStandardizeSourceFilter,
  resolveEditableFilePath,
  buildEditableDocIndex,
} from './doc-server.mjs';
import { PROJECT_ROOT, DOCUMENTS_PATH, reloadWorkspaceManifest } from './paths.mjs';
import { readProjectConfiguration, previewProjectTemplate, saveProjectTemplate } from './project-service.mjs';
import { rebuildIndex } from './rebuild-workflow.mjs';
import { clearHeroImageCache } from './image-index.mjs';
import { listMediaAssets, importMediaAsset } from './media-assets.mjs';
import { prepareMediaInsertion } from './media-insertion.mjs';
import { prepareDocumentFields } from './document-field-draft.mjs';
import { userMessage, userMessageText } from './user-message.mjs';
import { createExportService } from './export-service.mjs';
import { createResourcePackageService } from './resource-package-service.mjs';
import {
  makeCapabilitiesPayload,
  API_ERRORS,
  normalizeRebuildRequest,
  normalizeRequestId,
} from './doc-api-contract.mjs';
import { createApiMetrics } from './doc-api-metrics.mjs';
import { createDocumentStore } from '../../engine/document-store.mjs';
import { createError } from '../../engine/service-error.mjs';
import { createNodeDocumentStorage } from '../adapters/node-document-storage.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { readTransactionStatus, readWorldFence, assertWorldFence } from './world-transaction-state.mjs';
import { createSceneAuthorDocumentService } from './scene-author-documents.mjs';
import { sceneAuthoringHost } from '../../engine/scene-authoring-availability.mjs';
import { createProjectBuildService } from './project-build-service.mjs';
import { executionHostConfiguration } from '../adapters/node-execution-tool.mjs';
import { createScenePreviewService } from './scene-preview-service.mjs';
import { createFilmEpisodeService } from './film-episode-service.mjs';
import { createLeselangService } from './leselang-service.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { gameProgressIdentity, validateGameProgressIdentity } from '../../engine/game-progress.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';

const DEFAULT_INDEX_CACHE_TTL_MS = 5000;
let requestSequence = 0;

function createRequestId() {
  requestSequence += 1;
  return normalizeRequestId(`${Date.now()}-${requestSequence}`);
}

function getDefaultIndexCacheTtl(rawTtl) {
  if (typeof rawTtl === 'number' && Number.isFinite(rawTtl) && rawTtl > 0) {
    return rawTtl;
  }
  return DEFAULT_INDEX_CACHE_TTL_MS;
}

function createDocumentService(options = {}) {
  const scriptUsage = createScriptUsageService(PROJECT_ROOT);
  const sceneCompositionCreate = createSceneCompositionCreateService(PROJECT_ROOT);
  const sceneBehaviorAuthoring = createSceneBehaviorAuthoringService(PROJECT_ROOT);
  const sceneAudioCreation = createSceneAudioCreationService(PROJECT_ROOT);
  const sceneAnimationDirectory = createSceneAnimationDirectoryService(PROJECT_ROOT);
  const sceneAudioDirectory = createSceneAudioDirectoryService(PROJECT_ROOT);
  const authoringCapabilities = sceneAuthoringHost();
  const projectBuildEnabled = options.projectBuildEnabled ?? process.platform === 'linux';
  // A disabled Build endpoint still reports its existing unsupported status.
  // Stale backend and timeout preferences must not prevent authoring startup.
  const execution = projectBuildEnabled ? executionHostConfiguration() : { tool: null, executionTimeoutMs: 30000 };
  const { queryWorld, behaviorCreation: sceneBehaviorCreation, behaviorReferences: sceneBehaviorReferenceDirectory } = createStudioWorldReadServices(PROJECT_ROOT,
    { actionHost: { enabled: projectBuildEnabled, execution, authoring: authoringCapabilities } });
  const sceneAudioUsage = createSceneAudioUsageService(PROJECT_ROOT);
  const sceneAnimationUsage = createSceneAnimationUsageService(PROJECT_ROOT);
  const sceneAnimationTargets = createSceneAnimationTargetsService(PROJECT_ROOT);
  const scenePhysics2DSpace = createScenePhysics2DSpaceService(PROJECT_ROOT);
  const scenePhysics2DTargets = createScenePhysics2DTargetsService(PROJECT_ROOT);
  const scenePhysics2DCreation = createScenePhysics2DCreationService(PROJECT_ROOT);
  const sceneAnimationCreation = createSceneAnimationCreationService(PROJECT_ROOT);
  const sceneBehaviorDirectory = createSceneBehaviorDirectoryService(PROJECT_ROOT);
  const commandWorld = createWorldCommandService(PROJECT_ROOT);
  const projectBuild = createProjectBuildService(PROJECT_ROOT, { enabled: projectBuildEnabled, ...execution, onAuthorWrite: invalidateIndexCache, deliveryEnabled: true });
  const exports = createExportService(PROJECT_ROOT, { planBackendProjectDelivery: (payload, signal) => projectBuild.deliveryPlan(payload, signal) });
  const scenePreview = createScenePreviewService(PROJECT_ROOT, { enabled: projectBuildEnabled });
  const resourcePackages = createResourcePackageService(PROJECT_ROOT, { imported: () => { reloadWorkspaceManifest(); invalidateIndexCache(); } });
  const sharedState = options.state || {};
  const state = {
    rebuildInProgress: false,
    editablePrefixes: Array.isArray(options.editablePrefixes) ? options.editablePrefixes : [`${DOCUMENTS_PATH}/`, `docs-standard/${DOCUMENTS_PATH}/`],
    backstoryMergeMode: options.backstoryMergeMode || 'disabled (default)',
    indexCacheTtlMs: getDefaultIndexCacheTtl(options.indexCacheTtlMs),
    indexCache: null,
    indexCacheAt: 0,
    ...sharedState,
  };
  const indexCache = { value: null, fetchedAt: 0 };
  let indexBuildInFlight = null;
  let indexGeneration = 0;
  const requestMetrics = options.requestMetrics || createApiMetrics();
  const { getDocByPath, writeDoc } = createDocumentStore({
    storage: createNodeDocumentStorage({ root: PROJECT_ROOT, resolvePath: resolveEditableFilePath }),
    editablePrefixes: EDIT_ROOT_PREFIXES,
    onWrite: invalidateIndexCache,
  });

  const sceneAuthorDocuments = createSceneAuthorDocumentService(PROJECT_ROOT, {
    onWrite: invalidateIndexCache,
    beforePublish() {
      if (state.rebuildInProgress) throw createError(409, 'Workspace is busy', {}, 'world_write_busy');
    },
  });

  async function executeWorldCommand(payload) {
    if (state.rebuildInProgress) throw createError(409, 'Workspace is busy', {}, 'world_write_busy');
    const result = await commandWorld(payload);
    if (['applied', 'committed', 'rolled-back'].includes(result.status)) invalidateIndexCache();
    return result;
  }
  // A host may bind exactly one explicitly configured progress profile. The
  // ordinary editor grants none by default; VM input cannot choose a path,
  // discover another game's slots or turn progress reads into World writes.
  const progressStore = options.gameProgress ? createGameProgressStore(options.gameProgress) : null;
  const progressIdentity = options.gameProgress ? gameProgressIdentity(options.gameProgress.profile) : null;
  const progressQuery = read => async (identity, request = {}) => {
    if (!progressStore || canonicalJson(validateGameProgressIdentity(identity)) !== canonicalJson(progressIdentity)) {
      throw createError(403, 'This progress identity is not granted by the host.', {}, 'leselang_progress_forbidden');
    }
    return read({ signal: request.signal });
  };
  const filmEpisode = createFilmEpisodeService(PROJECT_ROOT);
  const leselangControl = createLeselangService({ queryWorld, executeWorldCommand, filmEpisode,
    canReadProgress: () => progressStore !== null,
    queryProgressSnapshot: progressQuery(progressStore?.read),
    queryProgressRecovery: progressStore ? progressQuery(progressStore.reviewRecovery) : undefined,
    queryTaskOutput: request => {
      if (request.type === 'current') return projectBuild.currentTask();
      if (request.type === 'diagnostic') return projectBuild.readDiagnostic(request.jobId, request.index);
      if (request.type === 'diagnosticChanges') return projectBuild.readDiagnosticChanges(request.jobId, request.previousJobId);
      if (request.type === 'diagnosticSources') return projectBuild.readDiagnosticSources(request.jobId, request.previousJobId);
      if (request.type === 'diagnosticIndices') {
        const { jobId, previousJobId, change, severity, sourcePath } = request;
        return projectBuild.readDiagnosticIndices(jobId, { previousJobId, change, severity,
          ...(sourcePath === undefined ? {} : { sourcePath }) });
      }
      if (request.type !== 'summary' && request.type !== 'logs') throw new TypeError('Invalid trusted task inspection.');
      return projectBuild.readOutput({ jobId: request.jobId, logAfter: request.logAfter ?? 0, eventAfter: 0,
        logLimit: request.type === 'logs' ? 256 : 0, eventLimit: 0 });
    },
    canReadTasks: () => projectBuildEnabled === true,
    inspectBehaviorCreation: payload => sceneBehaviorCreation.inspect(payload),
    inspectPhysics2DCreation: payload => scenePhysics2DCreation.inspect(payload),
    inspectBehaviorReferences: payload => sceneBehaviorReferenceDirectory.inspect(payload),
    inspectAnimationDirectory: payload => sceneAnimationDirectory.inspect(payload),
    canPropose: () => !state.rebuildInProgress });

  async function getCapabilities() {
    return { ...makeCapabilitiesPayload(state.editablePrefixes, state.backstoryMergeMode), ...authoringCapabilities,
      semanticCommands: [...authoringCapabilities.semanticCommands], resourcePackages: true, scriptUsage: true,
      sceneBehaviorAuthoring: true, sceneBehaviorDirectory: true, sceneAudioDirectory: true, sceneAnimationDirectory: true,
      sceneBehaviorReferences: true, sceneAudioUsage: true, sceneAnimationUsage: true, sceneAnimationTargets: true,
      scenePhysics2DTargets: true, scenePhysics2DSpace: true, projectBuild: projectBuildEnabled,
      scenePreview: projectBuildEnabled, sceneAnimationPreview: projectBuildEnabled, leselangControl: true };
  }

  function getRuntimeConfig() {
    return {
      editablePrefixes: [...state.editablePrefixes],
      backstoryMergeMode: state.backstoryMergeMode,
    };
  }

  function isIndexCacheValid() {
    return indexCache.value !== null && state.indexCacheTtlMs > 0
      && (Date.now() - indexCache.fetchedAt) <= state.indexCacheTtlMs;
  }

  function invalidateIndexCache() {
    indexGeneration += 1;
    indexBuildInFlight = null;
    indexCache.value = null;
    indexCache.fetchedAt = 0;
    clearHeroImageCache();
  }

  async function rebuildIndexCache(generation) {
    const index = await buildEditableDocIndex();
    if (generation === indexGeneration) {
      indexCache.value = index;
      indexCache.fetchedAt = Date.now();
    }
    return index;
  }

  let indexFence;
  async function getDocIndex() {
    const fence = await readWorldFence(PROJECT_ROOT);
    if (indexFence !== fence) { invalidateIndexCache(); indexFence = fence; }
    if (isIndexCacheValid()) {
      return indexCache.value;
    }
    if (indexBuildInFlight) {
      const index = await indexBuildInFlight;
      await assertWorldFence(PROJECT_ROOT, fence);
      return index;
    }

    const building = rebuildIndexCache(indexGeneration).finally(() => {
      if (indexBuildInFlight === building) indexBuildInFlight = null;
    });
    indexBuildInFlight = building;
    const index = await building;
    await assertWorldFence(PROJECT_ROOT, fence);
    return index;
  }

  function getHealth() {
    const health = {
      ok: true,
      status: state.rebuildInProgress ? 'degraded' : 'healthy',
      timestamp: new Date().toISOString(),
      uptimeMs: Number.isFinite(process.uptime())
        ? Math.round(process.uptime() * 1000)
        : 0,
      rebuildInProgress: Boolean(state.rebuildInProgress),
      indexCacheAt: indexCache.fetchedAt,
      indexCacheMissed: indexCache.value === null,
      backstoryMergeMode: state.backstoryMergeMode,
      editablePrefixes: [...state.editablePrefixes],
      requestMetrics: getRequestMetricsSnapshot(),
    };
    return health;
  }

  function startRequest(route, method) {
    const requestId = createRequestId();
    if (requestMetrics && typeof requestMetrics.startRequest === 'function') {
      return {
        ...requestMetrics.startRequest(route, method),
        requestId,
      };
    }
    return {
      requestId,
      route,
      method,
      startedAtPerf: process.hrtime.bigint(),
      routeBucket: {
        count: 0,
        errorCount: 0,
        totalResponseTimeMs: 0,
        lastStatusCode: 0,
        lastDurationMs: 0,
        lastAt: 0,
      },
    };
  }

  function finishRequest(trace, statusCode) {
    if (requestMetrics && typeof requestMetrics.finishRequest === 'function') {
      requestMetrics.finishRequest(trace, statusCode);
    }
  }

  function getRequestMetricsSnapshot() {
    if (requestMetrics && typeof requestMetrics.getSnapshot === 'function') {
      return requestMetrics.getSnapshot();
    }
    return {
      startedAt: new Date().toISOString(),
      activeRequests: 0,
      totalRequests: 0,
      errorRequests: 0,
      successRequests: 0,
      averageResponseMs: 0,
      statusCodes: {},
      routes: {},
    };
  }

  async function runRebuild(rawPayload = {}) {
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)
      || ['source', 'path'].some((key) => rawPayload[key] !== undefined && typeof rawPayload[key] !== 'string')
      || ['runStandardize', 'runBuild'].some((key) => rawPayload[key] !== undefined && typeof rawPayload[key] !== 'boolean')) {
      throw createError(400, 'invalid rebuild request', {}, API_ERRORS.badPath);
    }
    const rebuildRequest = normalizeRebuildRequest(rawPayload);
    const sourceFilter = normalizeStandardizeSourceFilter(rebuildRequest.source);
    if (sourceFilter === null) throw createError(400, API_ERRORS.badPath, {}, API_ERRORS.badPath);
    if (state.rebuildInProgress) {
      throw createError(409, API_ERRORS.rebuildInProgress, {}, API_ERRORS.rebuildInProgress);
    }

    state.rebuildInProgress = true;
    try {
      const result = await rebuildIndex({
        backstoryMode: state.backstoryMergeMode,
        sourceFilter,
        runStandardize: rebuildRequest.runStandardize,
        runBuild: rebuildRequest.runBuild,
      });
      invalidateIndexCache();
      return { result, sourceFilter };
    } finally {
      state.rebuildInProgress = false;
    }
  }

  function getDiagnosticSnapshot() {
    const requestMetricsSnapshot = getRequestMetricsSnapshot();
    return {
      rebuildInProgress: Boolean(state.rebuildInProgress),
      indexCacheAt: indexCache.fetchedAt,
      indexCacheMissed: indexCache.value === null,
      backstoryMergeMode: state.backstoryMergeMode,
      requestCount: requestMetricsSnapshot.totalRequests || 0,
      requestMetrics: requestMetricsSnapshot,
    };
  }

  async function saveProject(payload) {
    if (state.rebuildInProgress) throw createError(409, API_ERRORS.rebuildInProgress);
    state.rebuildInProgress = true;
    try {
      const result = await saveProjectTemplate(PROJECT_ROOT, payload);
      reloadWorkspaceManifest();
      invalidateIndexCache();
      try { await rebuildIndex({ runStandardize: true, runBuild: true }); }
      catch (error) {
        result.indexWarningMessage = userMessage`配置已保存，索引更新失败，请重新构建：${error.payload?.userMessage || error.message}`;
        result.indexWarning = userMessageText(result.indexWarningMessage);
      }
      return result;
    } finally { state.rebuildInProgress = false; }
  }

  return {
    projectBuild,
    sceneAuthorDocuments,
    scenePreview,
    sceneBehaviorAuthoring,
    sceneBehaviorCreation,
    sceneAudioCreation,
    sceneAudioDirectory,
    filmEpisode,
    sceneBehaviorReferenceDirectory,
    sceneAnimationDirectory,
    sceneAudioUsage,
    sceneAnimationUsage,
    scriptUsage,
    sceneAnimationTargets,
    scenePhysics2DTargets,
    scenePhysics2DSpace,
    sceneAnimationCreation,
    scenePhysics2DCreation,
    sceneBehaviorDirectory,
    sceneCompositionCreate,
    queryWorld,
    async transactionStatus() {
      const { pending, receipt } = await readTransactionStatus(PROJECT_ROOT);
      return { pending, receipt };
    },
    executeWorldCommand,
    leselangControl,
    getProject: () => readProjectConfiguration(PROJECT_ROOT),
    previewProject: (payload) => previewProjectTemplate(reloadWorkspaceManifest(), payload),
    saveProject,
    exports,
    resourcePackages,
    getMediaAssets: () => listMediaAssets(PROJECT_ROOT),
    importMediaAsset: (request, name) => importMediaAsset(PROJECT_ROOT, request, name),
    prepareMediaInsertion: (payload) => prepareMediaInsertion(PROJECT_ROOT, payload),
    prepareDocumentFields: (payload) => prepareDocumentFields(PROJECT_ROOT, payload),
    getCapabilities,
    getRuntimeConfig,
    getDocIndex,
    getDocByPath,
    writeDoc,
    runRebuild,
    getHealth,
    startRequest,
    finishRequest,
    getRequestMetricsSnapshot,
    invalidateIndexCache,
    getDiagnosticSnapshot,
  };
}

export {
  createDocumentService,
  createError,
  DEFAULT_INDEX_CACHE_TTL_MS,
};
