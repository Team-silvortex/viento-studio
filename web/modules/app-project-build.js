import { setupSceneAuthorTools } from './app-scene-author-tools.js';
import { progressMarkup, setupProjectProgressPreview } from './app-project-progress.js';
import { playtestMarkup, renderProjectPlaytest } from './app-project-playtest.js';
import { errorLabels, phaseLabels, kindLabels, statusLabels, capabilityLabels, toolReasonLabels } from './project-build-labels.js';
import { runInputMarkup, setupProjectRunInputs } from './app-project-run-inputs.js';
import { setupProjectJobOutput } from './app-project-job-output.js';
import { validateProjectPauseObservation } from '../../engine/project-pause-observation.mjs';
import { setupProjectPhysicsObservation } from './app-project-physics-observation.js';
import { setupProjectAnimationTargetReview } from './app-project-animation-target-review.js';
import { setupProjectAnimationStateEntryObservation } from './app-project-animation-state-entry-observation.js';
import { setupProjectAnimationStateObservation } from './app-project-animation-state-observation.js';
import { setupProjectAnimationCompletionObservation } from './app-project-animation-completion-observation.js';
import { setupProjectAnimationObservation } from './app-project-animation-observation.js';
import { setupProjectAudioObservation } from './app-project-audio-observation.js';
import { setupProjectEventObservation } from './app-project-event-observation.js';
import { setupProjectEventPositionsObservation } from './app-project-event-positions-observation.js';
import { setupProjectEventReview } from './app-project-event-review.js';
import { setupProjectStateObservation } from './app-project-state-observation.js';
import { setupProjectAssembly } from './app-project-assembly.js';
import { createBuildAssemblyReturn } from '../../engine/project-build-assembly-return.mjs';
import { createBuildReviewSession } from '../../engine/build-review-session.mjs';
import { prepareReviewedScene } from '../../engine/build-scene-review.mjs';
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { setupProjectSceneChanges } from './app-project-scene-changes.js';
import { buildProblemsSnapshot, captureProblemOrigin, createBuildReportNavigation } from '../../engine/build-report-navigation.mjs';
import { setupProjectProblems } from './app-project-problems.js';
import { setupSceneBehaviorLinks } from './app-scene-behavior-links.js';
import { inspectSceneBehaviorDirectory } from './app-scene-inspection.js';
import { t, translatePage, onLanguageChange } from '../i18n/index.js';
import { fetchJsonApiRequest } from './app-services.js';
import { PROJECT_BUILD_API_PATH } from '../../engine/project-build-contract.mjs';
import { setupSceneMaterialize } from './app-scene-materialize.js';
import { setupScenePreview } from './app-scene-preview.js';
import { setupSceneLayout } from './app-scene-layout.js';
import { setupSceneAuthoring } from './app-scene-authoring.js';
import { canExecuteBackend } from '../../engine/backend-capabilities.mjs';
import * as buildObservations from '../../engine/project-build-observations.mjs';
import { validateExecutionToolStatus } from '../../engine/execution-tool-status.mjs';
import { requestProjectBuildDocument, requestExport, checkExport, releaseExport, requestWorldCommand } from './app-doc-service.js';
import { setupRuntimeCaseSuites } from './app-runtime-case-suites.js';
import { setupRuntimeCaseReport } from './app-runtime-case-report.js';
import { setupBackendProjectDelivery } from './app-backend-project-delivery.js';
import { setupBackendProject } from './app-backend-project.js';

export function setupProjectBuild({ sceneFieldVisit, sceneAuthorTools, connectRepair, getContext = () => ({}), getSceneDraft = async () => null, applySceneDraft = async () => ({ applied: false }), getCompositionSource = async () => null, applyCompositionDraft = async () => ({ applied: false }), applyCompositionBatchDraft = async () => ({ applied: false }), applyCompositionFragmentDraft = async () => ({ applied: false }), applyCompositionPlacementDraft = async () => ({ applied: false }), applyCompositionStructureDraft = async () => ({ applied: false }), applyCompositionPlacementsDraft = async () => ({ applied: false }), applyCompositionGroupsDraft = async () => ({ applied: false }), applyCompositionDefinitionsDraft = async () => ({ applied: false }), openSource = () => false, openAuthorSource = () => false, requestScriptCreation, requestInputMapCreation, getReferences, getAudioTracks, getAnimationClips, setBusy = () => {}, applied = async () => {} } = {}) {
  const button = document.getElementById('projectBuildBtn');
  if (!button) return { setAvailable() {} };
  const dialog = document.createElement('dialog');
  dialog.id = 'projectBuildDialog'; dialog.className = 'project-build';
  dialog.setAttribute('aria-labelledby', 'projectBuildTitle');
  dialog.innerHTML = `<header class="build-heading"><div><h2 id="projectBuildTitle"></h2><p id="projectBuildBackend"></p></div>
    <button id="projectBuildClose" type="button" class="doc-btn"></button></header>
    <section id="projectBuildReview" hidden aria-labelledby="projectBuildReviewTarget">
      <h3 id="projectBuildReviewTarget"></h3><p id="projectBuildReviewPath" class="build-monospace"></p>
      <p id="projectBuildReviewEntry"></p>
      <p class="build-hint" data-i18n="仅检查已保存的版本。生成工程和运行游戏需要另行确认。"></p>
    </section>
    <p id="projectBuildNote" class="build-note" data-i18n="从已保存的场景生成独立产物。关闭面板后任务继续，可随时返回查看。"></p>
    <p id="projectBuildCapabilities" class="build-note"></p><p id="projectBuildAvailability" role="status" aria-live="polite"></p>
    <button id="projectBuildToolCheck" type="button" class="doc-btn doc-btn-ghost" data-i18n="检查工具身份" hidden></button>
    <p id="projectBuildCatalogDiagnostic" class="build-note" role="status" hidden data-i18n="工程来源暂时不可读取。可以查看或运行已有构建；恢复来源并刷新后才能检查计划或构建。"></p>
    <p id="projectBuildDraft" class="build-note" hidden data-i18n="请先保存或结束编辑草稿，再检查、构建或运行。当前草稿会保留。"></p>
    <div class="build-scene-picker"><label id="projectBuildSceneLabel" for="projectBuildScene"></label><select id="projectBuildScene"></select>
    <button id="projectBuildRefresh" type="button" class="doc-btn doc-btn-ghost" data-i18n="刷新状态"></button></div>
    <button id="projectBuildAssembly" type="button" class="doc-btn doc-btn-ghost" data-i18n="项目组装" hidden></button>
    <button id="projectBuildAssemblyFromScene" type="button" class="doc-btn doc-btn-ghost" data-i18n="用当前场景创建组装" hidden></button>
    <button id="projectBuildEditScene" type="button" class="doc-btn doc-btn-ghost" data-i18n="编辑场景" hidden></button>
    <button id="projectBuildCreateScene" type="button" class="doc-btn doc-btn-ghost" data-i18n="创建场景" hidden></button>
    <button id="projectBuildMaterialize" type="button" class="doc-btn doc-btn-ghost" data-i18n="从配方创建场景" hidden></button>
    <button id="projectBuildManageBehavior" type="button" class="doc-btn doc-btn-ghost" data-i18n="管理已有行为" hidden></button>
    <button id="projectBuildCreateBehavior" type="button" class="doc-btn doc-btn-ghost" data-i18n="添加场景行为" hidden></button>
    <button id="projectBuildSceneAudio" type="button" class="doc-btn doc-btn-ghost" data-i18n="场景声音设置" hidden></button>
    <button id="projectBuildSceneAnimation" type="button" class="doc-btn doc-btn-ghost" data-i18n="场景动画" hidden></button>
    <button id="projectBuildScenePhysics2D" type="button" class="doc-btn doc-btn-ghost" data-i18n="场景物理" hidden></button>
    <button id="projectBuildSceneCamera2D" type="button" class="doc-btn doc-btn-ghost" data-i18n="运行主相机" hidden></button>
    <button id="projectBuildSceneHUD2D" type="button" class="doc-btn doc-btn-ghost" data-i18n="场景 HUD" hidden></button>
    <p id="projectBuildEmpty" hidden data-i18n="暂无可构建场景。请添加已登记的 viento-scene2d JSON 场景文档。"></p>
    <div id="projectBuildTabs" class="build-tabs" role="tablist" data-i18n-aria-label="场景与构建选项卡" hidden>
      <button id="projectBuildTabPreview" type="button" role="tab" aria-controls="projectBuildPreviewPanel" aria-selected="false" tabindex="-1" data-i18n="场景预览"></button>
      <button id="projectBuildTabBuild" type="button" role="tab" aria-controls="projectBuildTaskPanel" aria-selected="true" tabindex="0" data-i18n="构建任务"></button>
    </div>
    <section id="projectBuildPreviewPanel" role="tabpanel" aria-labelledby="projectBuildTabPreview" hidden></section>
    <section id="projectBuildTaskPanel" role="tabpanel" aria-labelledby="projectBuildTabBuild">
    <div class="build-actions"><button id="projectBuildPlan" type="button" class="doc-btn doc-btn-ghost" data-i18n="检查计划"></button>
    <button id="projectBuildGenerate" type="button" class="doc-btn" data-i18n="构建场景"></button>
    <button id="projectBuildHeadless" type="button" class="doc-btn doc-btn-ghost" data-i18n="无头测试"></button>
    <button id="projectBuildControl" type="button" class="doc-btn doc-btn-ghost" data-i18n="控制回放" hidden></button>
    <button id="projectBuildPhysicsReplay" type="button" class="doc-btn doc-btn-ghost" data-i18n="物理输入回放" hidden></button>
    <button id="projectBuildPhysicsCaseRun" type="button" class="doc-btn doc-btn-ghost" data-i18n="运行物理验收" hidden></button>
    <button id="projectBuildCaseRun" type="button" class="doc-btn doc-btn-ghost" data-i18n="运行验收" hidden></button>
    <button id="projectBuildWindow" type="button" class="doc-btn doc-btn-ghost" data-i18n="窗口预览"></button>
    <button id="projectBuildPlaytest" type="button" class="doc-btn doc-btn-ghost" data-i18n="持续试玩" aria-describedby="projectBuildPlaytestHint" hidden></button>
    <button id="projectBuildCancel" type="button" class="doc-btn doc-btn-ghost" data-i18n="取消任务" hidden></button></div>
    <p id="projectBuildPlaytestHint" class="build-hint" hidden></p>
${playtestMarkup}
${progressMarkup}
${runInputMarkup}
    <p id="projectBuildStatus" role="status" aria-live="polite"></p><p id="projectBuildPauseStatus" class="build-hint" role="status" aria-live="polite" hidden></p><p id="projectBuildError" role="alert" hidden></p>
    <div id="projectBuildBackendProjects"></div>
    <section id="projectBuildPlanSummary" class="build-summary" hidden aria-labelledby="projectBuildPlanTitle"><h3 id="projectBuildPlanTitle" data-i18n="构建计划"></h3><p id="projectBuildPlanCounts"></p><p id="projectBuildBehaviorCounts" hidden></p>
      <section id="projectBuildSceneChanges" class="build-scene-changes" hidden aria-labelledby="projectBuildSceneChangesTitle"></section>
      <p id="projectBuildSnapshot" class="build-monospace"></p></section>
    <p id="projectBuildRunNote" class="build-hint" data-i18n="先检查计划，再构建。测试与预览使用最近成功构建的快照；编辑后需重新构建。无头测试不验证画面。"></p>
    <section id="projectBuildProblems" aria-labelledby="projectBuildDiagnosticsTitle"><h3 id="projectBuildDiagnosticsTitle" data-i18n="构建诊断"></h3><ul id="projectBuildDiagnostics"></ul></section>
    <button id="projectBuildReviewContinue" type="button" class="doc-btn" hidden data-i18n="转到构建与运行"></button>
    <p id="projectBuildEvents" hidden></p>
    <section id="projectBuildRuntimeObjects" class="build-runtime-objects" hidden aria-labelledby="projectBuildRuntimeObjectsTitle"><h3 id="projectBuildRuntimeObjectsTitle" data-i18n="运行对象"></h3>
    <p class="build-hint" data-i18n="只读查看本次运行收到的对象状态与位置样本；控制回放按步骤采样，不代表实时坐标。"></p>
    <p id="projectBuildRuntimeEntryNote" class="build-hint" hidden data-i18n="运行对象来自启动场景；其他成员场景尚未运行。"></p>
    <div id="projectBuildRuntimeProject" hidden><p id="projectBuildRuntimeCurrentScene" class="build-monospace" role="status" aria-live="polite"></p>
    <p id="projectBuildRuntimeScenePending" class="build-hint" hidden data-i18n="等待场景进入；旧场景的位置样本已清空。"></p>
    <details open><summary data-i18n="场景访问记录"></summary><ol id="projectBuildRuntimeVisits"></ol></details></div>
    <p id="projectBuildRuntimePhase" role="status" aria-live="polite"></p>
    <label for="projectBuildRuntimeSearch" data-i18n="查找运行对象"></label><input id="projectBuildRuntimeSearch" type="search" maxlength="512" autocomplete="off" data-i18n-placeholder="按名称、实例或对象标识查找">
    <p id="projectBuildRuntimeCount"></p><p id="projectBuildRuntimeEmpty" hidden></p><ul id="projectBuildRuntimeObjectList"></ul></section>
    <div id="projectSharedState"></div>
    <div id="projectEventTrace"></div>
    <div id="projectEventPositions"></div>
    <div id="projectEventReview"></div>
    <div id="projectAudioCommands"></div>
    <div id="projectPhysicsObservation"></div><div id="projectAnimationCommands"></div><div id="projectAnimationCompletions"></div><div id="projectAnimationTargetReview"></div><div id="projectAnimationStates"></div><div id="projectAnimationStateEntries"></div>
    <section id="projectBuildBehaviorEvents" hidden aria-labelledby="projectBuildBehaviorEventsTitle"><h3 id="projectBuildBehaviorEventsTitle" data-i18n="行为事件"></h3><ul id="projectBuildBehaviorEventList"></ul></section>
    <div class="build-raw"><p id="projectBuildLogRetention" class="build-hint" hidden></p>
    <p id="projectBuildEventRetention" class="build-hint" hidden></p>
    <p id="projectBuildOutputStatus" class="build-hint" role="status" aria-live="polite" hidden></p><button id="projectBuildOutputMore" type="button" class="doc-btn doc-btn-ghost" hidden></button><details id="projectBuildRaw"><summary data-i18n="原始细节与日志"></summary><pre id="projectBuildLogs" tabindex="0" aria-describedby="projectBuildLogRetention projectBuildEventRetention"></pre></details></div></section>`;
  document.body.append(dialog);
  const el = id => dialog.querySelector(`#${id}`);
  let inputs, caseSuites, caseReport, backendProjects, delivery;
  let animationCreationSupported = false;
  let physics2DCreationSupported = false;
  let camera2DSupported = false;
  let hud2DSupported = false;
  let audioCreationSupported = false, assemblyBusy = false;
  let available = false, creationSupported = false, updateSupported = false, behaviorCreationSupported = false, behaviorDirectorySupported = false, behaviorLinksBusy = false, data = null, selected = '', requestBusy = false, timer = null, requestEpoch = 0;
  let toolCheckBusy = false, materializationBusy = false;
  let previewSupported = false, activeTab = 'build';
  const selections = { build: '', preview: '' };
  const reviews = createBuildReviewSession({ captureFilters: id => problems.captureFilters(id) });
  const previewDocuments = () => data?.previewDocuments || (data?.scenes || []).filter(scene => scene.frozenOnly !== true && scene.kind !== 'project').map(scene => ({ ...scene, kind: 'scene' }));
  const documentsForTab = () => activeTab === 'preview' ? previewDocuments() : data?.scenes || [];
  const selectedScene = () => data?.scenes?.find(scene => scene.id === selected);
  const projectTarget = () => buildObservations.projectTarget(data, selected);
  const selectedDocument = () => previewDocuments().find(item => item.id === selected);
  function selectDocument() {
    const documents = documentsForTab();
    if (reviews.active) { selected = reviews.active.body.targetId; return; }
    selected = documents.find(item => item.id === selections[activeTab])?.id
      || documents.find(item => item.sourcePath === getContext().path)?.id || documents[0]?.id || '';
    selections[activeTab] = selected;
  }
  let dialogSession = 0, problemSession = 0, handledCloseSession = -1, sourceNavigationEpoch = 0, pendingSourceFocus = null;
  function beginDialogSession({ resumeReport = false } = {}) {
    dialogSession++; sourceNavigationEpoch++; pendingSourceFocus = null;
    // A verified return keeps the problems view and the source walk, never
    // the previous window's pending requests, focus tickets or other tools.
    if (!resumeReport) problemSession++;
  }
  let errorMessage = '', errorDetails = '', plan = null, planScene = '', planJob = '', invalidatedPlanJob = '', invalidatedSnapshot = '';
  let acceptedBackend = null, planBackend = '';
  const invalidatedBackendJobs = new Set(), invalidatedBuilds = new Set();
  const invalidatedRuntimeJobs = new Set();
  let runtimeOwner = '', runtimeSearch = '', runtimeCardSignature = '';
  const { backendSignature } = buildObservations;
  const buildScope = () => ({ status: data, targetId: selected, backendIdentity: acceptedBackend, invalidatedBuilds, invalidatedRuntimeJobs });
  const matchedBuild = () => buildObservations.matchedBuild(buildScope());
  let outputPulse = 0;
  const jobOutput = setupProjectJobOutput({
    elements: { logs: el('projectBuildLogs'), details: el('projectBuildRaw'), logRetention: el('projectBuildLogRetention'),
      eventRetention: el('projectBuildEventRetention'), eventCount: el('projectBuildEvents'), behaviorSection: el('projectBuildBehaviorEvents'),
      behaviorList: el('projectBuildBehaviorEventList'), status: el('projectBuildOutputStatus'), more: el('projectBuildOutputMore') },
    getContext: () => ({ token: JSON.stringify([dialogSession, acceptedBackend, selected]), pulse: outputPulse,
      visible: available && dialog.open && activeTab === 'build', job: data?.job, errorDetails }),
    request: async (input, { signal }) => {
      const query = Object.entries(input).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
      return (await fetchJsonApiRequest(`${PROJECT_BUILD_API_PATH}?output=1&${query}`, { cache: 'no-store', signal }, 15000, t('读取任务输出'))).payload;
    }, onChange: () => render(), t,
  });
  const backendUnchanged = () => acceptedBackend === backendSignature(data?.backend);
  const supportsExecution = operation => canExecuteBackend(data?.backend, operation, data?.platform);
  const sceneApplied = async result => {
    let refreshError;
    try { await applied(result); } catch (error) { refreshError = error; }
    const createdId = result.object?.id || result.changes?.[0]?.objectId;
    selected = createdId || selected; selections[activeTab] = selected; invalidatedPlanJob = planJob || (data?.job?.kind === 'plan' ? data.job.id : '');
    invalidatedSnapshot = plan?.snapshotId || data?.job?.plan?.snapshotId || ''; plan = null; planScene = '';
    scenePreview.invalidate();
    await refresh(true);
    if (refreshError) throw refreshError;
    if (errorMessage || !data?.scenes.some(scene => scene.id === createdId)) throw new Error(t('场景已创建，但目录或构建列表刷新失败。请刷新核对，勿重复创建。'));
  };
  const sceneMaterializer = setupSceneMaterialize({
    getContext: () => { const context = getContext(); return { ...context,
      busy: (materializationBusy ? context.nonWorldBusy !== false : Boolean(context.busy)) || requestBusy || running() || checkingTool(),
      session: String(dialogSession), visible: dialog.open && activeTab === 'preview', recipeId: selected, sourceToken: context.sceneDraftToken }; },
    setBusy: value => { materializationBusy = value === true; setBusy(value); render(); },
    applied: async result => {
      selections.preview = selected;
      activeTab = 'build';
      await sceneApplied(result);
    },
  });
  const assemblyEditor = typeof setupProjectAssembly === 'function' ? setupProjectAssembly({
    ...(typeof requestInputMapCreation === 'function' ? { requestInputMapCreation } : {}),
    getContext: () => { const context = getContext(); return { ...context,
      busy: (assemblyBusy ? context.nonWorldBusy !== false : Boolean(context.busy)) || requestBusy || running() || checkingTool(),
      session: String(dialogSession), visible: dialog.open && activeTab === 'build', sceneId: !projectTarget() && liveScene() ? selected : '', sourceToken: context.sceneDraftToken }; },
    setBusy: value => { assemblyBusy = value === true; setBusy(value); render(); },
    request: body => requestProjectBuildDocument(body),
    applied: async result => {
      let failure; try { await applied({ status: 'observed', changes: [] }); } catch (error) { failure = error; }
      selected = result.id; selections.build = selected; activeTab = 'build';
      invalidatedPlanJob = planJob || (data?.job?.kind === 'plan' ? data.job.id : '');
      invalidatedSnapshot = plan?.snapshotId || ''; plan = null; planScene = ''; scenePreview.invalidate();
      await refresh(true);
      if (failure) throw failure;
      if (errorMessage || !data?.scenes.some(target => target.id === result.id && target.kind === 'project')) throw Error(t('组装已保存，但构建目录刷新失败。请刷新状态核对。'));
    },
  }) : { open() {}, openForScene() {}, setAvailable() {}, refresh() {} };

  const assemblyReturn = createBuildAssemblyReturn({
    assembly: {
      suspendForInputMap: assemblyEditor.suspendForInputMap,
      resumeFromInputMap: assemblyEditor.resumeFromInputMap,
      discardSuspended: assemblyEditor.discardSuspended,
    },
    context: () => ({
      session: dialogSession, open: dialog.open, build: activeTab === 'build', selected, target: selectedScene(),
      ready: !suspendedBehaviorCreation && !requestBusy && !running() && !checkingTool() && ready(),
      catalog: available && data?.assemblyDocuments === true && !errorMessage && !catalogUnavailable(),
    }),
    open(id) {
      beginDialogSession();
      const session = dialogSession;
      activeTab = 'build'; selected = selections.build = id;
      dialog.showModal(); render();
      return session;
    },
    close() { pendingSourceFocus = null; sourceNavigationEpoch++; dialog.close(); },
    refresh: () => refresh(true),
  });

  let suspendedBehaviorCreation = null;
  function suspendBehaviorCreation(intent) {
    if (suspendedBehaviorCreation || !dialog.open || requestBusy || running() || checkingTool() || !ready()
      || !liveScene() || selected !== intent?.scene?.objectId) return false;
    const ticket = authorTools.suspendForScript?.(intent); if (!ticket) return false;
    const capsule = Object.freeze({}); suspendedBehaviorCreation = { capsule, ticket, sceneId: selected };
    pendingSourceFocus = null; sourceNavigationEpoch++; dialog.close(); return capsule;
  }
  async function resumeBehaviorCreation(capsule, { savedScript = null, isCurrent = () => true } = {}) {
    const suspended = suspendedBehaviorCreation;
    if (!suspended || suspended.capsule !== capsule || dialog.open || !isCurrent() || !ready() || requestBusy || running()) return false;
    beginDialogSession();
    activeTab = 'build'; selected = suspended.sceneId; selections.build = selected;
    dialog.showModal(); render(); await refresh(true);
    if (suspendedBehaviorCreation !== suspended || !dialog.open || !isCurrent() || !ready() || errorMessage
      || !data?.scenes.some(scene => scene.id === suspended.sceneId && scene.frozenOnly !== true)) return false;
    selected = suspended.sceneId; selections.build = selected; render();
    const restored = await authorTools.resumeFromScript?.(suspended.ticket, { savedScript });
    if (restored === true && suspendedBehaviorCreation === suspended) suspendedBehaviorCreation = null;
    return restored === true;
  }
  function discardBehaviorCreation(capsule) {
    const suspended = suspendedBehaviorCreation;
    if (!suspended || suspended.capsule !== capsule || authorTools.discardSuspended?.(suspended.ticket) !== true) return false;
    suspendedBehaviorCreation = null; return true;
  }

  const behaviorLinks = typeof setupSceneBehaviorLinks === 'function' ? setupSceneBehaviorLinks({
    getContext: () => { const context = getContext(); return { ...context,
      busy: (behaviorLinksBusy ? context.nonWorldBusy !== false : Boolean(context.busy)) || requestBusy || data?.job?.status === 'running',
      session: String(dialogSession), sceneId: selected, visible: dialog.open && activeTab === 'build', sourceToken: context.sceneDraftToken }; },
    setBusy: value => { behaviorLinksBusy = value === true; setBusy(value); render(); },
    inspect: payload => inspectSceneBehaviorDirectory(payload), command: payload => requestWorldCommand(payload),
    applied: async result => {
      const sceneId = selected;
      let failure; try { await applied(result || { status: 'observed', changes: [] }); } catch (error) { failure = error; }
      invalidatedPlanJob = planJob || (data?.job?.kind === 'plan' ? data.job.id : '');
      invalidatedSnapshot = plan?.snapshotId || data?.job?.plan?.snapshotId || ''; plan = null; planScene = '';
      scenePreview.invalidate(); await refresh(true);
      if (failure) throw failure;
      if (errorMessage || !data?.scenes.some(scene => scene.id === sceneId)) throw new Error(t('行为已保存，但目录刷新失败。请重新读取工程，勿重复创建。'));
    },
    openSource: (sourcePath, options = {}) => navigateOwnedSource([sourcePath, options], typeof options.isCurrent === 'function' ? options.isCurrent : () => true, openAuthorSource, true),
  }) : { open() {}, setAvailable() {} };

  let cancellation = null, selectionReadPending = false;
  const running = () => data?.job?.status === 'running';
  const mayCancel = () => running() && !requestBusy && typeof data.job.id === 'string' && Boolean(data.job.id)
    && data.job.phase !== 'cancelling' && cancellation?.jobId !== data.job.id
    && (!reviews.active || reviews.owns(data.job));
  const catalogUnavailable = () => data?.catalogDiagnostic?.code === 'build_catalog_unavailable';
  const checkingTool = () => toolCheckBusy || data?.toolStatus?.status === 'checking';
  const mayCheckTool = () => !reviews.active && activeTab === 'build' && available && data?.supported && Boolean(data?.toolStatus)
    && !requestBusy && !running() && !checkingTool() && !inputs?.isBusy() && !caseSuites?.isBusy() && !backendProjects?.isBusy?.() && !delivery?.isBusy();
  const editorReady = () => {
    const context = getContext();
    return context.editable && !context.dirty && !context.creating && !context.busy;
  };
  const ready = () => !reviews.active && available && data?.supported && editorReady();
  const liveScene = () => Boolean(selectedScene() && selectedScene().frozenOnly !== true && !catalogUnavailable());
  const authorTools = (sceneAuthorTools || setupSceneAuthorTools()).connect({
    requestScriptCreation, getReferences, getAudioTracks, getAnimationClips,
    requestDocument: body => requestProjectBuildDocument(body),
    getContext(command) {
      const context = getContext();
      const blocked = requestBusy || running() || checkingTool();
      const previewTool = ['scene.update', 'camera2d.create', 'hud2d.create'].includes(command);
      return { ...context, session: String(dialogSession), sourceToken: context.sceneDraftToken, sceneId: selected,
        visible: dialog.open && available && (activeTab === 'build' || previewTool) && !projectTarget()
          && (command === 'scene.create' ? !catalogUnavailable() : liveScene()),
        busy: blocked || Boolean(context.busy), nonWorldBusy: blocked || Boolean(context.nonWorldBusy) };
    },
    setBusy(value) { setBusy(value); render(); },
    async applied(result, command, sceneId) {
      if (command === 'scene.create' || command === 'scene.update') return sceneApplied(result);
      let failure; try { await applied(result || { status: 'observed', changes: [] }); } catch (error) { failure = error; }
      invalidatedPlanJob = planJob || (data?.job?.kind === 'plan' ? data.job.id : '');
      invalidatedSnapshot = plan?.snapshotId || data?.job?.plan?.snapshotId || ''; plan = null; planScene = '';
      scenePreview.invalidate(); await refresh(true);
      if (failure) throw failure;
      const messages = {
        'audio.create': '声音已保存，但目录刷新失败。请重新读取工程，勿重复创建。',
        'animation.create': '动画已保存，但目录刷新失败。请重新读取工程，勿重复创建。',
        'physics2d.create': '物理声明已保存，但目录刷新失败。请重新读取工程，勿重复创建。',
        'behavior.create': '行为已保存，但目录刷新失败。请重新读取工程，勿重复创建。',
      };
      const expected = command === 'behavior.create' ? result?.changes?.[1]?.objectId : sceneId;
      if (messages[command] && (errorMessage || !data?.scenes.some(scene => scene.id === expected))) throw new Error(t(messages[command]));
    },
    openSource: (sourcePath, options = {}) => navigateOwnedSource([sourcePath, options],
      typeof options.isCurrent === 'function' ? options.isCurrent : () => true, openAuthorSource, true),
  });
  const maySeedAssembly = () => dialog.open && activeTab === 'build' && data?.assemblyDocuments === true
    && typeof assemblyEditor.openForScene === 'function' && !projectTarget() && liveScene()
    && !requestBusy && !running() && !checkingTool() && ready();
  const mayMaterialize = () => previewSupported && creationSupported && activeTab === 'preview'
    && selectedDocument()?.kind === 'composition' && !requestBusy && !running() && !checkingTool() && !catalogUnavailable() && ready();
  const editScene = () => {
    if (updateSupported && liveScene() && !requestBusy && !running() && ready()) authorTools.open('scene.update', selected);
  };
  async function navigateSource(...args) {
    return navigateOwnedSource(args);
  }
  async function navigateOwnedSource(args, isCurrent = () => true, sourceOpener = openSource, guardSource = false) {
    const session = dialogSession, epoch = ++sourceNavigationEpoch;
    const sourceGuard = guardSource ? undefined : args[2]?.isCurrent;
    const owns = () => dialog.open && dialogSession === session && sourceNavigationEpoch === epoch && isCurrent()
      && (sourceGuard === undefined || typeof sourceGuard === 'function' && sourceGuard());
    try {
      if (!owns()) return false;
      const opened = await (guardSource ? sourceOpener(args[0], { ...args[1], isCurrent: owns })
        : sourceOpener(args[0], args[1], { ...args[2], isCurrent: owns }));
      if (!owns()) return false;
      if (opened !== false) {
        if (reviews.active) reviews.active.leave();
        pendingSourceFocus = typeof opened?.focus === 'function' ? { session, epoch, focus: opened.focus } : null;
        dialog.close();
      }
      return opened;
    } catch (error) {
      if (!owns()) return false;
      throw error;
    }
  }
  const canEditDraftLayout = () => {
    const context = getContext(), scene = data?.scenes?.find(item => item.id === selected);
    return Boolean(previewSupported && scene && context.sceneDraftPath === scene.sourcePath && context.sceneDraftWritable
      && context.editable && context.dirty && !context.creating && !context.busy && !requestBusy && !running());
  };
  const sceneAuthoring = setupSceneAuthoring({
    getState: () => {
      const recipe = selectedDocument();
      return { open: dialog.open, session: dialogSession, selected, sourcePath: recipe?.sourcePath,
        previewSupported, previewActive: activeTab === 'preview' && recipe?.kind === 'composition',
        requestBusy, running: running(), context: getContext() };
    },
    getSource: getCompositionSource,
    applyActions: { instance: applyCompositionDraft, positions: applyCompositionBatchDraft,
      fragment: applyCompositionFragmentDraft, placement: applyCompositionPlacementDraft, structure: applyCompositionStructureDraft, placements: applyCompositionPlacementsDraft, groups: applyCompositionGroupsDraft, definitions: applyCompositionDefinitionsDraft },
    onApplied: (result, proposal, owner) => {
      const epoch = ++sourceNavigationEpoch;
      pendingSourceFocus = typeof result.focus === 'function' ? { session: owner.session, epoch, focus: result.focus } : null;
      scenePreview.invalidate(); dialog.close();
    },
  });
  const scenePreview = setupScenePreview({
    container: el('projectBuildPreviewPanel'),
    fieldVisit: sceneFieldVisit && (input => {
      const session = dialogSession, sceneId = selected;
      const owns = () => dialog.open && session === dialogSession && activeTab === 'preview' && previewSupported
        && selected === sceneId && liveScene() && !requestBusy && !running() && !reviews.active
        && input.model.scene.objectId === sceneId && selectedScene()?.sourcePath === input.model.scene.sourcePath;
      if (!owns() || !ready()) return null;
      const visit = sceneFieldVisit(input);
      if (!visit) return null;
      return { preview: visit.preview, apply(receipt, options) {
        const epoch = ++sourceNavigationEpoch;
        const current = () => epoch === sourceNavigationEpoch && owns() && options.isCurrent();
        return visit.apply(receipt, { ...options, isCurrent: current, closeForHandoff() {
          if (!current() || !ready() || !options.closeForHandoff() || !owns() || !ready() || epoch !== sourceNavigationEpoch) return false;
          // The native text edit immediately takes focus after both modal
          // dialogs close. Do not move focus back to the build launcher.
          pendingSourceFocus = { session, epoch, focus() {} };
          dialog.close();
          return !dialog.open && dialogSession === session;
        } });
      } };
    }),
    getContext: () => {
      const context = getContext(), scene = selectedDocument();
      return { ...context, previewKind: scene?.kind, canEditScene: Boolean(updateSupported && liveScene() && !requestBusy && !running() && ready()),
        canEditDraftLayout: canEditDraftLayout(),
        ...sceneAuthoring.previewContext(),
        canPreviewDraft: Boolean(previewSupported && scene && context.sceneDraftPath === scene.sourcePath
          && context.editable && context.dirty && !context.creating && !context.busy) };
    },
    getDraft: async id => {
      const scene = previewDocuments().find(item => item.id === id);
      return scene && selected === id ? getSceneDraft(scene.sourcePath) : null;
    },
    editScene,
    editLayout: input => selectedScene() && !input.model?.composition && input.model?.scene?.objectId === selected ? sceneLayout.open(input) : false,
    editDraftLayout: async input => {
      const session = dialogSession, sceneId = selected, path = input.model?.scene?.sourcePath;
      const owns = () => dialog.open && session === dialogSession && selected === sceneId && canEditDraftLayout()
        && data?.scenes?.some(scene => scene.id === sceneId && scene.sourcePath === path) && input.isCurrent();
      if (input.model?.composition || input.model?.scene?.objectId !== sceneId || !owns()) return false;
      const source = await getSceneDraft(path);
      if (!source || !owns()) return false;
      return sceneLayout.openSource({ ...input, source, isCurrent: owns });
    },
    ...sceneAuthoring.previewActions,
    openSource: navigateSource,
  });
  const sceneLayout = setupSceneLayout({
    getContext: () => ({ ...getContext(), canEditDraftLayout: canEditDraftLayout(), canEditScene: Boolean(updateSupported && liveScene() && !requestBusy && !running() && ready()) }),
    setBusy: value => { setBusy(value); render(); }, applied: sceneApplied,
    applySourceDraft: async (proposal, { isCurrent = () => true, signal } = {}) => {
      const session = dialogSession, sceneId = selected;
      const owns = () => dialog.open && session === dialogSession && selected === sceneId && canEditDraftLayout()
        && data?.scenes?.some(scene => scene.id === sceneId && scene.id === proposal.sceneId && scene.sourcePath === proposal.sourcePath)
        && isCurrent();
      if (!owns()) throw Object.assign(new Error('The selected scene draft changed.'), { errorCode: 'scene_source_layout_conflict' });
      return applySceneDraft(proposal, { isCurrent: owns, signal });
    },
    sourceApplied: () => scenePreview.refreshDraft(),
    reload: () => scenePreview.invalidate(),
  });
  const node = (tag, text, className = '') => { const item = document.createElement(tag); item.textContent = text; item.className = className; return item; };
  const observe = query => available && activeTab === 'build' ? query(buildScope()) : null;
  const runtimeObservation = () => observe(buildObservations.runtimeObservation);
  // A dialog reopen invalidates pending navigation, even for the same run.
  function sessionObservation(query) {
    const result = observe(query);
    return result && { ...result, owner: JSON.stringify([dialogSession, result.sessionOwner]) };
  }
  const physicsObservation = () => sessionObservation(buildObservations.physicsObservation);
  const eventPositionsObservation = () => sessionObservation(buildObservations.eventPositionsObservation);
  const eventPositionsObserver = typeof setupProjectEventPositionsObservation === 'function' ? setupProjectEventPositionsObservation({
    container: el('projectEventPositions'),
    getContext: () => {
      const observed = eventPositionsObservation();
      return { available: Boolean(observed), visible: dialog.open && activeTab === 'build', sessionOwner: observed?.sessionOwner || '',
        navigationOwner: observed?.owner || '' };
    },
  }) : { setSnapshot() {}, refresh() {} };
  const ownsRuntimeSourceContext = () => {
    const context = getContext();
    return dialog.open && !context.dirty && !context.creating;
  };
  // Loading the admitted source makes the editor busy. Keep busy as a click
  // admission check; the host owns its source read, editor token and writes.
  const mayOpenRuntimeSource = () => ownsRuntimeSourceContext() && !getContext().busy;
  const physicsObserver = typeof setupProjectPhysicsObservation === 'function' ? setupProjectPhysicsObservation({
    container: el('projectPhysicsObservation'),
    getContext: () => {
      const observed = physicsObservation();
      return { available: Boolean(observed), visible: dialog.open && activeTab === 'build', sessionOwner: observed?.sessionOwner || '',
        navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource(), canContinueSource: ownsRuntimeSourceContext(),
        sampleOwner: observed ? { backendId: data.backend.id, jobId: data.job.id, buildId: matchedBuild().id,
          snapshotId: matchedBuild().snapshotId, assemblyId: selected } : null };
    },
    onOpen: async (source, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      return navigateOwnedSource([source.sourcePath, source], () => ownsRuntimeSourceContext() && isCurrent());
    },
  }) : { setSnapshot() {}, refresh() {} };
  const stateObservation = typeof setupProjectStateObservation === 'function' ? setupProjectStateObservation({
    container: el('projectSharedState'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource() };
    },
    onOpen: async (origin, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([origin.source.sourcePath, origin.source], owns);
    },
  }) : { setSnapshot() {}, refresh() {} };
  const eventObservation = typeof setupProjectEventObservation === 'function' ? setupProjectEventObservation({
    container: el('projectEventTrace'),
    onReviewEvent: (sequence, { isCurrent }) => isCurrent() && eventReview.selectEvent(sequence),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource() };
    },
    onOpen: async (origin, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([origin.source.sourcePath, origin.source], owns);
    },
  }) : { setSnapshot() {}, refresh() {} };
  const audioObservation = typeof setupProjectAudioObservation === 'function' ? setupProjectAudioObservation({
    container: el('projectAudioCommands'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource() };
    },
    onOpen: async (source, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([source.sourcePath, source], owns);
    },
  }) : { setSnapshot() {}, refresh() {} };
  const animationObservation = typeof setupProjectAnimationObservation === 'function' ? setupProjectAnimationObservation({
    container: el('projectAnimationCommands'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource() };
    },
    onOpen: async (source, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([source.sourcePath, source], owns);
    },
    onReviewTarget: (record, { isCurrent }) => {
      if (!dialog.open || activeTab !== 'build' || !isCurrent()) return false;
      return animationTargetReview.selectRecord(record.kind, record.sequence);
    },
  }) : { setSnapshot() {}, refresh() {} };
  const animationCompletionObservation = typeof setupProjectAnimationCompletionObservation === 'function' ? setupProjectAnimationCompletionObservation({
    container: el('projectAnimationCompletions'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource() };
    },
    onOpen: async (source, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([source.sourcePath, source], owns);
    },
    onReviewTarget: (record, { isCurrent }) => {
      if (!dialog.open || activeTab !== 'build' || !isCurrent()) return false;
      return animationTargetReview.selectRecord(record.kind, record.sequence);
    },
  }) : { setSnapshot() {}, refresh() {} };
  const animationStateObservation = typeof setupProjectAnimationStateObservation === 'function' ? setupProjectAnimationStateObservation({
    container: el('projectAnimationStates'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource() };
    },
    onOpen: async (source, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([source.sourcePath, source], owns);
    },
  }) : { setSnapshot() {}, refresh() {} };
  const animationStateEntryObservation = typeof setupProjectAnimationStateEntryObservation === 'function' ? setupProjectAnimationStateEntryObservation({
    container: el('projectAnimationStateEntries'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '', canOpenSource: mayOpenRuntimeSource(), canContinueSource: ownsRuntimeSourceContext() };
    },
    onOpen: async (source, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([source.sourcePath, source], owns);
    },
  }) : { setObservation() {}, refresh() {} };
  // The host joins independent observation views; neither component reaches
  // into the other component's DOM or owns runtime execution.
  const eventReview = typeof setupProjectEventReview === 'function' ? setupProjectEventReview({
    container: el('projectEventReview'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '',
        canOpenSource: mayOpenRuntimeSource(), canContinueSource: ownsRuntimeSourceContext() };
    },
    onOpen: async (origin, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([origin.source.sourcePath, origin.source], owns);
    },
    onReviewEntry: (sequence, { isCurrent }) => {
      if (!dialog.open || activeTab !== 'build' || !isCurrent()) return false;
      return animationStateEntryObservation.selectEntry?.(sequence) === true;
    },
    onClose: sequence => eventObservation.focusEvent?.(sequence),
  }) : { setObservation() {}, selectEvent() { return false; }, refresh() {} };
  const animationTargetReview = typeof setupProjectAnimationTargetReview === 'function' ? setupProjectAnimationTargetReview({
    container: el('projectAnimationTargetReview'),
    getContext: () => {
      const observed = runtimeObservation();
      return { available: available && Boolean(observed?.members), visible: dialog.open && activeTab === 'build',
        sessionOwner: observed?.sessionOwner || '', navigationOwner: observed?.owner || '',
        canOpenSource: mayOpenRuntimeSource(), canContinueSource: ownsRuntimeSourceContext() };
    },
    onOpen: async (source, { isCurrent }) => {
      if (!mayOpenRuntimeSource() || !isCurrent()) return false;
      const owns = () => ownsRuntimeSourceContext() && isCurrent();
      return navigateOwnedSource([source.sourcePath, source], owns);
    },
    onClose: record => {
      if (record?.kind === 'command') animationObservation.focusRecord?.(record.sequence);
      else if (record?.kind === 'completion') animationCompletionObservation.focusRecord?.(record.sequence);
    },
  }) : { setObservation() {}, selectRecord() { return false; }, refresh() {} };
  function renderRuntimeObjects() {
    physicsObserver.setSnapshot(physicsObservation()?.view || null);
    eventPositionsObserver.setSnapshot(eventPositionsObservation()?.view || null);
    const observation = runtimeObservation(), owner = observation?.owner || '';
    const pauseStatus = el('projectBuildPauseStatus');
    pauseStatus.hidden = true; pauseStatus.textContent = '';
    if (data?.job?.kind === 'run' && data.job.pause && observation?.view.project) {
      try {
        const pause = validateProjectPauseObservation(data.job.pause), project = observation.view.project, visit = project.visits.at(-1);
        const owns = pause.assemblyId === project.assemblyId && pause.current && visit?.phase === 'ready'
          && pause.current.visitIndex === visit.index && pause.current.sceneId === project.activeSceneId;
        if (owns && pause.totalTransitions > 0) {
          const message = pause.phase === 'incomplete' ? '暂停观察未完成；显示的是最后收到的状态。'
            : pause.phase !== 'recording' ? '' : pause.state === 'paused' ? '游戏已暂停；窗口操作与结束仍可用。'
              : pause.state === 'waiting-for-release' ? '正在等待松开已注册的玩法按键，再恢复游戏。'
                : pause.state === 'running' ? '游戏已恢复，继续当前场景访问。' : '';
          pauseStatus.hidden = !message; pauseStatus.textContent = message ? t(message) : '';
        }
      } catch { /* A stale or malformed independent snapshot cannot label the current run. */ }
    }

    animationTargetReview.setObservation(observation?.view.project?.protocolVersion === 11 ? observation.view : null);
    stateObservation.setSnapshot([2, 3, 4, 5, 6, 7, 8, 9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view.project.sharedState : null);
    eventObservation.setSnapshot([3, 4, 5, 6, 7, 8, 9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view.project.events : null);
    audioObservation.setSnapshot([4, 5, 6, 7, 8, 9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view.project.audioCommands : null);
    animationObservation.setSnapshot([5, 6, 7, 8, 9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view.project.animationCommands : null, { protocolVersion: observation?.view.project?.protocolVersion >= 6 ? observation.view.project.protocolVersion : 5 });
    animationCompletionObservation.setSnapshot([7, 8, 9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view.project.animationCompletions : null, { protocolVersion: observation?.view.project?.protocolVersion || 1 });
    animationStateObservation.setSnapshot([8, 9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view.project.animationStates : null, { protocolVersion: observation?.view.project?.protocolVersion || 1 });
    animationStateEntryObservation.setObservation([9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view : null);
    eventReview.setObservation([3, 4, 5, 6, 7, 8, 9, 10, 11].includes(observation?.view.project?.protocolVersion) ? observation.view : null);
    const panel = el('projectBuildRuntimeObjects'), input = el('projectBuildRuntimeSearch'), list = el('projectBuildRuntimeObjectList');
    const ownerChanged = runtimeOwner !== owner;
    if (ownerChanged) { runtimeOwner = owner; runtimeSearch = ''; input.value = ''; runtimeCardSignature = ''; }
    panel.hidden = !observation;
    el('projectBuildRuntimeEntryNote').hidden = !observation?.project;
    el('projectBuildRuntimeEntryNote').textContent = t(observation?.members
      ? '运行对象来自当前场景；访问记录仅记录本次运行，不会切换编辑内容。' : '运行对象来自启动场景；其他成员场景尚未运行。');
    el('projectBuildRuntimeProject').hidden = !observation?.members;
    el('projectBuildRuntimeEmpty').hidden = true;
    if (!observation) {
      runtimeCardSignature = ''; list.replaceChildren(); el('projectBuildRuntimeVisits').replaceChildren();
      el('projectBuildRuntimeCurrentScene').textContent = '';
      el('projectBuildRuntimePhase').textContent = ''; el('projectBuildRuntimeCount').textContent = '';
      return;
    }
    input.setAttribute('placeholder', t('按名称、实例或对象标识查找'));
    const view = observation.view, search = runtimeSearch.trim().toLowerCase();
    const actors = view.actors.filter(actor => [actor.name, actor.instanceId || '', actor.objectId]
      .some(value => value.toLowerCase().includes(search)));
    const phases = { waiting: '等待启动位置样本。', ready: '已收到启动样本；状态变化不会更新位置。', finished: '已收到结束位置样本。' };
    el('projectBuildRuntimePhase').textContent = view.control
      ? t('控制回放：已收到 {0} / {1} 步 · 每步 {2} 秒', view.control.completedSteps, view.control.stepCount, view.control.fixedDelta)
        + ` · ${t(view.phase === 'finished' ? phases.finished : view.phase === 'waiting' ? phases.waiting : '位置显示最近收到的控制步骤样本。')}`
      : t(phases[view.phase]);
    el('projectBuildRuntimeCount').textContent = t('显示 {0} / {1} 个运行对象', actors.length, view.actors.length);
    el('projectBuildRuntimeEmpty').hidden = actors.length > 0;
    el('projectBuildRuntimeEmpty').textContent = t(view.actors.length ? '没有匹配的运行对象。' : '本次运行没有对象。');
    const signature = JSON.stringify([owner, view, observation.members && [...observation.members.values()], search, mayOpenRuntimeSource(), t('运行对象')]);
    // A status poll should not detach a focused source button. Rebuild cards
    // only when observations, search, language or navigation guards change.
    if (runtimeCardSignature === signature) return;
    runtimeCardSignature = signature;
    const focusedRow = ownerChanged ? null : [...list.children].find(item => item.querySelector('.build-runtime-source') === document.activeElement);
    const focusedIdentity = focusedRow?.dataset.instanceId || focusedRow?.dataset.objectId;
    const focusedVisit = !ownerChanged && [...el('projectBuildRuntimeVisits').children].find(item => item.querySelector('button') === document.activeElement)?.dataset.visitIndex;
    list.replaceChildren();
    const visitsList = el('projectBuildRuntimeVisits'); visitsList.replaceChildren();
    if (observation.members) {
      const current = observation.members.get(view.project.activeSceneId), last = view.project.visits.at(-1);
      const pending = !last || last.phase === 'left', index = last ? last.index + (pending ? 1 : 0) : 1;
      el('projectBuildRuntimeCurrentScene').textContent = t('当前场景：{0} · 第 {1} 次访问', current.title || current.sceneId, index);
      el('projectBuildRuntimeScenePending').hidden = !pending;
      const phases = { waiting: '等待场景就绪', ready: '场景运行中', left: '已离开场景', finished: '场景运行结束' };
      for (const visit of view.project.visits) {
        const member = observation.members.get(visit.sceneId), item = node('li', '', 'build-runtime-object');
        item.dataset.visitIndex = String(visit.index); item.dataset.sceneId = visit.sceneId;
        item.append(node('p', t('第 {0} 次 · {1} · {2}', visit.index, member.title || member.sceneId, t(phases[visit.phase]))));
        if (visit.phase === 'left' || visit.phase === 'finished') item.append(node('p', t('本次访问时长：{0} 秒', visit.elapsedSeconds), 'build-runtime-sample'));
        const source = node('button', t('打开场景原文'), 'doc-btn doc-btn-ghost build-runtime-source');
        source.type = 'button'; source.disabled = !mayOpenRuntimeSource();
        source.addEventListener('click', async () => {
          const isCurrent = () => runtimeObservation()?.owner === owner && ownsRuntimeSourceContext();
          if (!mayOpenRuntimeSource() || !isCurrent()) { renderRuntimeObjects(); return; }
          try { await navigateOwnedSource([member.sourcePath, { objectId: member.sceneId, sourcePath: member.sourcePath,
            sourceRevision: member.sourceRevision, propertyPath: '' }], isCurrent); }
          catch { if (isCurrent()) { errorMessage = t('无法打开原文，请返回编辑器查找该文档。'); render(); } }
        });
        item.append(source); visitsList.append(item);
      }
      if (!view.project.visits.length) visitsList.append(node('li', t('尚未进入任何场景。')));
    }
    for (const actor of actors) {
      const item = node('li', '', 'build-runtime-object');
      item.dataset.objectId = actor.objectId;
      if (actor.instanceId) item.dataset.instanceId = actor.instanceId;
      item.append(node('h4', actor.name));
      if (actor.instanceId) item.append(node('p', t('实例标识：{0}', actor.instanceId), 'build-monospace'));
      item.append(node('p', t('对象标识：{0}', actor.objectId), 'build-monospace'));
      item.append(node('p', t('状态：{0}', t(actor.state === 'idle' ? '静止' : actor.state === 'moving' ? '移动中' : '等待状态样本')), 'build-runtime-state'));
      item.append(node('p', actor.position === null ? t('尚未收到位置样本。') : t('位置样本：({0}, {1})', ...actor.position), 'build-runtime-position'));
      const sample = actor.positionSample === null ? '等待启动样本' : actor.positionSample === 'finished' ? '结束样本'
        : actor.positionCurrent ? '启动样本' : '启动样本 · 状态已变化，位置未更新';
      const sampleLabel = actor.positionSample === 'control' ? t(actor.positionCurrent
        ? '控制步骤 {0} 的位置样本' : '控制步骤 {0} 的样本 · 状态已变化，位置未更新', actor.positionStep + 1)
        : actor.positionSample === 'finished' && Number.isSafeInteger(actor.positionStep)
          ? t('结束样本 · 控制步骤 {0}', actor.positionStep + 1) : t(sample);
      item.append(node('p', sampleLabel, 'build-runtime-sample'));
      const source = node('button', t(actor.instanceId ? '打开实例声明' : '打开对象声明'), 'doc-btn doc-btn-ghost build-runtime-source');
      source.type = 'button'; source.disabled = !mayOpenRuntimeSource();
      source.addEventListener('click', async () => {
        const isCurrent = () => runtimeObservation()?.owner === owner && ownsRuntimeSourceContext();
        if (!mayOpenRuntimeSource() || !isCurrent()) { renderRuntimeObjects(); return; }
        try { await navigateOwnedSource([actor.source.sourcePath, actor.source], isCurrent); }
        catch { if (isCurrent()) { errorMessage = t('无法打开原文，请返回编辑器查找该文档。'); render(); } }
      });
      item.append(source); list.append(item);
    }
    if (focusedIdentity) {
      const row = [...list.children].find(item => (item.dataset.instanceId || item.dataset.objectId) === focusedIdentity);
      const source = row?.querySelector('.build-runtime-source');
      if (source && !source.disabled) source.focus();
    } else if (focusedVisit) {
      const source = [...visitsList.children].find(item => item.dataset.visitIndex === focusedVisit)?.querySelector('button');
      if (source && !source.disabled) source.focus();
    }
  }
  const supportsPlaytest = () => projectTarget() && data?.playtest?.timeoutMs > 0 && supportsExecution('windowPreview');
  const mayStart = (action, mode) => activeTab === 'build' && !errorMessage && !requestBusy && !running() && !checkingTool() && !inputs?.isBusy() && !caseSuites?.isBusy() && !backendProjects?.isBusy?.() && !delivery?.isBusy() && ready() && Boolean(selectedScene())
    && (action === 'run' || liveScene())
    && (action === 'plan' || data.available && backendUnchanged() && (action === 'build'
      ? supportsExecution('build') && planBackend === acceptedBackend && planScene === selected && Boolean(plan)
      : action === 'run' && (mode === 'playtest' ? supportsPlaytest() && matchedBuild()?.targetKind === 'project'
        : supportsExecution(mode === 'headless' ? 'headlessLogic' : mode === 'window' ? 'windowPreview' : '') && Boolean(matchedBuild()))));
  const progressPreview = setupProjectProgressPreview(el, {
    context: () => {
      const build = matchedBuild();
      if (!available || !dialog.open || reviews.active || activeTab !== 'build' || data?.progressPreview !== true
        || !projectTarget() || build?.targetKind !== 'project' || !supportsExecution('windowPreview')) return null;
      return { session: dialogSession, build, canStart: mayStart('run', 'window'), job: data.job,
        invalidated: invalidatedRuntimeJobs.has(data.job?.id) };
    },
    review: async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }, 15000, t('审查试玩存档'))).payload,
    run: body => dispatchTask(body),
  });
  const diagnosticLabel = code => errorLabels[code] || (typeof code === 'string' && /^(?:build_|runtime_)?behavior_/.test(code)
    ? '行为绑定或脚本有误，请检查标出的位置和原始日志。' : '构建请求未完成，请刷新状态核对结果。');
  const friendly = code => t(diagnosticLabel(code));
  const repair = connectRepair?.(openReview);
  let memberRead = null;
  const sceneChanges = setupProjectSceneChanges({ container: el('projectBuildSceneChanges'), open: openReviewedScene });

  async function openReviewedScene(jobId, sceneId) {
    if (memberRead || !repair || !canContinueReview() || data.job.id !== jobId) return;
    const owner = reviews.active, controller = new AbortController();
    memberRead = controller;
    const owns = () => memberRead === controller && !controller.signal.aborted && dialog.open
      && reviews.active === owner && available && data?.job?.id === jobId && planJob === jobId
      && !reviews.isRetired(jobId) && backendUnchanged();
    try {
      // Even a clean comparison is historical. Reconfirm both the target
      // and the member before replacing the author's current document.
      if (!await refresh(true, data.job) || !owns() || !canContinueReview()) return;
      const prepared = prepareReviewedScene(owner, data, sceneId, reviews.expectedScenePredecessor(jobId));
      if (!prepared) throw new Error('Scene no longer belongs to this review');
      const { payload } = await fetchJsonApiRequest(WORLD_API_PATH + '?' + new URLSearchParams(prepared.query),
        { signal: controller.signal, cache: 'no-store' }, 45000, t('读取世界'));
      if (!owns() || !canContinueReview()) return;
      const origin = prepared.bind(payload);
      if (!origin) throw new Error('Scene changed');
      const { sourcePath, sourceRevision } = origin.member;
      const lookup = async signal => {
        const query = { ...prepared.query, command: 'object.inspect' };
        const reply = await fetchJsonApiRequest(WORLD_API_PATH + '?' + new URLSearchParams(query),
          { signal, cache: 'no-store' }, 45000, t('读取世界'));
        return owns() ? origin.registration(reply.payload) : null;
      };
      const opened = await navigateOwnedSource([sourcePath, { sourceRevision, verifyBeforeSelect: true,
        objectId: sceneId, lookup }], owns, openAuthorSource, true);
      if (typeof opened?.focus === 'function') repair.begin(origin);
      else if (!opened && owns()) throw new Error('Source not opened');
    } catch {
      if (owns()) {
        reviews.retirePlan(jobId);
        plan = null; planScene = '';
        errorMessage = t('无法确认场景原文，请刷新后重新审查组装。若目录仍显示旧路径，请在编辑模式下选择“刷新预览”。');
      }
    } finally {
      if (memberRead === controller) {
        memberRead = null;
        if (dialog.open && reviews.active === owner) {
          render();
          if (reviews.isRetired(jobId)) el('projectBuildClose').focus();
        }
      }
    }
  }
  const problemContext = () => ({
    status: data, session: problemSession, backendIdentity: acceptedBackend, baselineJobId: reviews.baselineJobId,
    valid: available && !catalogUnavailable() && backendUnchanged() && !invalidatedBackendJobs.has(data?.job?.id)
      && !reviews.isRetired(data?.job?.id),
    inSource: !dialog.open && !document.querySelector('dialog[open]'),
  });
  function reopenReport(report, payload, index) {
    if (!reviews.resume(report)) return false;
    beginDialogSession({ resumeReport: true });
    dialog.dataset.review = report.kind;
    activeTab = 'build'; selected = report.body.targetId;
    dialog.showModal();
    try {
      accept(payload); errorMessage = ''; errorDetails = '';
      render(); problems.focusDiagnostic(report.jobId, index);
      return true;
    } catch (error) {
      dialog.close();
      throw error;
    }
  }
  const problems = setupProjectProblems({
    container: el('projectBuildProblems'),
    getContext: () => {
      const ctx = getContext();
      return { available: available && dialog.open && activeTab === 'build' && !memberRead,
        blocked: !ctx.editable || ctx.dirty || ctx.creating || ctx.busy || requestBusy,
        token: JSON.stringify([problemSession, acceptedBackend, data?.job?.id || '']) };
    },
    async onOpen(row, { isCurrent, indices }) {
      const origin = repair && captureProblemOrigin(row, problemContext());
      const opened = await navigateOwnedSource([row.sourcePath, row, {
        diagnostic: { code: row.code, severity: row.severity, messageKey: row.messageKey, detail: row.detail },
        isCurrent,
      }], isCurrent);
      // A legacy true result can mean that a protected draft stayed open.
      if (origin && typeof opened?.focus === 'function') {
        repair.begin(createBuildReportNavigation(origin, indices, {
          context: problemContext, problems, label: diagnosticLabel, openReport: reopenReport, openSource,
          beginRepair: item => repair.begin(item),
          canResume: () => ready() && !requestBusy && !checkingTool() && !suspendedBehaviorCreation && !assemblyReturn.pending,
          async readStatus({ signal, refresh }) {
            const { payload } = await fetchJsonApiRequest(
              PROJECT_BUILD_API_PATH + (refresh ? '?raw=0&refresh=1' : '?raw=0'),
              { signal, cache: 'no-store' }, refresh ? 45000 : 15000, t('读取构建状态'));
            // A return or file step can discover drift while Build is closed.
            if (refresh && !signal.aborted && origin.session === problemSession && payload?.job?.id === data?.job?.id) {
              reviews.checkSelection(payload);
              if (reviews.isRetired(planJob)) { plan = null; planScene = ''; }
            }
            return payload;
          },
        }));
      }
      return opened;
    },
  });
  function renderProblems(job) {
    if (!job) { problems.setSnapshot(null); return; }
    const transfer = reviews.takeTransfer(job);
    try {
      problems.setSnapshot(buildProblemsSnapshot(job, data.backend.id, diagnosticLabel), {
        backendLabel: data.backend.label, changes: reviews.changes, ...transfer,
        sceneLabel: data.scenes.find(scene => scene.id === job.sceneId)?.title,
      });
    } catch { problems.setSnapshot(null, { invalid: true }); }
  }
  const editorAccess = ({ editable, busy, creating, dirty }) => JSON.stringify([editable, busy, creating, dirty]);
  let renderedAccess;
  function render() {
    translatePage(dialog);
    const context = getContext(), job = data?.job, review = reviews.active;
    renderedAccess = editorAccess(context);
    const active = running();
    el('projectBuildTabs').hidden = !previewSupported || projectTarget();
    el('projectBuildTabs').setAttribute('aria-label', t('场景与构建选项卡'));
    for (const [name, id] of [['preview', 'projectBuildTabPreview'], ['build', 'projectBuildTabBuild']]) {
      el(id).setAttribute('aria-selected', String(activeTab === name)); el(id).tabIndex = activeTab === name ? 0 : -1;
    }
    el('projectBuildTitle').textContent = t(review ? '构建审查' : '构建与运行');
    el('projectBuildClose').textContent = t(!review ? '返回编辑器' : review.fromSource ? '返回原文' : '返回世界与对象');
    el('projectBuildReview').hidden = !review;
    el('projectBuildReviewContinue').hidden = !review || !plan || Boolean(errorMessage);
    const retired = reviews.isRetired(job?.id);
    const noPreviousIssues = job?.plan?.sceneChanges && reviews.changes?.previousCount === 0;
    el('projectBuildProblems').hidden = retired || Boolean(review && !job?.diagnostics?.length && (!job || !reviews.changes || noPreviousIssues));
    if (review) {
      const target = selectedScene();
      el('projectBuildReviewTarget').textContent = t('{0} · {1}', t(review.kind === 'project' ? '项目组装' : '场景'), target?.title || review.title);
      el('projectBuildReviewPath').textContent = review.path;
      const entry = plan?.kind === 'project' && planScene === selected && review.isCurrent() ? plan.entrySceneId : '';
      el('projectBuildReviewEntry').hidden = !entry;
      el('projectBuildReviewEntry').textContent = entry ? t('启动场景：{0}', data.scenes.find(item => item.id === entry)?.title || entry) : '';
      el('projectBuildReviewContinue').disabled = Boolean(memberRead) || !canContinueReview();
    }
    el('projectBuildNote').hidden = activeTab === 'preview';
    el('projectBuildBackend').hidden = activeTab === 'preview' || Boolean(review && !data?.backend);
    el('projectBuildCapabilities').hidden = activeTab === 'preview';
    el('projectBuildAvailability').hidden = activeTab === 'preview';
    el('projectBuildToolCheck').hidden = activeTab === 'preview' || !data?.toolStatus;
    el('projectBuildCatalogDiagnostic').hidden = activeTab === 'preview' || !catalogUnavailable();
    el('projectBuildPreviewPanel').hidden = activeTab !== 'preview';
    el('projectBuildTaskPanel').hidden = activeTab !== 'build';
    scenePreview.setScene(selected);
    scenePreview.setVisible(Boolean(dialog.open && previewSupported && activeTab === 'preview'));
    sceneAuthoring.refresh();
    sceneMaterializer.refresh?.();
    assemblyEditor.setAvailable(available && data?.assemblyDocuments === true);
    assemblyEditor.refresh();
    button.textContent = active ? t('构建与运行 · 进行中') : t('构建与运行');
    button.setAttribute('aria-label', button.textContent);
    button.dataset.running = String(active);
    dialog.setAttribute('aria-busy', String(requestBusy || active || checkingTool()));
    el('projectBuildBackend').textContent = data?.backend ? `${data.backend.label || data.backend.id} · ${data.backend.version || ''}` : t('实验构建后端');
    const abilities = Object.entries(capabilityLabels).filter(([operation]) => supportsExecution(operation)).map(([, label]) => t(label));
    el('projectBuildCapabilities').textContent = abilities.length ? t('已声明能力：{0}', abilities.join(' · ')) : t('尚未声明可用的执行能力。');
    const checkedTool = data?.toolStatus;
    el('projectBuildAvailability').textContent = checkingTool() ? t('正在检查工具身份…')
      : checkedTool?.status === 'ready' ? t('工具身份已确认：{0}。执行时仍会重新核对。', checkedTool.identity.version)
        : toolReasonLabels[checkedTool?.reason || data?.reason] ? t(toolReasonLabels[checkedTool?.reason || data?.reason])
          : checkedTool?.status === 'unchecked' ? t('工具身份尚未检查。') : '';
    el('projectBuildToolCheck').disabled = !mayCheckTool();
    el('projectBuildDraft').hidden = activeTab === 'preview' || !context.dirty && !context.creating;
    const scenes = documentsForTab(), picker = el('projectBuildScene');
    el('projectBuildSceneLabel').textContent = t(activeTab === 'preview' ? '预览文档' : '构建目标');
    // Keep the focused option stable during polling; re-populating a select can close its popup.
    const signature = JSON.stringify(scenes.map(scene => [scene, scene.frozenOnly ? t('仅冻结工程') : '']));
    if (picker.dataset.scenes !== signature) {
      picker.replaceChildren();
      for (const scene of scenes) { const option = node('option', `${scene.kind === 'project' ? t('项目组装') + ' · ' : ''}${scene.title} · ${scene.sourcePath}${scene.frozenOnly ? ` · ${t('仅冻结工程')}` : ''}`); option.value = scene.id; picker.append(option); }
      picker.dataset.scenes = signature;
    }
    picker.value = selected; picker.disabled = Boolean(review) || requestBusy || active || !scenes.length;
    el('projectBuildEmpty').hidden = !data || scenes.length > 0;
    el('projectBuildEmpty').textContent = t(activeTab === 'preview' ? '暂无可预览场景或配方。请添加已登记的场景或场景配方 JSON 文档。' : creationSupported ? '暂无可构建场景。点击创建场景，选择已有对象开始。' : '暂无可构建场景。请添加已登记的 viento-scene2d JSON 场景文档。');
    el('projectBuildRefresh').disabled = requestBusy;
    el('projectBuildAssembly').hidden = activeTab === 'preview' || data?.assemblyDocuments !== true;
    el('projectBuildAssembly').disabled = requestBusy || running() || checkingTool() || !ready() || catalogUnavailable();
    el('projectBuildAssemblyFromScene').hidden = activeTab !== 'build' || data?.assemblyDocuments !== true
      || typeof assemblyEditor.openForScene !== 'function' || projectTarget() || !liveScene();
    el('projectBuildAssemblyFromScene').disabled = !maySeedAssembly();
    el('projectBuildEditScene').hidden = projectTarget() || activeTab === 'preview' || !updateSupported;
    el('projectBuildEditScene').disabled = requestBusy || running() || !ready() || !liveScene();
    el('projectBuildCreateScene').hidden = projectTarget() || activeTab === 'preview' || !creationSupported;
    el('projectBuildCreateScene').disabled = requestBusy || running() || !ready() || catalogUnavailable();
    el('projectBuildMaterialize').hidden = !previewSupported || !creationSupported || activeTab !== 'preview' || selectedDocument()?.kind !== 'composition';
    el('projectBuildMaterialize').disabled = !mayMaterialize();
    el('projectBuildSceneAudio').hidden = projectTarget() || activeTab === 'preview' || !audioCreationSupported;
    el('projectBuildSceneAnimation').hidden = projectTarget() || activeTab === 'preview' || !animationCreationSupported;
    el('projectBuildScenePhysics2D').hidden = projectTarget() || activeTab === 'preview' || !physics2DCreationSupported;
    el('projectBuildSceneCamera2D').hidden = projectTarget() || !camera2DSupported;
    el('projectBuildSceneHUD2D').hidden = projectTarget() || !hud2DSupported;
    el('projectBuildSceneCamera2D').disabled = !camera2DSupported || !liveScene() || !ready() || requestBusy || running() || checkingTool();
    el('projectBuildSceneHUD2D').disabled = !hud2DSupported || !liveScene() || !ready() || requestBusy || running() || checkingTool();
    el('projectBuildSceneAudio').disabled = requestBusy || running() || checkingTool() || !ready() || !liveScene();
    el('projectBuildSceneAnimation').disabled = requestBusy || running() || checkingTool() || !ready() || !liveScene();
    el('projectBuildScenePhysics2D').disabled = requestBusy || running() || checkingTool() || !ready() || !liveScene();
    el('projectBuildManageBehavior').hidden = projectTarget() || activeTab === 'preview' || !behaviorDirectorySupported;
    el('projectBuildManageBehavior').disabled = requestBusy || running() || !ready() || !liveScene();
    el('projectBuildCreateBehavior').hidden = projectTarget() || activeTab === 'preview' || !behaviorCreationSupported;
    el('projectBuildCreateBehavior').disabled = requestBusy || running() || !ready() || !liveScene();
    // Select the draft and its document owner before computing busy/run guards.
  inputs.selectDraft();
    el('projectBuildPlan').disabled = !mayStart('plan');
    el('projectBuildGenerate').textContent = t(projectTarget() ? '构建项目' : '构建场景');
    el('projectBuildGenerate').disabled = !mayStart('build');
    progressPreview.render();
    renderProjectPlaytest(el, {
      enabled: supportsPlaytest(), canStart: mayStart('run', 'playtest'), timeoutMs: data?.playtest?.timeoutMs,
      current: buildObservations.matchedPlaytest(buildScope()),
    });
    el('projectBuildHeadless').disabled = !mayStart('run', 'headless'); el('projectBuildWindow').disabled = !mayStart('run', 'window');
  inputs.render();
    caseSuites?.render();
    el('projectBuildSuites').hidden = projectTarget() && !projectSuiteAvailable();
    el('projectBuildCaseReport').hidden = projectTarget() && !projectSuiteAvailable();
    caseReport?.render();
    backendProjects?.render();
    delivery?.refresh();
    if (data?.projectManagement?.scope === 'host-catalog') el('projectBuildRunNote').textContent = t('新设计先检查计划再构建；历史工程需明确设为运行工程。所有测试、控制与预览使用当前运行工程的冻结快照，无头测试不验证画面。');
    el('projectBuildCancel').hidden = !active;
    el('projectBuildCancel').disabled = !mayCancel();
    const staleTarget = retired && job.sceneId === selected;
    el('projectBuildStatus').textContent = review && errorMessage || staleTarget && !active ? '' : requestBusy ? t('正在读取构建状态…') : job
      ? `${t(job.mode === 'progress' ? '带存档试玩' : job.mode === 'playtest' ? '持续试玩' : kindLabels[job.kind] || '构建任务')} · ${t(statusLabels[job.status] || '进行中')}${active ? ` · ${t(phaseLabels[job.phase] || '任务正在运行…')}` : ''}`
      : t(!selected ? '请选择构建目标。' : projectTarget() ? '构建项目前，请先检查组装工程的计划。' : '构建场景前，请先检查场景计划。');
    const warning = errorMessage || (staleTarget
      ? friendly(review && !review.fromSource ? 'build_selection_conflict' : 'build_input_changed') : '');
    el('projectBuildError').hidden = !warning; el('projectBuildError').textContent = warning;
    const summary = planScene === selected && (!review || !errorMessage && review.isCurrent()) ? plan : null;
    el('projectBuildPlanSummary').hidden = !summary;
    el('projectBuildPlanCounts').textContent = summary ? summary.kind === 'project' ? t('{0} · {1} 个场景 · {2} 个角色 · {3} 个资源', summary.title, summary.sceneCount, summary.actorCount, summary.resourceCount) : t('{0} · {1} 个角色 · {2} 个资源', summary.title, summary.actorCount, summary.resourceCount) : '';
    const hasBehaviorCounts = Number.isSafeInteger(summary?.behaviorBindingCount) && summary.behaviorBindingCount >= 0
      && Number.isSafeInteger(summary?.behaviorSourceCount) && summary.behaviorSourceCount >= 0;
    el('projectBuildBehaviorCounts').hidden = !hasBehaviorCounts;
    el('projectBuildBehaviorCounts').textContent = hasBehaviorCounts ? t('{0} 个行为绑定 · {1} 份行为源码', summary.behaviorBindingCount, summary.behaviorSourceCount) : '';
    el('projectBuildSnapshot').textContent = summary ? t('快照：{0}', summary.snapshotId) : '';
    sceneChanges.render(summary && job?.id === planJob && !retired && !catalogUnavailable() ? job : null, {
      links: Boolean(review && repair), blocked: Boolean(memberRead) || !canContinueReview(),
      previousJobId: reviews.expectedScenePredecessor(job?.id),
    });
    renderProblems(retired ? null : job);
    renderRuntimeObjects();
    jobOutput.render(job, errorDetails);
  }
  function schedule() {
    clearTimeout(timer); timer = null;
    if (selectionReadPending && !requestBusy) {
      selectionReadPending = false;
      if (available && dialog.open && !reviews.active) { void refresh(true); return; }
    }
    if (available && (running() || checkingTool() || delivery?.isPreparingPlayer?.())) timer = setTimeout(() => { timer = null; void refresh(); }, errorMessage ? 3000 : 1000);
  }
  function accept(payload, handoff) {
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.scenes)) throw new Error('Invalid build state');
    if (payload.previewDocuments !== undefined && !Array.isArray(payload.previewDocuments)) throw new Error('Invalid preview documents');
    if (payload.catalogDiagnostic !== undefined && payload.catalogDiagnostic !== null
      && (typeof payload.catalogDiagnostic !== 'object' || Array.isArray(payload.catalogDiagnostic)
        || Object.keys(payload.catalogDiagnostic).length !== 1 || payload.catalogDiagnostic.code !== 'build_catalog_unavailable')) throw new Error('Invalid catalog diagnostic');
    if (payload.toolStatus !== undefined) {
      const checkedTool = validateExecutionToolStatus(payload.toolStatus);
      if (checkedTool.backendId !== payload.backend?.id) throw new Error('Invalid tool backend identity');
      payload = { ...payload, toolStatus: checkedTool };
    }
    reviews.accept(payload, dialog.open, handoff);
    const nextBackend = backendSignature(payload.backend);
    if (acceptedBackend !== null && nextBackend !== acceptedBackend) {
      reviews.resetHistory();
      if (['run', 'suite'].includes(data?.job?.kind) && data.job.id) invalidatedRuntimeJobs.add(data.job.id);
      for (const id of [planJob, data?.job?.kind === 'plan' && data.job.id, !reviews.active && payload.job?.kind === 'plan' && payload.job.id]) if (id) invalidatedBackendJobs.add(id);
      for (const id of [data?.latestBuild?.id, payload.latestBuild?.id]) if (id) invalidatedBuilds.add(id);
      plan = null; planScene = ''; planJob = ''; planBackend = '';
    }
    acceptedBackend = nextBackend; outputPulse++;
    const previous = selected; data = payload; selectDocument();
    if (activeTab === 'build' && previous !== selected) { plan = null; planScene = ''; }
    if (payload.job?.kind === 'plan') {
      if (payload.job.status === 'succeeded' && payload.job.plan && typeof payload.job.id === 'string' && payload.job.id.length > 0
        && payload.job.backendId === payload.backend?.id
        && !invalidatedBackendJobs.has(payload.job.id) && !reviews.isRetired(payload.job.id)
        && (invalidatedPlanJob ? payload.job.id !== invalidatedPlanJob : !invalidatedSnapshot || payload.job.plan.snapshotId !== invalidatedSnapshot)) {
        plan = payload.job.plan; planScene = payload.job.sceneId; planJob = payload.job.id || ''; planBackend = acceptedBackend;
      }
      else if (payload.job.status !== 'running' || reviews.isRetired(payload.job.id)) { plan = null; planScene = ''; }
    }
    if ((payload.job?.diagnostics || []).some(item => ['build_input_changed', 'build_snapshot_conflict', 'build_snapshot_changed'].includes(item.code))) { plan = null; planScene = ''; }
    reviews.observe(payload.job, payload.backend?.id, invalidatedBackendJobs.has(payload.job?.id));
    // A lost cancel reply blocks another click until a valid status read.
    // Acknowledged cancellations stay pinned only to the same running job.
    if (cancellation && (!cancellation.confirmed || !running() || cancellation.jobId !== data.job.id)) cancellation = null;
  }
  function fail(error) {
    const code = error.payload?.errorCode || error.payload?.data?.errorCode || error.errorCode;
    if (code === 'build_selection_conflict') reviews.retirePlan(reviews.active?.priorSelectionId);
    if (reviews.active && code === 'build_review_replaced') {
      data = null; plan = null; planScene = ''; cancellation = null;
    }
    errorMessage = friendly(code || (reviews.active ? 'build_review_unknown' : '')); errorDetails = `${code || 'request_failed'}\n${error.message || ''}`;
    if (['build_input_changed', 'build_snapshot_conflict', 'build_snapshot_changed'].includes(code)) {
      if (plan) reviews.retirePlan(planJob);
      plan = null; planScene = '';
    }
  }
  async function refresh(force = false, handoff = null) {
    if (!available || requestBusy || reviews.active && !reviews.active.jobId) return;
    const epoch = ++requestEpoch; requestBusy = true; render();
    try {
      const { payload } = await fetchJsonApiRequest(force ? `${PROJECT_BUILD_API_PATH}?raw=0&refresh=1` : `${PROJECT_BUILD_API_PATH}?raw=0`, { cache: 'no-store' }, force ? 45000 : 15000, t('读取构建状态'));
      if (epoch !== requestEpoch || selectionReadPending) return;
      accept(payload, handoff); errorMessage = ''; errorDetails = '';
      return true;
    } catch (error) { if (epoch === requestEpoch && !selectionReadPending) fail(error); }
    finally { if (epoch === requestEpoch) { requestBusy = false; render(); schedule(); } }
  }
  async function submit(action, mode, prepare) {
    if (action === 'cancel' ? !mayCancel() : !mayStart(action, mode)) { render(); return; }
    const fields = prepare?.();
    if (prepare && !fields) return;
    clearTimeout(timer); timer = null;
    const body = action === 'cancel' ? { action, jobId: data.job.id }
      : action === 'run' ? { ...fields, action, buildId: matchedBuild().id, mode }
      : { action, ...(projectTarget() ? { targetId: selected } : { sceneId: selected }), ...(action === 'build' ? { expectedSnapshotId: plan.snapshotId } : {}) };
    return dispatchTask(body);
  }
  async function dispatchTask(body) {
    if (body.action === 'plan') { plan = null; planScene = ''; }
    const epoch = ++requestEpoch; requestBusy = true; errorMessage = ''; errorDetails = ''; render();
    try {
      const { payload } = await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 15000, t('提交构建任务'));
      if (epoch !== requestEpoch) return;
      accept(payload);
      if (body.action === 'cancel' && running() && data.job.id === body.jobId) cancellation = { jobId: body.jobId, confirmed: true };
    } catch (error) {
      if (epoch === requestEpoch) {
        fail(error);
        if (body.action === 'cancel' && running()) cancellation = { jobId: body.jobId, confirmed: false };
      }
      // A lost response can still have started a job. Reconcile with GET only.
    } finally {
      if (epoch === requestEpoch) {
        requestBusy = false; render(); schedule();
        if (!reviews.active && errorMessage && !running() && available) timer = setTimeout(() => { timer = null; void refresh(); }, 1000);
      }
    }
  }
  async function checkTool() {
    // A tool identity query never saves or discards author drafts and never
    // consumes the current plan, build or control-program selection.
    if (!mayCheckTool()) { render(); return; }
    clearTimeout(timer); timer = null;
    const epoch = ++requestEpoch; requestBusy = true; toolCheckBusy = true;
    errorMessage = ''; errorDetails = ''; render();
    try {
      const { payload } = await fetchJsonApiRequest(PROJECT_BUILD_API_PATH,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'tool-check' }) },
        15000, t('检查工具身份'));
      if (epoch === requestEpoch) accept(payload);
    } catch (error) { if (epoch === requestEpoch) fail(error); }
    finally {
      if (epoch === requestEpoch) {
        requestBusy = false; toolCheckBusy = false; render(); schedule();
        // Reconcile a lost response with a read, never a duplicate probe.
        if (errorMessage && !running() && !checkingTool() && available) timer = setTimeout(() => { timer = null; void refresh(); }, 1000);
      }
    }
  }
  const documentRequest = label => typeof requestProjectBuildDocument === 'function' ? requestProjectBuildDocument
    : async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body) }, 45000, t(label))).payload;
  inputs = setupProjectRunInputs(el, {
    node, getContext, documentRequest, physicsObservation,
    selectSample: physicsObserver.selectSample?.bind(physicsObserver),
    physicsReplayJob: () => buildObservations.physicsReplayJob(buildScope()),
    canRun: () => mayStart('run', 'headless'), run: prepare => void submit('run', 'headless', prepare), refresh: render,
    read: () => ({ project: projectTarget(), build: matchedBuild(), backend: data?.backend, backendIdentity: acceptedBackend,
      headless: supportsExecution('headlessLogic'), targetId: selected, scene: selectedScene(), job: data?.job,
      plan: planScene === selected ? plan : null, session: dialogSession, open: dialog.open, editing: activeTab === 'build',
      available, offline: catalogUnavailable(), checking: checkingTool(), taskBusy: requestBusy || running() || checkingTool(),
      suiteBusy: caseSuites?.isBusy(), projectBusy: backendProjects?.isBusy?.() || delivery?.isBusy() }),
  });
  const projectSuiteAvailable = inputs.canUseSuites;
  async function runSuite({ suiteDocumentId, expectedVersion }) {
    if (!mayStart('run', 'headless') || !projectSuiteAvailable() || catalogUnavailable()) { render(); return; }
    const body = { action: 'suite-run', buildId: matchedBuild().id, suiteDocumentId, expectedVersion,
      ...(projectTarget() ? { expectedSnapshotId: matchedBuild().snapshotId, runtimeCaseSceneId: matchedBuild().controlSceneId } : {}) };
    clearTimeout(timer); timer = null;
    const epoch = ++requestEpoch; requestBusy = true; errorMessage = ''; errorDetails = ''; render();
    try {
      const payload = typeof requestProjectBuildDocument === 'function' ? await requestProjectBuildDocument(body)
        : (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 15000, t('提交构建任务'))).payload;
      if (epoch === requestEpoch) accept(payload);
    } catch (error) { if (epoch === requestEpoch) fail(error); }
    finally {
      if (epoch === requestEpoch) { requestBusy = false; render(); schedule();
        if (!reviews.active && errorMessage && !running() && available) timer = setTimeout(() => { timer = null; void refresh(); }, 1000); }
    }
  }
  caseReport = setupRuntimeCaseReport({ container: el('projectBuildCaseReport'),
    getState: () => ({ available: available && (!projectTarget() || projectSuiteAvailable()), visible: dialog.open, session: dialogSession,
      sceneId: projectTarget() ? matchedBuild()?.controlSceneId || '' : selectedScene()?.id || '', targetId: selected,
      snapshotId: matchedBuild()?.snapshotId || '', buildId: matchedBuild()?.id || '', backendId: data?.backend?.id || '', job: data?.job }),
    request: documentRequest('读取用例报告'),
  });
  delivery = setupBackendProjectDelivery({
    getContext: () => ({ available: available && data?.projectManagement?.delivery === 'viento-build-delivery-v1', playerTarget: data?.playerTarget, playerTask: data?.job, visible: dialog.open && activeTab === 'build', session: dialogSession,
      sceneId: selectedScene()?.id || '', backendId: data?.backend?.id || '', backendIdentity: acceptedBackend,
      busy: requestBusy || running() || checkingTool() || inputs?.isBusy() || caseSuites?.isBusy() }),
    prepare: (payload, signal) => requestExport(payload, signal),
    checkDownload: (id, signal) => checkExport(id, signal), release: id => releaseExport(id), onChange: () => {
      render();
      if (delivery?.isPreparingPlayer?.() && !timer) schedule();
    },
  });
  backendProjects = setupBackendProject({ container: el('projectBuildBackendProjects'),
    getState: () => ({ available, visible: dialog.open && activeTab === 'build', session: dialogSession,
      sceneId: selectedScene()?.id || '', backendId: data?.backend?.id || '', backendIdentity: acceptedBackend, requestEpoch,
      projects: data?.projects, projectManagement: data?.projectManagement, playerTarget: data?.playerTarget, latestBuild: matchedBuild(),
      busy: requestBusy || running() || checkingTool() || delivery?.isBusy(),
      canSelect: !delivery?.isBusy() && !requestBusy && !running() && !checkingTool() && !inputs?.isBusy() && !caseSuites?.isBusy() }),
    onChange: render,
    onDeliver: (receipt, owner, kind) => delivery.open(receipt, owner, kind),
    onSelect: (status, owner) => {
      if (!dialog.open || activeTab !== 'build' || dialogSession !== owner.session || selected !== owner.sceneId
        || acceptedBackend !== owner.backendIdentity || requestEpoch !== owner.requestEpoch || backendSignature(status.backend) !== acceptedBackend) return false;
      accept(status); render(); return true;
    },
    onSelectSettled: ({ owner, accepted }) => {
      // A detached or stale reply cannot authorize a target. Even a GET
      // already in flight may predate the host switch. Read once after it.
      if (accepted || !available || reviews.active || acceptedBackend !== owner.backendIdentity) return;
      if (requestBusy) selectionReadPending = true;
      else if (dialog.open) void refresh(true);
    },
    request: async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body) }, 15000, t('读取后端工程详情'))).payload,
  });
  caseSuites = setupRuntimeCaseSuites({ container: el('projectBuildSuites'),
    getState: () => ({ ...getContext(), ...inputs.getBinding(), targetId: selected,
      available: available && (!projectTarget() || projectSuiteAvailable()), visible: dialog.open, session: dialogSession,
      active: requestBusy || running() || checkingTool() || inputs?.isBusy(), offline: catalogUnavailable(),
      snapshotId: matchedBuild()?.snapshotId || '', buildId: matchedBuild()?.id || '', backendId: data?.backend?.id || '', canRun: mayStart('run', 'headless') && projectSuiteAvailable(), job: data?.job }),
    request: documentRequest('管理运行验收文档'),
    onRun: runSuite, onInspect: documentId => void caseReport.open(documentId), onChange: render,
  });
  // Review is an explicit plan request. Never pass through the ordinary
  // picker defaults or consume an earlier plan for the same document.
  function openReview(options) {
    const blocked = !available || dialog.open || requestBusy || running() || checkingTool()
      || suspendedBehaviorCreation || assemblyReturn.pending || !editorReady();
    const body = reviews.start(options, { blocked, status: data });
    if (!body) return false;
    clearTimeout(timer); timer = null;
    beginDialogSession();
    dialog.dataset.review = reviews.active.kind;
    activeTab = 'build'; selected = body.targetId;
    data = null; plan = null; planScene = ''; planJob = ''; planBackend = ''; cancellation = null;
    dialog.showModal(); dialog.scrollTop = 0;
    void dispatchTask(body);
    return true;
  }
  // A slow plan can finish after the author starts using the dialog.
  // Keep the recommendation visible without taking over their focus.
  for (const event of ['pointerdown', 'keydown', 'input', 'wheel']) {
    dialog.addEventListener(event, reviews.interact, { capture: true, passive: true });
  }
  function canContinueReview() {
    return dialog.open && available && data?.supported && editorReady() && !requestBusy && !errorMessage && planScene === selected
      && planBackend === acceptedBackend && backendUnchanged() && liveScene()
      && reviews.canContinue({ job: data?.job, targetId: selected, planJob, snapshotId: plan?.snapshotId });
  }
  function endReview() {
    memberRead?.abort(); memberRead = null;
    reviews.end(); delete dialog.dataset.review;
  }
  el('projectBuildReviewContinue').addEventListener('click', async () => {
    if (memberRead || !canContinueReview()) return;
    const owner = reviews.active, next = el('projectBuildReviewContinue');
    const focused = document.activeElement === next;
    const verified = await refresh(true, data.job);
    if (reviews.active !== owner || !dialog.open) return;
    if (!verified || !canContinueReview() || !owner.leave()) {
      if (focused && [next, dialog, document.body].includes(document.activeElement)) el('projectBuildClose').focus();
      return;
    }
    selections.build = selected; endReview(); render();
    el('projectBuildScene').focus();
  });
  button.addEventListener('click', () => { if (available && !dialog.open) {
    if (reviews.active) { requestEpoch++; requestBusy = false; endReview(); }
    beginDialogSession();
    render(); dialog.showModal(); void refresh(true);
  } });
  el('projectBuildAssembly').addEventListener('click', () => { if (data?.assemblyDocuments === true && activeTab === 'build' && !requestBusy && !running() && !checkingTool() && ready() && !catalogUnavailable()) void assemblyEditor.open(projectTarget() && liveScene() ? selected : ''); });
  el('projectBuildAssemblyFromScene').addEventListener('click', () => { if (maySeedAssembly()) void assemblyEditor.openForScene(selected); });
  el('projectBuildEditScene').addEventListener('click', () => { if (!projectTarget()) editScene(); });
  el('projectBuildSceneAudio').addEventListener('click', () => { if (!projectTarget() && audioCreationSupported && activeTab === 'build' && !requestBusy && !running() && !checkingTool() && ready() && liveScene()) void authorTools.open('audio.create', selected); });
  el('projectBuildSceneAnimation').addEventListener('click', () => { if (!projectTarget() && animationCreationSupported && activeTab === 'build' && !requestBusy && !running() && !checkingTool() && ready() && liveScene()) void authorTools.open('animation.create', selected); });
  el('projectBuildScenePhysics2D').addEventListener('click', () => { if (!projectTarget() && physics2DCreationSupported && activeTab === 'build' && !requestBusy && !running() && !checkingTool() && ready() && liveScene()) void authorTools.open('physics2d.create', selected); });
  el('projectBuildSceneCamera2D').addEventListener('click', () => { if (!projectTarget() && camera2DSupported && !requestBusy && !running() && !checkingTool() && ready() && liveScene()) void authorTools.open('camera2d.create', selected); });
  el('projectBuildSceneHUD2D').addEventListener('click', () => { if (!projectTarget() && hud2DSupported && !requestBusy && !running() && !checkingTool() && ready() && liveScene()) void authorTools.open('hud2d.create', selected); });
  el('projectBuildManageBehavior').addEventListener('click', () => { if (!projectTarget() && behaviorDirectorySupported && activeTab === 'build' && !requestBusy && !running() && ready() && liveScene()) void behaviorLinks.open(selected); });
  el('projectBuildCreateBehavior').addEventListener('click', () => { if (!projectTarget() && behaviorCreationSupported && !requestBusy && !running() && ready() && liveScene()) void authorTools.open('behavior.create', selected); });
  el('projectBuildCreateScene').addEventListener('click', () => { if (!projectTarget() && creationSupported && !requestBusy && !running() && ready() && !catalogUnavailable()) authorTools.open('scene.create'); });
  function closeFromEditor() {
    if (!delivery.close()) return;
    dialog.close();
    // Native focus returns to the source button before the queued close
    // event. Publish the new order and retire the review before another click.
    if (reviews.active?.resumedReport) finishDialogClose();
  }
  el('projectBuildClose').addEventListener('click', closeFromEditor);
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeFromEditor(); });
  dialog.addEventListener('close', finishDialogClose);
  function finishDialogClose() {
    if (dialog.open || handledCloseSession === dialogSession) return;
    handledCloseSession = dialogSession;
    progressPreview.reset();
    const origin = reviews.active;
    if (origin) {
      // Closing leaves the host job alone. An unacknowledged POST may
      // still succeed, but it cannot take over a later review.
      requestEpoch++; requestBusy = false; endReview();
      schedule();
    }
    jobOutput.closed();
    inputs.closed();
    caseSuites.closed();
    caseReport.closed();
    backendProjects.closed();
    delivery.close();
    sceneAuthoring.closed();
    problems.refresh();
    physicsObserver.refresh();
    eventPositionsObserver.refresh();
    stateObservation.refresh();
    eventObservation.refresh();
    eventReview.refresh();
    audioObservation.refresh();
    animationObservation.refresh();
    animationCompletionObservation.refresh();
    animationTargetReview.refresh();
    animationStateObservation.refresh();
    animationStateEntryObservation.refresh();
    const pending = pendingSourceFocus; pendingSourceFocus = null;
    const current = pending?.session === dialogSession && pending.epoch === sourceNavigationEpoch;
    sourceNavigationEpoch++;
    scenePreview.setVisible(false);
    if (current) pending.focus();
    else if (origin) origin.focus();
    else if (!suspendedBehaviorCreation && !assemblyReturn.pending) button.focus();
  }
  const tabs = ['projectBuildTabPreview', 'projectBuildTabBuild'];
  function selectTab(index, focus = false) {
    if (reviews.active || !previewSupported || projectTarget() && index === 0) return;
    selections[activeTab] = selected; activeTab = index === 0 ? 'preview' : 'build'; selectDocument(); render();
    if (focus) el(tabs[index]).focus();
  }
  tabs.forEach((id, index) => {
    el(id).addEventListener('click', () => selectTab(index));
    el(id).addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      selectTab(event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index, true);
    });
  });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault();
  });
  el('projectBuildMaterialize').addEventListener('click', () => { if (mayMaterialize()) sceneMaterializer.open(selected); });
  el('projectBuildRefresh').addEventListener('click', () => void refresh(true));
  el('projectBuildToolCheck').addEventListener('click', () => void checkTool());
  el('projectBuildScene').addEventListener('change', () => { if (reviews.active) return; selected = el('projectBuildScene').value; selections[activeTab] = selected; if (activeTab === 'build') { plan = null; planScene = ''; } if (!documentsForTab().some(item => item.id === selected)) selectDocument(); render(); });
  el('projectBuildPlan').addEventListener('click', () => void submit('plan'));
  el('projectBuildGenerate').addEventListener('click', () => void submit('build'));
  el('projectBuildHeadless').addEventListener('click', () => void submit('run', 'headless'));
  el('projectBuildPlaytest').addEventListener('click', () => void submit('run', 'playtest'));
  el('projectBuildWindow').addEventListener('click', () => void submit('run', 'window'));
  el('projectBuildCancel').addEventListener('click', () => void submit('cancel'));
  el('projectBuildRuntimeSearch').addEventListener('input', () => { runtimeSearch = el('projectBuildRuntimeSearch').value; renderRuntimeObjects(); });
  onLanguageChange(() => {
    // Localized search can change which files match while the report is closed.
    render();
    repair?.refresh?.();
  });
  return { openReview, suspendBehaviorCreation, resumeBehaviorCreation, discardBehaviorCreation, suspendAssemblyForInputMap: assemblyReturn.suspend,
    resumeAssemblyFromInputMap: assemblyReturn.resume, discardAssemblyInputMap: assemblyReturn.discard,
    // A confirmed save clears dirty before reindexing finishes. The author
    // can reopen the panel in that interval. Refresh access without fetching
    // a new build, changing the selection or replacing a pinned review.
    refreshEditorAccess() {
      if (dialog.open && !reviews.active && renderedAccess !== editorAccess(getContext())) render();
    },
    setAvailable(value, commands = [], capabilities = {}) {
    creationSupported = commands.includes('scene.create'); updateSupported = commands.includes('scene.update');
    audioCreationSupported = value === true && commands.includes('audio.create');
    animationCreationSupported = value === true && commands.includes('animation.create');
    physics2DCreationSupported = value === true && commands.includes('physics2d.create');
    camera2DSupported = value === true && commands.includes('camera2d.create');
    hud2DSupported = value === true && commands.includes('hud2d.create');
    behaviorCreationSupported = commands.includes('behavior.create');
    authorTools.setAvailable(value === true ? commands : []);
    behaviorDirectorySupported = value === true && capabilities.sceneBehaviorDirectory === true;
    behaviorLinks.setAvailable(behaviorDirectorySupported, commands);
    available = value === true; button.hidden = !available;
    repair?.setAvailable(available);
    previewSupported = available && capabilities.scenePreview === true;
    if (!previewSupported && activeTab !== 'build') { selections[activeTab] = selected; activeTab = 'build'; selectDocument(); }
    scenePreview.setAnimationAvailable?.(previewSupported && capabilities.sceneAnimationPreview === true);
    scenePreview.setAvailable(previewSupported);
    sceneMaterializer.setAvailable(previewSupported && creationSupported);
    sceneLayout.setAvailable(previewSupported && updateSupported);
    sceneLayout.setSourceAvailable?.(previewSupported);
    if (!available) { selectionReadPending = false; problemSession++; reviews.resetHistory(); jobOutput.closed(); requestEpoch++; requestBusy = false; toolCheckBusy = false; clearTimeout(timer); timer = null; if (dialog.open) dialog.close(); }
    render();
  } };
}
