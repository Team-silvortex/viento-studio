# 文档中心

从要完成的任务进入。本文中的“工程”指一份 workspace；部分界面仍使用“作品”或“作品库”名称。主线是 **设定 → 投影 → 场景实现 → 组装构建 → 工程交付**，各专题沿同一份作者数据工作。

[快速开始](GETTING_STARTED.md) · [完整工作流](PROJECT_WORKFLOW.md) · [0.5.0 验收目标](MILESTONE_0.5.0.md) · [当前状态](STATUS.md) · [开发路线](ROADMAP.md) · [历史索引](history/README.md)

当前源码的[0.3.2 发布记录](RELEASE_0.3.2.md)收录[首次动画片段选择](SCENE_BEHAVIORS.md#首次创建时选择动画片段)与[Lese 保存态控制、场景目录和行为提案](LESELANG_CONTROL.md)；本次验证见[发布检查](test-results/release-0.3.2/README.md)，上一版见[0.3.1 发布记录](RELEASE_0.3.1.md)。本次只发布源码，本机安装仍为 0.2.0。源码版本、安装包和平台覆盖以 [STATUS](STATUS.md) 为准；操作和契约查专题指南，逐轮验证查历史记录。先确认使用的源码或安装包范围，再按下列入口操作。

## 第一次使用

| 需要做什么 | 从这里开始 |
| --- | --- |
| 选择启动方式、创建第一份工程、体验样例 | [快速开始](GETTING_STARTED.md) |
| 判断源码功能、安装包与平台差异 | [当前能力与平台](STATUS.md) |
| 了解接下来先做什么、0.3／0.4／0.5 如何验收 | [分阶段开发路线](ROADMAP.md#内置创作到交付的推进顺序)、[下一轮三项工作](ROADMAP.md#接下来的三项开发工作) |
| 配置类型、编辑正文、保存与迁移 | [项目工作流](PROJECT_WORKFLOW.md) |
| 在字段表中修改数值、文字和开关 | [字段编辑](FIELD_EDITING.md) |
| 使用图片、视频与音频，切换界面语言 | [图片／视频／音频](MEDIA_RESOURCES.md)、[三语设置](LANGUAGES.md) |
| 组织影视人物、剧本场次、分镜和拍摄／后期计划 | [影视创作工作流](FILM_WORKFLOW.md) |
| 分享文档、备份工程或保存单个素材 | [导出](EXPORT.md) |
| 选择对象和资源，在工程之间复用 | [资源包](RESOURCE_PACKAGES.md) |

## 二维创作、运行与交付

按 [设定到交付的完整流程](PROJECT_WORKFLOW.md#8-从设定到场景再交付生成工程) 选择当前环节；专题页负责具体按钮、格式和限制。

| 需要做什么 | 从这里开始 |
| --- | --- |
| 打开可编辑的俯视收集游戏初稿、查看玩法和迁移边界 | [晶石庭院](../examples/topdown-collect/README.md)、[本轮证据](test-results/topdown-collect/README.md) |
| 场景实例／分组、布局与源码草稿预览、构建和测试 | [构建与运行](PROJECT_BUILD.md) |
| 首次建立行为并填写参数、按名称连接对象／动作、音轨或动画片段 | [首次参数配置](SCENE_BEHAVIORS.md#首次创建时配置参数)、[名称连接](SCENE_BEHAVIORS.md#首次创建时按名称连接参数)、[音轨选择](SCENE_BEHAVIORS.md#首次创建时选择音轨)、[动画片段选择](SCENE_BEHAVIORS.md#首次创建时选择动画片段) |
| 设置运行主相机的固定中心／实例跟随，保留独立编辑取景 | [二维运行主相机](SCENE_CAMERA2D.md) |
| 编辑屏幕文本／状态条、锚点与共享状态样本 | [场景 HUD](SCENE_HUD2D.md) |
| 新建多演员配方、起始排布、九域编辑及生成独立运行场景 | [场景片段组合](SCENE_COMPOSITION.md) |
| 用按键开始游戏、用玩法事件进入结果场景 | [场景导航行为](SCENE_NAVIGATION.md) |
| 从失败页重试关卡并复位分数、生命等状态 | [关卡重试](SCENE_RETRY.md) |
| 重建当前关卡并只复位指定共享状态 | [原地重启](SCENE_RESTART.md) |
| 暂停当前访问、设置提示与恢复松键保护 | [项目暂停与恢复](PROJECT_PAUSE.md) |
| 多场景项目、启动入口、键盘映射、运行与工程交付 | [项目组装](PROJECT_ASSEMBLY.md) |
| 跨场景保留计数／标记，查看变更与行为来源 | [项目共享状态](PROJECT_SHARED_STATE.md) |
| 行为间发布／订阅通知，查看处理顺序、来源与精确回执位置 | [项目事件](PROJECT_EVENTS.md)、[事件位置观察](BACKEND_MIDDLEWARE.md#项目事件发布与投递位置) |
| 行为播放／停止当前场景音轨、观察回执与来源 | [行为驱动场景声音](PROJECT_AUDIO_CONTROLS.md) |
| 查看当前任务的问题、筛选诊断并返回原文修复 | [任务问题列表](PROJECT_BUILD.md#当前任务问题列表) |
| 多实例挂载 GDScript／Rust、编辑参数／信号、选入音轨或动画片段编号及错误定位 | [场景行为绑定](SCENE_BEHAVIORS.md) |
| 创建与编辑物理、角色运动、平台与碰撞，以及受限物理输入回放和验收 | [二维物理](SCENE_PHYSICS2D.md) |
| 编辑音轨与时间提示、选择 WAV 并试听／暂停／定位、Godot 播放及资源交付 | [场景声音](SCENE_AUDIO.md) |
| 创建／编辑关键帧与序列帧、命名片段、时长调整与轨道复制、行为／事件控制、预览及 Godot 工程交付 | [场景动画](SCENE_ANIMATION.md) |
| 查看运行对象、检索实例／定义并返回冻结声明 | [运行对象与采样](RUNTIME_OBJECTS.md) |
| 在 Godot／Bevy 上回放全局或独立实例方向并逐步观察 | [有限控制回放](RUNTIME_CONTROL.md) |
| 保存、迁移用例并在冻结实例场景上检查逐步位置／状态预期 | [运行验收用例](RUNTIME_CASES.md) |
| 有序批量验收、成员顺序与联合预算 | [运行验收组](RUNTIME_CASE_SUITES.md) |
| 查看批次中每份用例的失败步骤并下载独立 JSON | [成员报告](RUNTIME_CASE_REPORTS.md) |
| 查看各后端生成工程、来源、文件库存与保留原因 | [后端工程管理](BACKEND_PROJECTS.md) |
| 同一无图场景在 Godot／Bevy 上构建与无头运行 | [Bevy 第二后端](BEVY_BACKEND.md) |

三维场景使用独立的[创作、预览与 Godot 导出入口](SCENE3D.md)，当前不并入二维项目组装。

## 工程格式与语义操作

| 主题 | 负责说明的文档 |
| --- | --- |
| 工程格式、类型与旧项目兼容概览 | [通用项目](GENERIC_PROJECTS.md) |
| 目录、权威数据、缓存、素材位置与迁移边界 | [工程布局](WORKSPACE_LAYOUT.md) |
| 内置起始包、文档模板、创建来源和兼容规则 | [工程模板](PROJECT_TEMPLATES.md) |
| 同一 OC 的 RPG、视觉小说、文学与戏剧配置 | [子模板与多份投影](OBJECT_PROJECTIONS.md) |
| 文档身份、背景故事与共享归属 | [文档模型](OC_DOCUMENT_MODEL.md) |
| 对象查询、字段来源与单属性修改 | [世界与对象](WORLD_PROJECTION.md) |
| 用 Lese 查询保存态对象／动画／首次行为目录、填写参数并审阅字段或行为创建提案 | [LeseLang 控制](LESELANG_CONTROL.md)、[动画与首次行为](LESELANG_CONTROL.md#动画目录与首次行为创建) |
| 核对 Lese 实际覆盖、运行器适配与 AI 助手的接线顺序 | [覆盖与缺口](LESELANG_CONTROL.md#当前覆盖与控制缺口)、[助手推进](LESELANG_CONTROL.md#ai-助手的渐进接入)、[WASM 边界](LESELANG_CONTROL.md#wasm-接入的实际边界) |
| 多对象属性提交、读取屏障与恢复 | [批量事务](WORLD_TRANSACTIONS.md) |
| 创建对象、追加关系、绑定已登记资源 | [对象创建](WORLD_OBJECT_CREATE.md)、[对象关系](WORLD_RELATIONS.md)、[资源绑定](WORLD_RESOURCES.md) |
| 机器可读格式和额外运行时校验 | [Schemas](../schemas/README.md) |
| 本机设置、最近工程、备份与外置素材绑定 | [本机数据目录](LOCAL_DATA_STORAGE.md) |

## 开发与平台

| 主题 | 文档 |
| --- | --- |
| 跨架构功能、实现证据、四维成熟度与工作流筛选 | [当前功能图谱](FUNCTION_ATLAS.md)、[离线交互版](function-atlas.html) |
| 已实现的分层、模块职责、依赖方向与调用路径 | [系统架构](ARCHITECTURE.md)、[Studio 模块](STUDIO_MODULES.md)、[场景创作工作流](SCENE_AUTHORING.md) |
| 可移植解析、字段、存储及语义规划接口 | [引擎接口](../engine/README.md) |
| 执行能力描述符、可信宿主注册表与具体引擎隔离 | [执行后端中间层](BACKEND_MIDDLEWARE.md) |
| 本机 Godot 修订来源、重建、验证与回退 | [Godot 工具链](GODOT_TOOLCHAIN.md) |
| 准备外置LeseLang worker、运行只读CLI和核对SDK来源 | [Lese工具与控制边界](LESELANG_CONTROL.md#准备本机执行工具) |
| Node 本地服务、索引与维护命令 | [脚本说明](../scripts/README.md) |
| 桌面启动、打包、原生交互和清理 | [桌面说明](../desktop/README.md) |
| Android 私有存储、构建与设备限制 | [移动端说明](../mobile/README.md) |
| 如何验证修改、复现问题与保存证据 | [测试指南](TESTING.md) |
| 参考游戏的菜单、暂停与重开如何组合 | [晶石庭院](../examples/topdown-collect/README.md)、[流程组合验收](test-results/topdown-game-flow/README.md) |
| 当前 cookie 传递依赖补丁、告警条件与源码／安装区别 | [cookie 安全修复](SECURITY_COOKIE_2026-12-02.md)、[验证记录](test-results/cookie-security-2026-12-02/README.md) |
| 代码、文档及发布维护约定 | [贡献指南](../.github/CONTRIBUTING.md) |

## 架构演进

[开发路线](ROADMAP.md) 汇总阶段状态、下一步和验收条件。[下一代架构书](NEXT_ARCHITECTURE.zh-CN.md) 保存长期目标模型与设计推导；其中的目标须经实现和测试后才能列入 [当前状态](STATUS.md)。

| 决策 | 记录 |
| --- | --- |
| 软件版本与工程数据兼容 | [ADR 0001](adr/0001-product-version-and-data-compatibility.md) |
| World 投影、字段权威来源 | [ADR 0002](adr/0002-world-projection-and-property-authority.md) |
| 单属性命令 | [ADR 0003](adr/0003-single-property-command.md) |
| 可恢复的多源属性提交 | [ADR 0004](adr/0004-recoverable-source-changesets.md) |
| 对象创建、关系追加、资源绑定 | [ADR 0005](adr/0005-recoverable-object-creation.md)、[ADR 0006](adr/0006-recoverable-relation-registration.md)、[ADR 0007](adr/0007-recoverable-resource-binding.md) |
| Nuis 原生方向、GUI 宿主与副引擎 | [ADR 0008](adr/0008-native-nuis-and-bootstrap-runtime.md) |

## 示例与历史

- [Epic of Viento Line](examples/README.md)：独立官方作品，说明现有作品如何使用通用定义。
- [Scene3D](../examples/scene3d/README.md)：独立方块、相机和方向光；只读预览与显式 Godot 工程导出。
- [Crystal Courtyard / 晶石庭院](../examples/topdown-collect/README.md)：普通作者工程中的四场景、真实收集／伤害、开门、胜负与不同成员重试；可复制编辑和迁移，仍为有限会话初稿。
- [Scene2D](../examples/scene2d/README.md)：仓库内合成工程，验证从设计声明到运行产物。
- [场景片段组合](../examples/scene-composition/README.md)：单文件配方展开到现有 v3；已保存／当前草稿可预览并查看贡献来源，单实例局部覆盖可检查后应用到当前原文草稿并普通保存。已保存配方可在预览中显式生成独立 Scene2D，再进入构建与工程交付。
- [关键帧动画](../examples/scene-animation/README.md)：独立视觉偏移、旋转、缩放和透明度，无外部素材。
- [场景声音](../examples/scene-audio/README.md)：已登记的音轨、时间提示与 PCM WAV 合成样例。
- [场景行为](../examples/scene-behaviors/README.md)：同一 GDScript 的两个实例使用独立参数，贯通计划、构建、事件、来源诊断和依赖迁移。
- [历史索引](history/README.md)：发布、缺陷修复、平台验收、迁移及旧功能链路图。
- [验证历程](history/VALIDATION.md)：各阶段的版本、测试计数、环境和限制。

`test-results/` 保存日志、截图和源码摘要。[当前图谱](FUNCTION_ATLAS.md) 以四维坐标维护架构、功能、实现和成熟度；旧 b.4.3 图谱继续保存历史状态，不再承担当前能力目录。旧报告表示当时的状态；当前操作入口从本页进入，当前平台判断以 [STATUS](STATUS.md) 为准。

0.2.6 运行观察专题：[调度时钟](test-results/runtime-execution-clock/README.md)、[因果锚点](test-results/runtime-causal-anchors/README.md)、[业务帧](test-results/runtime-execution-frames/README.md)、[动画请求](test-results/runtime-animation-requests/README.md)、[音频请求](test-results/runtime-audio-requests/README.md)、[事件位置](test-results/runtime-event-positions/README.md)及[只读面板](test-results/runtime-event-positions-ui/README.md)。各报告保留升版前的验证范围与版本，当前合同见[执行中间层](BACKEND_MIDDLEWARE.md)。

## 2D 完整工作流目标与导航入口

[开发路线](ROADMAP.md#内置创作到交付的推进顺序)按第一款完整游戏、持续运行与交付候选、稳定验收三个阶段推进；[0.5.0 门槛](MILESTONE_0.5.0.md)以两款参考游戏的完整任务判断。当前相机、只读 HUD、导航和重试已有源码入口，[晶石庭院初稿](../examples/topdown-collect/README.md)进一步组合真实收集、伤害、开门与胜负；0.3.0 已收录[同场景重启](SCENE_RESTART.md)与[暂停核心和作者链](PROJECT_PAUSE.md)，暂停原生／离线及完整应用回归已通过。本轮另补[键鼠运行菜单](PROJECT_MENU.md)与参考副本原窗口／标准ZIP离线流程；从空白界面复建、存档、长期运行与独立发行仍待完成。当前事实和证据查[状态页](STATUS.md)，不外推到旧安装版。

[项目运行菜单](PROJECT_MENU.md)沿普通TXT／参数与保存链接入标题、结果页和暂停页，独立于只读HUD；Godot键鼠执行与离线范围以专项回执为准。
