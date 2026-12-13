import { setupSceneAuthorTools } from './app-scene-author-tools.js';
import { setupProjectJobOutput } from './app-project-job-output.js';
import { validateProjectPauseObservation } from '../../engine/project-pause-observation.mjs';
import { setupPhysicsReplayTargets } from './app-physics-replay-targets.js';
import { setupProjectPhysicsObservation } from './app-project-physics-observation.js';
import { validateProjectPhysics2DObservation } from '../../engine/project-physics2d-trace.mjs';
import { validateProjectPhysics2DInputReplay } from '../../engine/project-physics2d-input-replay.mjs';
import { validateProjectPhysics2DReplayCase } from '../../engine/project-physics2d-replay-case.mjs';
import { PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS, setProjectPhysics2DInputReplayRange, convertProjectPhysics2DInputReplayToInstances } from '../../engine/project-physics2d-input-replay-edit.mjs';
import { setupProjectAnimationTargetReview } from './app-project-animation-target-review.js';
import { setupProjectAnimationStateEntryObservation } from './app-project-animation-state-entry-observation.js';
import { setupProjectAnimationStateObservation } from './app-project-animation-state-observation.js';
import { setupProjectAnimationCompletionObservation } from './app-project-animation-completion-observation.js';
import { setupProjectAnimationObservation } from './app-project-animation-observation.js';
import { setupProjectAudioObservation } from './app-project-audio-observation.js';
import { setupProjectEventObservation } from './app-project-event-observation.js';
import { setupProjectEventPositionsObservation } from './app-project-event-positions-observation.js';
import { validateProjectEventPositions } from '../../engine/project-event-positions-query.mjs';
import { setupProjectEventReview } from './app-project-event-review.js';
import { setupProjectStateObservation } from './app-project-state-observation.js';
import { setupProjectAssembly } from './app-project-assembly.js';
import { createProjectProblemsSnapshot } from '../../engine/project-problems.mjs';
import { setupProjectProblems } from './app-project-problems.js';
import { setupSceneBehaviorLinks } from './app-scene-behavior-links.js';
import { inspectSceneBehaviorDirectory, requestWorldCommand } from './app-doc-service.js';
import { t, translatePage, onLanguageChange } from '../i18n/index.js';
import { fetchJsonApiRequest } from './app-services.js';
import { createBuildReviewRequest } from '../../engine/object-actions.mjs';
import { captureBuildDiagnostic } from '../../engine/build-diagnostic.mjs';
import { captureDiagnosticBaseline, compareDiagnosticBaselines } from '../../engine/build-diagnostic-changes.mjs';
import { matchesBuildReview, matchesReviewedReport } from '../../engine/build-review.mjs';
import { PROJECT_BUILD_API_PATH } from '../../engine/project-build-contract.mjs';
import { setupSceneMaterialize } from './app-scene-materialize.js';
import { setupScenePreview } from './app-scene-preview.js';
import { setupSceneLayout } from './app-scene-layout.js';
import { setupSceneAuthoring } from './app-scene-authoring.js';
import { canExecuteBackend } from '../../engine/backend-capabilities.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { querySceneRuntimeObservation } from '../../engine/scene-runtime-query.mjs';
import { queryProjectRuntimeObservation } from '../../engine/project-runtime-query.mjs';
import { validateSceneControlProgram, validateSceneControlPlan } from '../../engine/scene-control-program.mjs';
import { validateExecutionToolStatus } from '../../engine/execution-tool-status.mjs';
import { validateRuntimeCase, validateRuntimeCasePlan, evaluateRuntimeCase } from '../../engine/runtime-verification-case.mjs';
import { setupRuntimeCaseDocuments } from './app-runtime-case-documents.js';
import { setupPhysicsReplayDocuments } from './app-physics-replay-documents.js';
import { setupPhysicsCaseDocuments } from './app-physics-case-documents.js';
import { requestProjectBuildDocument, requestExport, checkExport, releaseExport } from './app-doc-service.js';
import { setupRuntimeCaseSuites } from './app-runtime-case-suites.js';
import { setupRuntimeCaseReport } from './app-runtime-case-report.js';
import { setupBackendProjectDelivery } from './app-backend-project-delivery.js';
import { setupBackendProject } from './app-backend-project.js';
const errorLabels = {
  build_scene_retry_target_invalid: '关卡重试目标无效。请选择组装中的其他成员场景，并填写完整的小写 UUID。',
  build_scene_retry_parameter_invalid: '关卡重试动作无效。请填写已注册的非空动作名称。',
  build_scene_retry_values_invalid: '关卡重试初始值无效。请输入最多16个标量键、4096 UTF-8字节的严格 JSON 对象。',
  build_scene_retry_limit: '关卡重试诊断过多，部分问题已省略。请先修复已列出的行为绑定。',
  build_scene_retry_invalid: '关卡重试声明不可用，请重新读取并检查行为原文。',
  build_project_menu_configuration_invalid: "菜单参数无效，请检查标题、显示模式和按钮 JSON。",
  build_project_menu_duplicate: "同一场景的每种显示模式只能配置一个官方菜单，请移除重复绑定。",
  build_project_menu_pause_required: "暂停菜单需要在同一场景绑定官方暂停脚本。",
  build_project_menu_limit: "菜单诊断过多，请先修复已列出的问题。",
  build_project_menu_invalid: "菜单来源不可用，请重新读取并检查行为原文。",
  build_project_menu_inventory_invalid: "冻结工程的菜单文件已变化，请重新构建。",
  build_project_menu_requires_project: "运行菜单需要项目组装，请选择包含该场景的组装。",
  build_project_pause_duplicate: "同一场景只能配置一个官方暂停控制器，请移除重复绑定。",
  build_project_pause_parameter_invalid: "暂停参数无效，请选择有效的暂停动作；Escape 保留为结束。",
  build_project_pause_text_invalid: "暂停提示须为1至160个Unicode字符，且不含控制字符。",
  build_project_pause_limit: "暂停诊断过多，请先修复已列出的问题。",
  build_project_pause_invalid: "暂停来源不可用，请重新读取并检查行为原文。",
  build_project_pause_inventory_invalid: "冻结工程的暂停文件已变化，请重新构建。",
  build_project_pause_requires_project: "暂停需要项目组装，请选择包含该场景的组装。",
  build_character_health_requires_project: '角色生命值需要在组装工程中运行。',
  build_character_health_invalid: '角色生命值来源不可用，请重新读取行为原文。',
  build_character_health_player: '请将生命值脚本绑定到角色物理体，每个角色只能绑定一次。',
  build_character_health_parameter: '请检查生命值参数名称。生命上限和单次伤害须为 1 到 1000000 之间的整数。',
  build_character_health_key: '请选择有效的生命值状态键，同一场景的不同角色须使用不同的键。',
  build_character_health_event: '请使用有效且互不相同的伤害、受伤和生命耗尽事件名。',
  build_character_health_reset: '重试或重开时，生命值须为 0 到目标角色生命值上限之间的整数。',
  build_character_health_limit: '角色生命值问题过多，请先修复已列出的行为绑定。',
  build_platformer_course_invalid: '关卡流程来源不可用，请重新读取行为原文。',
  build_platformer_course_player: '关卡流程须绑定启用重力与跳跃的角色，每个角色只能绑定一次。',
  build_platformer_course_parameter: '请检查关卡流程参数名称和数值，区域宽高必须大于零。',
  build_platformer_course_overlap: '检查点与终点区域不能重叠或接触。',
  build_platformer_course_fall: '出生点、复活点、检查点和终点区域都必须在掉落线以上。',
  build_platformer_course_target: '请选择组装中的其他场景作为通关目标，或留空在本关结束。',
  build_platformer_course_limit: '关卡流程问题过多，请先修复已列出的行为绑定。',
  build_scene_restart_parameter_invalid: "原地重启参数无效，请检查动作名称和初始值。",
  build_scene_restart_values_invalid: "原地重启初始值须为至多16个标量键、4096字节的严格JSON对象。",
  build_scene_restart_limit: "原地重启诊断过多，请先修复已列出的问题。",
  build_scene_restart_invalid: "原地重启来源不可用，请重新读取并检查行为原文。",
  build_scene_restart_inventory_invalid: "冻结工程的原地重启文件已变化，请重新构建。",
  build_scene_restart_requires_project: "原地重启需要项目组装，请选择包含该场景的组装。",
  build_scene_retry_inventory_invalid: '冻结工程的关卡重试文件已变化，请重新构建。',
  build_scene_navigation_target_invalid: '场景导航目标无效。请选择组装中的其他成员场景，并填写完整的小写 UUID。',
  build_scene_navigation_parameter_invalid: '场景导航参数无效。请检查动作名称、事件名称和载荷筛选。',
  build_scene_navigation_limit: '场景导航诊断过多，部分问题已省略。请先修复已列出的行为绑定。',
  build_scene_navigation_invalid: '场景导航声明不可用，请重新读取并检查行为原文。',
  build_hud2d_invalid: 'HUD 配置无效，请检查元素、状态键和场景引用。',
  build_hud2d_dependency_unavailable: 'HUD 引用的场景不可用，请重新读取工程。',
  build_hud2d_requires_project: '二维 HUD 需要项目组装。请用当前场景创建组装后再构建。',
  build_hud2d_inventory_invalid: '冻结工程的 HUD 文件已变化，请重新构建。',
  runtime_hud2d_invalid: 'HUD 运行声明或状态不可用，请检查场景后重新构建。',
  build_camera2d_invalid: '运行相机配置无效，请检查取景方式、数值、场景引用和目标实例。',
  build_camera2d_requires_project: '二维运行相机需要项目组装。请用当前场景创建组装后再构建。',
  build_camera2d_inventory_invalid: '冻结工程的相机文件已变化，请重新构建。',
  runtime_camera2d_invalid: '运行相机目标或声明不可用，请检查场景后重新构建。',
  build_physics_invalid: '场景物理配置无效，请检查物理体、实例编号、形状和碰撞层。',
  build_physics_requires_project: '二维物理需要项目组装。请用当前场景创建组装后再构建。',
  build_physics_control_replay_unsupported: '物理工程暂不支持有限控制回放，请使用无头测试或窗口预览。',
  runtime_physics2d_input_projection_invalid: '冻结工程的物理输入继承链不受支持，请重新构建并检查后端能力。',
  runtime_physics2d_input_target_invalid: '逐角色输入含当前冻结工程不可用的目标，请修正 JSON 后再运行。',
  runtime_physics2d_input_invalid: '物理输入回放格式有误：需要 30 个完整布尔输入步骤，末步全部释放。',
  runtime_physics2d_case_invalid: '物理验收无效或引用了当前构建以外的实例、碰撞体，请核对后重新运行。',
  runtime_physics2d_input_unsupported: '物理输入回放仅支持单场景、含二维物理且无行为、声音和动画的 Godot 项目。',
  build_input_action_unconfigured: '项目没有配置输入映射。请检查行为动作参数；脚本也可能在运行时注册该动作。',
  build_input_action_unmapped: '行为动作未在项目输入映射中找到。请检查行为参数和映射；脚本也可能在运行时注册该动作。',
  build_input_action_unmapped_limit: '行为输入动作提示过多，部分提示已省略。请检查已列出的行为参数。',
  build_animation_state_clip_missing: '动画状态引用的片段不在当前场景中。请重新选择片段，或清空该状态的片段参数。',
  build_animation_state_animation_missing: '动画状态控制器所在的场景没有动画。请添加场景动画，或移除该控制器绑定。',
  build_animation_state_target_missing: '动画状态控制器绑定的实例没有动画轨道。请为该实例添加轨道，或修改控制器绑定。',
  build_animation_state_preflight_limit: '动画绑定错误过多，部分诊断已省略。请修正已列出的问题后重新检查计划。',
  build_animation_instances_require_project: '逐实例动画需要项目组装。请用当前场景创建组装后，再检查计划和构建。',
  runtime_behavior_animation_state_entry_invalid: '动画状态进入记录与构建时的控制器身份或状态不一致，运行已停止。',
  runtime_behavior_animation_state_entry_limit: '动画状态进入记录超出本次运行的 128 条限制，运行已停止；请减少重复进入或拆分测试。',
  build_animation_state_parameters_invalid: '动画状态脚本的片段参数必须是空字符串或小写 UUID，请检查行为绑定。',
  build_projection_invalid: '场景引用的投影无效，请检查投影原文。',
  build_projection_source: '投影的来源对象不可读取或不是普通对象，请检查来源。',
  build_projection_unlinked: '投影缺少来源关系，请检查对象登记。',
  build_projection_runtime: '此投影不支持当前二维场景，请选择兼容的游戏投影。',
  build_scene_required: '请选择已登记且可读取的场景文档。',
  build_scene_format: '场景必须使用 viento-scene2d 第 1、2 或 3 版 JSON 格式。',
  build_scene_json: '场景 JSON 格式有误，请打开原文检查。',
  build_scene_value: '场景字段的值不符合要求，请检查标出的位置。',
  build_scene_title_unicode: '场景标题包含无效的 Unicode 字符，请删除或重新输入该字符。',
  build_actor_value: '角色字段的值不符合要求，请检查标出的位置。',
  build_actor_missing: '场景引用的角色不存在或原文不可用。',
  build_actor_duplicate: '同一个角色不能在场景中重复声明。',
  build_group_value: '场景分组无效，请检查分组身份、名称和父级关系。',
  build_group_missing: '场景分组无效，请检查分组身份、名称和父级关系。',
  build_group_duplicate: '场景分组无效，请检查分组身份、名称和父级关系。',
  build_group_parent: '场景分组无效，请检查分组身份、名称和父级关系。',
  build_group_cycle: '场景分组无效，请检查分组身份、名称和父级关系。',
  build_group_depth: '场景分组无效，请检查分组身份、名称和父级关系。',
  build_actor_group: '场景分组无效，请检查分组身份、名称和父级关系。',
  build_instance_missing: '每个场景实例都需要有效的 UUID 身份。',
  build_instance_duplicate: '场景实例身份不能重复，请为复制的实例使用新身份。',
  build_actor_unlinked: '请先在世界与对象中登记场景到角色的关系。',
  build_image_unsupported: '请选择已登记的 PNG、JPEG、WebP 或 SVG 图片。',
  build_image_unbound: '请先在世界与对象中将图片绑定到角色或场景。',
  build_image_unverified: '图片缺少有效的内容校验信息，请重新导入。',
  build_resource_changed: '图片内容与登记信息不符，请重新导入后检查计划。',
  build_resource_unavailable: '构建所需素材不可读取，请检查素材位置。',
  build_selection_conflict: '所选对象或工程已变化。请返回世界与对象，刷新后重新审查。',
  build_review_replaced: '当前任务与本次审查不匹配。请返回世界与对象，刷新后重新审查。',
  build_review_unknown: '尚未确认审查结果。请在构建与运行中刷新状态，避免重复提交。',
  build_input_changed: '工程内容已变化，请重新检查计划再构建。',
  build_snapshot_conflict: '工程内容已变化，请重新检查计划再构建。',
  build_snapshot_changed: '工程内容已变化，请重新检查计划再构建。',
  build_input_limit: '构建输入超出限制，请减少场景或素材大小。',
  build_feature_unsupported: '场景使用了当前后端尚未支持的功能。',
  build_capability_missing: '当前后端缺少此场景所需的能力。',
  build_platform_unsupported: '当前构建后端不支持此平台。',
  build_tool_required: '宿主尚未配置构建工具，可先检查计划。',
  build_tool_unavailable: '宿主配置的构建工具无法运行，请检查工具配置。',
  build_tool_version: '宿主配置的构建工具版本不受支持。',
  build_backend_invalid: '构建后端的能力声明无效，请检查宿主配置。',
  build_backend_plan_unsupported: '当前构建后端不支持此计划格式。',
  build_execution_unsupported: '当前构建后端未提供此执行能力。',
  build_busy: '当前工程已有任务运行，请等待完成或取消。',
  build_job_busy: '当前工程已有任务运行，请等待完成或取消。',
  build_job_missing: '任务记录已变化，请刷新状态。',
  build_not_found: '构建产物不可用，请重新构建。',
  build_artifact_missing: '构建产物不可用，请重新构建。',
  build_local_only: '构建与运行仅允许在本机编辑器中使用。',
  build_service_closed: '服务端可能在重启或部署窗口，稍后请再尝试',
  build_request_invalid: '构建请求格式无效，请刷新页面后重试。',
  build_failed: '构建或运行失败，请查看原始日志。',
  runtime_build_invalid: '构建产物不可用，请重新构建。',
  runtime_artifact_changed: '构建产物已变化，请重新构建。',
  runtime_adapter_changed: '构建后端已更新，请重新构建。',
  runtime_tool_changed: '构建工具已变化，请重新构建。',
  runtime_protocol_invalid: '运行返回了无效事件，请查看原始日志。',
  runtime_protocol_incomplete: '运行未完成预期的启动或测试流程，请查看原始日志。',
  runtime_control_invalid: '控制回放格式有误，请检查步长、步骤和方向键值。',
  runtime_control_limit: '控制回放超出对象样本预算，请减少步骤或场景对象。',
  runtime_control_mode: '控制回放仅支持有限的无头测试。',
  runtime_control_unsupported: '当前后端或场景不支持控制回放。',
  runtime_control_target_missing: '控制程序引用的实例不属于这份构建，请核对实例标识。',
  runtime_control_trace_invalid: '控制回放返回了无效样本，请查看原始日志。',
  runtime_control_trace_incomplete: '控制回放未返回完整步骤，请查看原始日志。',
  runtime_case_invalid: '运行验收格式有误，请检查控制程序和预期检查。',
  runtime_case_snapshot_mismatch: '冻结项目快照已改变，请刷新并重新选择运行工程。',
  runtime_case_scene_mismatch: '验收不属于冻结项目的入口场景，请刷新并核对。',
  runtime_case_limit: '运行验收超出限制，请减少检查或控制步骤。',
  runtime_case_unsupported: '运行验收仅支持无行为的第 2 版场景与有限无头控制回放。',
  runtime_case_target_missing: '验收引用的实例不属于当前构建，请核对实例标识。',
  runtime_case_sample_invalid: '运行验收收到无效样本，请查看原始日志。',
  runtime_suite_document_conflict: '验收组原文已变化。请重新载入，或另存为新组；当前成员选择已保留。',
  runtime_suite_scene_conflict: '场景原文已变化。请刷新列表并重新载入验收组；当前成员选择已保留。',
  runtime_suite_scene_mismatch: '此验收组属于另一个场景。请选择对应场景，或明确作为新组。',
  runtime_suite_invalid: '验收组格式有误，请核对成员和保存位置。',
  runtime_suite_limit: '验收组超出 16 份用例、4096 份实例步骤或 1024 条检查的限制。',
  runtime_suite_member_missing: '验收组成员缺失或无效，请刷新并核对已保存用例。',
  runtime_suite_dependency_unavailable: '工程来源不可读取，不能载入、保存或启动批量验收。已启动批次继续使用捕获内容。',
  godot_error: 'Godot 报告了错误，请检查原文位置和日志。',
  build_cancelled: '任务已取消。', runtime_cancelled: '任务已取消。', build_process_cancelled: '任务已取消。',
  build_process_timeout: '任务超时，进程已停止。', build_tool_timeout: '查询构建工具版本超时，请检查工具配置。',
  build_process_failed: '构建或运行失败，请查看原始日志。',
  world_recovery_required: '工程存在未完成的提交，请先在世界与对象中恢复。',
};
const phaseLabels = { snapshot: '正在冻结工程快照…', tool: '正在检查构建工具…', generate: '正在生成产物…',
  import: '正在导入资源…', 'script-check': '正在检查生成的脚本…', 'cargo-check': '正在编译检查 Rust 行为…', starting: '正在启动任务…',
  running: '任务正在运行…', cancelling: '正在取消任务…', completed: '任务已结束。' };
const kindLabels = { plan: '检查计划', build: '构建场景', run: '运行场景', suite: '批量运行验收' };
const statusLabels = { running: '进行中', succeeded: '已完成', failed: '失败', cancelled: '已取消', timeout: '超时' };
const capabilityLabels = { build: '构建场景', headlessLogic: '无头逻辑测试', windowPreview: '独立窗口预览', windowCapture: '窗口截图',
  offscreenRender: '离屏渲染', embeddedViewport: '嵌入式视口', gpuCompute: 'GPU 计算' };
const toolReasonLabels = { platform_unsupported: errorLabels.build_platform_unsupported, tool_missing: errorLabels.build_tool_required,
  tool_version: errorLabels.build_tool_version, tool_timeout: errorLabels.build_tool_timeout,
  tool_failed: '构建工具身份检查失败，请检查宿主工具配置。', tool_output_limit: '工具返回内容超出限制，检查已停止。',
  tool_cancelled: '工具检查已取消。', tool_changed: '构建工具已变化，请重新检查。' };

export function setupProjectBuild({ sceneAuthorTools, connectRepair, getContext = () => ({}), getSceneDraft = async () => null, applySceneDraft = async () => ({ applied: false }), getCompositionSource = async () => null, applyCompositionDraft = async () => ({ applied: false }), applyCompositionBatchDraft = async () => ({ applied: false }), applyCompositionFragmentDraft = async () => ({ applied: false }), applyCompositionPlacementDraft = async () => ({ applied: false }), applyCompositionStructureDraft = async () => ({ applied: false }), applyCompositionPlacementsDraft = async () => ({ applied: false }), applyCompositionGroupsDraft = async () => ({ applied: false }), applyCompositionDefinitionsDraft = async () => ({ applied: false }), openSource = () => false, openAuthorSource = () => false, requestScriptCreation, requestInputMapCreation, getReferences, getAudioTracks, getAnimationClips, setBusy = () => {}, applied = async () => {} } = {}) {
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
    <button id="projectBuildCancel" type="button" class="doc-btn doc-btn-ghost" data-i18n="取消任务" hidden></button></div>
    <details id="projectBuildControlEditor" class="build-control-editor" hidden><summary data-i18n="编辑控制回放"></summary>
    <p id="projectBuildControlProjectHint" class="build-hint" hidden data-i18n="项目回放仅作用于冻结工程的启动场景，不切换场景，也不使用项目键盘输入映射。"></p>
    <p class="build-hint" data-i18n="方向键按固定步长逐步回放；仅用于本次无头测试，不写入作品文件。"></p>
    <div class="build-control-target"><label for="projectBuildControlTarget" data-i18n="输入示例的目标"></label><select id="projectBuildControlTarget"></select>
    <button id="projectBuildControlExample" type="button" class="doc-btn doc-btn-ghost" data-i18n="生成输入示例"></button></div>
    <p id="projectBuildControlTargetHint" class="build-hint" hidden data-i18n="实例输入按步骤独立生效；某一步未列出的实例会释放方向键，不延续上一步输入。"></p>
    <label for="projectBuildControlProgram" data-i18n="控制步骤（JSON）"></label><textarea id="projectBuildControlProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildControlBudget projectBuildControlError"></textarea>
    <p id="projectBuildControlBudget" class="build-hint"></p><p id="projectBuildControlError" role="alert" hidden></p></details>
    <details id="projectBuildPhysicsReplayEditor" class="build-control-editor" hidden><summary data-i18n="编辑物理输入回放"></summary>
    <p class="build-hint" data-i18n="仅支持单场景的有限物理回放；全局输入共享动作，逐角色输入按实例独立。固定 30 步、每步 1/60 秒，末步释放。作者行为、声音和动画不参与此回放；运行不写入作品，可显式保存文档。完成只表示输入与采样结束，不表示玩法验收通过。"></p>
    <div id="projectBuildPhysicsDocuments"></div>
    <div id="projectBuildPhysicsReplayTargets"></div>
    <button id="projectBuildPhysicsReplayExample" type="button" class="doc-btn doc-btn-ghost" data-i18n="生成物理输入示例"></button>
    <p id="projectBuildPhysicsTimelineHint" class="build-hint" data-i18n="点击或按空格切换输入；方向键在时间轴中移动。第 30 步固定释放。JSON 不合法时保留原文并停用时间轴。"></p>
    <div class="build-physics-range" role="group" data-i18n-aria-label="批量编辑输入范围">
      <label for="projectBuildPhysicsRangeAction" data-i18n="动作"></label><select id="projectBuildPhysicsRangeAction">
        <option value="left" data-i18n="向左"></option><option value="right" data-i18n="向右"></option><option value="up" data-i18n="向上"></option><option value="down" data-i18n="向下"></option><option value="jump" data-i18n="跳跃"></option></select>
      <label for="projectBuildPhysicsRangeStart" data-i18n="起始步"></label><input id="projectBuildPhysicsRangeStart" type="number" min="1" max="30" value="1">
      <label for="projectBuildPhysicsRangeEnd" data-i18n="结束步"></label><input id="projectBuildPhysicsRangeEnd" type="number" min="1" max="30" value="1">
      <button id="projectBuildPhysicsRangePress" type="button" class="doc-btn doc-btn-ghost" data-i18n="范围内按下"></button><button id="projectBuildPhysicsRangeRelease" type="button" class="doc-btn doc-btn-ghost" data-i18n="范围内释放"></button>
    </div><p id="projectBuildPhysicsRangeError" role="alert" hidden></p>
    <div id="projectBuildPhysicsTimeline" class="build-physics-timeline" role="group" data-i18n-aria-label="物理输入时间轴" aria-describedby="projectBuildPhysicsTimelineHint"></div>
    <p id="projectBuildPhysicsTimelineInvalid" class="build-hint" role="status" hidden data-i18n="请先修正 JSON，时间轴不会覆盖当前文本。"></p>
    <label for="projectBuildPhysicsReplayProgram" data-i18n="物理输入步骤（JSON）"></label><textarea id="projectBuildPhysicsReplayProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildPhysicsReplayError"></textarea>
    <p id="projectBuildPhysicsReplayError" role="alert" hidden></p></details>
    <p id="projectBuildPhysicsReplayStatus" role="status" aria-live="polite" hidden></p>
    <details id="projectBuildPhysicsCaseEditor" class="build-control-editor" hidden><summary data-i18n="编辑物理验收"></summary>
    <p class="build-hint" data-i18n="验收使用独立的输入和预期；碰撞表示该步骤的运动扫掠，不代表着地或触发器。运行结果与验收结果分别显示。"></p>
    <div id="projectBuildPhysicsCaseDocuments"></div>
    <button id="projectBuildPhysicsCaseInput" type="button" class="doc-btn doc-btn-ghost" data-i18n="将当前输入复制到验收"></button>
    <button id="projectBuildPhysicsCaseUseInput" type="button" class="doc-btn doc-btn-ghost" data-i18n="将验收输入载入回放"></button>
    <button id="projectBuildPhysicsCaseSample" type="button" class="doc-btn doc-btn-ghost" data-i18n="从完整物理回放生成预期"></button>
    <p class="build-hint" data-i18n="生成会替换验收草稿；生成后请调整容差和预期。"></p>
    <fieldset class="build-physics-case-fields"><legend data-i18n="添加或替换检查"></legend>
    <label for="projectBuildPhysicsCaseInstance" data-i18n="角色实例编号"></label><input id="projectBuildPhysicsCaseInstance" type="text" maxlength="36" list="projectBuildPhysicsCaseInstances"><datalist id="projectBuildPhysicsCaseInstances"></datalist>
    <label for="projectBuildPhysicsCaseStep" data-i18n="检查步骤"></label><input id="projectBuildPhysicsCaseStep" type="number" min="1" max="30" value="30">
    <label><input id="projectBuildPhysicsCasePosition" type="checkbox"> <span data-i18n="检查位置"></span></label>
    <label for="projectBuildPhysicsCaseX" data-i18n="预期 X"></label><input id="projectBuildPhysicsCaseX" type="number" step="any" value="0">
    <label for="projectBuildPhysicsCaseY" data-i18n="预期 Y"></label><input id="projectBuildPhysicsCaseY" type="number" step="any" value="0">
    <label for="projectBuildPhysicsCaseToleranceX" data-i18n="X 容差"></label><input id="projectBuildPhysicsCaseToleranceX" type="number" min="0" step="any" value="0.01">
    <label for="projectBuildPhysicsCaseToleranceY" data-i18n="Y 容差"></label><input id="projectBuildPhysicsCaseToleranceY" type="number" min="0" step="any" value="0.01">
    <label for="projectBuildPhysicsCaseContact" data-i18n="扫掠碰撞"></label><select id="projectBuildPhysicsCaseContact"><option value="none" data-i18n="不检查"></option><option value="yes" data-i18n="有碰撞"></option><option value="no" data-i18n="无碰撞"></option></select>
    <label for="projectBuildPhysicsCaseBody" data-i18n="碰撞体编号（可选）"></label><input id="projectBuildPhysicsCaseBody" type="text" maxlength="36">
    <button id="projectBuildPhysicsCaseAdd" type="button" class="doc-btn doc-btn-ghost" data-i18n="应用检查"></button></fieldset>
    <label for="projectBuildPhysicsCaseProgram" data-i18n="物理验收定义（JSON）"></label><textarea id="projectBuildPhysicsCaseProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildPhysicsCaseError"></textarea>
    <p id="projectBuildPhysicsCaseError" role="alert" hidden></p></details>
    <section id="projectBuildPhysicsCaseResult" class="build-case-result" hidden aria-labelledby="projectBuildPhysicsCaseTitle"><h3 id="projectBuildPhysicsCaseTitle" data-i18n="物理验收结果"></h3>
    <p id="projectBuildPhysicsCaseSummary" role="status" aria-live="polite"></p><ul id="projectBuildPhysicsCaseChecks"></ul></section>
    <p id="projectBuildPhysicsCaseSelectionStatus" class="build-hint" role="status" aria-live="polite" hidden></p>
    <details id="projectBuildCaseEditor" class="build-control-editor" hidden><summary data-i18n="编辑运行验收"></summary>
    <p id="projectBuildCaseSceneHint" class="build-hint" data-i18n="按实例和步骤检查位置或状态；运行使用冻结构建，保存用例需明确操作。执行完成与验收通过分别显示。"></p>
    <p id="projectBuildCaseProjectHint" class="build-hint" data-i18n="用例绑定入口场景，可被使用该场景的其他项目复用。运行使用冻结场景；保存校验当前作者场景，两者可能不同。" hidden></p>
    <div id="projectBuildCaseDocuments"></div>
    <button id="projectBuildCaseGenerate" type="button" class="doc-btn doc-btn-ghost" data-i18n="从完整控制采样生成验收"></button>
    <p id="projectBuildCaseHint" class="build-hint" data-i18n="可以粘贴验收 JSON，或先完成一次控制回放，再明确生成最后一步的预期检查。生成会替换当前验收文本。"></p>
    <label for="projectBuildCaseProgram" data-i18n="验收定义（JSON）"></label><textarea id="projectBuildCaseProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildCaseHint projectBuildCaseError"></textarea>
    <p id="projectBuildCaseError" role="alert" hidden></p></details>
    <div id="projectBuildSuites"></div>
    <div id="projectBuildCaseReport"></div>
    <section id="projectBuildCaseResult" class="build-case-result" hidden aria-labelledby="projectBuildCaseTitle"><h3 id="projectBuildCaseTitle" data-i18n="运行验收结果"></h3>
    <p id="projectBuildCaseSummary" role="status" aria-live="polite"></p><ul id="projectBuildCaseChecks"></ul></section>
    <p id="projectBuildStatus" role="status" aria-live="polite"></p><p id="projectBuildPauseStatus" class="build-hint" role="status" aria-live="polite" hidden></p><p id="projectBuildError" role="alert" hidden></p>
    <div id="projectBuildBackendProjects"></div>
    <section id="projectBuildPlanSummary" class="build-summary" hidden aria-labelledby="projectBuildPlanTitle"><h3 id="projectBuildPlanTitle" data-i18n="构建计划"></h3><p id="projectBuildPlanCounts"></p><p id="projectBuildBehaviorCounts" hidden></p><p id="projectBuildSnapshot" class="build-monospace"></p></section>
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
  const released = () => ({ left: false, right: false, up: false, down: false });
  const defaultControlProgram = () => ({ format: 'viento-runtime-control', schemaVersion: 1, fixedDelta: 0.25,
    steps: [{ ...released(), right: true }, released(), { ...released(), left: true }, released()] });
  el('projectBuildControlProgram').value = JSON.stringify(defaultControlProgram(), null, 2);
  const defaultPhysicsReplay = () => ({ format: 'viento-physics2d-input-replay', schemaVersion: 1, fixedDelta: 1 / 60,
    steps: Array.from({ length: 30 }, (_, index) => ({ left: false, right: index < 18, up: false, down: false, jump: index === 6 })) });
  el('projectBuildPhysicsReplayProgram').value = JSON.stringify(defaultPhysicsReplay(), null, 2);
  let physicsReplayError = '', physicsDocuments = null;
  let physicsCaseError = '', physicsCaseDocuments = null, physicsCaseSelectionRevision = 0;
  const physicsTargets = setupPhysicsReplayTargets({ container: el('projectBuildPhysicsReplayTargets'), getProgram: readPhysicsReplay,
    onSelect: () => renderPhysicsReplay(),
    onConvert: ids => {
      if (!mayStart('run', 'headless') || !hasPhysicsReplayCapability() || !physicsReplayBuildSupported()) return;
      if (physicsDocuments && !physicsDocuments.confirmReplace()) return;
      let program; try { program = convertProjectPhysics2DInputReplayToInstances(readPhysicsReplay(), ids); } catch { return; }
      el('projectBuildPhysicsReplayProgram').value = JSON.stringify(program, null, 2);
      physicsCaseSelectionRevision++; physicsDocuments?.changed(); physicsReplayError = ''; renderPhysicsReplay(); renderPhysicsCase();
    },
  });
  // Construct once: polling and language changes must not replace the focused cell.
  const physicsTimeline = el('projectBuildPhysicsTimeline');
  const physicsActionLabels = { left: '向左', right: '向右', up: '向上', down: '向下', jump: '跳跃' };
  const physicsTimelineCells = [];
  let physicsTimelineFocus = 0;
  for (const action of PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS) {
    const row = document.createElement('div'); row.className = 'build-physics-timeline-row';
    const label = document.createElement('span'); label.className = 'build-physics-timeline-label'; row.append(label);
    const cells = [];
    for (let step = 0; step < 30; step++) {
      const cell = document.createElement('button'); cell.type = 'button'; cell.className = 'build-physics-timeline-cell';
      cell.dataset.action = action; cell.dataset.step = String(step); cell.textContent = String(step + 1);
      cell.addEventListener('click', () => {
        if (step === 29) return;
        let program; try { program = readPhysicsReplay(); } catch { return; }
        if (!physicsTargets.canEdit(program)) return;
        const updated = setProjectPhysics2DInputReplayRange(program, action, step, step, !physicsTargets.stepInput(program, step)[action], physicsTargets.selectedInstance(program));
        el('projectBuildPhysicsReplayProgram').value = JSON.stringify(updated, null, 2);
        physicsReplayError = ''; physicsCaseSelectionRevision++; physicsDocuments?.changed(); renderPhysicsReplay(); renderPhysicsCase();
      });
      cell.addEventListener('focus', () => { physicsTimelineFocus = PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS.indexOf(action) * 30 + step; });
      cell.addEventListener('keydown', event => {
        let index = physicsTimelineFocus;
        if (event.key === 'ArrowLeft') index = Math.max(index - 1, Math.floor(index / 30) * 30);
        else if (event.key === 'ArrowRight') index = Math.min(index + 1, Math.floor(index / 30) * 30 + 29);
        else if (event.key === 'ArrowUp') index = Math.max(index - 30, index % 30);
        else if (event.key === 'ArrowDown') index = Math.min(index + 30, 120 + index % 30);
        else if (event.key === 'Home') index = Math.floor(index / 30) * 30;
        else if (event.key === 'End') index = Math.floor(index / 30) * 30 + 29;
        else return;
        event.preventDefault(); physicsTimelineFocus = index; renderPhysicsTimeline();
        const target = physicsTimelineCells[Math.floor(index / 30)].cells[index % 30];
        target.focus(); target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      row.append(cell); cells.push(cell);
    }
    physicsTimeline.append(row); physicsTimelineCells.push({ label, cells, action });
  }
  window.addEventListener('resize', () => {
    if (dialog.open && physicsTimeline.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  function renderPhysicsTimeline() {
    let program = null; try { program = readPhysicsReplay(); } catch { /* Retain invalid JSON verbatim. */ }
    el('projectBuildPhysicsTimelineInvalid').hidden = Boolean(program);
    if (!el('projectBuildPhysicsRangeError').hidden) el('projectBuildPhysicsRangeError').textContent = t('请输入有效的 1–30 步范围；按下范围不能包含第 30 步。');
    el('projectBuildPhysicsRangePress').disabled = !physicsTargets.canEdit(program); el('projectBuildPhysicsRangeRelease').disabled = !physicsTargets.canEdit(program);
    physicsTimelineCells.forEach(({ label, cells, action }, row) => {
      label.textContent = t(physicsActionLabels[action]);
      cells.forEach((cell, step) => {
        const pressed = Boolean(physicsTargets.stepInput(program, step)[action]);
        cell.disabled = !physicsTargets.canEdit(program);
        cell.tabIndex = row * 30 + step === physicsTimelineFocus ? 0 : -1;
        cell.setAttribute('aria-pressed', String(pressed));
        cell.setAttribute('aria-disabled', String(step === 29));
        cell.setAttribute('aria-label', t('第 {0} 步：{1}，{2}', step + 1, t(physicsActionLabels[action]), t(step === 29 ? '固定释放' : pressed ? '按下' : '释放')));
      });
    });
  }
  const hasPhysicsReplayCapability = () => projectTarget() && data?.backend?.id === 'org.viento.godot4'
    && Boolean(data?.backend?.capabilities?.includes('physics.observe2d') && supportsExecution('headlessLogic')
      && matchedBuild()?.physicsReplayAvailable === true);
  const physicsReplayBuildSupported = () => matchedBuild()?.targetKind === 'project' && matchedBuild()?.sceneCount === 1;
  function readPhysicsReplay() {
    let value;
    try { value = JSON.parse(el('projectBuildPhysicsReplayProgram').value); }
    catch { throw Object.assign(new Error('Invalid physics replay JSON.'), { errorCode: 'runtime_physics2d_input_json' }); }
    return validateProjectPhysics2DInputReplay(value);
  }
  function renderPhysicsReplay() {
    const supported = hasPhysicsReplayCapability();
    el('projectBuildPhysicsReplay').hidden = !supported;
    el('projectBuildPhysicsReplayEditor').hidden = !supported;
    el('projectBuildPhysicsReplay').disabled = !supported || !physicsReplayBuildSupported() || !mayStart('run', 'headless') || Boolean(physicsDocuments && !physicsDocuments.runAllowed());
    el('projectBuildPhysicsReplayExample').disabled = !supported || !physicsReplayBuildSupported() || !mayStart('run', 'headless');
    const ownedBuild = matchedBuild();
    physicsTargets.setState({ visible: supported, supported: supported && ownedBuild?.physicsReplayInstancesAvailable === true
      && data?.backend?.capabilities?.includes('physics.input-replay-instances2d'), targets: ownedBuild?.physicsReplayTargets,
      editable: supported && available && dialog.open && activeTab === 'build', owner: `${data?.backend?.id}:${ownedBuild?.id}:${ownedBuild?.snapshotId}` });
    renderPhysicsTimeline();
    physicsDocuments?.render();
    el('projectBuildPhysicsReplayError').hidden = !physicsReplayError;
    el('projectBuildPhysicsReplayError').textContent = physicsReplayError ? t(physicsReplayError) : '';
    const status = el('projectBuildPhysicsReplayStatus'), job = data?.job, build = matchedBuild(), replay = job?.physicsControl;
    status.hidden = true; status.textContent = '';
    if (!supported || !available || !dialog.open || activeTab !== 'build' || !build || job?.kind !== 'run'
      || typeof job.id !== 'string' || !job.id || invalidatedRuntimeJobs.has(job.id)
      || job.targetKind !== 'project' || job.targetId !== selected || job.sceneId !== selected
      || job.backendId !== data.backend.id || job.buildId !== build.id || job.snapshotId !== build.snapshotId
      || !/^sha256:[a-f0-9]{64}$/.test(job.snapshotId || '') || !['running', 'succeeded', 'failed', 'cancelled', 'timeout'].includes(job.status)
      || !replay || typeof replay !== 'object' || Array.isArray(replay)
      || Object.keys(replay).length !== 3 || !['program', 'sha256', 'complete'].every(key => Object.hasOwn(replay, key))
      || typeof replay.complete !== 'boolean' || !/^sha256:[a-f0-9]{64}$/.test(replay.sha256 || '')) return;
    try { validateProjectPhysics2DInputReplay(replay.program); }
    catch { return; }
    const result = job.status === 'running' ? '进行中' : job.status === 'succeeded' && replay.complete ? '已完成' : '未完成';
    status.textContent = t('物理输入回放：{0} · 30 步 · {1}。完成只表示输入流程与采样结束，不表示玩法验收通过。', t(result), replay.sha256);
    status.hidden = false;
  }
  function physicsCaseRead() {
    const text = el('projectBuildPhysicsCaseProgram').value;
    if (new TextEncoder().encode(text).length > 262144) throw new Error('too large');
    return validateProjectPhysics2DReplayCase(JSON.parse(text));
  }
  function physicsCaseOwnedJob() {
    const job = data?.job, build = matchedBuild();
    if (!hasPhysicsReplayCapability() || !physicsReplayBuildSupported() || !available || !dialog.open || activeTab !== 'build'
      || !build || job?.kind !== 'run' || typeof job.id !== 'string' || !job.id || invalidatedRuntimeJobs.has(job.id)
      || job.targetKind !== 'project' || job.targetId !== selected || job.sceneId !== selected
      || job.backendId !== data.backend.id || job.buildId !== build.id || job.snapshotId !== build.snapshotId
      || !/^sha256:[a-f0-9]{64}$/.test(job.snapshotId || '') || !['running', 'succeeded', 'failed', 'cancelled', 'timeout'].includes(job.status)) return null;
    return job;
  }
  function sampledPhysicsCase() {
    const job = physicsCaseOwnedJob(), build = matchedBuild();
    if (!job || job.status !== 'succeeded' || job.physicsControl?.complete !== true) return null;
    try {
      const program = validateProjectPhysics2DInputReplay(job.physicsControl.program);
      if (canonicalJson(program) !== canonicalJson(readPhysicsReplay())) return null;
      const observation = validateProjectPhysics2DObservation(job.physics);
      if (observation.phase !== 'finished' || observation.limited || observation.assemblyId !== selected) return null;
      const rows = observation.samples.filter(row => row.stepIndex === 30 && row.sceneId === build.entrySceneId);
      if (!rows.length || rows.length > 128) return null;
      return validateProjectPhysics2DReplayCase({ format: 'viento-physics2d-replay-case', schemaVersion: 1, program,
        checks: rows.map(row => ({ instanceId: row.instanceId, stepIndex: 30,
          positionAfter: { value: row.positionAfter, tolerance: [0.01, 0.01] } })) });
    } catch { return null; }
  }
  // Acceptance facts and the current drafts are checked again at each click.
  // The observer receives only a sample identity, never an acceptance verdict.
  function checkedPhysicsCaseResult() {
    const job = physicsCaseOwnedJob(), build = matchedBuild(), context = getContext();
    const verification = job?.physicsVerification;
    if (!verification || context.dirty || context.creating || context.busy
      || physicsDocuments && !physicsDocuments.runAllowed() || physicsCaseDocuments && !physicsCaseDocuments.runAllowed()) return null;
    try {
      const caseText = el('projectBuildPhysicsCaseProgram').value, inputText = el('projectBuildPhysicsReplayProgram').value;
      const definition = validateProjectPhysics2DReplayCase(verification.definition);
      if (canonicalJson(definition) !== canonicalJson(physicsCaseRead()) || canonicalJson(definition.program) !== canonicalJson(readPhysicsReplay())
        || canonicalJson(definition.program) !== canonicalJson(validateProjectPhysics2DInputReplay(job.physicsControl?.program))
        || !/^sha256:[a-f0-9]{64}$/.test(verification.sha256 || '') || !/^sha256:[a-f0-9]{64}$/.test(job.physicsControl?.sha256 || '')) return null;
      const evaluation = verification.evaluation;
      if (!evaluation || !['passed', 'failed', 'incomplete'].includes(evaluation.status) || !Array.isArray(evaluation.checks)
        || evaluation.status !== 'incomplete' && (job.status !== 'succeeded' || job.physicsControl?.complete !== true)
        || evaluation.status === 'incomplete' && evaluation.checks.length !== 0) return null;
      let observation = null, samples = [];
      if (evaluation.status !== 'incomplete') {
        try { observation = validateProjectPhysics2DObservation(job.physics); }
        catch { return { unlocatable: true }; }
        if (observation.phase !== 'finished' || observation.limited || observation.assemblyId !== selected) return { unlocatable: true };
        const checks = [];
        for (const check of definition.checks) {
          const matches = observation.samples.filter(row => row.visitIndex === 1 && row.sceneId === build.entrySceneId
            && row.instanceId === check.instanceId && row.stepIndex === check.stepIndex);
          if (matches.length !== 1) return { unlocatable: true };
          const sample = matches[0]; samples.push(sample);
          const result = { instanceId: check.instanceId, stepIndex: check.stepIndex, passed: true };
          if (check.positionAfter) {
            const expected = check.positionAfter.value, tolerance = check.positionAfter.tolerance, actual = sample.positionAfter;
            const passed = actual.every((value, axis) => Math.abs(value - expected[axis]) <= tolerance[axis]);
            result.positionAfter = { expected, tolerance, actual, passed }; result.passed &&= passed;
          }
          if (check.contact) {
            const actual = check.contact.bodyId ? sample.contacts.some(item => item.collider?.bodyId === check.contact.bodyId) : sample.contacts.length > 0;
            const passed = actual === check.contact.exists;
            result.contact = { ...check.contact, actual, passed }; result.passed &&= passed;
          }
          checks.push(result);
        }
        if (canonicalJson(evaluation) !== canonicalJson({ status: checks.every(check => check.passed) ? 'passed' : 'failed', checks })) return null;
      }
      const observed = observation ? physicsObservation() : null;
      const owner = JSON.stringify([dialogSession, acceptedBackend, selected, job.id, build.id, build.snapshotId,
        context.path || '', context.sceneDraftToken || '', physicsCaseSelectionRevision, caseText, inputText, verification.sha256, job.physicsControl.sha256,
        observed?.sessionOwner || '', observed?.owner || '', evaluation, samples]);
      return { job, build, definition, evaluation, samples, observed, owner };
    } catch { return null; }
  }
  let physicsCaseRowsOwner = '', physicsCaseRowsEpoch = 0, physicsCaseRows = [];
  function clearPhysicsCaseRows() {
    if (physicsCaseRowsOwner || physicsCaseRows.length) physicsCaseRowsEpoch++;
    physicsCaseRowsOwner = ''; physicsCaseRows = [];
    if (el('projectBuildPhysicsCaseChecks').children.length) el('projectBuildPhysicsCaseChecks').replaceChildren();
  }
  const physicsCaseSelectionAllowed = () => !checkingTool() && !physicsDocuments?.isBusy()
    && !physicsCaseDocuments?.isBusy() && !caseDocuments?.isBusy() && !caseSuites?.isBusy() && !backendProjects?.isBusy?.() && !delivery?.isBusy();
  function renderPhysicsCase() {
    const supported = hasPhysicsReplayCapability() && physicsReplayBuildSupported();
    physicsCaseDocuments?.render();
    el('projectBuildPhysicsCaseEditor').hidden = !supported;
    el('projectBuildPhysicsCaseRun').hidden = !supported;
    el('projectBuildPhysicsCaseRun').disabled = !supported || !mayStart('run', 'headless') || Boolean(physicsCaseDocuments && !physicsCaseDocuments.runAllowed());
    el('projectBuildPhysicsCaseSample').disabled = !supported || !mayStart('run', 'headless') || !sampledPhysicsCase();
    el('projectBuildPhysicsCaseError').hidden = !physicsCaseError;
    el('projectBuildPhysicsCaseError').textContent = physicsCaseError ? t(physicsCaseError) : '';
    const list = el('projectBuildPhysicsCaseChecks'), result = el('projectBuildPhysicsCaseResult');
    const status = el('projectBuildPhysicsCaseSelectionStatus'); status.hidden = true; status.textContent = '';
    result.hidden = true;
    const targets = el('projectBuildPhysicsCaseInstances'); targets.replaceChildren();
    const sampled = sampledPhysicsCase();
    for (const check of sampled?.checks || []) {
      const option = document.createElement('option'); option.value = check.instanceId; targets.append(option);
    }
    const checked = checkedPhysicsCaseResult();
    if (!checked || checked.unlocatable) {
      clearPhysicsCaseRows();
      if (checked?.unlocatable) { status.hidden = false; status.textContent = t('物理样本不可定位：验收未完成或记录不完整。'); }
      return;
    }
    const { evaluation, samples, observed } = checked;
    if (physicsCaseRowsOwner !== checked.owner) {
      clearPhysicsCaseRows(); physicsCaseRowsOwner = checked.owner;
      const epoch = physicsCaseRowsEpoch;
      physicsCaseRows = evaluation.checks.map((check, index) => {
        const item = node('li', '', 'build-case-check'), label = node('p'); item.append(label);
        item.dataset.instanceId = check.instanceId; item.dataset.stepIndex = String(check.stepIndex); item.dataset.passed = String(check.passed);
        const position = check.positionAfter ? node('p', '', 'build-monospace') : null;
        const contact = check.contact ? node('p', '', 'build-monospace') : null;
        if (position) item.append(position); if (contact) item.append(contact);
        let button = null;
        const sample = samples[index];
        if (sample && observed && typeof physicsObserver.selectSample === 'function') {
          button = node('button', '', 'doc-btn doc-btn-ghost build-physics-case-sample'); button.type = 'button'; item.append(button);
          const owner = checked.owner;
          const request = { sessionOwner: observed.sessionOwner, navigationOwner: observed.owner,
            backendId: checked.job.backendId, jobId: checked.job.id, buildId: checked.build.id, snapshotId: checked.build.snapshotId,
            assemblyId: selected, visitIndex: sample.visitIndex, sceneId: sample.sceneId,
            instanceId: sample.instanceId, stepIndex: sample.stepIndex, sequence: sample.sequence };
          button.addEventListener('click', () => {
            // Detached buttons and a previous context never regain authority,
            // even if a later draft or task returns to identical bytes (ABA).
            if (epoch !== physicsCaseRowsEpoch || !list.contains(button) || !physicsCaseSelectionAllowed()) return;
            const current = checkedPhysicsCaseResult();
            if (!current || current.unlocatable || current.owner !== owner || physicsCaseRowsOwner !== owner) {
              clearPhysicsCaseRows();
              if (dialog.open) { status.hidden = false; status.textContent = t('当前物理样本已变化，请刷新验收结果后重试。'); }
              return;
            }
            if (epoch !== physicsCaseRowsEpoch || !list.contains(button)) return;
            if (physicsObserver.selectSample(request) !== true) {
              status.hidden = false; status.textContent = t('当前物理样本已变化，请刷新验收结果后重试。');
            }
          });
        }
        list.append(item); return { check, item, label, position, contact, button };
      });
    }
    el('projectBuildPhysicsCaseSummary').textContent = t({ passed: '物理验收通过', failed: '物理验收未通过', incomplete: '物理验收未完成' }[evaluation.status]);
    for (const row of physicsCaseRows) {
      const { check } = row;
      row.label.textContent = t('实例 {0} · 第 {1} 步 · {2}', check.instanceId, check.stepIndex, t(check.passed ? '检查通过' : '检查未通过'));
      if (row.position) row.position.textContent = t('位置：预期 {0} ± {1}，实际 {2} · {3}',
        JSON.stringify(check.positionAfter.expected), JSON.stringify(check.positionAfter.tolerance), JSON.stringify(check.positionAfter.actual),
        t(check.positionAfter.passed ? '检查通过' : '检查未通过'));
      if (row.contact) row.contact.textContent = t('扫掠碰撞（{0}）：预期 {1}，实际 {2} · {3}', check.contact.bodyId || t('任意碰撞体'),
        t(check.contact.exists ? '有碰撞' : '无碰撞'), t(check.contact.actual ? '有碰撞' : '无碰撞'), t(check.contact.passed ? '检查通过' : '检查未通过'));
      if (row.button) { row.button.textContent = t('查看本步物理样本'); row.button.disabled = !physicsCaseSelectionAllowed(); }
    }
    if (evaluation.status === 'incomplete' || physicsCaseRows.some(row => !row.button)) {
      status.hidden = false; status.textContent = t('物理样本不可定位：验收未完成或记录不完整。');
    }
    result.hidden = false;
  }
  let controlError = '', controlTarget = '', controlTargetOwner = '';
  const hasProjectControl = () => {
    const build = matchedBuild(), source = build?.controlSourcePath;
    return Boolean(data?.backend?.capabilities?.includes('project.control-replay') && build?.controlReplayAvailable === true
      && build.controlSceneId === build.entrySceneId && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(build.controlSceneId || '')
      && typeof source === 'string' && source.length > 0 && source.length <= 4096
      && !/[\\\0]/.test(source) && !source.startsWith('/') && !/^[A-Za-z]:\//.test(source)
      && !source.split('/').includes('..') && source.split('/').some(part => part && part !== '.')
      && !source.split('/').filter(part => part && part !== '.').join('/').startsWith('.')
      && Number.isSafeInteger(build.controlActorCount) && build.controlActorCount >= 1 && build.controlActorCount <= 128
      && [1, 2].includes(build.controlPlanSchemaVersion));
  };
  const hasControlCapability = () => Boolean(data?.backend?.capabilities?.includes('runtime.control-replay')
    && supportsExecution('headlessLogic') && (!projectTarget() || hasProjectControl()));
  const controlPlanVersion = () => projectTarget() ? matchedBuild()?.controlPlanSchemaVersion : matchedBuild()?.planSchemaVersion;
  const controlActorCount = () => projectTarget() ? matchedBuild()?.controlActorCount : matchedBuild()?.actorCount;
  const hasInstanceControlCapability = () => hasControlCapability()
    && Boolean(data?.backend?.capabilities?.includes('runtime.control-replay.instances'));
  function instanceControlTargets(requireInstanceCapability = true) {
    const build = matchedBuild();
    if (!(requireInstanceCapability ? hasInstanceControlCapability() : hasControlCapability()) || controlPlanVersion() !== 2 || !Array.isArray(build.controlTargets)
      || build.controlTargets.length < 1 || build.controlTargets.length > 128
      || Number.isSafeInteger(controlActorCount()) && build.controlTargets.length !== controlActorCount()) return [];
    const seen = new Set(), targets = [];
    const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
    for (const target of build.controlTargets) {
      if (!target || typeof target !== 'object' || Array.isArray(target) || !uuid(target.instanceId) || !uuid(target.objectId)
        || typeof target.name !== 'string' || seen.has(target.instanceId)) return [];
      seen.add(target.instanceId); targets.push(target);
    }
    return targets;
  }
  const controlSceneSupported = () => {
    const version = controlPlanVersion();
    if (projectTarget()) return matchedBuild()?.controlReplayAvailable === true && [1, 2].includes(version);
    return version === undefined ? !(planScene === selected && Number.isSafeInteger(plan?.behaviorBindingCount)) : [1, 2].includes(version);
  };
  function readControlProgram() {
    let input;
    try { input = JSON.parse(el('projectBuildControlProgram').value); }
    catch { throw Object.assign(new Error('Invalid control JSON.'), { errorCode: 'runtime_control_json' }); }
    const program = validateSceneControlProgram(input);
    if (program.schemaVersion === 2) {
      const targets = instanceControlTargets();
      if (!targets.length) throw Object.assign(new Error('Instance replay is not supported by this frozen build.'), { errorCode: 'runtime_control_unsupported' });
      validateSceneControlPlan({ format: 'viento-build-plan', kind: 'scene2d', schemaVersion: 2,
        scene: { objectId: projectTarget() ? matchedBuild()?.controlSceneId : selected,
          sourcePath: projectTarget() ? matchedBuild()?.controlSourcePath : selectedScene()?.sourcePath },
        actors: targets.map(target => ({ instanceId: target.instanceId, objectId: target.objectId })) }, program);
    }
    const actorCount = controlActorCount() ?? (!projectTarget() && planScene === selected ? plan?.actorCount : undefined);
    if (Number.isSafeInteger(actorCount) && actorCount * program.steps.length > 1024) {
      throw Object.assign(new Error('Control sample budget exceeded.'), { errorCode: 'runtime_control_limit' });
    }
    return program;
  }
  function renderControlProgram() {
    const supported = hasControlCapability();
    el('projectBuildControl').hidden = !supported;
    el('projectBuildControl').disabled = !mayStart('run', 'headless') || !supported || !controlSceneSupported();
    el('projectBuildControlEditor').hidden = !supported;
    el('projectBuildControlProjectHint').hidden = !supported || !projectTarget();
    const build = matchedBuild(), targets = instanceControlTargets(), targetPicker = el('projectBuildControlTarget');
    const owner = build ? JSON.stringify([acceptedBackend, build.id, build.snapshotId, selected]) : '';
    if (controlTargetOwner !== owner) { controlTargetOwner = owner; controlTarget = ''; }
    if (controlTarget && !targets.some(target => target.instanceId === controlTarget)) controlTarget = '';
    const signature = JSON.stringify([owner, targets, t('全部方向键实例（全局）')]);
    if (targetPicker.dataset.targets !== signature) {
      targetPicker.replaceChildren();
      const global = node('option', t('全部方向键实例（全局）')); global.value = ''; targetPicker.append(global);
      for (const target of targets) {
        const name = target.name.slice(0, 160);
        const option = node('option', `${target.instanceId.slice(-8)} · ${name}`);
        option.value = target.instanceId; option.title = `${name} · ${target.instanceId}`; targetPicker.append(option);
      }
      targetPicker.dataset.targets = signature;
    }
    targetPicker.value = controlTarget;
    targetPicker.disabled = !mayStart('run', 'headless') || !controlSceneSupported();
    el('projectBuildControlExample').disabled = !mayStart('run', 'headless') || !controlSceneSupported()
      || Boolean(controlTarget && !targets.some(target => target.instanceId === controlTarget));
    let instanceProgram = Boolean(controlTarget);
    try { instanceProgram ||= JSON.parse(el('projectBuildControlProgram').value)?.schemaVersion === 2; } catch { /* Local partial JSON is retained. */ }
    el('projectBuildControlTargetHint').hidden = !instanceProgram;
    let budget = t('步长大于 0 且不超过 0.25 秒；1–64 步，总时长不超过 8 秒，最后一步释放全部方向键。每次最多 1024 个对象样本。');
    try {
      const program = readControlProgram();
      budget = t('{0} 步 · 每步 {1} 秒 · 共 {2} 秒', program.steps.length, program.fixedDelta,
        Number((program.steps.length * program.fixedDelta).toFixed(6)));
    } catch { /* Keep local input and its selection intact while polling. */ }
    el('projectBuildControlBudget').textContent = budget;
    el('projectBuildControlError').hidden = !controlError;
    el('projectBuildControlError').textContent = controlError ? t(controlError) : '';
  }
  let caseError = '', caseDocuments = null, caseSuites = null, caseReport = null, backendProjects = null, delivery = null;
  // Temporary project cases must never inherit or overwrite a saved scene case.
  const caseDrafts = new Map();
  let caseDraftOwner = null;
  const runtimeCaseOwner = () => projectTarget() ? JSON.stringify(['project', acceptedBackend, selected, matchedBuild()?.id || '',
    matchedBuild()?.snapshotId || '', matchedBuild()?.controlSceneId || '']) : 'scene';
  function selectCaseDraft() {
    const owner = runtimeCaseOwner();
    if (owner === caseDraftOwner) return;
    const input = el('projectBuildCaseProgram');
    if (caseDraftOwner !== null) caseDrafts.set(caseDraftOwner, { text: input.value, start: input.selectionStart, end: input.selectionEnd });
    const draft = caseDrafts.get(owner);
    input.value = draft?.text || '';
    if (draft) { input.selectionStart = draft.start; input.selectionEnd = draft.end; }
    caseDraftOwner = owner; caseError = '';
  }
  function runtimeCasePlan() {
    if (projectTarget() && (matchedBuild()?.planSchemaVersion !== 1
      || !data?.backend?.capabilities?.includes('project.runtime-case'))) return null;
    const targets = instanceControlTargets(false);
    return targets.length ? { format: 'viento-build-plan', kind: 'scene2d', schemaVersion: 2,
      scene: { objectId: projectTarget() ? matchedBuild()?.controlSceneId : selected,
        sourcePath: projectTarget() ? matchedBuild()?.controlSourcePath : selectedScene()?.sourcePath },
      actors: targets.map(({ instanceId, objectId }) => ({ instanceId, objectId })) } : null;
  }
  function readRuntimeCase() {
    const text = el('projectBuildCaseProgram').value;
    if (new TextEncoder().encode(text).length > 262144) throw Object.assign(new Error('Runtime case input is too large.'), { errorCode: 'runtime_case_limit' });
    let value;
    try { value = JSON.parse(text); }
    catch { throw Object.assign(new Error('Invalid verification JSON.'), { errorCode: 'runtime_case_json' }); }
    const definition = validateRuntimeCase(value), frozenPlan = runtimeCasePlan();
    if (!frozenPlan || definition.program.schemaVersion === 2 && !hasInstanceControlCapability()) {
      throw Object.assign(new Error('Runtime verification is not supported by this build.'), { errorCode: 'runtime_case_unsupported' });
    }
    return validateRuntimeCasePlan(frozenPlan, definition);
  }
  function sampledRuntimeCase() {
    const job = data?.job, build = matchedBuild(), frozenPlan = runtimeCasePlan();
    if (!frozenPlan || job?.kind !== 'run' || job.status !== 'succeeded' || job.buildId !== build?.id
      || job.backendId !== data?.backend?.id || job.snapshotId !== build.snapshotId || job.runtime?.phase !== 'finished'
      || !Array.isArray(job.control?.samples)) return null;
    try {
      const program = validateSceneControlProgram(job.control.program), samples = job.control.samples;
      if (samples.length !== program.steps.length) return null;
      const last = samples.at(-1);
      const definition = validateRuntimeCasePlan(frozenPlan, { format: 'viento-runtime-case', schemaVersion: 1, program,
        checks: last.actors.map(actor => ({ instanceId: actor.instanceId, stepIndex: last.stepIndex,
          position: { value: actor.position, tolerance: 0.0001 }, state: actor.state })) });
      return evaluateRuntimeCase(frozenPlan, definition, samples, { complete: true }).status === 'passed' ? definition : null;
    } catch { return null; }
  }
  function renderRuntimeCase() {
    selectCaseDraft();
    const supported = Boolean(runtimeCasePlan()), permitted = mayStart('run', 'headless') && supported;
    const project = projectTarget(), projectSupported = project && hasControlCapability()
      && matchedBuild()?.planSchemaVersion === 1 && data?.backend?.capabilities?.includes('project.runtime-case');
    el('projectBuildCaseRun').hidden = !hasControlCapability() || project && !projectSupported;
    el('projectBuildCaseRun').disabled = !permitted || Boolean(caseDocuments && !caseDocuments.runAllowed());
    el('projectBuildCaseEditor').hidden = !selectedScene() || project && !projectSupported;
    el('projectBuildCaseSceneHint').hidden = project;
    el('projectBuildCaseProjectHint').hidden = !project;
    el('projectBuildCaseDocuments').hidden = project && !projectSupported;
    el('projectBuildCaseGenerate').disabled = !permitted || !sampledRuntimeCase();
    el('projectBuildCaseError').hidden = !caseError;
    el('projectBuildCaseError').textContent = caseError ? t(caseError) : '';
    const job = data?.job, verification = job?.verification, list = el('projectBuildCaseChecks');
    list.replaceChildren();
    el('projectBuildCaseResult').hidden = job?.kind !== 'run' || !verification || job.buildId !== matchedBuild()?.id || job.snapshotId !== matchedBuild()?.snapshotId || job.backendId !== data?.backend?.id;
    if (el('projectBuildCaseResult').hidden) return;
    try {
      const definition = validateRuntimeCasePlan(runtimeCasePlan(), verification.definition);
      if (canonicalJson(validateSceneControlProgram(job.control?.program)) !== canonicalJson(definition.program)) throw new Error('Verification program mismatch.');
      const evaluation = evaluateRuntimeCase(runtimeCasePlan(), definition, job.control?.samples || [],
        { complete: job.status === 'succeeded' && verification.evaluation?.complete === true });
      if (canonicalJson(evaluation) !== canonicalJson(verification.evaluation)) throw new Error('Invalid verification result.');
      const statuses = { passed: '验收通过', failed: '验收未通过', incomplete: '验收未完成' };
      el('projectBuildCaseSummary').textContent = t('{0} · 通过 {1} · 未通过 {2} · 无样本 {3}',
        t(statuses[evaluation.status]), evaluation.passedChecks, evaluation.failedChecks, evaluation.unavailableChecks);
      for (const check of evaluation.checks) {
        const item = node('li', '', 'build-case-check');
        item.append(node('p', t('实例 {0} · 第 {1} 步 · {2}', check.instanceId, check.stepIndex + 1,
          t({ passed: '检查通过', failed: '检查未通过', unavailable: '缺少有效样本' }[check.status]))));
        item.append(node('p', t('预期：{0}', JSON.stringify(check.expected)), 'build-monospace'));
        item.append(node('p', check.actual ? t('实际：{0}', JSON.stringify(check.actual)) : t('缺少有效样本'), 'build-monospace'));
        list.append(item);
      }
    } catch { el('projectBuildCaseSummary').textContent = t('验收结果不可读取，请刷新状态。'); }
  }
  let animationCreationSupported = false;
  let physics2DCreationSupported = false;
  let camera2DSupported = false;
  let hud2DSupported = false;
  let audioCreationSupported = false, assemblyBusy = false;
  let available = false, creationSupported = false, updateSupported = false, behaviorCreationSupported = false, behaviorDirectorySupported = false, behaviorLinksBusy = false, data = null, selected = '', requestBusy = false, timer = null, requestEpoch = 0;
  let toolCheckBusy = false, materializationBusy = false;
  let previewSupported = false, activeTab = 'build';
  const selections = { build: '', preview: '' };
  let review = null, lastPlan = null, problemChanges = null;
  const previewDocuments = () => data?.previewDocuments || (data?.scenes || []).filter(scene => scene.frozenOnly !== true && scene.kind !== 'project').map(scene => ({ ...scene, kind: 'scene' }));
  const documentsForTab = () => activeTab === 'preview' ? previewDocuments() : data?.scenes || [];
  const selectedScene = () => data?.scenes?.find(scene => scene.id === selected);
  const projectTarget = () => selectedScene()?.kind === 'project' || data?.latestBuild?.sceneId === selected && data.latestBuild.targetKind === 'project';
  const selectedDocument = () => previewDocuments().find(item => item.id === selected);
  function selectDocument() {
    const documents = documentsForTab();
    if (review) { selected = review.body.targetId; return; }
    selected = documents.find(item => item.id === selections[activeTab])?.id
      || documents.find(item => item.sourcePath === getContext().path)?.id || documents[0]?.id || '';
    selections[activeTab] = selected;
  }
  let dialogSession = 0, problemSession = 0, handledCloseSession = -1, sourceNavigationEpoch = 0, pendingSourceFocus = null;
  function beginDialogSession({ resumeReport = false } = {}) {
    dialogSession++; sourceNavigationEpoch++; pendingSourceFocus = null;
    // A verified return keeps the problems view and the source walk, never
    // the previous window's pending requests, focus tickets or other tools.
    if (!resumeReport) problemSession = dialogSession;
  }
  let errorMessage = '', errorDetails = '', plan = null, planScene = '', planJob = '', cancelling = false, invalidatedPlanJob = '', invalidatedSnapshot = '';
  let acceptedBackend = null, planBackend = '';
  const invalidatedBackendJobs = new Set(), invalidatedBuilds = new Set();
  const invalidatedRuntimeJobs = new Set();
  let runtimeOwner = '', runtimeSearch = '', runtimeCardSignature = '';
  const backendSignature = backend => {
    try { return canonicalJson(backend ?? null); } catch { return ''; }
  };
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

  let suspendedAssemblyInputMap = null;
  function suspendAssemblyForInputMap() {
    if (suspendedAssemblyInputMap || suspendedBehaviorCreation || !dialog.open || requestBusy || running() || checkingTool() || !ready()) return false;
    const ticket = assemblyEditor.suspendForInputMap?.(); if (!ticket) return false;
    const capsule = Object.freeze({}); suspendedAssemblyInputMap = { capsule, ticket, selected };
    pendingSourceFocus = null; sourceNavigationEpoch++; dialog.close(); return capsule;
  }
  async function resumeAssemblyFromInputMap(capsule, { isCurrent = () => true } = {}) {
    const suspended = suspendedAssemblyInputMap;
    if (!suspended || suspended.capsule !== capsule || dialog.open || !isCurrent() || !ready() || requestBusy || running() || checkingTool()) return false;
    beginDialogSession();
    const session = dialogSession;
    const owns = () => suspendedAssemblyInputMap === suspended && dialogSession === session && dialog.open && isCurrent();
    let restored = false;
    try {
      activeTab = 'build'; selected = suspended.selected; selections.build = selected;
      dialog.showModal(); render(); await refresh(true);
      if (!owns() || !ready() || errorMessage || suspended.selected && !data?.scenes.some(row => row.id === suspended.selected && row.frozenOnly !== true)) return false;
      selected = suspended.selected; selections.build = selected; render();
      restored = await assemblyEditor.resumeFromInputMap?.(suspended.ticket, { isCurrent: owns }) === true;
      if (restored && owns()) suspendedAssemblyInputMap = null;
      return restored;
    } finally {
      if (!restored && suspendedAssemblyInputMap === suspended && dialogSession === session && dialog.open) dialog.close();
    }
  }
  function discardAssemblyInputMap(capsule) {
    const suspended = suspendedAssemblyInputMap;
    if (!suspended || suspended.capsule !== capsule || assemblyEditor.discardSuspended?.(suspended.ticket) !== true) return false;
    suspendedAssemblyInputMap = null; return true;
  }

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

  const running = () => data?.job?.status === 'running';
  const catalogUnavailable = () => data?.catalogDiagnostic?.code === 'build_catalog_unavailable';
  const checkingTool = () => toolCheckBusy || data?.toolStatus?.status === 'checking';
  const mayCheckTool = () => !review && activeTab === 'build' && available && data?.supported && Boolean(data?.toolStatus)
    && !requestBusy && !running() && !checkingTool() && !caseDocuments?.isBusy() && !physicsDocuments?.isBusy() && !physicsCaseDocuments?.isBusy() && !caseSuites?.isBusy() && !backendProjects?.isBusy?.() && !delivery?.isBusy();
  const ready = () => {
    const context = getContext();
    return !review && available && data?.supported && context.editable && !context.dirty && !context.creating && !context.busy;
  };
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
        if (review) review.leave();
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
  const matchedBuild = () => backendUnchanged() && data?.latestBuild?.sceneId === selected
    && typeof data.latestBuild.id === 'string' && data.latestBuild.id.length > 0
    && data.latestBuild.backendId === data?.backend?.id && !invalidatedBuilds.has(data.latestBuild.id) ? data.latestBuild : null;
  function frozenRuntimeMembers(build) {
    if (!Array.isArray(build.scenes) || build.scenes.length < 1 || build.scenes.length > 32 || build.sceneCount !== build.scenes.length) return null;
    const members = new Map(), uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
    const fields = ['sceneId', 'title', 'sourcePath', 'sourceRevision', 'planSchemaVersion', 'runtimeProtocolVersion'];
    for (const member of build.scenes) {
      if (!member || typeof member !== 'object' || Array.isArray(member) || Object.keys(member).length !== fields.length
        || fields.some(field => !Object.hasOwn(member, field)) || !uuid(member.sceneId) || members.has(member.sceneId)
        || typeof member.title !== 'string' || member.title.length > 4096
        || typeof member.sourcePath !== 'string' || !member.sourcePath || member.sourcePath.length > 4096
        || /[\\\0]/.test(member.sourcePath) || member.sourcePath.startsWith('/') || /^[A-Za-z]:\//.test(member.sourcePath)
        || member.sourcePath.split('/').includes('..') || !member.sourcePath.split('/').some(part => part && part !== '.') || member.sourcePath.split('/').filter(part => part && part !== '.').join('/').startsWith('.')
        || !/^sha256:[a-f0-9]{64}$/.test(member.sourceRevision || '')
        || ![1, 2, 3].includes(member.planSchemaVersion) || ![1, 2, 3].includes(member.runtimeProtocolVersion)
        || !data.backend.plans.some(plan => plan.kind === 'scene2d' && plan.schemaVersion === member.planSchemaVersion
          && plan.runtimeProtocolVersion === member.runtimeProtocolVersion)) return null;
      members.set(member.sceneId, member);
    }
    return members.has(build.entrySceneId) ? members : null;
  }
  function runtimeObservation() {
    const job = data?.job, build = matchedBuild(), project = projectTarget();
    if (!available || !data?.supported || activeTab !== 'build' || !['run', 'suite'].includes(job?.kind) || !job.runtime || !build
      || !supportsExecution('headlessLogic') && !supportsExecution('windowPreview')
      || typeof job.id !== 'string' || !job.id || invalidatedRuntimeJobs.has(job.id)
      || job.sceneId !== selected || job.backendId !== data?.backend?.id
      || job.buildId !== build.id || job.snapshotId !== build.snapshotId
      || !/^sha256:[a-f0-9]{64}$/.test(job.snapshotId || '')) return null;
    try {
      const switching = project && (Object.hasOwn(build, 'scenes') || Object.hasOwn(job.runtime, 'project'));
      const view = switching ? queryProjectRuntimeObservation(job.runtime) : querySceneRuntimeObservation(job.runtime);
      if (project && (build.targetKind !== 'project' || job.targetKind !== 'project')) return null;
      let members = null, visit = null;
      const sceneObjectId = switching ? view.project.activeSceneId : project ? build.entrySceneId : selected;
      if (switching) {
        members = frozenRuntimeMembers(build);
        if (!members || view.project.assemblyId !== selected || view.project.entrySceneId !== build.entrySceneId
          || !members.has(sceneObjectId) || view.project.visits.some(item => !members.has(item.sceneId))
          || members.get(sceneObjectId).runtimeProtocolVersion !== view.protocolVersion) return null;
        visit = view.project.visits.at(-1) || null;
      }
      if (view.sceneObjectId !== sceneObjectId || !data.backend.plans.some(item => item.kind === 'scene2d'
        && item.runtimeProtocolVersion === view.protocolVersion)) return null;
      return { view, project, members, sessionOwner: JSON.stringify([acceptedBackend, job.id, job.buildId, job.snapshotId, selected]),
        owner: JSON.stringify([acceptedBackend, job.id, job.buildId, job.snapshotId, selected, sceneObjectId,
        visit?.index ?? 0, visit?.phase === 'left' ? 'between-scenes' : 'in-scene', members && [...members.values()]]) };
    } catch { return null; }
  }
  // Physics snapshots belong to the run/build, independently of the legacy
  // runtime object's initial positions or its current active scene.
  function physicsObservation() {
    const job = data?.job, build = matchedBuild();
    if (!available || !data?.supported || activeTab !== 'build' || !projectTarget() || job?.kind !== 'run' || !job.physics || !build
      || !supportsExecution('headlessLogic') || !data.backend.capabilities.includes('physics.observe2d')
      || typeof job.id !== 'string' || !job.id || invalidatedRuntimeJobs.has(job.id)
      || job.targetKind !== 'project' || build.targetKind !== 'project' || job.sceneId !== selected || job.backendId !== data.backend.id
      || job.buildId !== build.id || job.snapshotId !== build.snapshotId || !/^sha256:[a-f0-9]{64}$/.test(job.snapshotId || '')) return null;
    try {
      const view = validateProjectPhysics2DObservation(job.physics), members = frozenRuntimeMembers(build);
      if (!members || view.assemblyId !== selected || view.samples.some(sample => !members.has(sample.sceneId))) return null;
      const owner = JSON.stringify([acceptedBackend, job.id, job.buildId, job.snapshotId, selected, [...members.values()]]);
      return { view, sessionOwner: owner, owner: JSON.stringify([dialogSession, owner]) };
    } catch { return null; }
  }
  // Position snapshots are independent of runtime/ledger tails. Tie them to
  // the selected project run and frozen members before exposing them.
  function eventPositionsObservation() {
    const job = data?.job, build = matchedBuild();
    if (!available || !data?.supported || activeTab !== 'build' || !projectTarget() || job?.kind !== 'run' || !job.eventPositions || !build
      || !supportsExecution('headlessLogic') && !supportsExecution('windowPreview')
      || !data.backend.capabilities.includes('project.events') || !data.backend.capabilities.includes('runtime.execution-frames')
      || typeof job.id !== 'string' || !job.id || invalidatedRuntimeJobs.has(job.id)
      || job.targetKind !== 'project' || build.targetKind !== 'project' || job.sceneId !== selected
      || job.targetId !== selected || build.targetId !== selected || job.backendId !== data.backend.id
      || job.buildId !== build.id || job.snapshotId !== build.snapshotId || !/^sha256:[a-f0-9]{64}$/.test(job.snapshotId || '')) return null;
    try {
      const view = validateProjectEventPositions(job.eventPositions), members = frozenRuntimeMembers(build);
      if (!members || view.items.some(item => !members.has(item.origin.sceneId)
        || item.deliveries.some(delivery => !members.has(delivery.origin.sceneId)))) return null;
      const owner = JSON.stringify([acceptedBackend, job.id, job.buildId, job.snapshotId, selected, [...members.values()]]);
      return { view, sessionOwner: owner, owner: JSON.stringify([dialogSession, owner]) };
    } catch { return null; }
  }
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
  const mayStart = (action, mode) => activeTab === 'build' && !errorMessage && !requestBusy && !running() && !checkingTool() && !caseDocuments?.isBusy() && !physicsDocuments?.isBusy() && !physicsCaseDocuments?.isBusy() && !caseSuites?.isBusy() && !backendProjects?.isBusy?.() && !delivery?.isBusy() && ready() && Boolean(selectedScene())
    && (action === 'run' || liveScene())
    && (action === 'plan' || data.available && backendUnchanged() && (action === 'build'
      ? supportsExecution('build') && planBackend === acceptedBackend && planScene === selected && Boolean(plan)
      : action === 'run' && supportsExecution(mode === 'headless' ? 'headlessLogic' : mode === 'window' ? 'windowPreview' : '') && Boolean(matchedBuild())));
  const diagnosticLabel = code => errorLabels[code] || (typeof code === 'string' && /^(?:build_|runtime_)?behavior_/.test(code)
    ? '行为绑定或脚本有误，请检查标出的位置和原始日志。' : '构建请求未完成，请刷新状态核对结果。');
  const friendly = code => t(diagnosticLabel(code));
  const repair = connectRepair?.(openReview);
  function diagnosticReturn(row) {
    if (!repair || !row.sourceRevision || catalogUnavailable() || !backendUnchanged() || invalidatedBackendJobs.has(data?.job?.id)) return null;
    try {
      const diagnostic = captureBuildDiagnostic(data.job, row.index);
      // The picker may already show a different scene. The task owns this row.
      const target = data.scenes.find(item => item.id === diagnostic.targetId);
      if (!target || target.frozenOnly || (target.kind ?? 'scene2d') !== diagnostic.targetKind
        || diagnostic.sourcePath !== row.sourcePath || diagnostic.sourceRevision !== row.sourceRevision
        || diagnostic.code !== row.code || diagnostic.propertyPath !== row.propertyPath) return null;
      return { diagnostic, title: target.title, targetPath: target.sourcePath };
    } catch { return null; }
  }
  // F8 stays inside the active list. File steps use the other matching paths
  // in the same report and commit a new file filter only after a guarded open.
  function problemReturn(origin, indices) {
    if (!indices?.includes(origin.diagnostic.index)) return origin;
    const session = problemSession, backend = acceptedBackend;
    const { jobId, targetId, targetKind, selection } = origin.diagnostic;
    const current = () => available && !dialog.open && session === problemSession && backend === acceptedBackend
      && data?.job?.id === jobId && !invalidatedBackendJobs.has(jobId) && !document.querySelector('dialog[open]');
    let sourceIndex = origin.diagnostic.index;
    const pinned = selection && lastPlan?.jobId === jobId;
    const report = { body: { targetId, selection }, kind: targetKind, path: origin.targetPath, jobId, backend: data.backend };
    const activeNavigation = () => {
      const order = navigation.indices;
      return order.includes(sourceIndex) && (order.length > 1 || navigation.files) ? navigation : null;
    };
    // Only a refreshed host status can confirm all saved inputs, including
    // sibling scenes. Reading a job or the open document alone cannot.
    const back = pinned ? async (index, { signal, isCurrent, focus, leave }) => {
      const owns = () => !signal.aborted && current() && isCurrent() && ready() && lastPlan?.jobId === jobId
        && !requestBusy && !checkingTool() && !suspendedBehaviorCreation && !suspendedAssemblyInputMap;
      if (!owns() || index !== sourceIndex) return false;
      const { payload } = await fetchJsonApiRequest(PROJECT_BUILD_API_PATH + '?raw=0&refresh=1',
        { signal, cache: 'no-store' }, 45000, t('读取构建状态'));
      if (!owns()) return false;
      const resumed = { ...report, title: origin.title, backendId: data.backend.id, isCurrent, leave, fromSource: true, resumedReport: true,
        focus() {
          if (!current() || !isCurrent()) return;
          // The author may have changed filters before closing the report.
          focus(activeNavigation());
        } };
      if (!payload?.supported || !matchesReviewedReport(resumed, data.job, payload)) return false;

      beginDialogSession({ resumeReport: true });
      review = resumed; dialog.dataset.review = targetKind;
      activeTab = 'build'; selected = targetId;
      dialog.showModal();
      try {
        accept(payload); errorMessage = ''; errorDetails = '';
        render(); problems.focusDiagnostic(jobId, index);
        return true;
      } catch (error) {
        dialog.close();
        throw error;
      }
    } : null;
    const fileTarget = direction => direction === 1 ? navigation.files?.next : direction === -1 ? navigation.files?.previous : null;
    const navigation = {
      get indices() { return problems.navigationIndices(jobId); },
      get files() { return problems.fileSteps(jobId, sourceIndex); },
      current,
      move: (index, context) => move(index, context),
      moveFile(direction, context) {
        const destination = fileTarget(direction);
        return destination ? move(destination.index, context, direction) : false;
      },
    };
    async function move(index, { signal, isCurrent }, direction = 0) {
      const from = sourceIndex;
      const owns = () => !signal.aborted && current() && isCurrent() && sourceIndex === from
        && (direction ? fileTarget(direction)?.index === index : navigation.indices.includes(index));
      if (!owns()) return false;
      const verifyReport = direction && pinned;
      const { payload } = await fetchJsonApiRequest(PROJECT_BUILD_API_PATH + (verifyReport ? '?raw=0&refresh=1' : '?raw=0'),
        { signal, cache: 'no-store' }, verifyReport ? 45000 : 15000, t('读取构建状态'));
      if (!owns() || !payload?.supported) return false;
      if (verifyReport && !matchesReviewedReport(report, data.job, payload)) return false;
      if (direction && !pinned && canonicalJson(payload.job?.diagnostics) !== canonicalJson(data.job.diagnostics)) return false;
      const target = payload.scenes?.find(item => item.id === targetId);
      if (payload.job?.id !== jobId || backendSignature(payload.backend) !== backend || payload.catalogDiagnostic
        || !target || target.frozenOnly || target.sourcePath !== origin.targetPath
        || (target.kind ?? 'scene2d') !== targetKind) return false;
      const diagnostic = captureBuildDiagnostic(payload.job, index);
      if (!diagnostic.sourcePath || !diagnostic.sourceRevision
        || canonicalJson(diagnostic) !== canonicalJson(captureBuildDiagnostic(data.job, index))) return false;
      const message = payload.job.diagnostics[index].message;
      const opened = await openSource(diagnostic.sourcePath, diagnostic, {
        isCurrent: current, stepCurrent: owns,
        diagnostic: { code: diagnostic.code, severity: diagnostic.severity, messageKey: diagnosticLabel(diagnostic.code),
          detail: typeof message === 'string' ? message.slice(0, 8192) : '' },
      });
      if (typeof opened?.focus !== 'function' || !current()) return false;
      sourceIndex = index;
      if (direction) problems.followFile(jobId, index);
      repair.begin({ ...origin, diagnostic, navigation: activeNavigation(), back });
      opened.focus();
      return true;
    }
    return { ...origin, back, navigation: activeNavigation() };
  }
  const problems = setupProjectProblems({
    container: el('projectBuildProblems'),
    getContext: () => {
      const ctx = getContext();
      return { available: available && dialog.open && activeTab === 'build',
        blocked: !ctx.editable || ctx.dirty || ctx.creating || ctx.busy || requestBusy,
        token: JSON.stringify([problemSession, acceptedBackend, data?.job?.id || '']) };
    },
    async onOpen(row, { isCurrent, indices }) {
      const origin = diagnosticReturn(row);
      const opened = await navigateOwnedSource([row.sourcePath, row, {
        diagnostic: { code: row.code, severity: row.severity, messageKey: row.messageKey, detail: row.detail },
        isCurrent,
      }], isCurrent);
      // A legacy true result can mean that a protected draft stayed open.
      if (origin && typeof opened?.focus === 'function') {
        repair.begin(problemReturn(origin, indices));
      }
      return opened;
    },
  });
  // The host names the immediately preceding plan. Keep display fields
  // locally so resolved rows never need access to an expired job.
  function observePlan(job) {
    if (!job || job.kind !== 'plan' || job.backendId !== data.backend?.id || invalidatedBackendJobs.has(job.id)) {
      lastPlan = problemChanges = null; return;
    }
    if (job.status === 'running') { problemChanges = null; return; }
    if (job.id === lastPlan?.jobId) return; // A status refresh is not a new review.
    const previous = lastPlan;
    lastPlan = captureDiagnosticBaseline(job);
    const consecutive = previous && previous.jobId === job.previousPlanJobId
      && (!review?.fromSource || previous.jobId === review.previousJobId);
    const delta = consecutive && compareDiagnosticBaselines(previous, lastPlan);
    problemChanges = delta ? { ...delta, previousRows: previous.rows }
      : review?.fromSource || consecutive ? { unavailable: true } : null;
    if (review?.fromSource) review.onReviewed?.(job.id, lastPlan?.rows.length);
  }
  function renderProblems(job) {
    if (!job) { problems.setSnapshot(null); return; }
    // Consume the transfer once. Later polls must respect edits and Clear filters.
    const filters = job.status !== 'running' ? review?.filters : null;
    const repairedIndex = filters ? review.repairedIndex : undefined;
    const focusRepair = filters && !review.interacted && review.isCurrent();
    if (filters) { review.filters = null; review.repairedIndex = undefined; }
    try {
      if (job.backendId !== data?.backend?.id) throw new Error('Problem task backend changed');
      problems.setSnapshot(createProjectProblemsSnapshot({
        task: { id: job.id, kind: job.kind, status: job.status, backendId: job.backendId, sceneId: job.sceneId ?? '' },
        diagnostics: job.diagnostics.map(item => ({
          code: item.code, severity: item.severity ?? 'error', messageKey: diagnosticLabel(item.code),
          detail: typeof item.message === 'string' ? item.message.slice(0, 8192) : '',
          sourcePath: item.sourcePath ?? '', propertyPath: item.propertyPath ?? '', sourceRevision: item.sourceRevision ?? '',
          ...(item.sourceRange == null ? {} : { sourceRange: item.sourceRange }),
        })),
      }), { backendLabel: data.backend.label, changes: problemChanges, filters, repairedIndex, focusRepair,
        sceneLabel: data.scenes.find(scene => scene.id === job.sceneId)?.title });
    } catch { problems.setSnapshot(null, { invalid: true }); }
  }
  function render() {
    translatePage(dialog);
    const context = getContext(), job = data?.job;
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
    el('projectBuildProblems').hidden = Boolean(review && !job?.diagnostics?.length && !(job && problemChanges));
    if (review) {
      const target = selectedScene();
      el('projectBuildReviewTarget').textContent = t('{0} · {1}', t(review.kind === 'project' ? '项目组装' : '场景'), target?.title || review.title);
      el('projectBuildReviewPath').textContent = review.path;
      const entry = plan?.kind === 'project' && planScene === selected && review.isCurrent() ? plan.entrySceneId : '';
      el('projectBuildReviewEntry').hidden = !entry;
      el('projectBuildReviewEntry').textContent = entry ? t('启动场景：{0}', data.scenes.find(item => item.id === entry)?.title || entry) : '';
      el('projectBuildReviewContinue').disabled = !canContinueReview();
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
    selectCaseDraft(); caseDocuments?.render();
    el('projectBuildPlan').disabled = !mayStart('plan');
    el('projectBuildGenerate').textContent = t(projectTarget() ? '构建项目' : '构建场景');
    el('projectBuildGenerate').disabled = !mayStart('build');
    el('projectBuildHeadless').disabled = !mayStart('run', 'headless'); el('projectBuildWindow').disabled = !mayStart('run', 'window');
    renderControlProgram();
    renderPhysicsReplay();
    renderPhysicsCase();
    renderRuntimeCase();
    caseSuites?.render();
    el('projectBuildSuites').hidden = projectTarget() && !projectSuiteAvailable();
    el('projectBuildCaseReport').hidden = projectTarget() && !projectSuiteAvailable();
    caseReport?.render();
    backendProjects?.render();
    delivery?.refresh();
    if (data?.projectManagement?.scope === 'host-catalog') el('projectBuildRunNote').textContent = t('新设计先检查计划再构建；历史工程需明确设为运行工程。所有测试、控制与预览使用当前运行工程的冻结快照，无头测试不验证画面。');
    el('projectBuildCancel').hidden = !active;
    el('projectBuildCancel').disabled = requestBusy || cancelling || Boolean(review && (!review.isCurrent() || review.jobId !== job?.id));
    el('projectBuildStatus').textContent = review && errorMessage ? '' : requestBusy ? t('正在读取构建状态…') : job
      ? `${t(kindLabels[job.kind] || '构建任务')} · ${t(statusLabels[job.status] || '进行中')}${active ? ` · ${t(phaseLabels[job.phase] || '任务正在运行…')}` : ''}` : t('请选择场景并检查计划。');
    el('projectBuildError').hidden = !errorMessage; el('projectBuildError').textContent = errorMessage;
    const summary = planScene === selected && (!review || !errorMessage && review.isCurrent()) ? plan : null;
    el('projectBuildPlanSummary').hidden = !summary;
    el('projectBuildPlanCounts').textContent = summary ? summary.kind === 'project' ? t('{0} · {1} 个场景 · {2} 个角色 · {3} 个资源', summary.title, summary.sceneCount, summary.actorCount, summary.resourceCount) : t('{0} · {1} 个角色 · {2} 个资源', summary.title, summary.actorCount, summary.resourceCount) : '';
    const hasBehaviorCounts = Number.isSafeInteger(summary?.behaviorBindingCount) && summary.behaviorBindingCount >= 0
      && Number.isSafeInteger(summary?.behaviorSourceCount) && summary.behaviorSourceCount >= 0;
    el('projectBuildBehaviorCounts').hidden = !hasBehaviorCounts;
    el('projectBuildBehaviorCounts').textContent = hasBehaviorCounts ? t('{0} 个行为绑定 · {1} 份行为源码', summary.behaviorBindingCount, summary.behaviorSourceCount) : '';
    el('projectBuildSnapshot').textContent = summary ? t('快照：{0}', summary.snapshotId) : '';
    renderProblems(job);
    renderRuntimeObjects();
    jobOutput.render(job, errorDetails);
  }
  function schedule() {
    clearTimeout(timer); timer = null;
    if (available && (running() || checkingTool())) timer = setTimeout(() => { timer = null; void refresh(); }, errorMessage ? 3000 : 1000);
  }
  function accept(payload) {
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.scenes)) throw new Error('Invalid build state');
    if (review) {
      if (!dialog.open || !review.isCurrent() || review.backendId && review.backendId !== payload.backend?.id
        || !matchesBuildReview(review, payload)) {
        throw Object.assign(new Error('Review target or task changed.'), { errorCode: 'build_review_replaced' });
      }
      review.jobId = payload.job.id;
      review.backend = payload.backend;
    }
    if (payload.previewDocuments !== undefined && !Array.isArray(payload.previewDocuments)) throw new Error('Invalid preview documents');
    if (payload.catalogDiagnostic !== undefined && payload.catalogDiagnostic !== null
      && (typeof payload.catalogDiagnostic !== 'object' || Array.isArray(payload.catalogDiagnostic)
        || Object.keys(payload.catalogDiagnostic).length !== 1 || payload.catalogDiagnostic.code !== 'build_catalog_unavailable')) throw new Error('Invalid catalog diagnostic');
    if (payload.toolStatus !== undefined) {
      const checkedTool = validateExecutionToolStatus(payload.toolStatus);
      if (checkedTool.backendId !== payload.backend?.id) throw new Error('Invalid tool backend identity');
      payload = { ...payload, toolStatus: checkedTool };
    }
    const nextBackend = backendSignature(payload.backend);
    if (acceptedBackend !== null && nextBackend !== acceptedBackend) {
      lastPlan = problemChanges = null;
      if (['run', 'suite'].includes(data?.job?.kind) && data.job.id) invalidatedRuntimeJobs.add(data.job.id);
      for (const id of [planJob, data?.job?.kind === 'plan' && data.job.id, !review && payload.job?.kind === 'plan' && payload.job.id]) if (id) invalidatedBackendJobs.add(id);
      for (const id of [data?.latestBuild?.id, payload.latestBuild?.id]) if (id) invalidatedBuilds.add(id);
      plan = null; planScene = ''; planJob = ''; planBackend = '';
    }
    acceptedBackend = nextBackend; outputPulse++;
    const previous = selected; data = payload; selectDocument();
    if (activeTab === 'build' && previous !== selected) { plan = null; planScene = ''; }
    if (payload.job?.kind === 'plan') {
      if (payload.job.status === 'succeeded' && payload.job.plan && typeof payload.job.id === 'string' && payload.job.id.length > 0
        && payload.job.backendId === payload.backend?.id
        && !invalidatedBackendJobs.has(payload.job.id)
        && (invalidatedPlanJob ? payload.job.id !== invalidatedPlanJob : !invalidatedSnapshot || payload.job.plan.snapshotId !== invalidatedSnapshot)) {
        plan = payload.job.plan; planScene = payload.job.sceneId; planJob = payload.job.id || ''; planBackend = acceptedBackend;
      }
      else if (payload.job.status !== 'running') { plan = null; planScene = ''; }
    }
    if ((payload.job?.diagnostics || []).some(item => ['build_input_changed', 'build_snapshot_conflict', 'build_snapshot_changed'].includes(item.code))) { plan = null; planScene = ''; }
    observePlan(payload.job);
    if (!running()) cancelling = false;
  }
  function fail(error) {
    const code = error.payload?.errorCode || error.payload?.data?.errorCode || error.errorCode;
    if (review && code === 'build_review_replaced') {
      data = null; plan = null; planScene = ''; cancelling = false;
    }
    errorMessage = friendly(code || (review ? 'build_review_unknown' : '')); errorDetails = `${code || 'request_failed'}\n${error.message || ''}`;
    if (['build_input_changed', 'build_snapshot_conflict', 'build_snapshot_changed'].includes(code)) { plan = null; planScene = ''; }
  }
  async function refresh(force = false) {
    if (!available || requestBusy || review && !review.jobId) return;
    const epoch = ++requestEpoch; requestBusy = true; render();
    try {
      const { payload } = await fetchJsonApiRequest(force ? `${PROJECT_BUILD_API_PATH}?raw=0&refresh=1` : `${PROJECT_BUILD_API_PATH}?raw=0`, { cache: 'no-store' }, 15000, t('读取构建状态'));
      if (epoch !== requestEpoch) return;
      accept(payload); errorMessage = ''; errorDetails = '';
    } catch (error) { if (epoch === requestEpoch) fail(error); }
    finally { if (epoch === requestEpoch) { requestBusy = false; render(); schedule(); } }
  }
  async function submit(action, mode, replay = false, verify = false, physicsReplay = false, physicsVerify = false) {
    if (review && (action !== 'cancel' || !review.isCurrent() || review.jobId !== data?.job?.id)) return;
    if (action === 'cancel' ? !running() || requestBusy || cancelling : !mayStart(action, mode)) { render(); return; }
    let controlProgram, runtimeCase, physicsControlProgram, physicsReplayCase;
    if (physicsVerify) {
      if (!hasPhysicsReplayCapability() || !physicsReplayBuildSupported() || physicsCaseDocuments && !physicsCaseDocuments.runAllowed()) { render(); return; }
      try {
        physicsReplayCase = physicsCaseRead();
        if (canonicalJson(physicsReplayCase.program) !== canonicalJson(readPhysicsReplay())) throw new Error('input mismatch');
        if (!physicsTargets.accepts(physicsReplayCase.program)) throw Object.assign(new Error('target'), { errorCode: 'runtime_physics2d_input_target_invalid' });
        physicsCaseError = '';
      } catch {
        physicsCaseError = '物理验收格式或输入不匹配，请检查定义并明确复制当前输入。';
        el('projectBuildPhysicsCaseEditor').open = true; renderPhysicsCase(); el('projectBuildPhysicsCaseProgram').focus(); return;
      }
    }
    if (physicsReplay) {
      if (!hasPhysicsReplayCapability() || !physicsReplayBuildSupported() || physicsDocuments && !physicsDocuments.runAllowed()) { render(); return; }
      try {
        physicsControlProgram = readPhysicsReplay();
        if (!physicsTargets.accepts(physicsControlProgram)) throw Object.assign(new Error('target'), { errorCode: 'runtime_physics2d_input_target_invalid' });
        physicsReplayError = '';
      }
      catch (error) {
        physicsReplayError = error.errorCode === 'runtime_physics2d_input_target_invalid' ? '逐角色输入含当前冻结工程不可用的目标，请修正 JSON 后再运行。' : error.errorCode === 'runtime_physics2d_input_json' ? '物理输入步骤不是有效的 JSON，请检查后重试。'
          : errorLabels[error.errorCode] || errorLabels.runtime_physics2d_input_invalid;
        el('projectBuildPhysicsReplayEditor').open = true; renderPhysicsReplay(); el('projectBuildPhysicsReplayProgram').focus(); return;
      }
    }
    if (verify) {
      if (caseDocuments && !caseDocuments.runAllowed()) { render(); return; }
      try { runtimeCase = readRuntimeCase(); caseError = ''; }
      catch (error) {
        caseError = error.errorCode === 'runtime_case_json' ? '验收定义不是有效的 JSON，请检查后重试。'
          : errorLabels[error.errorCode] || errorLabels.runtime_case_invalid;
        el('projectBuildCaseEditor').open = true; renderRuntimeCase(); el('projectBuildCaseProgram').focus(); return;
      }
    }
    if (replay) {
      if (!hasControlCapability() || !controlSceneSupported()) { render(); return; }
      try { controlProgram = readControlProgram(); controlError = ''; }
      catch (error) {
        controlError = error.errorCode === 'runtime_control_json' ? '控制步骤不是有效的 JSON，请检查后重试。'
          : errorLabels[error.errorCode] || errorLabels.runtime_control_invalid;
        el('projectBuildControlEditor').open = true; renderControlProgram(); el('projectBuildControlProgram').focus(); return;
      }
    }
    clearTimeout(timer); timer = null;
    const body = action === 'cancel' ? { action, jobId: data.job.id }
      : action === 'run' ? { action, buildId: matchedBuild().id, mode, ...(controlProgram ? { controlProgram } : {}),
        ...(physicsControlProgram ? { physicsControlProgram, ...(physicsDocuments?.boundSceneId() ? { physicsReplaySceneId: physicsDocuments.boundSceneId() } : {}) } : {}),
        ...(physicsReplayCase ? { physicsReplayCase, ...(physicsCaseDocuments?.boundSceneId() ? { physicsReplaySceneId: physicsCaseDocuments.boundSceneId() } : {}) } : {}),
        ...(runtimeCase ? { runtimeCase, ...(projectTarget() ? { runtimeCaseSceneId: matchedBuild().controlSceneId, expectedSnapshotId: matchedBuild().snapshotId }
          : caseDocuments?.boundSceneId() ? { runtimeCaseSceneId: caseDocuments.boundSceneId() } : {}) } : {}) }
      : { action, ...(projectTarget() ? { targetId: selected } : { sceneId: selected }), ...(action === 'build' ? { expectedSnapshotId: plan.snapshotId } : {}) };
    return dispatchTask(body);
  }
  async function dispatchTask(body) {
    if (body.action === 'cancel') cancelling = true;
    if (body.action === 'plan') { plan = null; planScene = ''; }
    const epoch = ++requestEpoch; requestBusy = true; errorMessage = ''; errorDetails = ''; render();
    try {
      const { payload } = await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 15000, t('提交构建任务'));
      if (epoch !== requestEpoch) return;
      accept(payload);
    } catch (error) {
      if (epoch === requestEpoch) { fail(error); cancelling = false; }
      // A lost response can still have started a job. Reconcile with GET only.
    } finally {
      if (epoch === requestEpoch) {
        requestBusy = false; render(); schedule();
        if (!review && errorMessage && !running() && available) timer = setTimeout(() => { timer = null; void refresh(); }, 1000);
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
  caseDocuments = setupRuntimeCaseDocuments({
    container: el('projectBuildCaseDocuments'),
    getState: () => ({ ...getContext(), sceneId: projectTarget() ? matchedBuild()?.controlSceneId || '' : selectedScene()?.id || '',
      contextKey: runtimeCaseOwner(), project: projectTarget(),
      frozenSceneVersion: projectTarget() ? matchedBuild()?.scenes?.find(item => item.sceneId === matchedBuild()?.controlSceneId)?.sourceRevision || '' : '',
      available: available && (!projectTarget() || Boolean(runtimeCasePlan())),
      visible: dialog.open, session: dialogSession, active: requestBusy || running() || checkingTool() || caseSuites?.isBusy(), offline: catalogUnavailable() }),
    getText: () => el('projectBuildCaseProgram').value,
    setText: text => { el('projectBuildCaseProgram').value = text; caseError = ''; },
    request: typeof requestProjectBuildDocument === 'function' ? requestProjectBuildDocument
      : async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 45000, t('管理运行验收文档'))).payload,
    onChange: render,
  });
  physicsDocuments = setupPhysicsReplayDocuments({
    container: el('projectBuildPhysicsDocuments'),
    getState: () => ({ ...getContext(), sceneId: hasPhysicsReplayCapability() ? matchedBuild()?.entrySceneId || '' : '',
      buildIdentity: JSON.stringify([matchedBuild()?.id || '', matchedBuild()?.snapshotId || '', data?.backend?.id || '']),
      available: available && hasPhysicsReplayCapability(), visible: dialog.open && activeTab === 'build', session: dialogSession,
      active: requestBusy || running() || checkingTool() || caseDocuments?.isBusy() || physicsCaseDocuments?.isBusy() || caseSuites?.isBusy() || backendProjects?.isBusy?.() || delivery?.isBusy(),
      offline: catalogUnavailable() }),
    getText: () => el('projectBuildPhysicsReplayProgram').value,
    setText: text => { physicsCaseSelectionRevision++; el('projectBuildPhysicsReplayProgram').value = text; physicsReplayError = ''; },
    request: typeof requestProjectBuildDocument === 'function' ? requestProjectBuildDocument
      : async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 45000, t('管理物理回放文档'))).payload,
    onChange: () => { physicsCaseSelectionRevision++; render(); },
  });
  physicsCaseDocuments = setupPhysicsCaseDocuments({
    container: el('projectBuildPhysicsCaseDocuments'),
    getState: () => ({ ...getContext(), sceneId: hasPhysicsReplayCapability() ? matchedBuild()?.entrySceneId || '' : '',
      buildIdentity: JSON.stringify([matchedBuild()?.id || '', matchedBuild()?.snapshotId || '', data?.backend?.id || '']),
      available: available && hasPhysicsReplayCapability(), visible: dialog.open && activeTab === 'build', session: dialogSession,
      active: requestBusy || running() || checkingTool() || caseDocuments?.isBusy() || physicsDocuments?.isBusy() || caseSuites?.isBusy() || backendProjects?.isBusy?.() || delivery?.isBusy(),
      offline: catalogUnavailable() }),
    getText: () => el('projectBuildPhysicsCaseProgram').value,
    setText: text => { physicsCaseSelectionRevision++; el('projectBuildPhysicsCaseProgram').value = text; physicsCaseError = ''; },
    request: typeof requestProjectBuildDocument === 'function' ? requestProjectBuildDocument
      : async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 45000, t('管理物理验收文档'))).payload,
    onChange: () => { physicsCaseSelectionRevision++; render(); },
  });
  const projectSuiteAvailable = () => Boolean(runtimeCasePlan() && (!projectTarget() || data?.backend?.capabilities?.includes('project.runtime-case-suite')));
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
        if (!review && errorMessage && !running() && available) timer = setTimeout(() => { timer = null; void refresh(); }, 1000); }
    }
  }
  caseReport = setupRuntimeCaseReport({ container: el('projectBuildCaseReport'),
    getState: () => ({ available: available && (!projectTarget() || projectSuiteAvailable()), visible: dialog.open, session: dialogSession,
      sceneId: projectTarget() ? matchedBuild()?.controlSceneId || '' : selectedScene()?.id || '', targetId: selected,
      snapshotId: matchedBuild()?.snapshotId || '', buildId: matchedBuild()?.id || '', backendId: data?.backend?.id || '', job: data?.job }),
    request: typeof requestProjectBuildDocument === 'function' ? requestProjectBuildDocument
      : async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 45000, t('读取用例报告'))).payload,
  });
  delivery = setupBackendProjectDelivery({
    getContext: () => ({ available: available && data?.projectManagement?.delivery === 'viento-build-delivery-v1', visible: dialog.open && activeTab === 'build', session: dialogSession,
      sceneId: selectedScene()?.id || '', backendId: data?.backend?.id || '', backendIdentity: acceptedBackend,
      busy: requestBusy || running() || checkingTool() || caseDocuments?.isBusy() || physicsDocuments?.isBusy() || physicsCaseDocuments?.isBusy() || caseSuites?.isBusy() }),
    prepare: (payload, signal) => requestExport(payload, signal),
    checkDownload: (id, signal) => checkExport(id, signal), release: id => releaseExport(id), onChange: render,
  });
  backendProjects = setupBackendProject({ container: el('projectBuildBackendProjects'),
    getState: () => ({ available, visible: dialog.open && activeTab === 'build', session: dialogSession,
      sceneId: selectedScene()?.id || '', backendId: data?.backend?.id || '', backendIdentity: acceptedBackend, requestEpoch,
      projects: data?.projects, projectManagement: data?.projectManagement, latestBuild: matchedBuild(),
      busy: requestBusy || running() || checkingTool() || delivery?.isBusy(),
      canSelect: !delivery?.isBusy() && !requestBusy && !running() && !checkingTool() && !caseDocuments?.isBusy() && !physicsDocuments?.isBusy() && !physicsCaseDocuments?.isBusy() && !caseSuites?.isBusy() }),
    onChange: render,
    onDeliver: (receipt, owner) => delivery.open(receipt, owner),
    onSelect: (status, owner) => {
      if (!dialog.open || activeTab !== 'build' || dialogSession !== owner.session || selected !== owner.sceneId
        || acceptedBackend !== owner.backendIdentity || requestEpoch !== owner.requestEpoch || backendSignature(status.backend) !== acceptedBackend) return false;
      accept(status); render(); return true;
    },
    onSelectSettled: ({ owner, accepted }) => {
      // Selection may have succeeded at the host even if its response was lost. Reconcile with GET only.
      if (!accepted && dialog.open && activeTab === 'build' && dialogSession === owner.session && selected === owner.sceneId
        && acceptedBackend === owner.backendIdentity && requestEpoch === owner.requestEpoch) void refresh(true);
    },
    request: async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body) }, 15000, t('读取后端工程详情'))).payload,
  });
  caseSuites = setupRuntimeCaseSuites({ container: el('projectBuildSuites'),
    getState: () => ({ ...getContext(), sceneId: projectTarget() ? matchedBuild()?.controlSceneId || '' : selectedScene()?.id || '',
      targetId: selected, contextKey: runtimeCaseOwner(), project: projectTarget(),
      frozenSceneVersion: projectTarget() ? matchedBuild()?.scenes?.find(item => item.sceneId === matchedBuild()?.controlSceneId)?.sourceRevision || '' : '',
      available: available && (!projectTarget() || projectSuiteAvailable()), visible: dialog.open, session: dialogSession,
      active: requestBusy || running() || checkingTool() || caseDocuments?.isBusy() || physicsDocuments?.isBusy() || physicsCaseDocuments?.isBusy(), offline: catalogUnavailable(),
      snapshotId: matchedBuild()?.snapshotId || '', buildId: matchedBuild()?.id || '', backendId: data?.backend?.id || '', canRun: mayStart('run', 'headless') && projectSuiteAvailable(), job: data?.job }),
    request: typeof requestProjectBuildDocument === 'function' ? requestProjectBuildDocument
      : async body => (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 45000, t('管理运行验收文档'))).payload,
    onRun: runSuite, onInspect: documentId => void caseReport.open(documentId), onChange: render,
  });
  // Review is an explicit plan request. Never pass through the ordinary
  // picker defaults or consume an earlier plan for the same document.
  function openReview({ receipt, title, path, isCurrent, leave, focus, fromSource = false, backendId, previousJobId, repaired, onReviewed }) {
    const context = getContext();
    if (!available || dialog.open || requestBusy || running() || checkingTool() || (backendId && data?.backend && backendId !== data.backend.id) || suspendedBehaviorCreation || suspendedAssemblyInputMap
      || !context.editable || context.busy || context.dirty || context.creating || !isCurrent()) return false;
    const body = createBuildReviewRequest(receipt);
    // Capture before the new dialog session retires the previous task view.
    // Keep this local to the source return, outside the plan request.
    const filters = fromSource && previousJobId === lastPlan?.jobId ? problems.captureFilters(previousJobId) : null;
    // Bind the saved edit to the exact diagnostic that opened the source.
    // Only the old index survives locally until both reports can be paired.
    let repairedIndex;
    if (filters && repaired?.jobId === previousJobId && repaired.sourceRevision && data?.job?.id === previousJobId) {
      try {
        const original = captureBuildDiagnostic(data.job, repaired.index);
        if (canonicalJson(original) === canonicalJson(repaired)) repairedIndex = original.index;
      } catch { /* An expired location must not prevent an explicit review. */ }
    }
    clearTimeout(timer); timer = null;
    beginDialogSession();
    review = { body, kind: receipt.targetKind, title, path, isCurrent, leave, focus, fromSource, backendId, previousJobId, onReviewed, filters, repairedIndex, jobId: '' };
    problemChanges = null;
    dialog.dataset.review = review.kind;
    activeTab = 'build'; selected = body.targetId;
    data = null; plan = null; planScene = ''; planJob = ''; planBackend = ''; cancelling = false;
    dialog.showModal(); dialog.scrollTop = 0;
    void dispatchTask(body);
    return true;
  }
  // A slow plan can finish after the author starts using the dialog.
  // Keep the recommendation visible without taking over their focus.
  for (const event of ['pointerdown', 'keydown', 'input', 'wheel']) {
    dialog.addEventListener(event, () => {
      if (review?.repairedIndex !== undefined) review.interacted = true;
    }, { capture: true, passive: true });
  }
  function canContinueReview() {
    return Boolean(review && dialog.open && review.isCurrent() && !getContext().busy && !requestBusy && !errorMessage
      && data?.job?.status === 'succeeded' && review.jobId === planJob && plan && planScene === selected
      && planBackend === acceptedBackend && backendUnchanged() && liveScene());
  }
  function endReview() {
    review = null; delete dialog.dataset.review;
  }
  el('projectBuildReviewContinue').addEventListener('click', () => {
    if (!canContinueReview() || !review.leave()) return;
    selections.build = selected; endReview(); render();
    el('projectBuildScene').focus();
  });
  button.addEventListener('click', () => { if (available && !dialog.open) {
    if (review) { requestEpoch++; requestBusy = false; endReview(); }
    beginDialogSession();
    render(); dialog.showModal(); void refresh();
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
    if (review?.resumedReport) finishDialogClose();
  }
  el('projectBuildClose').addEventListener('click', closeFromEditor);
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeFromEditor(); });
  dialog.addEventListener('close', finishDialogClose);
  function finishDialogClose() {
    if (dialog.open || handledCloseSession === dialogSession) return;
    handledCloseSession = dialogSession;
    const origin = review;
    if (origin) {
      // Closing leaves the host job alone. An unacknowledged POST may
      // still succeed, but it cannot take over a later review.
      requestEpoch++; requestBusy = false; endReview();
      schedule();
    }
    jobOutput.closed();
    caseDocuments.closed();
    physicsDocuments?.closed();
    physicsCaseDocuments?.closed();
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
    else if (!suspendedBehaviorCreation && !suspendedAssemblyInputMap) button.focus();
  }
  const tabs = ['projectBuildTabPreview', 'projectBuildTabBuild'];
  function selectTab(index, focus = false) {
    if (review || !previewSupported || projectTarget() && index === 0) return;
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
  el('projectBuildScene').addEventListener('change', () => { if (review) return; selected = el('projectBuildScene').value; selections[activeTab] = selected; if (activeTab === 'build') { plan = null; planScene = ''; } if (!documentsForTab().some(item => item.id === selected)) selectDocument(); render(); });
  el('projectBuildPlan').addEventListener('click', () => void submit('plan'));
  el('projectBuildGenerate').addEventListener('click', () => void submit('build'));
  el('projectBuildHeadless').addEventListener('click', () => void submit('run', 'headless'));
  el('projectBuildControl').addEventListener('click', () => void submit('run', 'headless', true));
  el('projectBuildPhysicsReplay').addEventListener('click', () => void submit('run', 'headless', false, false, true));
  el('projectBuildPhysicsCaseRun').addEventListener('click', () => void submit('run', 'headless', false, false, false, true));
  el('projectBuildPhysicsCaseProgram').addEventListener('input', () => { physicsCaseError = ''; physicsCaseSelectionRevision++; physicsCaseDocuments?.changed(); renderPhysicsCase(); });
  el('projectBuildPhysicsCaseInput').addEventListener('click', () => {
    try {
      const current = el('projectBuildPhysicsCaseProgram').value;
      let value = current.trim() ? JSON.parse(current) : { format: 'viento-physics2d-replay-case', schemaVersion: 1, checks: [] };
      if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.checks)) throw new Error('invalid');
      value.program = readPhysicsReplay(); el('projectBuildPhysicsCaseProgram').value = JSON.stringify(value, null, 2);
      physicsCaseSelectionRevision++; physicsCaseDocuments?.changed(); physicsCaseError = ''; renderPhysicsCase();
    } catch { physicsCaseError = '物理验收格式或输入不匹配，请检查定义并明确复制当前输入。'; renderPhysicsCase(); }
  });
  el('projectBuildPhysicsCaseUseInput').addEventListener('click', () => {
    try {
      const value = physicsCaseRead();
      if (physicsDocuments && !physicsDocuments.confirmReplace()) return;
      el('projectBuildPhysicsReplayProgram').value = JSON.stringify(value.program, null, 2);
      physicsCaseSelectionRevision++; physicsDocuments?.generated(); physicsReplayError = ''; physicsCaseError = ''; render();
    } catch { physicsCaseError = '物理验收格式或输入不匹配，请检查定义并明确复制当前输入。'; renderPhysicsCase(); }
  });
  el('projectBuildPhysicsCaseSample').addEventListener('click', () => {
    const value = sampledPhysicsCase();
    if (!value || !mayStart('run', 'headless')) return;
    if (el('projectBuildPhysicsCaseProgram').value.trim() && !window.confirm(t('生成会替换验收草稿，继续吗？'))) return;
    el('projectBuildPhysicsCaseProgram').value = JSON.stringify(value, null, 2); physicsCaseSelectionRevision++; physicsCaseDocuments?.generated(); physicsCaseError = ''; renderPhysicsCase();
  });
  el('projectBuildPhysicsCaseAdd').addEventListener('click', () => {
    try {
      let value = JSON.parse(el('projectBuildPhysicsCaseProgram').value);
      if (!Array.isArray(value.checks)) throw new Error('invalid');
      const number = id => { const raw = el(id).value; if (!raw.trim() || !Number.isFinite(Number(raw))) throw new Error('invalid'); return Number(raw); };
      const check = { instanceId: el('projectBuildPhysicsCaseInstance').value.trim(), stepIndex: number('projectBuildPhysicsCaseStep') };
      if (el('projectBuildPhysicsCasePosition').checked) check.positionAfter = { value: [number('projectBuildPhysicsCaseX'), number('projectBuildPhysicsCaseY')], tolerance: [number('projectBuildPhysicsCaseToleranceX'), number('projectBuildPhysicsCaseToleranceY')] };
      const contact = el('projectBuildPhysicsCaseContact').value;
      if (contact === 'yes' || contact === 'no') { check.contact = { exists: contact === 'yes' }; const body = el('projectBuildPhysicsCaseBody').value.trim(); if (body) check.contact.bodyId = body; }
      value.checks = value.checks.filter(row => row.instanceId !== check.instanceId || row.stepIndex !== check.stepIndex).concat(check);
      value = validateProjectPhysics2DReplayCase(value);
      el('projectBuildPhysicsCaseProgram').value = JSON.stringify(value, null, 2); physicsCaseSelectionRevision++; physicsCaseDocuments?.changed(); physicsCaseError = ''; renderPhysicsCase();
    } catch { physicsCaseError = '检查无效，请核对实例、步骤、位置、容差和碰撞体编号。'; renderPhysicsCase(); }
  });
  el('projectBuildPhysicsReplayExample').addEventListener('click', () => {
    if (!mayStart('run', 'headless') || !hasPhysicsReplayCapability() || !physicsReplayBuildSupported()) { render(); return; }
    if (physicsDocuments && !physicsDocuments.confirmReplace()) return;
    const input = el('projectBuildPhysicsReplayProgram'); input.value = JSON.stringify(defaultPhysicsReplay(), null, 2);
    physicsCaseSelectionRevision++; physicsDocuments?.generated(); physicsReplayError = ''; renderPhysicsReplay(); renderPhysicsCase(); input.focus(); input.selectionStart = input.selectionEnd = 0;
  });
  function editPhysicsRange(pressed) {
    let program; try { program = readPhysicsReplay(); } catch { renderPhysicsReplay(); return; }
    if (!physicsTargets.canEdit(program)) return;
    const action = el('projectBuildPhysicsRangeAction').value;
    const startText = el('projectBuildPhysicsRangeStart').value, endText = el('projectBuildPhysicsRangeEnd').value;
    const start = Number(startText), end = Number(endText), error = el('projectBuildPhysicsRangeError');
    if (!PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS.includes(action) || !/^\d+$/.test(startText) || !/^\d+$/.test(endText)
      || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end > 30 || start > end || (pressed && end === 30)) {
      error.hidden = false; error.textContent = t('请输入有效的 1–30 步范围；按下范围不能包含第 30 步。'); return;
    }
    const updated = setProjectPhysics2DInputReplayRange(program, action, start - 1, end - 1, pressed, physicsTargets.selectedInstance(program));
    if (JSON.stringify(program) !== JSON.stringify(updated)) {
      el('projectBuildPhysicsReplayProgram').value = JSON.stringify(updated, null, 2);
      physicsCaseSelectionRevision++; physicsDocuments?.changed();
    }
    physicsReplayError = ''; error.hidden = true; renderPhysicsReplay(); renderPhysicsCase();
  }
  el('projectBuildPhysicsRangePress').addEventListener('click', () => editPhysicsRange(true));
  el('projectBuildPhysicsRangeRelease').addEventListener('click', () => editPhysicsRange(false));
  el('projectBuildPhysicsReplayProgram').addEventListener('input', () => { physicsReplayError = ''; physicsCaseSelectionRevision++; physicsDocuments?.changed(); renderPhysicsReplay(); renderPhysicsCase(); });
  el('projectBuildCaseRun').addEventListener('click', () => void submit('run', 'headless', false, true));
  el('projectBuildCaseGenerate').addEventListener('click', () => {
    if (!mayStart('run', 'headless')) { render(); return; }
    const definition = sampledRuntimeCase();
    if (!definition) { renderRuntimeCase(); return; }
    const input = el('projectBuildCaseProgram'); input.value = JSON.stringify(definition, null, 2);
    caseDocuments.generated();
    caseError = ''; el('projectBuildCaseEditor').open = true; renderRuntimeCase(); input.focus(); input.selectionStart = input.selectionEnd = 0;
  });
  el('projectBuildCaseProgram').addEventListener('input', () => { caseError = ''; caseDocuments.changed(); renderRuntimeCase(); });
  el('projectBuildControlTarget').addEventListener('change', () => {
    controlTarget = el('projectBuildControlTarget').value; renderControlProgram();
  });
  el('projectBuildControlExample').addEventListener('click', () => {
    if (!mayStart('run', 'headless') || !hasControlCapability() || !controlSceneSupported()) { render(); return; }
    const target = controlTarget && instanceControlTargets().find(item => item.instanceId === controlTarget);
    if (controlTarget && !target) { renderControlProgram(); return; }
    const example = defaultControlProgram();
    if (target) {
      example.schemaVersion = 2;
      example.steps = example.steps.map(step => ({ inputs: [{ instanceId: target.instanceId, ...step }] }));
    }
    const input = el('projectBuildControlProgram'); input.value = JSON.stringify(validateSceneControlProgram(example), null, 2);
    controlError = ''; renderControlProgram(); input.focus(); input.selectionStart = input.selectionEnd = 0;
  });
  el('projectBuildControlProgram').addEventListener('input', () => { controlError = ''; renderControlProgram(); });
  el('projectBuildWindow').addEventListener('click', () => void submit('run', 'window'));
  el('projectBuildCancel').addEventListener('click', () => void submit('cancel'));
  el('projectBuildRuntimeSearch').addEventListener('input', () => { runtimeSearch = el('projectBuildRuntimeSearch').value; renderRuntimeObjects(); });
  onLanguageChange(() => {
    // Localized search can change which files match while the report is closed.
    render();
    repair?.refresh?.();
  });
  return { openReview, suspendBehaviorCreation, resumeBehaviorCreation, discardBehaviorCreation, suspendAssemblyForInputMap, resumeAssemblyFromInputMap, discardAssemblyInputMap, setAvailable(value, commands = [], capabilities = {}) {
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
    if (!available) { lastPlan = problemChanges = null; jobOutput.closed(); requestEpoch++; requestBusy = false; toolCheckBusy = false; clearTimeout(timer); timer = null; if (dialog.open) dialog.close(); }
    render();
  } };
}
