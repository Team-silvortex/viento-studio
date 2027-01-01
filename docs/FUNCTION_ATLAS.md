# 当前功能图谱：架构、功能、实现与成熟度

核对日期：**2027-01-01**。源码版本 **0.4.8**；审查基线为提交 `970986ecc5b1596d5d22d25e6013cf5035609f1b`，各项交付状态见下文。范围为本仓库已识别的能力与明确规划，不是全部未来功能的穷举，也不是运行时逐函数调用图。各项实测范围与执行条件见对应证据；源码验证不等于新安装包或设备验收。

[离线交互图谱](function-atlas.html) · [稀疏张量 JSON](function-atlas.json) · [依赖图 Mermaid](function-atlas.mmd) · [二维功能对接表](FUNCTION_MAPPING_2D.md) · [架构边界](ARCHITECTURE.md) · [当前平台](STATUS.md) · [旧 b.4.3 功能网络](FUNCTION_NETWORK.md)

[分场景复核与下一项验收](function-atlas-review.html) · [验证等级对照表](FUNCTION_ATLAS_REVIEW.md)

下表保留历次评分及理由。查看最新实测时，请在复核页搜索实现关系编号，例如 `b968`。源码归属、工作树测试和安装验收分别登记。

## 模型与缺省语义

使用四维坐标 **T[架构 A, 功能 F, 实现 I, 评分维度 M] = 0–5 或 null**，按 COO 坐标列表保存。M 包含实现、验证、解耦、交付四项；它们是有序等级，**不计算总平均、完成百分比或测试覆盖率**。一个功能可有多条实现关系，例如布局规则同时关联 Rust 核心、WASM 桥和 JS 草稿视图。

- 只存已审查的架构／功能／实现关系。缺省组合表示未建立关系，不代表分数 0。
- 显式 `0` 表示有证据支持的未实现／未交付等状态；`null` 表示该项未评估或现阶段不适用。
- 每个已登记实现关系有四个评分单元，分别给出理由。评分只适用于该行范围，语言和代码量本身不能增加成熟度。
- 依赖边方向为 **前置能力 `from` → 使用者 `to`**；`requires` 表示当前语义前置条件，`planned` 表示未来接入。它们不是静态 import 或性能数据。工作流是业务路径索引，先后关系不保证每次操作调用所有步骤。
- 工作流的 `steps` 是所列路径，`gaps` 是另外登记的缺口功能，二者不重叠。缺少 `gaps` 表示缺口尚未梳理；显式 `[]` 表示本次未登记额外缺口，不能解释为全部完成。每项功能仍须按自己的成熟度与边界阅读。
- 历史报告保留其日期、平台、跳过与样本边界。测试文件存在不等于此次运行过；旧安装包记录也不能证明未发布代码已交付。

## 规模

| 项目 | 数量 |
| --- | ---: |
| 架构区域 | 11 |
| 功能 | 266 |
| 实现单元（含规划占位） | 863 |
| 已审查实现关系 | 1082 |
| 显式评分单元 | 4328 |
| 语义依赖边 | 806 |
| 工作流切片 | 255 |
| 旧链路已映射 | 50 |
| 引用并校验指纹的文件 | 4614 |

## 评分锚点

### 实现

- **0**：未实现可执行能力
- **1**：只有设计或明确开发方向
- **2**：隔离原型／探针，尚未接入产品
- **3**：主流程接入，失败分支仍有缺口
- **4**：所声明范围形成闭环，含错误／冲突或恢复处理
- **5**：该范围长期稳定演进，有多轮兼容及变更验收

### 验证

- **0**：无可执行验证证据
- **1**：源码／契约静态核对
- **2**：局部单元或隔离探针验证
- **3**：接口／跨模块集成或真实后端探针
- **4**：真实业务流程与回归证据，环境边界明确
- **5**：当前对应安装产物／目标设备验收且关键失败分支验证

### 解耦

- **0**：无法独立识别规则与副作用边界
- **1**：规则、视图或宿主仍紧密交织
- **2**：有模块分隔，但仍绑定具体视图／宿主／后端
- **3**：有显式接口或可移植规划，领域规则与适配职责可区分
- **4**：同一核心已在不同执行目标复用并有一致性验证
- **5**：第三方/原生新实现替换已完成兼容验收

### 交付

- **0**：尚无产品交付
- **1**：仅设计或独立实验可复现
- **2**：当前工作树或资源准备可用，未进入源码版本交付
- **3**：相应能力纳入源码版本；当前安装产物未验收
- **4**：相应安装产物已在指定目标平台验收
- **5**：多个承诺目标平台安装验收且升级／回退路径验证

最高等级需要额外证据，未使用并不意味着评分表有缺陷。`delivery` 中的 Linux 源码交付不能提升 Android／Windows／macOS；每个功能的实际平台限制见详情。

## 架构区域

| 区域 | 职责 |
| --- | --- |
| 交互与渲染 | Web文档、字段、World、场景和构建视图；只消费领域结果与宿主服务。 |
| 可移植 JS 语义 | 解析、保真字段、World/投影/场景规划与注入式存储流程；仍待逐链迁Rust。 |
| 共享 Rust 核心 | 无宿主依赖的确定性规则、有界布局草稿、无状态源码检查/坐标补丁及实验性单文件片段组合；原生与WASM共用，完整World/构建语义仍在JS。 |
| 本机服务与适配 | HTTP鉴权、索引、资源、任务与Node适配器，连接纯规则和I/O。 |
| 存储与事务 | 正文/UUID/素材权威数据的锁、修订、原子发布与恢复。 |
| 桌面宿主 | Tauri作品库、窗口/进程、原生对话框、偏好和会话。 |
| Android 宿主 | 无Node请求桥、私有存储、草稿恢复和SAF迁移。 |
| 执行后端 | Godot生成／GDScript绑定、独立Bevy数据程序以及Bevy Rust作者源工程通道；实例、事件与工具分别准入，能力分别声明；原生路线另列。 |
| 工程定义与格式 | 模板包、类型、Schema、作者身份与持久格式。 |
| 构建与分发 | WASM/桌面/移动资源准备、源码归档和生成物清理。 |
| 验证与维护 | 契约检查、回归工具、证据与遗留维护边界。 |

## 当前优先缺口

1. **扩展起始组合与完整创作交付验收**：多演员清单与显式起始排布已接通；更多片段组合、可选局部排布，以及全部上游到行为／ZIP的同轮流程仍需独立推进。 验收：继续保留手调位置和身份；单一临时工程连续完成对象／投影／配方、行为到工程交付，来源失效时拒绝覆盖。 涉及 [直接新建配方的内置助手](#scene.composition_create)、[文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition)、[保存态配方生成独立运行场景](#scene.composition_materialize)、[同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring)。
2. **在字段与独立结构创作之后推进空间层次和跨视图历史**：0\.0\.10纳入恢复、单/多位置画布、共享声明SET/恢复、offset与演员/放置/组织组/定义结构及重命名；各入口保持独立原文审批，空间层次、其他字段批次与跨视图历史仍需独立合同。 验收：保留原文/稳定身份/localoverrides/ordinarySave；后续空间层次和统一历史须单独定义事务与撤销，不能借组织组隐式施加transform，跨文件和规模独立验收。 涉及 [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition)、[单实例六字段恢复继承与原子混合补丁](#scene.composition_inheritance)、[配方单实例画布位置与原文草稿写回](#scene.composition_canvas)、[配方多实例画布与原子位置批次](#scene.composition_batch_canvas)、[共享片段演员六字段设置与关联覆盖审阅](#scene.composition_fragment_editor)、[共享片段可选声明恢复与原子设置删除](#scene.composition_fragment_inheritance)、[整组放置偏移与全成员原文审批](#scene.composition_placement_editor)、[Scene2D v3 逻辑分组、共享大纲与后代选择](#scene.groups_v3)、[文本驱动场景、定义/实例分离与场景树](#scene.text_instances)、[场景来源模型与修订守护的原文定位](#scene.source_model)。
3. **在单源补丁之后继续下沉完整语义**：Rust已承接布局/历史/保存阶段，以及source-only严格JSON结构与数值补丁；完整作者模型、投影继承、来源导航和World规划仍JS。 验收：逐条对照既有JS完整语义与源码/注册/恢复契约，保持BOM/行尾、UUID、来源范围及事务兼容，不把受限source检查冒充完整模型。 涉及 [解析、字段与 World 规划下沉 Rust](#core.semantic_migration)。
4. **在已有脚本关联与Rust固定步闭环之后推进生命周期和迁移**：首次多绑定与已有引用管理已接通；独立Rust源工程通道保持ready参数／信号和离线编译，固定步自身实例驱动另立功能与当轮证据。旧数据后端保持；已有声明迁移、解绑／热更新、连续循环及输入回放继续单独设计。 验收：每个新接口核对实例、源码、工具及来源；Godot与Bevy分别用真实输入和运行证据验收，不由引擎原生能力推断接入。 涉及 [内置脚本起始内容与普通TXT草稿保存](#script.authoring)、[从已保存场景首次创建行为声明与关联](#behavior.creation)、[内置行为绑定、参数与信号原文编辑](#behavior.authoring)、[已有行为的脚本引用与独立编辑交接](#behavior.script_links)、[场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime)、[Bevy 作者 Rust 行为接入](#behavior.bevy_rust)、[Bevy Rust 固定步自身实例位置与事件驱动](#behavior.bevy_fixed_step)、[执行后端能力、可信注册与通用编排](#execution.backend_middleware)。
5. **Keep source transfer and standalone Linux delivery distinct**：A generated Godot project still needs development tools\. The separate Linux release ZIP has a pinned runtime and licensed CJK font\. 验收：Repeat both exports and clean recipient launches from the installed Studio candidate\. Keep the source-only and Bevy paths scoped separately\. 涉及 [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly)、[项目内运行时场景切换与逐访问观察](#runtime.project_scene_switching)、[项目会话共享标量状态与历史写入来源](#runtime.project_shared_state)、[已核对生成工程的可移植交付包](#backend.project_delivery)、[Deliver a standalone Linux game](#build.standalone_distribution)。
6. **补真实交付与目标平台证据**：Rust布局、来源/实例/分组、单源草稿预览及坐标回写已纳入0\.0\.7源码并保留专题证据；对应Tauri安装产物与目标WebView仍需实测。 验收：对对应实际安装包重跑Linux关键流程及Android设备范围；Windows/macOS单独验收。 涉及 [源码、桌面与移动资源交付](#delivery.packaging)、[Android 无 Node 编辑宿主](#host.android-editing)、[Rust布局草稿、原子批次与撤销历史](#core.history_migration)、[布局草稿、多选与显式事务保存](#scene.layout_draft)、[Rust布局检查、保存与未知结果工作流](#core.save_state_migration)、[Scene2D v2 独立实例与定义复用](#scene.instances_v2)、[Scene2D v3 逻辑分组、共享大纲与后代选择](#scene.groups_v3)、[当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview)、[当前源码草稿的布局调整与精确回写](#scene.source_layout)。
7. **在已有持久目录之上补删除审阅与缓存迁移**：跨服务工程登记、恢复与显式运行选择已接入，不再将它们写为未来任务；当前缺少手动移除／删除审阅、跨路径迁移及可见容量预算。 验收：只处理应用拥有且经审阅的派生产物；保留作者数据、外部修改、未知文件和旧会话报告，分别验收取消／恢复。 涉及 [后端工程持久列表、冻结选择与旧执行链对接](#backend.project_catalog)、[后端派生工程清单、只读核对与服务回收](#backend.project_management)。
8. **Repeat the two blank-project workflows in installed Studio**：The source editor has separate records for authoring, recovery, sustained play and two Linux exports\. The installed candidate still needs its own evidence\. 验收：Record installer identity and run both tasks in English, Japanese and Simplified Chinese\. Reopen, recover and relocate each project, then verify play and standalone delivery on that candidate\. 涉及 [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect)、[按动作／事件导航场景的内置作者链](#authoring.scene_navigation)、[失败页重试关卡与显式状态初始化](#authoring.scene_retry)、[独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow)、[原地重启当前场景与指定共享值复位](#authoring.scene_restart)、[项目暂停与按键释放后恢复](#authoring.project_pause)、[独立运行菜单与键鼠释放后执行](#authoring.project_menu)。
9. **Check the active field while the rule preview changes height**：One 390 px working-tree run moved the focused field by two pixels\. Three further runs met the original limit\. 验收：Repeat review → keep → review at 390 px and record each top offset, focus, visibility and caret\. Keep the one-pixel threshold and compare the same inputs on the pinned release\. 涉及 [Keep a Lese rule on a document type and reuse it across drafts](#studio.leselang_template_rules)、[字段表原位保真编辑](#authoring.field-edit)。

## 业务工作流

工作流名称可打开离线交互页的对应路径。步骤不构成完成声明；已登记缺口与当前步骤分别列出。

| 路径 | 功能步骤 | 已登记缺口 | 适用边界 |
| --- | --- | --- | --- |
| [工程创建与日常创作](function-atlas.html#workflow=W01) | [作品库、起始模板与最近工程](#host.library) → [五类独立工程起始模板包](#project.starter-packs) → [工程自定义类型、解析规则与文档模板](#project.type-templates) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [通用解析、静态索引与阅读](#authoring.parse-index) | 缺口尚未梳理 | 桌面与本机编辑；Android支持其中编辑/模板子集。 Source 0\.4\.6\. Check a later external save during confirmation and compare the reopened source after edits in Source, Blocks and Fields\. |
| [字段与语义变更](function-atlas.html#workflow=W02) | [字段表原位保真编辑](#authoring.field-edit) → [World／Object／Resource 观察投影与查询](#world.query) → [单对象单属性语义修改](#world.property-set) → [批量属性提交、读取屏障与崩溃恢复](#world.changeset) → [通用解析、静态索引与阅读](#authoring.parse-index) | 缺口尚未梳理 | 当前批次只改既有对象属性；不是通用混合事务。 |
| [身份、关系和资源](function-atlas.html#workflow=W03) | [新对象正文与登记共同创建](#world.object-create) → [引用／共享归属关系追加](#world.relation-add) → [为对象追加已登记素材用途](#world.resource-bind) → [World／Object／Resource 观察投影与查询](#world.query) | 缺口尚未梳理 | 各命令独立提交；不要把该顺序解释成一个原子批次。 |
| [一个OC的多用途投影](function-atlas.html#workflow=W04) | [新对象正文与登记共同创建](#world.object-create) → [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) | 缺口尚未梳理 | 投影是独立作者定义；已纳入源码交付的v2允许同一投影的多个实例，v1保留原限制与显式升级。 |
| [预览、布局和保真保存](function-atlas.html#workflow=W05) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [Scene2D v3 逻辑分组、共享大纲与后代选择](#scene.groups_v3) → [无需引擎的已保存场景预览](#scene.saved_preview) → [共享 Rust 布局规则与原子位置校验](#core.layout_rust) → [Rust布局草稿、原子批次与撤销历史](#core.history_migration) → [Rust 核心 WASM 接入与分发资源](#core.wasm_bridge) → [Rust布局检查、保存与未知结果工作流](#core.save_state_migration) → [布局草稿、多选与显式事务保存](#scene.layout_draft) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) | 缺口尚未梳理 | 逻辑组后代选择映射为既有实例批次；Rust管位置/历史/保存阶段，JS保留作者组结构及实际事务，非组空间变换或设备验收。 只从保存态进入布局；原文只读草稿预览另列独立工作流。 |
| [构建与真实Godot运行](function-atlas.html#workflow=W06) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 缺口尚未梳理 | Linux本机服务；旧v1/v2冻结重放保持，显式行为plan3另列行为工作流。0\.0\.8源码中间层严格区分能力/可信host/具体Godot；没有独立游戏发行，descriptor变化需重新批准。 |
| [媒体创作与原始资源取回](function-atlas.html#workflow=W07) | [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) → [为对象追加已登记素材用途](#world.resource-bind) → [单个登记素材原始字节再导出](#resource.original-export) → [导出准备、下载、原生保存及清理](#export.jobs-delivery) | 缺口尚未梳理 | 原文件导出不转码；登记和媒体播放各有验证范围。 |
| [跨工程复用与完整迁移](function-atlas.html#workflow=W08) | [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) → [完整工程归档和恢复](#storage.full-archive) → [Android SAF 完整工程迁移](#host.android-transfer) | 缺口尚未梳理 | Selective packages support reuse\. Complete archives restore editable projects\. The browser export can point to World recovery and the desktop Library imports the intact ZIP\. Android handles complete archives separately\. |
| [阅读分享与下载生命周期](function-atlas.html#workflow=W09) | [通用解析、静态索引与阅读](#authoring.parse-index) → [文档阅读分享包与受控下载生命周期](#export.document-share) → [导出准备、下载、原生保存及清理](#export.jobs-delivery) | 缺口尚未梳理 | 可取消/清理与原生保存回执；不替代工程备份。 |
| [Android离线编辑与恢复](function-atlas.html#workflow=W10) | [Android 无 Node 编辑宿主](#host.android-editing) → [Android 草稿和新建恢复](#host.android-draft-recovery) → [Android SAF 完整工程迁移](#host.android-transfer) | 缺口尚未梳理 | 无Node；未接媒体/World/场景构建；模拟器不等于真机。 |
| [源码验证、打包和清理](function-atlas.html#workflow=W11) | [契约检查、回归与证据保存](#quality.validation-support) → [Rust 核心 WASM 接入与分发资源](#core.wasm_bridge) → [源码、桌面与移动资源交付](#delivery.packaging) → [构建缓存与磁盘清理](#delivery.generated-cleanup) | 缺口尚未梳理 | 构建准备和源码验证不能自动获得安装/多平台成熟度。 |
| [后续文本实例与行为](function-atlas.html#workflow=W12) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [Scene2D v3 逻辑分组、共享大纲与后代选择](#scene.groups_v3) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [文本驱动场景、定义/实例分离与场景树](#scene.text_instances) → [GDScript 行为绑定历史探针](#behavior.gdscript_binding) → [Bevy/Rust 无头第二后端](#runtime.bevy_rust) | 缺口尚未梳理 | 稳定实例/分组、原文预览/回写和GDScript绑定已有切片；Bevy只接无图ECS计划，空间/剧本与Rust作者行为仍规划；历史探针原条件保留。 |
| [共享核心持续下沉](function-atlas.html#workflow=W13) | [共享 Rust 布局规则与原子位置校验](#core.layout_rust) → [Rust布局草稿、原子批次与撤销历史](#core.history_migration) → [Rust布局检查、保存与未知结果工作流](#core.save_state_migration) → [解析、字段与 World 规划下沉 Rust](#core.semantic_migration) | 缺口尚未梳理 | 几何、草稿历史与保存状态已接通；来源模型/解析和World语义规划仍待迁移。 |
| [场景字段到修订匹配的作者原文](function-atlas.html#workflow=scene-source-navigation) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [无需引擎的已保存场景预览](#scene.saved_preview) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 保存态来源读取并匹配磁盘修订；显式草稿来源只匹配当前编辑器文本hash。声明/组名与共享定义分别定位，迟到/过期/近似位置不盲跳，来源切换不覆盖草稿。 |
| [共享定义的多实例创作、运行与迁移](function-atlas.html#workflow=scene-instance-sharing) | [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [无需引擎的已保存场景预览](#scene.saved_preview) → [布局草稿、多选与显式事务保存](#scene.layout_draft) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 缺口尚未梳理 | 合成工程贯通独立身份、局部覆盖、冻结执行和资源包导入；定义/素材去重；v3逻辑树另见分组工作流，尚无片段/剧本事件。 |
| [逻辑分组创作、大纲导航与批量布局](function-atlas.html#workflow=scene-group-organization) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [Scene2D v3 逻辑分组、共享大纲与后代选择](#scene.groups_v3) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [无需引擎的已保存场景预览](#scene.saved_preview) → [Rust布局草稿、原子批次与撤销历史](#core.history_migration) → [布局草稿、多选与显式事务保存](#scene.layout_draft) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 缺口尚未梳理 | 启用作者v3后显式保存组与归属；大纲过滤/后代选择沿用稳定实例，位置编辑和迁移保留组，构建剥离组织结构复用plan2。没有空间变换继承、片段或剧本事件。 |
| [场景原文草稿、只读预览与来源往返](function-atlas.html#workflow=scene-text-draft-preview) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [场景来源模型与修订守护的原文定位](#scene.source_model) | 缺口尚未梳理 | 单份已登记场景源码经128KiB/磁盘基线校验后只读预览；依赖仍取保存态登记。精确来源回到原编辑器，错误保留有效画面；本地源码布局回写为另一个明确分支，不授予World事务保存。 |
| [场景源码草稿、局部布局与普通保存](function-atlas.html#workflow=scene-source-layout) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [Rust布局草稿、原子批次与撤销历史](#core.history_migration) → [当前源码草稿的布局调整与精确回写](#scene.source_layout) | 缺口尚未梳理 | 仅源码模式/单scene：Rust strict inspect→有效预览/hash绑定→Rust几何与局部历史→Rust精确scalar proposal→宿主复核后内存应用→主编辑器普通保存。source操作无状态且不读写磁盘；取消不改文本，应用不重置保存基线，无World命令/构建/统一undo。 |
| [配方预览、单实例覆盖原文草稿与保存迁移](function-atlas.html#workflow=scene-composition) | [新对象正文与登记共同创建](#world.object-create) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 缺口尚未梳理 | 普通JSON登记/源码保存→Rust展开与依赖→saved/draft预览/贡献导航→当前源的稳定目标六字段set提案→完整候选检查→live复核后内存应用→普通保存→资源包迁移作者字节。预览无snapshot/sceneEditing，不改共享片段/其他放置；CLI输出v3可另行登记构建，生成编辑不回写recipe。 |
| [显式能力到冻结后端执行](function-atlas.html#workflow=execution-backend-admission) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 缺口尚未梳理 | 保存态输入→纯descriptor→可信registry→Godot或Bevy独立adapter→指纹与冻结回放；Godot图片/窗口/显式GDScript与Bevy无图headless分别验收，无原生/离屏/内嵌/GPU。 |
| [实例行为从作者原文到事件、诊断与迁移](function-atlas.html#workflow=scene-behavior-runtime) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [引用／共享归属关系追加](#world.relation-add) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 缺口尚未梳理 | 普通JSON/TXT\+显式关系→严格plan3→冻结构建→Godot独立Node/参数/信号→可信事件/源诊断→选择包或完整迁移。静态预览不校验行为；生成物和事件不回写作者文本，无RPC/热更新/移动执行器。 |
| [同计划双引擎：Bevy数据构建与无头回放](function-atlas.html#workflow=bevy-backend) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Bevy/Rust 无头第二后端](#runtime.bevy_rust) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | [Deliver a standalone Linux game](#build.standalone_distribution) | Linux宿主显式选择固定Bevy后端；支持无图Scene2D plan1/2、有限移动／控制和只读样本。没有图片、窗口、作者Rust编译或GDScript行为；不是通用游戏引擎能力已全部接入。 独立Rust作者源工程路径另列bevy-rust-author-delivery；这条数据路线不自动获得作者行为。 |
| [运行对象样本→稳定实例检索→冻结声明来源](function-atlas.html#workflow=runtime-object-inspection) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [运行对象、位置采样与冻结来源只读观察](#runtime.objects_inspection) | 缺口尚未梳理 | 已验证冻结构建→Godot/Bevy既有准入事件→完整runtime视图与ownedinspect→本地检索/阶段提示/source守护；state使旧位置失效，cancel/error留样本，无RPC/连续采样/作者回写。 |
| [冻结构建→有限方向程序→两引擎步骤采样→只读对象观察](function-atlas.html#workflow=runtime-control-replay) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [有限方向程序、跨后端回放与完整步骤采样](#runtime.control_replay) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [运行对象、位置采样与冻结来源只读观察](#runtime.objects_inspection) | 缺口尚未梳理 | 有限headless无行为plan1/2，程序/联合预算与SHA捕获，adapter暂存/清理，runtime原序ready/state/trace/finished与独立对象视图；不能跨译脚本或回写作者数据，无RPC/实时输入/渲染。 |
| [冻结plan2→独立实例输入→每步释放→全体样本观察](function-atlas.html#workflow=runtime-instance-control) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [有限方向程序、跨后端回放与完整步骤采样](#runtime.control_replay) → [按实例独立有限输入与稀疏步骤路由](#runtime.instance_control) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [运行对象、位置采样与冻结来源只读观察](#runtime.objects_inspection) | 缺口尚未梳理 | owned冻结实例目标→显式示例或严格JSON→dualcap/版本/输入行/actorssteps预算→Godot/Bevy各自按实例路由且每步未列释放→原schema1完整trace/observer；不回写作者、不接实时或RPC。 |
| [可选显式工具检查→计划批准→运行前重新核对](function-atlas.html#workflow=execution-tool-identity) | [可信工具身份检查、状态DTO与候选失效](#execution.tool_identity) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 缺口尚未梳理 | GET无进程→显式固定工具identify→中立只读状态；ready只说明检查时身份，后续用户仍显式批准场景/构建，执行重新识别并核对冻结来源/产物/工具。检查不写作者/生成输出，不覆盖旧job/样本；原专题在0\.0\.8之后、0\.0\.9交付前核验；无新安装/设备。 |
| [有限输入＋预期→冻结实例采样→独立验收结果](function-atlas.html#workflow=runtime-verification-case) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [有限方向程序、跨后端回放与完整步骤采样](#runtime.control_replay) → [有限运行验收用例与步骤预期评判](#runtime.verification_cases) → [运行对象、位置采样与冻结来源只读观察](#runtime.objects_inspection) | 缺口尚未梳理 | 显式case或从owned完整采样生成末步预期；host真实完成，pure逐步实例检查，assertion failed与execution failed分开；不完整不判passed，作者和原产物不改。 |
| [验收草稿→明确保存/载入→稳定身份迁移→同场景冻结重跑](function-atlas.html#workflow=runtime-case-documents) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [稳定身份、登记、归属及历史背景迁移](#identity.registration-ownership) → [工程验收用例保存、重用与稳定身份迁移](#runtime.case_documents) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [有限运行验收用例与步骤预期评判](#runtime.verification_cases) | 缺口尚未梳理 | 作者文档fresh字节与双修订保护；包/完整迁移保留UUID和正文；frozen场景绑定提前检查，离线仅已有loaded纯case，不做批量或安装/Android引擎。 |
| [保存用例→有序组→全部准入→顺序执行/取消→独立汇总](function-atlas.html#workflow=runtime-case-suites) | [工程验收用例保存、重用与稳定身份迁移](#runtime.case_documents) → [同场景有序验收组与宿主批次调度](#runtime.case_suites) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [有限运行验收用例与步骤预期评判](#runtime.verification_cases) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 缺口尚未梳理 | 先fresh捕获全部作者成员再分配owner；assertion fail继续/executionfail或cancel停余项，reap释放；mobile只pure、不升级安装/设备或旧评分。 |
| [当前有序组→committed成员→私有pin回读→逐步详情→显式JSON下载](function-atlas.html#workflow=runtime-case-reports) | [同场景有序验收组与宿主批次调度](#runtime.case_suites) → [有限运行验收用例与步骤预期评判](#runtime.verification_cases) → [当前批次成员详情与独立报告导出](#runtime.case_reports) | 缺口尚未梳理 | 作者来源离线可读owned报告；新job/close使旧owner失效，不扫描历史，不自动改预期，mobile仅pure。 |
| [实例覆盖→恢复选择/混合设置→原子候选→完整预览→原文草稿→普通保存](function-atlas.html#workflow=scene-composition-inheritance) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [单实例六字段恢复继承与原子混合补丁](#scene.composition_inheritance) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 当前源码/预览与稳定目标绑定；六字段恢复只删除当前覆盖，set/reset原子并重验完整候选；GUI不猜继承，live守护内存应用，普通保存保留基线/冲突；不改共享片段/其他实例/身份。 |
| [配方选定实例→场景位置画布/历史→局部覆盖候选→完整检查→原文草稿→普通Save](function-atlas.html#workflow=scene-composition-canvas) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [配方单实例画布位置与原文草稿写回](#scene.composition_canvas) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 固定一个UUID，world/local双范围先验证，未动轴保真；共享Rust历史与旧position-only set，live来源/审批守护内存应用，普通Save保留基线；无multi/align/shared或跨视图历史。 |
| [当前配方→独立多选/位置历史→净目标原子补丁→完整候选/目标检查→整批原文草稿→普通Save](function-atlas.html#workflow=scene-composition-batch-canvas) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [配方多实例画布与原子位置批次](#scene.composition_batch_canvas) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 多放置实例共用Rust位置历史，world/local先验原子拒绝；按作者顺序仅净目标position覆盖，live来源/审批/canonical回执守护内存应用，普通Save保留基线；无shared/offset/其他字段/跨文件或全局历史。 |
| [配方实例→共享raw声明/明确勾选→全部引用掩蔽→完整候选→原文草稿→普通Save](function-atlas.html#workflow=scene-composition-fragment-editor) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [共享片段演员六字段设置与关联覆盖审阅](#scene.composition_fragment_editor) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | SET-only现有演员六字段；所有相关placement/masks及source顺序进入canonical审批，局部覆盖仍优先；缺声明显式同effective值新增，全掩蔽仍声明变化；无结构/reset/offset/跨文或统一undo。 |
| [共享raw声明→允许恢复/其他SET→全引用掩蔽→原子candidate/图片检查→原文草稿→普通Save](function-atlas.html#workflow=scene-composition-fragment-inheritance) | [共享片段演员六字段设置与关联覆盖审阅](#scene.composition_fragment_editor) → [共享片段可选声明恢复与原子设置删除](#scene.composition_fragment_inheritance) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 五字段删除条件按source继承开关，position必需；SET/RESET互斥但共用一份原子提案，raw保留/canonical与全targets守护，取消不改草稿，普通Save持久化；无结构/offset/跨文或统一undo。 |
| [配方实例→所属placement rawoffset/restore→全演员/组与差异→完整candidate图片检查→原文草稿→普通Save](function-atlas.html#workflow=scene-composition-placement-offset) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [整组放置偏移与全成员原文审批](#scene.composition_placement_editor) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | offset在各演员局部覆盖后相加，group仅组织；pair\|null只改一个现有placement声明，全部目标/源身份/预算与canonical批准守护，普通Save持久化，其他作者值不变；无transform结构/跨文/统一undo。 |
| [作者已保存场景→冻结构建→后端工程清单／列表→只读核对→来源和库存→保留或原样回收](function-atlas.html#workflow=backend-project-audit) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) | 缺口尚未梳理 | Godot原生工程／Bevy数据包分别产生但统一管理；只认创建者own IDs，不采纳陌生缓存，改动和报告保留，未接跨服务持久catalog或独立发行。 |
| [成功生成工程→宿主持久登记→重启未选历史→显式选择核验→原运行／控制／验收／报告](function-atlas.html#workflow=backend-project-catalog) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [后端工程持久列表、冻结选择与旧执行链对接](#backend.project_catalog) → [有限方向程序、跨后端回放与完整步骤采样](#runtime.control_replay) → [同场景有序验收组与宿主批次调度](#runtime.case_suites) → [当前批次成员详情与独立报告导出](#runtime.case_reports) | 缺口尚未梳理 | 历史readonly/preserved，工具与作者离线不自动执行；实际生成／工具规则留adapter，currentwrite删除ledger永不从index复原，无陌生缓存认领或跨路径迁移。 |
| [配方源码→共享演员增删→全放置身份及覆盖→候选预览→内存应用→普通保存重开](function-atlas.html#workflow=scene-composition-member-authoring) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [共享片段演员增删、全放置身份与原文创作](#scene.composition_structure_editor) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [场景来源模型与修订守护的原文定位](#scene.source_model) | 缺口尚未梳理 | 单文件/一次一操作/显式全部放置UUID；unused仅声明和登记依赖，不提供运行/跨文事务或新版安装验收。 |
| [独立编辑区→来源/审阅/应用→中性成功通知→原文普通保存](function-atlas.html#workflow=scene-authoring-host-ports) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [当前场景原文草稿的只读预览与精确定位](#scene.text_draft_preview) → [场景来源模型与修订守护的原文定位](#scene.source_model) | 缺口尚未梳理 | 六入口私有会话与回执；单文件内存草稿，ordinarySave保留；非统一历史、自动保存或新设备交付。 |
| [工程声明→模块规划→宿主装配→独立领域接口](function-atlas.html#workflow=studio-module-profile-boundary) | [五类独立工程起始模板包](#project.starter-packs) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) → [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) | 缺口尚未梳理 | 需求为增量数据；当前2D／执行聚合界面另保留，缺未来能力不封闭普通文字，非热插件或3D交付。 |
| [整份放置意图→独立身份→完整候选→原文草稿→普通保存](function-atlas.html#workflow=scene-composition-whole-placement-source) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [整份片段放置新增、保真复制与移除](#scene.composition_placements_editor) → [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 新消费依赖与全actor/group来源验证后只改当前原文内存；最后一份不能移除，旧偏移编辑与执行后端独立。 |
| [组织组意图→全放置身份/名称/父组/归属→完整候选→原文草稿→普通保存](function-atlas.html#workflow=scene-composition-organizational-groups-source) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [共享片段组织组新增、名称／父组编辑、演员归组与空叶组移除](#scene.composition_groups_editor) → [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 组织组和有序归属的完整候选/全actor-group来源验证后只改当前原文内存；仅空叶组可删，坐标与旧编辑区/执行后端保持独立。 |
| [定义意图→原始定义/空目标/完整来源→完整候选→原文草稿→普通保存](function-atlas.html#workflow=scene-composition-fragment-definitions-source) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [共享片段定义新增、独立复制与未放置定义移除](#scene.composition_definitions_editor) → [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 完整有效场景和actor/group贡献来源验证后只改当前原文内存；仅无放置引用的定义可删，新定义首次放置仍复核投影与图片，旧编辑区/执行后端保持独立。 |
| [原/新片段标识→全部引用审阅→完整候选来源→原文草稿→普通保存](function-atlas.html#workflow=scene-composition-fragment-rename-source) | [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [共享片段重命名与全部放置引用同步](#scene.composition_definition_rename) → [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 同一recipe原子替换定义和全部放置引用；actor/group/placement身份及有效场景保持，普通Save仍是持久权威；能力缺失仅禁用新动作。 |
| [严格 3D 原文→只读视图/独立计划→Godot 工程→有限探针](function-atlas.html#workflow=scene3d-source-preview-export) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) | 缺口尚未梳理 | 作者原文和普通 Save 保持权威；两个展示/后端适配消费独立数据，不复用原 2D 行为协议。 |
| [单对象3D变换→完整候选→原文草稿→普通保存](function-atlas.html#workflow=scene3d-transform-source-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [独立 3D 对象变换原文创作](#scene.transform_authoring3d) | 缺口尚未梳理 | 审阅不写文件，应用只更新当前原文草稿；旧读取预览与普通Save独立守护。 |
| [3D对象新增/复制/移除→完整原文→草稿→普通保存](function-atlas.html#workflow=scene3d-object-source-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [独立 3D 对象新增、复制与移除](#scene.object_authoring3d) | 缺口尚未梳理 | 结构审阅没有写入权限，Apply只改当前内存草稿；新旧两种创作入口独立审批，普通Save保留原外部冲突守护。 |
| [作者环境字段→完整最终候选→原文草稿→普通保存](function-atlas.html#workflow=scene3d-environment-source-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [独立3D作者相机、方向光与背景编辑](#scene.environment_authoring3d) | 缺口尚未梳理 | 最终相机/光规则一次原子校验；只改获准值词元及当前内存草稿，临时预览视角不可充当作者参数，普通Save保持持久和冲突权威。 |
| [对象属性→完整最终候选→原文草稿→普通保存](function-atlas.html#workflow=scene3d-properties-source-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [独立3D对象名称与颜色编辑](#scene.properties_authoring3d) | 缺口尚未梳理 | 只替换指定稳定实例的净字符串值词元；字段审批不共享，普通Save保持磁盘持久和外部冲突权威。 |
| [3D检索／临时聚焦→稳定UUID→当前原文选择](function-atlas.html#workflow=scene3d-readonly-object-navigation) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) | 缺口尚未梳理 | 检索和临时相机不编辑作者数据；完整当前来源重解析后仅selection/scroll/一次focus，旧raw范围不用于新草稿。 |
| [有效3D绘图→画布命中→稳定选择／临时聚焦→可选原文定位](function-atlas.html#workflow=scene3d-canvas-picking) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) → [3D画布几何选择与双击聚焦](#scene.picking3d) | 缺口尚未梳理 | 输入手势和几何命中只更新视图；原文定位仍使用已有宿主完整来源守护，不添加作者提案或普通保存。 |
| [稳定选择→原实体边缘反馈→同几何双击聚焦／严格原文定位](function-atlas.html#workflow=scene3d-selection-feedback) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) → [3D画布几何选择与双击聚焦](#scene.picking3d) → [3D稳定选择的实体边缘反馈](#scene.selection_feedback3d) | 缺口尚未梳理 | 输入、提示和临时镜头只改变视图；来源定位独立核完整原文，保存与作者提案不进入反馈。 |
| [多选现有方块→共同偏移原子检查→完整审阅→一次内存应用→普通保存／冲突](function-atlas.html#workflow=scene3d-translation-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D多对象原子整体移动](#scene.translation_authoring3d) | 缺口尚未梳理 | 独立selection与私有brand，Rust一次CST补丁；审批变化撤销，来源并发只有赢家write一次，磁盘仍普通Save。 |
| [显式多选／参照／世界轴→原子位置检查→完整审阅→一次内存应用→普通保存／冲突](function-atlas.html#workflow=scene3d-alignment-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D多对象参照轴位置对齐](#scene.alignment_authoring3d) | 缺口尚未梳理 | 独立选择和第六私有品牌，原参照坐标只作用于所选position轴；来源和owner并发只允许赢家写一次完整草稿，磁盘仍普通Save。 |
| [独立多选／世界轴→原坐标排序固定两端→原子位置检查→完整审阅→一次内存应用→普通保存／冲突](function-atlas.html#workflow=scene3d-distribution-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D多对象单轴位置等距分布](#scene.distribution_authoring3d) | 缺口尚未梳理 | 独立选择与第七私有品牌，只改中间对象所选position轴；两端词元保持，非零跨度不足严格精度整批拒绝，来源与owner守护只允许一次完整草稿，磁盘仍普通Save。 |
| [来源选择／新UUID／共同位移→整批检查→完整审阅→一次草稿应用→普通保存／冲突](function-atlas.html#workflow=scene3d-copy-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D多对象原文保真批量复制](#scene.copy_authoring3d) | 缺口尚未梳理 | 零偏移仍创建副本；所有原声明不变，新副本仅身份和净位置变化。一项失败整批拒绝，来源归属守护只授权草稿。 |
| [显式来源选择→整批移除检查→删除／保留声明与完整原文审阅→一次草稿应用→普通保存／冲突](function-atlas.html#workflow=scene3d-removal-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D多对象原文保真原子批量移除](#scene.removal_authoring3d) | 缺口尚未梳理 | 至少保留一个对象；全选、重复、未知或空选择整批拒绝。删除路径沿用原声明索引，保留声明与区间外字节不变；来源归属与私牌守护只授权草稿。 |
| [有效预览→全场景取景→筛选与单对象浏览→重置作者相机](function-atlas.html#workflow=scene3d-scene-framing) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) → [3D全场景临时取景](#scene.framing3d) | 缺口尚未梳理 | 始终只操作临时视角，保留正文、选择和保存基线；无效草稿继续查看最近有效模型。 |
| [有效预览→六方向取景→极点交互与对象选择→恢复作者相机](function-atlas.html#workflow=scene3d-standard-views) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) → [3D全场景临时取景](#scene.framing3d) → [3D六向标准观察与极点导航](#scene.standard_views3d) | 缺口尚未梳理 | 始终操作临时视图，保留作者原文、元数据、筛选和身份；up不进入作者格式。 |
| [有效预览→旋转／平移模式→镜头平移与选择隔离→恢复作者相机](function-atlas.html#workflow=scene3d-pan) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) → [3D六向标准观察与极点导航](#scene.standard_views3d) → [3D临时镜头平移与独立手势模式](#scene.pan3d) | 缺口尚未梳理 | 手势只改变临时位置和目标，保留方向、距离、来源与身份；模式不进入作者格式，普通保存不参与。 |
| [有效预览→透视／正交切换→六向聚焦与平移点选→恢复作者相机](function-atlas.html#workflow=scene3d-orthographic) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D六向标准观察与极点导航](#scene.standard_views3d) → [3D临时镜头平移与独立手势模式](#scene.pan3d) → [3D只读正交观察与模式相关取景](#scene.orthographic3d) | 缺口尚未梳理 | 投影仅属于当前视图，保留来源与身份；目标平面切换尺度一致，其他深度按投影变化，保存和导出不消费模式。 |
| [有效预览→成功绘图回执→三轴朝向提示→失效与关闭隐藏](function-atlas.html#workflow=scene3d-orientation) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) → [3D坐标方向提示与成功视图观察](#scene.orientation3d) | 缺口尚未梳理 | 被动组件只消费当前有效相机回执与固定词翻译，旋转更新朝向，作者、选择、保存和导出不变。 |
| [有效预览→双指升级→中心锚定平移与缩放→成功绘图→结束不误选](function-atlas.html#workflow=scene3d-touch) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [3D对象检索、临时聚焦与原文定位](#scene.navigation3d) → [3D临时镜头平移与独立手势模式](#scene.pan3d) → [3D双指目标平面平移与捏合导航](#scene.touch_navigation3d) | 缺口尚未梳理 | 两触控只改变临时镜头，以真实缩放边界守护目标平面锚点；任意结束不残留单指操作，来源、作者模型和保存不变。 |
| [可选雾→完整审阅→普通保存→只读绘图／Godot属性核对](function-atlas.html#workflow=scene3d-fog) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [可组合3D距离雾声明、编辑与引擎适配](#scene.fog3d) | 缺口尚未梳理 | 新增fog显式勾选；作者原文是保存权威，临时镜头只影响当前观察，各引擎独立声明支持。 |
| [粒子参数→完整审阅→普通保存→确定性时间预览／引擎工程](function-atlas.html#workflow=scene3d-particles) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出](#scene.primitives3d) → [通用3D粒子场、雨雪参数与显式时刻预览](#scene.particles3d) | 缺口尚未梳理 | 作者字段是保存权威，播放时刻只属于预览；生成工程和实际引擎验证分别声明。 |
| [普通二维创作→Godot运行→工程交付](function-atlas.html#workflow=author-to-delivery) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [新对象正文与登记共同创建](#world.object-create) → [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [无需引擎的已保存场景预览](#scene.saved_preview) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [后端工程持久列表、冻结选择与旧执行链对接](#backend.project_catalog) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 主路径明确包含普通Scene2D创建／编辑。对象创建、投影与静态预览按需求选择，步骤不是强制逐项调用或原子事务；脚本／行为见独立分支。作者v3逻辑分组不等于运行plan3。接收方需要Godot，独立发行另列缺口。 |
| [已有行为清单→实例／脚本／参数／信号→审阅→草稿→保存→构建交付](function-atlas.html#workflow=scene-behavior-authoring) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 缺口尚未梳理 | 已有绑定JSON可直接进入编辑，不以本轮首次创建为前置。表单核对现有声明及依赖，只应用原文草稿；普通保存后继续构建。首次创建与关联见behavior\.creation，其他后端作者行为及LSP仍待接。 |
| [已保存场景→首次声明与关系→可恢复保存→参数／信号编辑→构建→工程交付](function-atlas.html#workflow=scene-behavior-creation) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 缺口尚未梳理 | 首次创建只提交新声明／登记及场景opt-in，后续编辑仍先草稿后普通保存；核心中立，首界面Godot/GDScript单绑定，不执行脚本、不生成脚本或获得LSP/3D/Android权限。 |
| [起始脚本→普通草稿保存→首次行为→参数信号→运行→工程交付](function-atlas.html#workflow=script-authoring) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 缺口尚未梳理 | 脚本草稿与保存分离；先登记TXT再在首次行为界面选择，绑定关系不由脚本助手自动创建。真实Linux浏览器／Godot验证不等于移动实机或新安装包交付。 事件动画轮次：Chrome验证新建事件starter／普通TXT保存／首次绑定／按名选片段；独立HTTP保存至实际Godot验证event→select/play，另验证生命周期及预算。不重跑旧ZIP、安装或设备结论。 |
| [普通原文→单位与选区→缩进／原生历史→普通保存](function-atlas.html#workflow=source-indentation) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [通用原文多行缩进与原生撤销](#authoring.source-indentation) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) | 缺口尚未梳理 | 可从新脚本或任何既有文本进入，不要求行为关联；本轮实测止于普通保存与脚本创建交接，后续行为运行仍引用其独立历史验收。 |
| [源码→逻辑位置→只读跳转→继续编辑与普通保存](function-atlas.html#workflow=source-position) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [通用原文多行缩进与原生撤销](#authoring.source-indentation) → [通用原文行列位置与只读跳转](#authoring.source-position) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 可从任何普通原文进入，不要求脚本创建或缩进；导航不触发保存，脚本生成与后端运行仍有独立验收。 |
| [显式检查→诊断原文→只读上下文→修改保存→再检查](function-atlas.html#workflow=source-diagnostic) | [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [源码旁的单条诊断上下文与安全定位](#authoring.source-diagnostic) → [通用原文行列位置与只读跳转](#authoring.source-position) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 此次实际静态计划错误；既有引擎执行验收独立。面板保留单条观察，不是全工程问题总表或LSP服务，不自动保存或重新运行。 |
| [普通源码→字面查找／匹配导航→当前或全部替换→原生历史→普通保存](function-atlas.html#workflow=source-search) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [通用原文查找替换与单次原生撤销](#authoring.source-search) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 所有普通文本均可进入，不要求创建脚本；单文档字面操作不执行语言服务或后端，当前或全部替换先进入普通草稿。 |
| [当前任务→问题筛选／详情→来源定位→普通编辑与显式重验](function-atlas.html#workflow=task-problems) | [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [当前构建任务的问题筛选与来源导航](#build.task-problems) → [源码旁的单条诊断上下文与安全定位](#authoring.source-diagnostic) → [通用原文查找替换与单次原生撤销](#authoring.source-search) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 缺口尚未梳理 | 只读筛选与详情不要求导航或编辑；存在来源时复用原文诊断上下文，查找替换可选，普通保存与下一次检查须明确执行。此次浏览器采用静态计划错误，无引擎执行。 |
| [保存配方→独立二维场景→Godot工程交付](function-atlas.html#workflow=composition-to-delivery) | [直接新建配方的内置助手](#scene.composition_create) → [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [无需引擎的已保存场景预览](#scene.saved_preview) → [保存态配方生成独立运行场景](#scene.composition_materialize) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 从已登记配方开始，生成独立v3场景；无行为场景可直接构建，脚本与行为不是必经步骤。保存态配方生成已真实验证，最新完整带行为路径见composition-godot-behaviors；不宣称上游创作全程GUI或配方自动同步。 新配方助手已另轮验收至Godot；这里ZIP与行为证据保留原起点，不能拼接为同轮上游到交付全程。 |
| [配方场景→内置脚本／行为→Godot实测→工程交付](function-atlas.html#workflow=composition-godot-behaviors) | [直接新建配方的内置助手](#scene.composition_create) → [文件内场景片段、配方预览、单实例覆盖与迁移实验](#scene.composition) → [保存态配方生成独立运行场景](#scene.composition_materialize) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 二维专题真实Chrome从服务夹具准备的OC／素材／已登记配方出发，GUI创建独立场景和TXT脚本，普通保存并绑定行为，Godot无头事件与工程ZIP异地导入通过。不是上游全程GUI、图形游戏或Bevy行为验收。 新配方助手已另轮验收至Godot；这里ZIP与行为证据保留原起点，不能拼接为同轮上游到交付全程。 |
| [无图二维场景→Bevy数据运行→工程交付](function-atlas.html#workflow=bevy-data-delivery) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Bevy/Rust 无头第二后端](#runtime.bevy_rust) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [后端工程持久列表、冻结选择与旧执行链对接](#backend.project_catalog) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 已有Bevy专题验证由可信固定运行程序消费scene-data\.json；交付是需该运行程序的数据工程包，不是Cargo工程或独立可执行文件。图片、行为或窗口要求会被准入检查拒绝；Godot专题不能作为Bevy证据。 独立Rust作者源工程路径另列bevy-rust-author-delivery；这条数据路线不自动获得作者行为。 |
| [空工程→OC与投影→多演员配方／起始排布→独立场景→Godot无头](function-atlas.html#workflow=oc-projection-composition-runtime) | [新对象正文与登记共同创建](#world.object-create) → [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [直接新建配方的内置助手](#scene.composition_create) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [无需引擎的已保存场景预览](#scene.saved_preview) → [保存态配方生成独立运行场景](#scene.composition_materialize) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) | [Deliver a standalone Linux game](#build.standalone_distribution) | 空工程GUI创建OC、游戏投影和三演员配方；起始排布预览／应用／撤销及坐标失效保护另有真实浏览器证据，最终网格生成Scene2D并运行Godot。共享输入使两个投影演员各移动45px、普通OC40px；不代表图形游戏、行为脚本、ZIP或安装验收。 New projections require a subtemplate\. Both creation forms require a type choice in multi-type projects\. A separate drama browser run verified recipe Save and preserved the play\. |
| [多实例／多脚本→一次创建→独立参数信号→Godot→工程交付](function-atlas.html#workflow=scene-behavior-multi-creation) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 实测从两个已有实例和一份已登记脚本开始，GUI创建第二脚本、三绑定、独立参数信号，真实Godot无头事件及工程ZIP异地导入。保留旧场景与脚本原文，不声称上游全程GUI、图形游戏、作者Bevy Rust或安装设备验收。 |
| [已有场景→新脚本→审阅引用→独立绑定编辑→Godot→工程交付](function-atlas.html#workflow=existing-scene-behavior-links) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [已有行为的脚本引用与独立编辑交接](#behavior.script_links) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [场景实例的GDScript参数、信号与冻结迁移](#behavior.scene_runtime) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 实测从已有双实例／双绑定场景起步；在GUI创建第二脚本、关联后编辑第三绑定，经普通保存、Godot三事件和工程ZIP异地导入。引用只改登记，绑定编辑只改正文。不推导空工程同轮全链、图形游戏或安装设备。 |
| [Rust TXT→显式实例绑定→冻结Cargo源码→无头行为→源工程交付](function-atlas.html#workflow=bevy-rust-author-delivery) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Bevy 作者 Rust 行为接入](#behavior.bevy_rust) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 真实Chrome从已有双实例和一份Rust脚本开始：GUI新增第二TXT、显式Rust profile三绑定，普通保存参数／信号；真实编译错误定位TXT第11行并修复，Bevy发出multi\_0/65、multi\_1/20、multi\_2/7。源码ZIP含10份生成文件、锁文件及双脚本而无target，异地离线重建三事件一致。不证明空工程上游全链、图片、窗口、有限输入回放、每帧hook、热更新或安装设备。 |
| [固定步Rust脚本→首次多绑定与参数→自身实例移动→冻结源码交付](function-atlas.html#workflow=bevy-rust-fixed-step-delivery) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Bevy 作者 Rust 行为接入](#behavior.bevy_rust) → [Bevy Rust 固定步自身实例位置与事件驱动](#behavior.bevy_fixed_step) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 真实Chrome从已有无图双实例与一份旧ready Rust源码起步：GUI原样创建motion TXT、首次三绑定／双源码、独立参数信号编辑、编译错误第16行定位修复，再真实Cargo／Bevy四事件与双实例终态。固定目标禁用builtin控制，位置\[506,218\]→\[512,216\]；旧ready实例终态\[220,220\] idle。100094字节Cargo源码ZIP十文件零素材，异地离线重建事件与坐标一致。七组十图errors=\[\]；不证明空工程上游全链、控制回放、图形游戏、二进制发行或安装设备。 |
| [World绑定WAV→声音编辑／可选素材试听控制→PCM冻结→Godot声音→工程交付](function-atlas.html#workflow=scene-audio-to-delivery) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [为对象追加已登记素材用途](#world.resource-bind) → [已有场景声音的素材选择、轨道管理与时间提示编排](#scene.audio_authoring) → [已绑定声音素材的显式就地试听](#scene.audio_audition) → [独立场景音轨与有限时间提示](#scene.audio_timeline) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Godot非空间声音播放与资源工程交付](#runtime.godot_audio) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 本轮在既有可选素材试听中增加进度、暂停／继续和定位，保留同一验证快照且不重读磁盘。非循环定位末尾暂停、继续从头，循环末尾归零；停止和来源失效释放快照，控制不改表单或审阅。不执行场景cues／后端、不增加构建前置条件；本轮浏览器与准备副本证据见scene-audio-audition-transport，未重跑旧PCM／Godot／ZIP或设备验收。以下基础试听与旧专题保留各自原时点：本轮在声音编辑后增加可选单素材试听：显式选择、完整fresh目录与本次字节核对、当前volume／loop的单轨WebAudio播放及停止，不执行cues、不保存、不改变目录unverified语义。128MiB重采样解码估算与32MiB文件上限分别限制；本机浏览器输出证据独立存于scene-audio-audition，Godot来源指纹调整回归另列，不推导物理设备或安装。试听不是后续构建／交付必经条件。以下已绑定素材选择与更早专题保留原执行时点：本轮复用World资源绑定为声音文档显式关联WAV，声音编辑器主动读取已绑定目录并选择新resourceId；原轨道身份和提示引用保持，审阅后普通草稿／保存。绑定与正文是独立保存，取消正文保留已保存绑定，无跨文件原子性；目录不验PCM／哈希，实际字节由build检查。完整来源与World／对象／目录修订变化拒绝旧结果，新范围见scene-audio-resource-selection专题。此前轨道及提示证据保留原时点：本轮独立tracks提案支持1–16轨同资源复制／移除，复制当前设置而不复制cue；移除需先处理当前cue引用，动态行为ID由作者检查更新。保留旧轨道资源／相对顺序和metadata绑定超集，不删资产；普通草稿／保存后重建，冻结只含最终使用的去重资源，实际范围见scene-audio-track-authoring专题。新素材替换／登记不在本轮；此前换轨编排及更早证据保留原时点：本轮以独立timeline提案支持提示改到当前已声明轨道及显式上移／下移，身份保持，运行先时间后同刻作者顺序；普通草稿／保存与资源绑定不变，真实流程范围见scene-audio-cue-arrangement专题。此前提示增删切片及更早叶编辑证据保留如下，不改标为本轮换轨／重排重跑：当前0\.1\.4后工作树在同一入口增加0–64提示的移除／追加，保持轨道资源与旧提示绑定、相对顺序，复用普通草稿和保存；结构编辑的同轮浏览器、Godot和工程ZIP范围见scene-audio-cue-authoring专题。下列最初叶编辑时点证据保留，不改标为提示结构编辑重跑：起点是复制示例中已登记并关联的声音JSON，不声称声音新建或资源导入。真实Chrome4组／10图、三语390px，取消无写、应用普通草稿后保存仅改声音文档；Godot无头准入三条提示0/\.125/\.5秒，58450字节ZIP八生成文件／一去重WAV异地导入运行一致。Rust声明、真实PCM混音缓冲和资源准备另列证据；music／effect非总线，没有空间音频、行为事件触发、音频控制回放组合、Bevy播放、物理扬声器或安装设备证明。 |
| [保存场景与登记WAV→定时／行为触发音轨→审阅保存→独立编辑及运行→工程交付](function-atlas.html#workflow=scene-first-audio-to-delivery) | [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) → [保存场景首次创建声音与完整登记](#scene.audio_creation) → [已有场景声音的素材选择、轨道管理与时间提示编排](#scene.audio_authoring) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立场景音轨与有限时间提示](#scene.audio_timeline) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Godot非空间声音播放与资源工程交付](#runtime.godot_audio) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 最初定时分支验收：从准备好的已保存Scene2D与已登记PCM WAV开始；创建界面配置两轨并审阅三文件保存，随后独立字段修改与普通保存、再次入口导航、真实Godot及工程ZIP异地导入。中英日390px取消与保留输入分别实测。素材导入是前置能力，未声称在同轮GUI完成；不证明空工程、Bevy音频、物理扬声器或安装设备。 最终浏览器六组／十二图，声音在0和0\.125秒执行，58542字节ZIP八文件／一去重WAV异地Godot运行一致，41份源指纹不变。 本轮扩展：逐轨定时／行为触发创建：旧输入字节保持，零提示仍校验并登记WAV；107项相关检查、实际项目创建后八条行为声音命令及零定时提示、Chrome六组12图与异地ZIP、准备副本18次对照/3组核心调用通过。应用5307项中5150通过、157条件跳过。 0\.1\.4后工作树在打开已有声音后可继续增删时间提示；此增量复用scene\.audio\_authoring及普通保存，实际同轮范围由scene-audio-cue-authoring专题单独记录。 本轮在已有声音面板继续接入目标轨道选择与上下移动，旧增删API和证据保持；新的运行／保存范围由scene-audio-cue-arrangement专题独立记录。 后续已有声音面板现接通同资源轨道复制／移除，保留原创建事务及metadata绑定，不自动改写动态行为轨道ID；普通保存后重建，当前证据由scene-audio-track-authoring专题单独记录。 已有轨道现可通过World先绑定其他已登记WAV，再在声音编辑器显式读取并选择素材；首次创建事务保持，后续正文仍普通保存，目录不验证实际PCM。此素材选择增量由scene-audio-resource-selection专题单独记录。 |
| [多个已保存Scene2D→项目组装与启动入口→统一Godot工程→入口运行→工程交付](function-atlas.html#workflow=project-assembly-to-delivery) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 从临时副本中两个已登记Scene2D开始；最终Chrome四组／八图、三语390px审阅取消和两文件保存，统一Godot工程启动第二成员，展示入口对象并完成原生Godot窗口ready／面板关闭重开／明确取消。17030字节ZIP十文件／一共享图像异地导入后仍执行同一入口；81份源指纹保持。独立后端专项另验证行为／声音入口和非入口错误。运行时切换、直接3D／配方成员、物理动画／LSP、无引擎独立发行和安装设备验收未包含。 0\.2\.7源码在数据型Bevy项目schema1中逐场景检查、无头执行入口并验证ZIP异地运行；支持冻结入口的有限方向回放，项目输入映射、场景切换和窗口尚未支持，Bevy Rust未接入。前述Godot／Chrome结果仍为历史时点，不外推到本轮Bevy界面或安装。 |
| [项目组装→切换脚本→绑定端口→逐场景访问与观察→工程交付](function-atlas.html#workflow=project-scene-switching-to-delivery) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [已有行为的脚本引用与独立编辑交接](#behavior.script_links) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [项目内运行时场景切换与逐访问观察](#runtime.project_scene_switching) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 从准备好的两个成员与组装开始，内置切换起始内容仍走普通草稿／保存／既有绑定。最终Chrome五组／九图、98源指纹保持，Godot A→B→A、三语390px当前／历史、真实HTTP当前实例筛选与3访问记录、真实点击打开匹配作者文档、真实窗口取消及92367字节ZIP／23文件／2资源异地同序列通过。无跨场景状态／事件总线、Bevy项目运行、安装或独立发行；不声称空工程全部上游GUI创作。 |
| [项目组装→共享状态脚本→跨场景读写／移除→历史写入来源观察→工程交付](function-atlas.html#workflow=project-shared-state-to-delivery) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [已有行为的脚本引用与独立编辑交接](#behavior.script_links) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [项目内运行时场景切换与逐访问观察](#runtime.project_scene_switching) → [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 从临时复制的已登记双场景组装出发；共享状态起始脚本在界面可审阅取消，已保存脚本沿普通绑定运行。真实Chrome六组／九图／112源摘要保持，A→B→A共享与删除、新run清空、三语390px、真实窗口取消、写入来源文档及98170字节ZIP／23文件／2资源异地同状态序列通过。无sourceRange不宣称精确选区；不包含空工程上游全部GUI、持久存档、事件总线、安装设备或独立发行。 |
| [项目组装→事件订阅与发布脚本→FIFO投递及跨访问观察→双方来源→工程交付](function-atlas.html#workflow=project-events-to-delivery) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [已有行为的脚本引用与独立编辑交接](#behavior.script_links) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [项目内运行时场景切换与逐访问观察](#runtime.project_scene_switching) → [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 从临时复制的已登记双场景组装出发；事件起始草稿仍走普通保存／绑定。真实Chrome六组／十图、125源保持，A→B→A六发布／五handled／两skipped及state8、三语390px、窗口取消、真实HTTP query与发布／订阅文档回源、107048字节ZIP／25文件／2媒体异地同序列通过。无sourceRange不宣称精确选区；不包含空工程上游全部GUI、事件持久化、异步回调、安装设备或独立发行。 事件动画轮次：Chrome验证新建事件starter／普通TXT保存／首次绑定／按名选片段；独立HTTP保存至实际Godot验证event→select/play，另验证生命周期及预算。不重跑旧ZIP、安装或设备结论。 |
| [已有轨道与事件行为→有界声音请求→实际回执和双方来源→工程交付](function-atlas.html#workflow=project-audio-controls-to-delivery) | [独立场景音轨与有限时间提示](#scene.audio_timeline) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [已有行为的脚本引用与独立编辑交接](#behavior.script_links) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 从临时已登记两场景与轨道出发，真实Chrome六组11图验证起始脚本审阅、A→B→A八条实际命令、三语窄屏、第二次运行、窗口取消、行为文档及两个轨道真实范围回源；ZIP含28文件／2媒体，在新目录真实Godot导入后同序列执行。另有13项原生声音专项及混音PCM捕获。非全部上游GUI创作，不声称设备耳听、自然结束、空间声音、安装或独立发行。 |
| [已登记动画的实例选择与编辑→目录重读／普通保存→Godot构建与工程交付](function-atlas.html#workflow=scene-animation-to-project-delivery) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 从新示例的临时副本或作者显式登记的独立动画文档出发，表单与Rust基本形状示意只修改普通草稿；Godot无头实际变换、四组合、多场景重入和异地工程ZIP分别验证。已补只读保存态目标目录与按名称选择、缺失修复和应用前重读（本轮单独Chrome验收）；首次创建已有独立工作流及新证据；本轮独立工作流已补保存态场景内预览；尚无Godot窗口渲染、Bevy视觉、有限控制／用例、序列帧、骨骼、3D、安装设备或独立发行验收。 比例时长轮次：真实Chrome验证未保存表单缩放→新审阅→普通Save→保存态预览；独立两种布局HTTP与实际Godot验证新时间范围/数值/sprite取样，不扩展旧ZIP或安装结论。 复制轨道轮次：Chrome验证当前源数据复制与普通Save，HTTP两布局与实际Godot分别验证双实例曲线/序列帧和目标独立图片；不延伸旧ZIP或安装验收。 |
| [已保存场景→首次动画审阅与三文件保存→独立字段编辑→普通Save→Godot运行](function-atlas.html#workflow=scene-first-animation-to-runtime) | [保存场景首次创建动画与双向登记](#scene.animation_creation) → [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) | [Deliver a standalone Linux game](#build.standalone_distribution) | Chrome五组十图验证从临时已登记场景开始创建、未知响应核对、已有源编辑和普通Save；独立Node真实四属性构建\+Godot运行5项验证新声明贯通执行。不覆盖空工程全GUI、新工程ZIP、多场景或安装验收，旧交付证据仍保留原时点。 |
| [已保存场景与图片快照→独立动画解析→Rust采样→实际画面播放与恢复静态](function-atlas.html#workflow=scene-saved-animation-preview) | [无需引擎的已保存场景预览](#scene.saved_preview) → [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) | 本次未登记额外缺口（不表示完成） | 仅保存态普通Scene2D；未保存动画表单、草稿与配方继续独立。Chrome验证真实图片变换、同定义实例区分、三语和生命周期；不运行行为/物理/声音，也不代表Godot窗口、Bevy、安装或发行验收。 |
| [实例图片→网格帧编辑→普通保存→场景预览→Godot工程交付](function-atlas.html#workflow=scene-sprite-animation) | [保存场景首次创建动画与双向登记](#scene.animation_creation) → [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) → [等分图集序列帧创作与场景交付](#scene.sprite_animation) → [无需引擎的已保存场景预览](#scene.saved_preview) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 已有实例图片与动画起点；实际Chrome完成字段编辑到保存态像素，独立Godot专题完成冻结工程／重入／异地ZIP。不拼接为全部上游创作或安装设备验收。 复制轨道轮次：Chrome验证当前源数据复制与普通Save，HTTP两布局与实际Godot分别验证双实例曲线/序列帧和目标独立图片；不延伸旧ZIP或安装验收。 |
| [通用脚本审阅→普通保存→行为绑定→项目动画运行→命令观察→工程ZIP](function-atlas.html#workflow=project-animation-control-to-delivery) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [运行对象、位置采样与冻结来源只读观察](#runtime.objects_inspection) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 以已有登记场景和动画为起点。Chrome验证脚本审阅／普通TXT保存、真实组装四命令、三语和双方来源；独立HTTP验证两种正文目录保存到首次绑定，Godot专题另验生命周期、失败预算与ZIP异地运行。上述为分段可复核链，不声称同一空工程全GUI交付；没有安装设备、Bevy、实时混合或独立发行验收。 事件动画轮次：Chrome验证新建事件starter／普通TXT保存／首次绑定／按名选片段；独立HTTP保存至实际Godot验证event→select/play，另验证生命周期及预算。不重跑旧ZIP、安装或设备结论。 |
| [动画片段字段→普通保存→双预览→行为选择→来源观察→Godot工程交付](function-atlas.html#workflow=animation-clips-to-delivery) | [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) → [命名动画片段编辑、采样与行为选择](#scene.animation_clips) → [无需引擎的已保存场景预览](#scene.saved_preview) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 已有登记场景和动画为起点，Chrome验证编辑/取消/普通保存/双预览，独立Godot及服务验证冻结选择、混合旧动画、重入、离线恢复和工程ZIP。不是单次从空工程的全部GUI验收，没有安装、Bevy或独立游戏发行结论。 本轮可选片段字段助手用Chrome验证名称选择→普通保存，另用实际Godot验证已保存参数→select/play；本轮未重跑旧ZIP证据。 本轮新增当前片段的保存态行为文字匹配→只读原文定位，Chrome和两种正文布局的普通改名/移除保存分别验证，不重跑或扩展旧后端及ZIP结论。 事件动画轮次：Chrome验证新建事件starter／普通TXT保存／首次绑定／按名选片段；独立HTTP保存至实际Godot验证event→select/play，另验证生命周期及预算。不重跑旧ZIP、安装或设备结论。 比例时长轮次：真实Chrome验证未保存表单缩放→新审阅→普通Save→保存态预览；独立两种布局HTTP与实际Godot验证新时间范围/数值/sprite取样，不扩展旧ZIP或安装结论。 |
| [事件攻击→自然完成→片段衔接→独立观察→Godot工程交付](function-atlas.html#workflow=animation-completion-to-next-clip) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [命名动画片段编辑、采样与行为选择](#scene.animation_clips) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [动画自然完成订阅、片段衔接与独立观察](#runtime.project_animation_completion) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | HTTP双布局新保存脚本/绑定/参数到实际Godot、Chrome脚本创建和预置fixture完成记录/三来源分段验收。旧协议兼容与ZIP另验；没有单次空工程全GUI、安装、Bevy或状态机结论。 |
| [状态表→普通脚本→重开/审阅/保存→片段参数与事件/完成转换→交付](function-atlas.html#workflow=animation-state-script-to-delivery) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [动画自然完成订阅、片段衔接与独立观察](#runtime.project_animation_completion) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 创建与重开分别使用独立端口，当前标记TXT精确重建后才能改表；Chrome从预置绑定脚本的再次编辑/普通保存到同来源实际Godot执行，HTTP双布局和ZIP独立验收。手改源码及未知版本保持普通编辑，不迁移行为参数，无安装/多实例播放结论。 |
| [保存脚本接口→显式修复绑定参数→普通保存→实际运行与工程交付](function-atlas.html#workflow=script-parameter-interface-to-delivery) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [保存态脚本参数接口与当前绑定显式修复](#authoring.script_parameter_interface) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [动画自然完成订阅、片段衔接与独立观察](#runtime.project_animation_completion) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 当前绑定明确补齐或更名保值，不自动跨文档迁移；浏览器从已保存改名脚本的旧参数出发修复，HTTP双目录/真实Godot/移离作者工程后的ZIP分别验收。无任意脚本解析、静态引用保护或新安装验收。 |
| [已保存脚本→跨绑定使用位置→精确原文定位→显式参数修复→普通保存与刷新](function-atlas.html#workflow=script-usage-to-parameter-repair) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [保存态脚本跨绑定使用位置与精确原文导航](#script.usage) → [保存态脚本参数接口与当前绑定显式修复](#authoring.script_parameter_interface) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) | 本次未登记额外缺口（不表示完成） | 当前工程的已登记非part-of引用可从普通TXT查询；参数接口辅助仍只认严格声明provider。双目录和Chrome验证逐个绑定的显式修复、保存及刷新，不自动迁移其他文档，不把空结果当可安全删除，也不新增后端或安装验收。 |
| [当前状态表→静态转换图→字段定位→源码审阅与普通保存](function-atlas.html#workflow=animation-state-graph-to-script-save) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [当前动画状态表的静态转换图与字段定位](#authoring.animation_state_graph) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) | 本次未登记额外缺口（不表示完成） | 图操作只改变视图；实际字段改动沿原审阅/草稿/保存。静态声明不证明运行状态或片段存在，不改变作者格式或生成源码；本轮Chrome与HTTP验收，未新增引擎/安装运行。 |
| [事件载荷条件→Rust准入→v2源码→普通保存→原生执行与工程交付](function-atlas.html#workflow=animation-state-conditions-to-delivery) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画事件转换的有类型载荷条件](#authoring.animation_state_conditions) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) | 本次未登记额外缺口（不表示完成） | 条件独立可选；先审阅后改草稿，普通Save持久化；源声明自包含，旧v1保持，运行协议不变。原生Godot与浏览器分别验证，不外推其他后端或安装。 |
| [有序事件分支→Rust准入→v3源码→普通保存→原生执行与工程交付](function-atlas.html#workflow=animation-state-branches-to-delivery) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画事件有序条件分支与兜底](#authoring.animation_state_branches) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) | 本次未登记额外缺口（不表示完成） | 明确开启顺序模式，组内最后可选兜底；切回旧模式不删重复。源码与参数身份保持，Godot执行与Chrome分别验证，运行状态观察/混合/安装另行验收。 |
| [冻结状态脚本→退出采样→运行观察→绑定/脚本来源](function-atlas.html#workflow=animation-state-snapshot-to-source) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画状态控制器退出快照与冻结来源](#runtime.project_animation_state_snapshots) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) | 本次未登记额外缺口（不表示完成） | 每访问边界读取已接受状态，和实际执行回执分开；强制结束不补造，旧作者字节保持，实时转换及独立播放头另行设计。 |
| [冻结控制器→成功进入记录→独立观察→绑定/脚本来源](function-atlas.html#workflow=animation-state-entries-to-source) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画状态逐次进入记录与冻结来源](#runtime.project_animation_state_entries) → [动画状态控制器退出快照与冻结来源](#runtime.project_animation_state_snapshots) | 本次未登记额外缺口（不表示完成） | 每次成功进入独立保留，包括同状态重启；不推断原因或失败分支，不等同命令已执行，作者字节与旧协议保持。 |
| [运行记录→控制器访问→逐条回看→命令/末态对照→来源](function-atlas.html#workflow=animation-controller-history-review) | [动画状态逐次进入记录与冻结来源](#runtime.project_animation_state_entries) → [按控制器与场景访问回看状态记录](#runtime.project_animation_state_review) → [动画状态控制器退出快照与冻结来源](#runtime.project_animation_state_snapshots) | 本次未登记额外缺口（不表示完成） | 历史记录只读回看；同截止序号可共享后续命令，不推断触发原因、画面或所选时刻的即时状态。 |
| [事件条件来源→共享键→审阅保存→Godot读取→观察/交付](function-atlas.html#workflow=animation-shared-state-conditions) | [动画事件转换的有类型载荷条件](#authoring.animation_state_conditions) → [动画事件转换读取项目共享状态](#authoring.animation_shared_state_conditions) → [动画状态逐次进入记录与冻结来源](#runtime.project_animation_state_entries) | 本次未登记额外缺口（不表示完成） | 状态改变本身不触发转换，当前观察不记录每次条件求值；只覆盖既有Godot动画后端。 |
| [组合列表→审阅保存→Godot短路执行→进入记录/交付](function-atlas.html#workflow=animation-condition-groups) | [动画事件转换的有类型载荷条件](#authoring.animation_state_conditions) → [动画事件转换读取项目共享状态](#authoring.animation_shared_state_conditions) → [动画事件转换组合条件](#authoring.animation_condition_groups) → [动画状态逐次进入记录与冻结来源](#runtime.project_animation_state_entries) | 本次未登记额外缺口（不表示完成） | 只有平面1–8项，当前观察不记录逐项求值；仅既有Godot动画后端，未覆盖安装和其他平台。 |
| [初始化/派发/直接入口→接受进入→消息或完成关联→控制器回看→工程交付](function-atlas.html#workflow=animation-entry-trigger-review) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画状态逐次进入记录与冻结来源](#runtime.project_animation_state_entries) → [动画成功进入的真实回调来源](#runtime.project_animation_state_entry_triggers) → [按控制器与场景访问回看状态记录](#runtime.project_animation_state_review) | 本次未登记额外缺口（不表示完成） | 只记录真实入口；条件逐项求值、具体命中分支和未进入原因仍需独立观测。已接受进入不等同已执行命令。 |
| [事件选择→逐订阅投递→确证进入→控制器回看→冻结来源](function-atlas.html#workflow=project-event-entry-review) | [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [动画成功进入的真实回调来源](#runtime.project_animation_state_entry_triggers) → [事件投递与动画进入回看](#runtime.project_event_review) → [按控制器与场景访问回看状态记录](#runtime.project_animation_state_review) | 本次未登记额外缺口（不表示完成） | 只读观察沿用p10，旧p3–p9明确无法关联；没有进入不解释原因，回调成功不代表动画执行或播放完成。 |
| [当前状态表→手动事件及共享样本→有序分支/条件短路→定位字段](function-atlas.html#workflow=animation-state-event-preview) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画事件转换的有类型载荷条件](#authoring.animation_state_conditions) → [动画事件转换组合条件](#authoring.animation_condition_groups) → [动画状态表手动事件试算](#authoring.animation_state_event_preview) | 本次未登记额外缺口（不表示完成） | 手动固定样本选择不等于真实执行/成功进入；无运行状态读取、协议变更或作者保存。NUL运行端限制单列。 |
| [手动样本→预览→显式采用→下一事件或假定完成→步骤详情/撤回](function-atlas.html#workflow=animation-state-trial-sequence) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画状态表手动事件试算](#authoring.animation_state_event_preview) → [动画事件与完成转换连续手动试算](#authoring.animation_state_trial_sequence) | 本次未登记额外缺口（不表示完成） | 作者显式采用预测状态，非真实运行轨迹；完成假设匹配选中片段，不读取播放头或运行回执。 |
| [记录路径→导出用例→导入→改表→显式重跑→首次预期不符](function-atlas.html#workflow=animation-state-trial-case) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [动画事件与完成转换连续手动试算](#authoring.animation_state_trial_sequence) → [可复用动画手动试算用例](#authoring.animation_state_trial_case) | 本次未登记额外缺口（不表示完成） | 独立手动预期文件，不登记为工程运行用例、不修改作者源；目标及转换有无的预测一致不代表实际播放成功。 |
| [路径或用例→内置JSON草稿→检查→应用/取消→明确重跑→导出载入版本](function-atlas.html#workflow=animation-state-trial-case-editor) | [动画事件与完成转换连续手动试算](#authoring.animation_state_trial_sequence) → [可复用动画手动试算用例](#authoring.animation_state_trial_case) → [内置手动试算用例JSON编辑](#authoring.animation_state_trial_case_editor) | 本次未登记额外缺口（不表示完成） | 应用只替换本次载入用例，文件需显式导出；不写作者源、手动路径或真实运行记录。 |
| [已保存状态表→当前绑定命名片段→参数表→普通保存→既有事件与自然完成](function-atlas.html#workflow=animation-state-bindings) | [动画状态表与普通控制脚本生成](#authoring.animation_state_script) → [命名动画片段编辑、采样与行为选择](#scene.animation_clips) → [当前行为绑定的状态与动画片段配置](#authoring.animation_state_bindings) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [动画成功进入的真实回调来源](#runtime.project_animation_state_entry_triggers) | 本次未登记额外缺口（不表示完成） | 单绑定局部配置；实际Godot工作流沿已保存严格v5样例验证，前置场景/脚本/片段由fixture准备，不宣称从空工程全GUI、安装或新后端能力。 |
| [保存态场景→按实例片段/时间预览→局部或全部恢复静态](function-atlas.html#workflow=scene-animation-instance-preview) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [无需引擎的已保存场景预览](#scene.saved_preview) → [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) → [命名动画片段编辑、采样与行为选择](#scene.animation_clips) → [已保存场景的独立实例动画预览](#scene.animation_instance_preview) | 本次未登记额外缺口（不表示完成） | 保存态图形预览独立纵切；不执行状态脚本、事件、行为、声音或物理，不写作者数据、不构建工程或更新安装，正式后端独立播放仍需新设计。 |
| [播放范围→普通保存→组装构建→双实例运行→目标回执→ZIP异地运行](function-atlas.html#workflow=project-animation-instance-runtime) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) → [命名动画片段编辑、采样与行为选择](#scene.animation_clips) → [当前行为绑定的状态与动画片段配置](#authoring.animation_state_bindings) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [逐实例动画创作、正式运行与目标回执](#runtime.project_animation_instances) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 作者范围经审阅保存，运行目标由冻结计划与实际端口决定；Godot原生/Chrome创作/ZIP迁移分别验收。旧场景共用语义保留，不更新安装，不支持单场景instance或其他引擎动画执行。 |
| [运行记录→播放目标与访问→分别回看命令/完成→目标锚点→冻结来源](function-atlas.html#workflow=project-animation-target-review) | [逐实例动画创作、正式运行与目标回执](#runtime.project_animation_instances) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [动画自然完成订阅、片段衔接与独立观察](#runtime.project_animation_completion) → [按播放目标回看动画运行记录](#runtime.project_animation_target_review) | 本次未登记额外缺口（不表示完成） | 仅回看完整p11中已观测的目标记录；命令与完成序号不合并，不把来源实例当目标，也不把历史回执、同步回调结果或零锚点补造成实时状态与新命令。 |
| [当前保存场景→预填组装→审阅/保存→项目目标→构建运行→动画目标回看](function-atlas.html#workflow=saved-scene-to-project-assembly) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [逐实例动画创作、正式运行与目标回执](#runtime.project_animation_instances) → [按播放目标回看动画运行记录](#runtime.project_animation_target_review) | [Deliver a standalone Linux game](#build.standalone_distribution) | 新入口复用既有单成员组装语义，明确保存一个新作者JSON及登记后才执行项目。以预置双实例动画场景验证Chrome创建到Godot p11，旧作者文件不改；无独立Scene2D逐实例、安装、设备、ZIP重跑或新增后端契约结论。 |
| [保存状态绑定→项目检查→缺失片段诊断→精确原文→普通保存→构建运行](function-atlas.html#workflow=animation-state-binding-preflight) | [当前行为绑定的状态与动画片段配置](#authoring.animation_state_bindings) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [动画状态绑定构建前检查与原文修复](#build.animation_state_preflight) → [当前构建任务的问题筛选与来源导航](#build.task-problems) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | 实际Chrome从非初始状态跨场景UUID错误修复到协议10运行；无自动修改、任意脚本推断或安装结论。旧冻结运行与新构建预检分别保留。 |
| [普通物理文档与双向引用→项目组装→碰撞/触发区→行为事件→动画→工程交付](function-atlas.html#workflow=scene-physics2d-event-animation) | [新对象正文与登记共同创建](#world.object-create) → [引用／共享归属关系追加](#world.relation-add) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 物理声明与场景正文分离，首次登记按两个普通关系操作保存；仅Godot项目组装运行。Rust/计划、HTTP修复、真实Godot碰撞事件动画、Chrome及迁移证据按本轮报告分别记录，不组合宣称从空工程全GUI验收。无动态刚体/3D/Bevy物理、物理画布或安装升级；旧执行适配器凭据变更需要重建。 |
| [已有物理JSON→独立表单与局部示意→检查原文→应用草稿→普通保存→构建检查](function-atlas.html#workflow=scene-physics2d-authoring) | [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | 只编辑既有JSON，声明检查不验证登记/关联/实例成员/继承运动值；实例UUID手填。表单取消与普通保存分开，局部图形不求解物理。本轮真实Chrome检查/草稿/普通Save后Godot碰撞及触发到动画通过；完整检查单列，不继承旧安装成绩。 |
| [保存态实例目录→名称/UUID修复→检查审阅→Apply重读→普通保存→既有物理构建运行](function-atlas.html#workflow=scene-physics2d-targets) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [引用／共享归属关系追加](#world.relation-add) → [按已保存场景实例选择与修复物理目标](#authoring.physics2d_targets) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | 目录仅证明读取快照中的身份/关联；缺失旧目标可读取后修复，手填降级明确未验证。应用重读不构成跨文件锁，运动条件仍交保存态构建。真实Chrome保存后的Godot物理链路按本轮报告验收，不新增运行协议、声明创建、Bevy物理或安装交付。 |
| [已保存场景→首次物理审阅与三文件保存→已有物理字段编辑→普通Save→物理构建预检](function-atlas.html#workflow=scene-first-physics2d-to-authoring) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [保存场景首次创建二维物理与双向登记](#authoring.physics2d_creation) → [按已保存场景实例选择与修复物理目标](#authoring.physics2d_targets) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | 从已登记保存场景开始，首次创建一个显式物理体和双向关联；后续目标选择、字段编辑和普通Save归既有独立作者模块。成员准入不验证运动配置，构建另核对有效controls/speed和执行后端。新专题分别记录纯/HTTP/恢复/浏览器及构建验收，不把路径索引解释为空工程全GUI、安装设备或所有后端均已完成。 |
| [保存态场景空间→已检查碰撞形状→选择现有字段→审阅草稿→普通保存→构建检查](function-atlas.html#workflow=scene-physics2d-saved-space) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [已保存场景空间中的物理形状回看与字段选择](#authoring.physics2d_space) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | 保存态几何与当前已检查物理内容组合为静态空间图。只读观察与实例目录独立，刷新和点击不改字段值、审阅或Save；未完成输入隐藏图形，缺失目标单列。后续普通保存和构建运动检查仍沿原链路负责，Chrome普通保存后的既有Godot阻挡/触发区/动画另行验证；空间图本身没有物理求解、拖拽、跨文件锁或安装验收。 |
| [保存态空间图→显式偏移手势/微调→已有字段→检查审阅→普通草稿/Save→物理构建](function-atlas.html#workflow=scene-physics2d-space-offset) | [已保存场景空间中的物理形状回看与字段选择](#authoring.physics2d_space) → [场景空间中的碰撞偏移调整与已有表单交接](#authoring.physics2d_space_edit) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | 只调整现有碰撞体相对已保存实例的局部offset。临时拖动不写字段或源，松手后只改变化轴，检查/审阅/Apply/普通Save各自负责；无跨文件锁、实例位置移动、形状缩放、物理求解或新安装验收。本轮真实Chrome保存与Godot无头碰撞/事件/动画运行结果已单独登记；新功能未进入安装产物。 |
| [已检查空间图→矩形/圆形尺寸手柄或微调→已有字段→检查审阅→普通Save→物理构建](function-atlas.html#workflow=scene-physics2d-space-resize) | [已保存场景空间中的物理形状回看与字段选择](#authoring.physics2d_space) → [场景空间中的碰撞尺寸手柄与已有表单交接](#authoring.physics2d_space_resize) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | 显式尺寸模式仅调整现有shape的完整宽高或半径，原kind/center/offset保持；指针期间不写字段，松手后重新检查并沿原草稿/Save落盘。查看与偏移模式互斥，旧偏移成绩原样保留。此路径不承诺跨文件锁、物理求解、复杂形状或安装；本轮真实Chrome与保存后引擎结果单独留证。 |
| [角色停止／滑动选择→审阅保存→项目构建→真实碰撞／触发／动画→独立工程交付](function-atlas.html#workflow=scene-physics2d-response) | [保存场景首次创建二维物理与双向登记](#authoring.physics2d_creation) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [二维角色碰撞停止／滑动的显式作者配置与原生执行](#scene.physics2d_response) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 仅Godot项目组装中的显式角色响应。旧默认stop与无物理生成保持；slide仅对所选角色生效，物理根和视觉子层分离。实际Chrome保存和Godot斜碰/拐角/独立ZIP分别验证；无重力、动态刚体、3D/Bevy物理或新安装验收。 |
| [保存物理项目→构建→半秒测试→物理步/碰撞观察→双方声明回源→工程交付](function-atlas.html#workflow=scene-physics2d-observation) | [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 只读有界Godot smoke观察，不覆盖持续窗口/传感器重叠/地板状态或Bevy；部分记录与中断显式呈现，作者文件不变。 |
| [角色运动字段→审阅/保存→构建→落地/起跳→物理观察→工程交付](function-atlas.html#workflow=scene-physics2d-character-motion) | [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Godot基础platformer；旧自由平面与格式保持，其他平台策略/动态刚体/Bevy物理另行定义；作者保存是唯一持久入口。 |
| [角色脚本与参数→起跳/落地→作者项目事件→动画/声音→来源回看→工程交付](function-atlas.html#workflow=scene-physics2d-character-events) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [角色起跳与落地驱动作者事件、动画和声音](#runtime.physics2d_character_events) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Godot项目角色事件；首次接地算landed，参数显式保存；非持续接触/平台策略或Bevy物理。 |
| [静态平台参数→保真保存→原生上穿/承重→落地事件/媒体→观察回源→工程交付](function-atlas.html#workflow=scene-physics2d-one-way) | [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [静态单向平台创作、运行与交付](#scene.physics2d_one_way) → [角色起跳与落地驱动作者事件、动画和声音](#runtime.physics2d_character_events) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Godot静态矩形顶部单向；首次创建保持旧格式，启用显式保存；不含运动平台或主动下穿。 |
| [角色移动碰撞→对方实例事件→动画/声音→来源回看→工程交付](function-atlas.html#workflow=scene-physics2d-contact-events) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [角色移动碰撞集合边沿驱动作者事件与媒体](#runtime.physics2d_character_contacts) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 仅运动角色本步阻挡集合边沿；载荷为对方UUID而非自身；无几何分离或自由平面角色端口。 |
| [自由平面角色→碰墙/停步/再碰墙→项目事件与媒体→来源→工程交付](function-atlas.html#workflow=scene-physics2d-planar-contacts) | [二维角色碰撞停止／滑动的显式作者配置与原生执行](#scene.physics2d_response) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [自由平面角色移动碰撞事件与统一采集](#runtime.physics2d_planar_contacts) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | stop/slide的每步移动集合边沿；不等于持续几何接触。0\.28开发工作树，旧motor/0\.27证据保留。 |
| [单向平台与重力角色→普通下穿脚本→按键下落→落地媒体→来源与工程交付](function-atlas.html#workflow=scene-physics2d-drop-through) | [静态单向平台创作、运行与交付](#scene.physics2d_one_way) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [逐角色单向平台下穿与作者输入脚本](#runtime.physics2d_drop_through) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 仅自身角色；true为排队，实际原生步复核。几何分离恢复，无固定时间保证。0\.29开发工作树；旧0\.28及更早证据保持。 |
| [平台声明→原文审阅保存→水平往返承载/脱离→观察与来源→工程交付](function-atlas.html#workflow=scene-physics2d-platform-motion) | [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [轴向往返平台与重力角色承载](#runtime.physics2d_platform_motion) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 水平静态矩形、重力角色的上步真实返回支撑；不等于持续几何接触或全向运动平台。0\.30开发工作树，旧1–4作者与旧运行协议保持。 |
| [平台轨迹→端点脚本→作者事件/媒体→来源→工程交付](function-atlas.html#workflow=scene-physics2d-platform-events) | [轴向往返平台与重力角色承载](#runtime.physics2d_platform_motion) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [平台端点原生通知与作者事件媒体接线](#runtime.physics2d_platform_events) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 每端每步合并通知；原生通知可连续，但普通项目事件仍有累计128等预算，不承诺长时间循环游戏。0\.31开发工作树，旧\.30证据保持。 |
| [全量准入→独立生命周期/语义→原始尾部→留存说明→结果核对](function-atlas.html#workflow=runtime-observation-retention) | [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [项目内运行时场景切换与逐访问观察](#runtime.project_scene_switching) → [原始观察留存、独立生命周期与工作台截断说明](#runtime.observation_retention) → [运行对象、位置采样与冻结来源只读观察](#runtime.objects_inspection) → [同场景有序验收组与宿主批次调度](#runtime.case_suites) | 本次未登记额外缺口（不表示完成） | 原始留存首段已完成；不是解除累计执行限额或无限运行，原生与浏览器合成任务分别验证。 |
| [规则→容量校验→原子预留→运行→拒绝与历史兼容核对](function-atlas.html#workflow=runtime-execution-budget) | [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [项目内运行时场景切换与逐访问观察](#runtime.project_scene_switching) → [共用有限执行预算与原子准入](#runtime.execution_budget) → [原始观察留存、独立生命周期与工作台截断说明](#runtime.observation_retention) | 本次未登记额外缺口（不表示完成） | 已完成有限预算解耦；持续运行的调度周期与语义留存仍待新契约。 |
| [作者调用→真实调度帧→预算观察→有界摘要→会话核对](function-atlas.html#workflow=runtime-execution-clock) | [共用有限执行预算与原子准入](#runtime.execution_budget) → [宿主调度窗口与有限预算用量观察](#runtime.execution_clock) → [原始观察留存、独立生命周期与工作台截断说明](#runtime.observation_retention) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | 调度观察与因果投影、业务位置层分别接通；实时预算补充与连续运行仍待定义，非全链路完成。 |
| [准入观察→保留根→引用闭包→任务交接→落盘核对](function-atlas.html#workflow=runtime-causal-anchors) | [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [动画成功进入的真实回调来源](#runtime.project_animation_state_entry_triggers) → [按播放目标回看动画运行记录](#runtime.project_animation_target_review) → [项目因果锚点与引用保留](#runtime.causal_anchors) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | 完成有限账本的独立因果投影；动画请求另有独立身份与时刻观察，音频/事件请求及锚点位置保留、执行账本裁剪仍待实现。 |
| [业务输出→精确引擎帧→准入→位置尾部→会话交接](function-atlas.html#workflow=runtime-execution-frames) | [宿主调度窗口与有限预算用量观察](#runtime.execution_clock) → [业务回执精确引擎帧与位置留存](#runtime.execution_frames) → [原始观察留存、独立生命周期与工作台截断说明](#runtime.observation_retention) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | 本层仅已准入业务回执的精确位置；动画接受/应用由独立请求层记录，音频/事件请求与跨尾部位置保留尚未覆盖，非持续运行完成。 |
| [动画入队→接受身份→执行回执→明确结果→未决/终态保留→会话核对](function-atlas.html#workflow=runtime-animation-requests) | [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [业务回执精确引擎帧与位置留存](#runtime.execution_frames) → [动画排队请求身份与结果观察](#runtime.animation_requests) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | 本工作流只表示动画请求路径；音频有独立身份及专题，两者共用队列观察。事件请求、跨尾部因果位置、账本裁剪及continuous仍未覆盖，非全链路完成。 |
| [音频入队→接受身份→播放/停止回执→明确结果→未决/终态留存→会话核对](function-atlas.html#workflow=runtime-audio-requests) | [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [业务回执精确引擎帧与位置留存](#runtime.execution_frames) → [音频排队请求身份与结果观察](#runtime.audio_requests) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | 音频与动画计数独立且共享纯队列观察；核心/定向、音频原生7项及历史兼容已验证，完整检查待本轮报告确认。后端调用回执或移除前清理标记不证明设备出声；事件请求、完整账本裁剪与continuous仍未覆盖。 |
| [发布/投递准入→精确帧→未决及已结清位置保留→会话任务核对→只读面板](function-atlas.html#workflow=runtime-event-positions) | [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [业务回执精确引擎帧与位置留存](#runtime.execution_frames) → [项目事件发布与逐接收者回执位置保留](#runtime.event_positions) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | 复用原业务协议及生成产物；171项定向已通过，真实Godot六案通过且源码守卫一致，旧媒体14项原生回归及完整检查8667项、8105通过、562条件跳过通过。pending不证明回调未执行，原有限账本/预算保持，没有持续运行、其他后端或安装验收。 本轮新增经校验的独立只读面板并核对运行归属；专项测试见事件位置UI专题。上述数量为上一轮证据。 |
| [重力角色→普通运动脚本→逐实例意图→物理运动与观察](function-atlas.html#workflow=scene-physics2d-character-intent) | [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [逐实例角色运动意图与 Godot 行为端口](#runtime.physics2d_character_intent) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) | 本次未登记额外缺口（不表示完成） | 仅 controls=none 的重力角色，单步消费；观察仍是有限样本，Godot 0\.2\.7源码与安装设备范围分别核验。 |
| [垂直平台声明→三语审阅保存→升降承载/跳离/下穿→受阻与端点→资源迁移和工程交付](function-atlas.html#workflow=scene-physics2d-platform-vertical) | [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [已有二维物理声明的独立编辑与草稿交接](#authoring.physics2d) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [轴向往返平台与重力角色承载](#runtime.physics2d_platform_motion) → [平台端点原生通知与作者事件媒体接线](#runtime.physics2d_platform_events) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Godot0\.39垂直内层（0\.2\.8源码收录）与physics schema6，仅Y轴静态矩形轨迹；原生支撑与移动扫掠分离。Bevy/安装/其他设备不从Linux证据推断。 |
| [压力板触发→项目事件→普通控制脚本→逐平台启停→支撑/端点→迁移与工程交付](function-atlas.html#workflow=scene-physics2d-platform-control) | [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为局部平台启停与事件驱动机关](#runtime.physics2d_platform_control) → [平台端点原生通知与作者事件媒体接线](#runtime.physics2d_platform_events) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Godot0\.40随0\.2\.8源码收录；开发实测在升版前工作树；首请求下一步应用，普通模板最新期望重试且不保证竞争公平。开关非位移事实；Linux原生与浏览器证据不代表安装/Bevy/其他设备。 |
| [多对象压板→首入末离→板UUID过滤→平台独立启停→源观察→作者迁移与工程交付](function-atlas.html#workflow=scene-physics2d-sensor-occupancy) | [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [多对象触发区占用与压力板首入末离事件](#runtime.physics2d_sensor_occupancy) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [行为局部平台启停与事件驱动机关](#runtime.physics2d_platform_control) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | 0\.2\.9普通Godot作者模板；原格式/协议/0\.40执行层保持，实际对象集合与批次边缘不等于角色持续接触。LinuxChrome/Godot及跨目录迁移/离线工程证据见独立专题，安装与其他设备独立。 |
| [物理验收结果→精确样本→双方声明来源→普通保存与重新验收](function-atlas.html#workflow=physics-case-inspection) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [物理验收条目到精确样本与声明来源的只读调试](#runtime.physics2d_case_inspection) → [场景来源模型与修订守护的原文定位](#scene.source_model) | 本次未登记额外缺口（不表示完成） | 受限Godot有限物理验收的只读调试；样本选择、原文导航和作者保存分别授权；0\.2\.9源码/真实Linux浏览器证据不等于安装或其他后端支持。 |
| [自由平面角色→普通四动作TXT→双实例意图→实际碰撞→作者恢复与离线工程](function-atlas.html#workflow=scene-physics2d-planar-intent) | [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [自由平面角色的行为局部二维运动意图](#runtime.physics2d_planar_intent) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Godot局部二维行为意图，旧重力接口与唯一求解保持；无跨后端语义互译、全局按实例回放、设备键盘或安装验收。 |
| [物理观察/可选验收条目→精确样本→等比端点与法线→独立声明来源](function-atlas.html#workflow=physics-sample-diagram) | [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [物理验收条目到精确样本与声明来源的只读调试](#runtime.physics2d_case_inspection) → [精确物理样本的等比位移与接触示意](#runtime.physics2d_sample_diagram) → [场景来源模型与修订守护的原文定位](#scene.source_model) | 本次未登记额外缺口（不表示完成） | 验收是可选入口，普通样本选择同样可查看。有限扫掠的只读示意不是路径或碰撞求解；0\.2\.9源码与实际Linux浏览器/原生证据不外推安装和其他后端。 |
| [冻结角色目录→明确逐实例输入→原生回放/验收→精确样本→作者包离线恢复重跑](function-atlas.html#workflow=physics2d-instance-input-replay) | [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [按稳定角色实例独立物理输入回放、作者保存与验收](#runtime.physics2d_instance_replay) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) → [物理验收条目到精确样本与声明来源的只读调试](#runtime.physics2d_case_inspection) → [精确物理样本的等比位移与接触示意](#runtime.physics2d_sample_diagram) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 本次未登记额外缺口（不表示完成） | 单入口、无作者行为/声音/动画的Godot物理工程，稳定实例稀疏输入与每实例跳跃边沿；保存/迁移和运行权限分别准入。验收/示意/回源为可选调试支路。真实Linux浏览器和无头证据不外推多场景、媒体/行为组合、其他后端、shell CLI或安装。 |
| [有效场景→框外世界对象→全部/逻辑选择取景→原布局历史与审阅保存](function-atlas.html#workflow=scene2d-world-workspace) | [场景来源模型与修订守护的原文定位](#scene.source_model) → [无需引擎的已保存场景预览](#scene.saved_preview) → [作者世界工作平面、全部取景与逻辑选择聚焦](#scene.world_workspace) → [布局草稿、多选与显式事务保存](#scene.layout_draft) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 本次未登记额外缺口（不表示完成） | viewport只是初始运行参考框，作者工作平面不裁切合法框外对象。取景本身只读且取消未提交手势；后续坐标编辑仍走原Rust历史/原文检查/普通保存。真实HTTP/Chrome与Godot/依赖包恢复按最终报告范围留证；不代表运行相机、native GUI、打包安装或完整应用已验收。 |
| [场景→运行主相机→审阅显式保存→Godot实际取景→作者包与工程ZIP迁移](function-atlas.html#workflow=scene-camera2d) | [场景来源模型与修订守护的原文定位](#scene.source_model) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [二维运行主相机、固定中心与稳定实例跟随](#scene.camera2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [已核对生成工程的可移植交付包](#backend.project_delivery) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 本次未登记额外缺口（不表示完成） | 仅Godot组装固定/稳定实例跟随，世界/物理坐标不变，编辑取景独立；窗口、有限物理和实际动画轨道按各自真实证据验收，不外推高级镜头、HUD、其他后端或安装。 |
| [场景逻辑几何→相机构图候选→重新审阅保存→Godot窗口核对](function-atlas.html#workflow=scene-camera2d-composition) | [场景来源模型与修订守护的原文定位](#scene.source_model) → [二维相机逻辑构图、临时拖动候选与视口参照](#scene.camera2d_composer) → [二维运行主相机、固定中心与稳定实例跟随](#scene.camera2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | 逻辑几何示意与设计/组装入口视口参照；手势不持保存权，不含素材动画或运行模拟，真实窗口仅使用保存后的作者值。 |
| [相机边界→期望／实际构图→显式保存→真实取景→作者包与离线工程](function-atlas.html#workflow=scene-camera2d-world-limits) | [场景来源模型与修订守护的原文定位](#scene.source_model) → [二维运行主相机、固定中心与稳定实例跟随](#scene.camera2d) → [二维相机逻辑构图、临时拖动候选与视口参照](#scene.camera2d_composer) → [二维相机世界边界与期望／实际取景](#scene.camera2d_limits) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [已核对生成工程的可移植交付包](#backend.project_delivery) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 本次未登记额外缺口（不表示完成） | 显式v2固定或逻辑实例跟随，真实viewport/zoom按轴夹持/居中，角色位置与物理不受限；包含软件窗口和离线ZIP，未外推HUD/其他平台或安装。 |
| [HUD文本/状态条→屏幕样本→审阅保存→共享状态显示→迁移/离线工程](function-atlas.html#workflow=scene-hud2d-author-runtime-delivery) | [场景来源模型与修订守护的原文定位](#scene.source_model) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [已核对生成工程的可移植交付包](#backend.project_delivery) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 本次未登记额外缺口（不表示完成） | 只读屏幕显示/九点锚与Godot组装，非菜单输入/字体资源/存档/持续运行/独立发行；以0\.5\.0参考小游戏继续补齐。 |
| [动作开始→事件结果→新按返回→组装迁移／离线工程](function-atlas.html#workflow=scene-navigation-action-event-author) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [按动作／事件导航场景的内置作者链](#authoring.scene_navigation) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [项目内运行时场景切换与逐访问观察](#runtime.project_scene_switching) → [已核对生成工程的可移植交付包](#backend.project_delivery) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 本次未登记额外缺口（不表示完成） | 开始/游玩/结果的导航入口，XTest合成窗口输入与真实作者保存；不等于胜负规则、鼠标菜单、暂停/重开、存档、长期会话或独立发行。 |
| [开始初始化→游玩失败→失败页按键重试→明确状态复位→迁移交付](function-atlas.html#workflow=scene-retry-declared-initial-state) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [按动作／事件导航场景的内置作者链](#authoring.scene_navigation) → [失败页重试关卡与显式状态初始化](#authoring.scene_retry) → [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [已核对生成工程的可移植交付包](#backend.project_delivery) → [选择式资源包依赖闭包、冲突预览与追加导入](#resource.package) | 本次未登记额外缺口（不表示完成） | 只含另一个成员重试和声明键复位；真实窗口合成输入与普通作者保存分别验证，不表示完整胜负、暂停、长期会话、存档或独立发行完成。 |
| [普通作者工程→键鼠开始→真实拾取／伤害→暂停与原地重开→胜负重试→包迁移和工程交付](function-atlas.html#workflow=topdown-reference-game) | [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [二维相机世界边界与期望／实际取景](#scene.camera2d_limits) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [2D视觉关键帧编辑、保存态场景预览与Godot工程执行](#scene.animation2d) → [独立场景音轨与有限时间提示](#scene.audio_timeline) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [按动作／事件导航场景的内置作者链](#authoring.scene_navigation) → [失败页重试关卡与显式状态初始化](#authoring.scene_retry) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) → [项目暂停与按键释放后恢复](#authoring.project_pause) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [Deliver a standalone Linux game](#build.standalone_distribution) | 0\.3\.3源码收录将既有菜单、暂停、原地重开组合进参考游戏，GUI保存重开、真实Rust VM字段提案、Godot原窗口和标准ZIP离线分别验收，旧已发布证据保留原时点。仍非完整从空白界面创作、暂停中重开、跨启动存档、30分钟持续运行、字体闭包、无引擎工具独立发行或当前安装验收；仅一个gaps坐标不穷举这些出口。 |
| [保存态目录→显式组装／参考→String填入→原文审阅保存](function-atlas.html#workflow=behavior-parameter-references) | [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [按名称连接成员、实例与输入动作参数](#behavior.parameter_references) | 本次未登记额外缺口（不表示完成） | 只证明已有行为的三类参数辅助；无隐藏关系或参数用途推断，不是完整作者游戏任务的完成断言。 |
| [空白结构后的场景/脚本→显式默认项→名称接线→保存→HUD运行](function-atlas.html#workflow=retry-default-parameter-pilot) | [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [官方重试参数默认项与空白两场景接线](#behavior.retry_parameter_defaults) → [按名称连接成员、实例与输入动作参数](#behavior.parameter_references) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) | 本次未登记额外缺口（不表示完成） | 限定零正文初始化后通过界面建立的两场景试点；名称参考是显式可选交接，普通手填仍可。没有桌面库创建、整款游戏复建、同场景重启或阶段出口完成断言。 |
| [保留一个晶体配置→明确复制其他实例→保存重开→真实游戏和离线工程](function-atlas.html#workflow=behavior-copy-explicit-instance) | [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [将当前行为配置复制到明确实例](#behavior.binding_copy) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) | 本次未登记额外缺口（不表示完成） | 已有参考游戏临时副本移除两条收集绑定后以真实界面重建，原9条绑定字节保留；不是整款游戏从空白复建或0\.3/0\.5完成。 |
| [UI创建重启TXT与两参数→保存→当前场景新访问→标准ZIP离线重跑](function-atlas.html#workflow=same-scene-restart) | [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) | 本次未登记额外缺口（不表示完成） | 临时参考工程的已存在输入映射/menu进度/loop音轨显式测试选择；新TXT、引用和绑定由真实UI创建。不是完整从空白游戏或暂停/存档/独立发行/新安装验收。 |
| [普通暂停TXT与三参数→实际保存→冻结/松键恢复→标准ZIP离线重跑](function-atlas.html#workflow=project-pause-resume) | [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目暂停与按键释放后恢复](#authoring.project_pause) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) | 本次未登记额外缺口（不表示完成） | 参考关卡副本已存在输入映射/menu进度/loop音轨为明确测试选择；普通TXT、引用、绑定与参数经真实UI保存。非从空白完整游戏、鼠标菜单、存档或独立发行验收。 |
| [普通菜单TXT→显式命令/参数→实际保存→原窗口键鼠与标准ZIP离线运行](function-atlas.html#workflow=project-runtime-menu) | [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) | 本次未登记额外缺口（不表示完成） | 真实界面在已有参考游戏副本创建配置，原生开始/收集/暂停/恢复/胜负/标题/退出和独立场景重开长按释放分别验证；只适用于此有限纵切，不代表从空白整款游戏、暂停中导航/重开、存档、持续运行、独立发行或安装完成。 |
| [空影视工程→人物/剧本/分镜→图片音视频引用→标准作者ZIP换根恢复](function-atlas.html#workflow=film-template-author-migration) | [五类独立工程起始模板包](#project.starter-packs) → [影视创作模板、剧本与分镜素材迁移](#project.film_template) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) → [导出准备、下载、原生保存及清理](#export.jobs-delivery) | 本次未登记额外缺口（不表示完成） | 八类模板和普通作者资源闭环；真实浏览器只在移动预览编辑场次/镜头，媒体HTTP和原生ZIP另验。不是影片时间线、剪辑、镜头自动执行、成片输出或安装设备验收。 |
| [三场景空白结构→官方菜单→按名称替换/追加→保存重开→原窗口与ZIP离线](function-atlas.html#workflow=menu-target-authoring) | [保存态脚本参数接口与当前绑定显式修复](#authoring.script_parameter_interface) → [按名称连接成员、实例与输入动作参数](#behavior.parameter_references) → [菜单按钮的成员名称接线与原文保真编辑](#behavior.menu_target_authoring) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) | 本次未登记额外缺口（不表示完成） | 独立菜单作者纵切，原始条目保真、显式组装及重试空覆盖；不是完整关卡从空白、脚本创建返回、持续运行、发行或安装验收。 |
| [首次行为暂存→普通脚本保存/取消→显式返回→重验与明确绑定→Godot第二实例事件](function-atlas.html#workflow=scene-script-creation-return) | [从已保存场景首次创建行为声明与关联](#behavior.creation) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [首次行为配置与普通脚本创建的显式往返](#behavior.script_creation_return) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) | 本次未登记额外缺口（不表示完成） | 单个两实例场景的作者纵切，四文档成功工程；三语/取消/改源范围，不是整款游戏、持久会话恢复、已有dirty行为原文或安装验收。 |
| [空白作者结构→已保存TXT→首次逐绑定参数→显式补缺/审阅/取消或保存→实际计划](function-atlas.html#workflow=scene-behavior-creation-parameters) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) → [保存态脚本参数接口与当前绑定显式修复](#authoring.script_parameter_interface) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) | 本次未登记额外缺口（不表示完成） | 首次行为参数作者纵切；浏览器/原生结果按专题，非整款游戏、既有dirty原文往返或新安装验收。 |
| [空白作者结构→首次参数→显式名称选择→重核来源→审阅/取消或保存→实际组装运行](function-atlas.html#workflow=scene-behavior-creation-references) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [首次行为创建时按名称连接文本参数](#behavior.creation_references) | 本次未登记额外缺口（不表示完成） | 首次创建名称连接作者纵切；与旧保存态编辑各自保持来源品牌，不代表完整游戏从空白或安装验收。 |
| [空白作者结构→WAV/场景声音→首次行为选音轨→审阅保存→事件驱动真实播放器](function-atlas.html#workflow=scene-behavior-creation-audio) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [保存场景首次创建声音与完整登记](#scene.audio_creation) → [已有场景声音的素材选择、轨道管理与时间提示编排](#scene.audio_authoring) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [首次行为创建的声明音轨选择与文本填入](#behavior.creation_audio) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) | 本次未登记额外缺口（不表示完成） | 首次音轨接线作者纵切，Dummy音频驱动仅验证真实播放器状态；不代表整款游戏、扬声器或新安装。 |
| [Studio保存态→LeseLang真实VM查询/提案→显式字段应用→文档刷新](function-atlas.html#workflow=studio-leselang-property-control) | [World／Object／Resource 观察投影与查询](#world.query) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [单对象单属性语义修改](#world.property-set) | 本次未登记额外缺口（不表示完成） | 仅单字段审阅式控制；运行零写、apply失联不重试。无游戏脚本替换、模型Agent、更多领域命令、安装及移动端执行声明。 |
| [空白模板→保存命名动画→首次行为选同名片段UUID→完整审阅→三文件保存](function-atlas.html#workflow=scene-behavior-creation-animation) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [命名动画片段编辑、采样与行为选择](#scene.animation_clips) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [首次行为创建的命名动画片段选择与保真文本填入](#behavior.creation_animation) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) | 本次未登记额外缺口（不表示完成） | 真实Chrome空模板到七文档与三语390px；GUI作者实际Godot无头12事件/51样本，第二片段Node2D变换/自然完成，作者与标准生成文件保真。非完整参考游戏、可见窗口/GPU、既有dirty行为往返或安装。 |
| [Lese保存态目录→真实Rust共享fill→完整行为预览→审阅→明确单次原事务应用](function-atlas.html#workflow=studio-leselang-behavior-creation) | [World／Object／Resource 观察投影与查询](#world.query) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [首次行为创建的命名动画片段选择与保真文本填入](#behavior.creation_animation) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [从已保存场景首次创建行为声明与关联](#behavior.creation) | 本次未登记额外缺口（不表示完成） | twin工程实际Rust VM/HTTP/Chrome目录和fill零写，发布完整正文/两逻辑changes后明确apply三文件；重复ID拒绝。控制Studio创作，不执行Lese游戏行为，不是多步骤自动化、完整游戏或安装验收。 Lese保存twin作者经Godot无头12事件/52样本验证同一第二片段自然完成；不证明可见窗口或GPU。 |
| [Dirty existing behavior → script Save/cancel → explicit source/form restore → new review and Save](function-atlas.html#workflow=existing-behavior-script-return) | [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [Existing behavior draft → create script → explicit return](#behavior.existing_script_creation_return) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) | 本次未登记额外缺口（不表示完成） | Source 0\.3\.3 includes this slice\. One existing behavior authoring slice with an in-memory continuation; no automatic linking, persistent draft recovery, full from-blank game or installed-host acceptance\. |
| [Saved scene/assembly → first-menu named targets → review/Save → native VM comparison → original/offline generated project](function-atlas.html#workflow=first-behavior-menu-targets) | [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [First behavior menu targets by saved scene name](#behavior.creation_menu_targets) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Ten UI-authored documents start from the initialized official blank template\. Native VM author starts from copied pre-behavior state\. Four actual original/offline windows pass the bounded three-scene flow, not complete reference-game from-blank or installed acceptance\. |
| [Concurrent saved reads → immutable host observation → ordinary/native Lese parity → engine regression](function-atlas.html#workflow=host-saved-world-read-ownership) | [World／Object／Resource 观察投影与查询](#world.query) → [Host-owned concurrent saved-World capture](#studio.world_snapshot_reads) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [首次行为创建时按名称连接文本参数](#behavior.creation_references) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [First behavior menu targets by saved scene name](#behavior.creation_menu_targets) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | Only the active-read ownership slice is complete\. Real GUI and VM three-scene author artifacts run original/offline generated projects; full-game, capacity, persistent caching and native Studio execution remain separate gates\. |
| [Source draft → pure Worker → guarded local apply → ordinary Save](function-atlas.html#workflow=source-worker-ordinary-edit) | [场景来源模型与修订守护的原文定位](#scene.source_model) → [Stateless Rust source tasks outside the browser UI thread](#studio.scene_source_worker) → [当前源码草稿的布局调整与精确回写](#scene.source_layout) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) | 本次未登记额外缺口（不表示完成） | One bounded actualChrome source-layout workflow is accepted\. SharedRust semantics/defaultsync/nativeVM remain; broader parsing, nativehost, mutable session migration and complete blankgame acceptance are separate gates\. |
| [Decoded preview → saved/source/recipe layout → independent close → final resource disposal](function-atlas.html#workflow=preview-images-four-layout-owners) | [无需引擎的已保存场景预览](#scene.saved_preview) → [Preview image leases across saved/source and composition layout](#studio.scene_preview_image_ownership) → [当前源码草稿的布局调整与精确回写](#scene.source_layout) → [配方单实例画布位置与原文草稿写回](#scene.composition_canvas) → [配方多实例画布与原子位置批次](#scene.composition_batch_canvas) | 本次未登记额外缺口（不表示完成） | Four bounded realChrome entry paths accepted\. No new semantic control or native decoding; Lese layout control, process/GPU peaks, broad capacity and complete blank-game workflow remain separate gates\. |
| [Ordinary build task → compact status → visible bounded output → cancel drainage and stale-read rejection](function-atlas.html#workflow=project-job-output-cursors) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Bounded current-job raw output independent of status polling](#studio.project_job_output) → [原始观察留存、独立生命周期与工作台截断说明](#runtime.observation_retention) | 本次未登记额外缺口（不表示完成） | One controlled actualChrome transport workflow plus a separate actualGodot ordinary build/window regression\. Lossy raw tails only; full observation deltas, installed/native host, memory/capacity and complete from-blank game remain separate acceptance gates\. |
| [Current exact job → independent Lese task grant → bounded logs/state → verified owner and preserved author data](function-atlas.html#workflow=leselang-current-host-task-reads) | [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Bounded current-job raw output independent of status polling](#studio.project_job_output) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) | 本次未登记额外缺口（不表示完成） | Three read-only task operations through actualRust VM and the shared Node host, including author-offline access\. World22 unchanged; GUI task mode, cross-process CLI access, execution/cancel/raw-event/author-write control remain unmapped\. |
| [Saved source → exact World revision → native token location → shared CLI or typed Lese read](function-atlas.html#workflow=saved-world-native-source-location) | [Host-owned concurrent saved-World capture](#studio.world_snapshot_reads) → [World／Object／Resource 观察投影与查询](#world.query) → [Bounded Rust JSON source-location computation](#studio.native_json_source_locations) → [Saved-World source locations shared by GUI CLI and Lese](#world.saved_source_locations) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) | 本次未登记额外缺口（不表示完成） | Explicit bounded source reads only; actualRustVM/CLI and realChrome navigation retain raw source identity\. Whole World migration, source mutation, new author authority, native GUI delivery and measured speedup are outside this acceptance\. |
| [Saved plan or frozen backend diagnostic → per-source native batch → exact UTF16 source jump](function-atlas.html#workflow=saved-frozen-diagnostic-native-locations) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) → [Bounded Rust JSON source-location computation](#studio.native_json_source_locations) → [Saved-World source locations shared by GUI CLI and Lese](#world.saved_source_locations) → [源码旁的单条诊断上下文与安全定位](#authoring.source-diagnostic) | 本次未登记额外缺口（不表示完成） | Source navigation preserves semantic diagnostics and frozen object/source provenance\. Explicit large-source compatibility remains JS; synchronous warm WASM is slower in all twelve measured groups, and separate actualGodot regression does not prove native Studio performance\. |
| [Saved declaration → registered requirement plan → read-only settings, HTTP/CLI or typed Lese → verified owner](function-atlas.html#workflow=saved-project-capability-requirements) | [Studio 系统装配与工程增量能力需求](#studio.system_modules) → [Host-owned concurrent saved-World capture](#studio.world_snapshot_reads) → [World／Object／Resource 观察投影与查询](#world.query) → [Saved project capability requirements shared by GUI CLI and Lese](#project.capability_requirements) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) | 本次未登记额外缺口（不表示完成） | One working-tree observability slice reuses existing studioProfile v1 and24/46registry\. Default plan support is registration only, not browser mounting, host/tool readiness, engine permissions, robotics execution or a new persistent workload package\. Author source/templates and previous23World plus3task contracts remain intact\. |
| [Saved menu member sources → explicit typed retry/restart values → reviewed first/existing save → native VM and generated-project verification](function-atlas.html#workflow=menu-state-values-authoring) | [First behavior menu targets by saved scene name](#behavior.creation_menu_targets) → [菜单按钮的成员名称接线与原文保真编辑](#behavior.menu_target_authoring) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | One bounded state-overlay authoring handoff reuses existing saved catalog ownership, three String parameters, scalar budgets and ordinary publication\. Exact ordinary GUI, native VM, original/offline generated-project and regression results are scoped by docs/test-results/menu-state-values-authoring/README\.md\. It does not complete Crystal Courtyard from blank, assembly/input-map continuation, sustained play, persistent progress, standalone distribution or a new installed candidate\. |
| [Assembly draft → ordinary new input-map Save → explicit draft return and selection → reviewed assembly build and scoped delivery](function-atlas.html#workflow=assembly-input-map-return) | [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [World／Object／Resource 观察投影与查询](#world.query) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | One GUI-only transient continuation forces a new input-map draft, retains the old assembly map choice and loaded source/type identity, and revokes prior review after a fresh catalog read\. The map and assembly use separate explicit ordinary saves; a canceled map does not navigate the main source, and no new map is selected automatically\. Existing 27\+3 Lese reads/pure contracts remain unchanged; map/assembly publication is still unmapped\. The ordered steps describe the scoped author/read/build/delivery verification route, not automatic Lese navigation or a fully automated game-from-blank\. No new persistent format, protocol, Rust/GPU/native-GUI capability or installed acceptance is implied\. |
| [Custom-script typed parameters → explicit named targets → exact native VM result → reviewed first Save/reopen → scoped retry and HUD](function-atlas.html#workflow=behavior-scalar-authoring) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [首次行为创建时按名称连接文本参数](#behavior.creation_references) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [失败页重试关卡与显式状态初始化](#authoring.scene_retry) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | One bounded first-behavior authoring route supports explicit String/number/boolean additions, replacements and removals without requiring a discovered script interface\. Typed drafts must be explicitly filled into their owning raw fragment before complete review and ordinary Save; saved named targets are chosen through the existing reference helper\. Two new pure Lese operations run against the same saved pre-Save context and return an exactly equal complete parameter fragment through the actual Rust VM\. The ordinary first Save/reopen in this route is performed by the GUI using the existing reviewed first-create publisher; this is a pure-result comparison, not a separately published VM author twin\. The existing scene-behavior-create-parameters-smoke\.mjs driver selects this round with VIENTO\_CREATE\_PARAMETERS\_SCALARS, and scene-retry-parameters-native-smoke\.mjs owns the generated Godot retry/HUD route\. The current receipt scopes ordinary first Save/reopen and that runtime verification; the ordered steps do not imply automatic navigation, complete Crystal Courtyard or any complete game from blank, sustained play, persistent progress, Bevy parity, a new protocol, installed acceptance or native Studio performance\. |
| [Initialized blank → thirteen ordinary author documents → reviewed physics/behavior Save → pure VM parity → real movement/one-time collection](function-atlas.html#workflow=from-blank-one-collection) | [通用解析、静态索引与阅读](#authoring.parse-index) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [保存场景首次创建二维物理与双向登记](#authoring.physics2d_creation) → [按已保存场景实例选择与修复物理目标](#authoring.physics2d_targets) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [首次行为创建时按名称连接文本参数](#behavior.creation_references) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) → [失败页重试关卡与显式状态初始化](#authoring.scene_retry) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) → [已核对生成工程的可移植交付包](#backend.project_delivery) | 本次未登记额外缺口（不表示完成） | The browser harness initializes only the official generic blank template, verifies zero authored documents/assets/registrations and creates thirteen author documents through ordinary Studio controls\. Controller and sensor ordinary TXT sources are explicitly reused from the editable public reference and entered in the source editor; no prepared scenes, behavior declarations or metadata are injected\. First physics creation saves one character; opening its saved source, appending the named sensor in the independent field editor, applying to a local draft and ordinary Save remain a recorded interruption\. Real Rust VM pure parameter results equal complete GUI fragments against the same saved pre-Save context; first-create publication is performed by the GUI, and all thirteen saved objects are read through Lese\. A separate native driver builds that exact retained author closure and sends real keys to cross the physical sensor, observe score/HUD 0 to 1 and cross its consumed position again without another collection\. Saved-World29 operations and independent task3, their grants and both publishers remain unchanged; physics, input-map, assembly publication and wider scene authoring are still unmapped control gaps\. This bounded integration does not cover desktop-library project creation, complete Crystal Courtyard, gates, victory/loss, pause/restart, sustained play, persistent progress, Bevy parity, offline relocation, standalone export, installed Studio or a native-speed/release gate\. |
| [Initial body collection → one reviewed three-file Save → separately granted real-VM physics proposal → one-time native collection](function-atlas.html#workflow=physics2d-multibody-first-create) | [保存场景首次创建二维物理与双向登记](#authoring.physics2d_creation) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [独立二维物理声明、原生碰撞与传感器事件](#scene.physics2d) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) | 本次未登记额外缺口（不表示完成） | One reviewed physics2d\.create save writes the source and two registrations\. The Lese route uses the same directory and checks the complete source, identity, provenance and relations\. It requires studio\.physics2d\.propose and explicit host application\. An uncertain result never retries automatically\. The 4 KiB scalar cap can limit collection size\. The earlier Player and Token run raised the score once across repeated sensor crossings\. The current host has 32 saved-World operations and eight separate task reads\. The Sky Crossing run covers first-save motion independently\. |
| [Official blank → ordinary definitions/projection/media/scenes → joined game facilities → real gameplay → scoped author/source delivery](function-atlas.html#workflow=from-blank-complete-topdown) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) → [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [保存场景首次创建二维物理与双向登记](#authoring.physics2d_creation) → [二维运行主相机、固定中心与稳定实例跟随](#scene.camera2d) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [保存场景首次创建声音与完整登记](#scene.audio_creation) → [保存场景首次创建动画与双向登记](#scene.animation_creation) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [首次行为创建时按名称连接文本参数](#behavior.creation_references) → [首次行为创建的声明音轨选择与文本填入](#behavior.creation_audio) → [首次行为清单的多实例与多脚本创建](#behavior.multi_creation) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [项目暂停与按键释放后恢复](#authoring.project_pause) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) → [已核对生成工程的可移植交付包](#backend.project_delivery) | [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state)、[原始观察留存、独立生命周期与工作台截断说明](#runtime.observation_retention)、[Deliver a standalone Linux game](#build.standalone_distribution)、[源码、桌面与移动资源交付](#delivery.packaging) | One scoped source/development author task starts with only official blank workspace/type/template boilerplate, not a copied reference scene or metadata tree\. Ordinary GUI controls create semantic definitions, an explicit player projection, fresh scenes/instances, imported registered media, physical bodies, camera, HUD, audio, animation, assembly, input map and reviewed behavior bindings; reference TXT reuse is explicit source entry\. Current supported Lese operations compare saved contexts/pure results and their separately granted publishers; the ordered steps do not imply autonomous Lese scene/resource/assembly creation or build/export control\. The separately built native driver consumes the exact saved author closure, derives its new UUIDs and tests real gate/collision, collection/damage, outcomes, menus, pause/release and restart through input; generated runtime/author script bytes stay unchanged\. Only the formal retained full-blank-topdown proof supplies pass/count/portability claims; reference-copy preflight and interrupted/failed author attempts do not\. Gap IDs name still-open contexts of existing functions: shared state lacks durable cross-launch progress; retained runtime observations do not establish bounded thirty-minute execution; generated source delivery is not standalone game distribution; source packaging and old installation evidence are not current installed-candidate acceptance\. Ordinary Save/reopen and relocated generated-source ZIP execution do not establish complete author-archive export/restore, which stays separately open\. No new domain, runtime/author protocol, provider, installed app, hardware-GPU/speaker result, broad backend parity or maturity-score promotion is implied\. |
| [Explicit progress profile → independent reviewed CAS storage → separate process read → scoped native-VM observation](function-atlas.html#workflow=game-progress-storage-cli-vm) | [Independent durable game-progress storage foundation](#storage.game_progress) → [Independent read-only Lese game-progress scope](#studio.leselang_progress_reads) | [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state) | Independent storage checks cover explicit profile, CLI review and publication, exact revisions and preserved evidence\. On Linux, CLI recovery publishes the proven synced candidate or acknowledges an existing commit after a fresh review\. A native VM can inspect the decision\. Only the separate hosted workflow launches a game\. |
| [Frozen assembly → selected save during gameplay or pause → new process → relocated build → VM read](function-atlas.html#workflow=game-progress-hosted-godot) | [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state) → [Independent durable game-progress storage foundation](#storage.game_progress) → [Selected game progress across hosted Godot launches](#runtime.game_progress) → [Independent read-only Lese game-progress scope](#studio.leselang_progress_reads) | [独立运行菜单与键鼠释放后执行](#authoring.project_menu)、[Deliver a standalone Linux game](#build.standalone_distribution) | The Linux Node host runs a Godot fixture after relocation and both interrupted writer phases\. CLI recovery is explicit\. Rust VM reads agree with the selected values\. Standalone and other hosts remain open\. |
| [Inspect reusable output → select evidence profile → verify source package → drop platform staging](function-atlas.html#workflow=developer-source-storage) | [源码、桌面与移动资源交付](#delivery.packaging) → [Local evidence checkout and source archive profiles](#delivery.source_evidence_profiles) → [构建缓存与磁盘清理](#delivery.generated-cleanup) | 缺口尚未梳理 | Development commands only\. Source delivery reconstructs tracked evidence independently of platform cleanup\. No author, backup or player data participates\. |
| [New Game → collect and take damage → save → relaunch → Continue → complete collection → reload and win](function-atlas.html#workflow=topdown-progress-continue) | [俯视收集参考游戏初稿与真实玩法交付](#workflow.topdown_collect) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [项目会话共享标量状态与历史写入来源](#runtime.project_shared_state) → [Independent durable game-progress storage foundation](#storage.game_progress) → [Selected game progress across hosted Godot launches](#runtime.game_progress) → [Independent read-only Lese game-progress scope](#studio.leselang_progress_reads) | [Deliver a standalone Linux game](#build.standalone_distribution) | Continue uses crystal IDs and health under an explicit CLI grant\. The tested Linux host relaunches after reviewed recovery\. Full scene, Studio Run and standalone acceptance remain open\. |
| [Saved object → applicable outputs → host availability → GUI, CLI or Lese inspection](function-atlas.html#workflow=saved-object-actions) | [Host-owned concurrent saved-World capture](#studio.world_snapshot_reads) → [World／Object／Resource 观察投影与查询](#world.query) → [Actions and outputs for a saved object](#world.object_actions) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) | 本次未登记额外缺口（不表示完成） | Inspection ends with the list\. Export, build generation and execution require new owner checks\. A missing tool leaves reading copies, backups and local planning available\. |
| [World selection → scene tools → reviewed camera save → reopen and inspect](function-atlas.html#workflow=independent-scene-authoring) | [World／Object／Resource 观察投影与查询](#world.query) → [Actions and outputs for a saved object](#world.object_actions) → [Scene authoring with Build disabled](#world.scene_authoring) → [二维运行主相机、固定中心与稳定实例跟随](#scene.camera2d) | 本次未登记额外缺口（不表示完成） | The disabled-Build browser run covers camera writes\. Six other tools were opened and cancelled\. Separate HTTP tests verify HUD updates\. |
| [World selection → explicit review → verify saved source → download a reading copy](function-atlas.html#workflow=selected-world-document-export) | [World／Object／Resource 观察投影与查询](#world.query) → [Actions and outputs for a saved object](#world.object_actions) → [Saved selection across document sharing and build replay](#world.saved_targets) → [文档阅读分享包与受控下载生命周期](#export.document-share) → [导出准备、下载、原生保存及清理](#export.jobs-delivery) | 本次未登记额外缺口（不表示完成） | Document sharing covers HTML and Markdown\. The host requires an explicit export request and current identity\. |
| [Saved scene or assembly → freeze → restore without the author project](function-atlas.html#workflow=saved-target-replay) | [World／Object／Resource 观察投影与查询](#world.query) → [Saved selection across document sharing and build replay](#world.saved_targets) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | Snapshot v1 uses the assembly or scene ID\. Execution still requires its own compatible backend and valid resources\. |
| [World selection → plan review → explicit generation with the reviewed snapshot](function-atlas.html#workflow=selected-world-build-review) | [Actions and outputs for a saved object](#world.object_actions) → [Saved selection across document sharing and build replay](#world.saved_targets) → [Review a selected scene or assembly from World](#build.selected_review) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) | 本次未登记额外缺口（不表示完成） | The local editor starts a plan only when requested\. A separate Generate click used the same Godot assembly snapshot\. |
| [Lese read → host submits pinned plan → task observation](function-atlas.html#workflow=lese-selected-plan-review) | [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [Actions and outputs for a saved object](#world.object_actions) → [Review a selected scene or assembly from World](#build.selected_review) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) | 本次未登记额外缺口（不表示完成） | The local host explicitly authorizes the plan\. The Rust VM reads the request and job status in separate scopes\. |
| [Diagnostic → source edit and Save → review the original target](function-atlas.html#workflow=selected-build-repair) | [Review a selected scene or assembly from World](#build.selected_review) → [当前构建任务的问题筛选与来源导航](#build.task-problems) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) | 本次未登记额外缺口（不表示完成） | The editor verifies the saved source, including a member distinct from the assembly entry\. Saving alone starts no plan\. |
| [Native diagnostic → saved source repair → fresh plan request](function-atlas.html#workflow=lese-build-diagnostic) | [Independent read-only Lese host-task scope](#studio.leselang_task_reads) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) → [Actions and outputs for a saved object](#world.object_actions) → [Review a selected scene or assembly from World](#build.selected_review) | 本次未登记额外缺口（不表示完成） | Two independent VM reads frame the ordinary author Save\. The local host submits each plan explicitly\. |
| [Plan issue → saved fix → review → compare files → inspect current issues](function-atlas.html#workflow=consecutive-plan-changes) | [Review a selected scene or assembly from World](#build.selected_review) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) → [Compare consecutive plan diagnostics](#build.diagnostic_changes) → [当前构建任务的问题筛选与来源导航](#build.task-problems) | 本次未登记额外缺口（不表示完成） | Selecting a filename scopes the list and history\. A clean report retains per-file counts\. Historical labels and unlocated counts have no source navigation\. |
| [Previous task ID → explicit review → native comparison](function-atlas.html#workflow=lese-plan-changes) | [Independent read-only Lese host-task scope](#studio.leselang_task_reads) → [Review a selected scene or assembly from World](#build.selected_review) → [Compare consecutive plan diagnostics](#build.diagnostic_changes) | 本次未登记额外缺口（不表示完成） | The VM receives grouped indices\. The host owns submission and permits only one predecessor\. |
| [Filter → open source → visit another file → save a repair → recheck → inspect the next match](function-atlas.html#workflow=filtered-source-navigation) | [Compare consecutive plan diagnostics](#build.diagnostic_changes) → [当前构建任务的问题筛选与来源导航](#build.task-problems) → [Filter problems and navigate saved sources](#build.diagnostic_navigation) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) | 本次未登记额外缺口（不表示完成） | The source editor skips locations without a revision\. File steps keep search, severity and change\. A single-file filter follows the destination\. F8 can still walk the entire filtered order under All files\. A save or changed destination retires the old walk\. A fresh comparable plan can recommend a new location\. Opening it still requires an explicit action\. Four scenes with duplicate diagnostics were repaired over seven plans\. A clean result retired the last recommendation\. |
| [Current task → eligible indices → individual diagnostics](function-atlas.html#workflow=lese-diagnostic-indices) | [Independent read-only Lese host-task scope](#studio.leselang_task_reads) → [Compare consecutive plan diagnostics](#build.diagnostic_changes) → [Filter problems and navigate saved sources](#build.diagnostic_navigation) | 本次未登记额外缺口（不表示完成） | Change groups require the preceding plan ID\. A source filter looks up an exact relative path in the current rows\. It never opens a file or moves the cursor\. |
| [Blank → shared platform instances → reviewed physics → assembly → jump and ride](function-atlas.html#workflow=from-blank-platformer-motion) | [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [保存场景首次创建二维物理与双向登记](#authoring.physics2d_creation) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [静态单向平台创作、运行与交付](#scene.physics2d_one_way) → [轴向往返平台与重力角色承载](#runtime.physics2d_platform_motion) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [二维角色物理步与移动碰撞的有界只读观察](#runtime.physics2d_observation) | 本次未登记额外缺口（不表示完成） | The editor authored two definitions and four instances in one scene\. Lese checked saved identities and motion counts\. Two Godot replays matched and the moving platform carried the character in a window\. The editable archive retained all 12 files through two restores\. The separate platformer-course workflow continues this same workspace\. |
| [Course binding → checkpoint → fall → restart at spawn → finish or next member](function-atlas.html#workflow=platformer-course) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [保存态脚本参数接口与当前绑定显式修复](#authoring.script_parameter_interface) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [项目暂停与按键释放后恢复](#authoring.project_pause) → [按动作／事件导航场景的内置作者链](#authoring.scene_navigation) | 本次未登记额外缺口（不表示完成） | One checkpoint per gravity character\. Bindings own separate session state\. Death restarts the scene\. A blank target pauses on the result\. The separate two-member fixture switches on one completion event\. No persistent checkpoint, full loss screen or installed acceptance\. |
| [Character health → sensor entry → feedback → loss → retry at start or checkpoint → finish](function-atlas.html#workflow=character-health-retry) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [保存态脚本参数接口与当前绑定显式修复](#authoring.script_parameter_interface) → [首次行为创建的逐绑定参数草稿与显式接口补齐](#behavior.creation_parameters) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [行为驱动项目音轨播放停止与实际命令观察](#runtime.project_audio_controls) → [行为驱动项目动画播放、暂停、停止与跳转](#runtime.project_animation_controls) → [动画自然完成订阅、片段衔接与独立观察](#runtime.project_animation_completion) → [按动作／事件导航场景的内置作者链](#authoring.scene_navigation) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [失败页重试关卡与显式状态初始化](#authoring.scene_retry) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) → [项目暂停与按键释放后恢复](#authoring.project_pause) | 本次未登记额外缺口（不表示完成） | The browser and independent Lese proposal create the health binding\. An integration helper composes saved sources with feedback and navigation\. Two window sessions exercise the restored Godot project\. Health lasts for one session\. |
| [Blank → complete platformer in Studio → editable ZIP → restore → build → two window routes](function-atlas.html#workflow=full-blank-platformer) | [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) → [独立场景创作流程、候选验收与宿主接口](#scene.authoring_workflow) → [保存场景首次创建二维物理与双向登记](#authoring.physics2d_creation) → [二维角色重力与着地跳跃](#scene.physics2d_character_motion) → [二维屏幕 HUD 文本与状态条](#scene.hud2d) → [保存场景首次创建声音与完整登记](#scene.audio_creation) → [保存场景首次创建动画与双向登记](#scene.animation_creation) → [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [从已保存场景首次创建行为声明与关联](#behavior.creation) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [完整工程归档和恢复](#storage.full-archive) → [Review a selected scene or assembly from World](#build.selected_review) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) → [轴向往返平台与重力角色承载](#runtime.physics2d_platform_motion) → [项目会话事件发布订阅与有界投递观察](#runtime.project_events) → [失败页重试关卡与显式状态初始化](#authoring.scene_retry) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) → [项目暂停与按键释放后恢复](#authoring.project_pause) | 本次未登记额外缺口（不表示完成） | GUI authoring and export from an initialized empty template\. Desktop archive library restore at a fresh root, then two editor launches with X11 input\. The desktop library picker, sustained play and standalone export have separate scopes\. |
| [Saved character → explicit retry settings → order buttons → review and save → restored keyboard preview](function-atlas.html#workflow=menu-recovery-order) | [按名称连接成员、实例与输入动作参数](#behavior.parameter_references) → [First behavior menu targets by saved scene name](#behavior.creation_menu_targets) → [菜单按钮的成员名称接线与原文保真编辑](#behavior.menu_target_authoring) → [Lese动画与首次行为目录、纯参数填入和完整创建提案](#studio.leselang_behavior_creation) → [独立运行菜单与键鼠释放后执行](#authoring.project_menu) → [完整工程归档和恢复](#storage.full-archive) → [Review a selected scene or assembly from World](#build.selected_review) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) | 本次未登记额外缺口（不表示完成） | New and existing menu helpers retain local drafts and ordinary review\. The menu-edit scope returns parameters only\. Runtime checks use the generated Godot project and two short X11 sessions\. |
| [Film → episode → ordered shots and cues → edit handoff → review → restore](function-atlas.html#workflow=film-shorts) | [五类独立工程起始模板包](#project.starter-packs) → [影视创作模板、剧本与分镜素材迁移](#project.film_template) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) → [Shorts planning, edit handoff and review](#film.episode_authoring) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [文档阅读分享包与受控下载生命周期](#export.document-share) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | The browser verified the episode downloads and an external candidate\. Ordinary document sharing is covered separately\. No timeline render or publication\. |
| [Saved storyboard → frame edits → compare cuts → export timeline → archive restore](function-atlas.html#workflow=film-timeline) | [Shorts planning, edit handoff and review](#film.episode_authoring) → [Non-destructive picture timeline](#film.picture_timeline) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | Two versions on one picture track\. This edit and restore check covers individual source seeking\. See the separate playback workflow for continuous preview\. |
| [Timeline → play across clips → cue offsets → seek and mute → compare and reopen](function-atlas.html#workflow=film-playback) | [Shorts planning, edit handoff and review](#film.episode_authoring) → [Non-destructive picture timeline](#film.picture_timeline) → [Film playhead, cross-clip preview and synchronized cue audio](#film.timeline_playback) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | Imported C001 and C002 on the existing fixture\. Playback remained read-only\. Browser signal sampling excludes physical speaker latency\. |
| [Timeline → mix a cue → locate → audition → version → export and restore](function-atlas.html#workflow=film-mix) | [Non-destructive picture timeline](#film.picture_timeline) → [Per-cut volume, mute, fades and cue location](#film.cue_mix) → [Film playhead, cross-clip preview and synchronized cue audio](#film.timeline_playback) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | One registered cue in the three-cut example\. The export describes the edit\. The audio measurement covers browser preview\. |
| [Audio tracks → drag → overlap → track mute → inspect a frame → save and restore](function-atlas.html#workflow=film-audio-tracks) | [Non-destructive picture timeline](#film.picture_timeline) → [Independent audio clips across picture cuts](#film.audio_tracks) → [Film playhead, cross-clip preview and synchronized cue audio](#film.timeline_playback) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | One three-way overlap using repeated synthetic audio\. No final movie or physical device timing\. |
| [Subtitle track → text and pictures → inspect bounds → seek → save and restore](function-atlas.html#workflow=film-layers) | [Non-destructive picture timeline](#film.picture_timeline) → [Timed captions and multi-picture compositing](#film.visual_layers) → [Film playhead, cross-clip preview and synchronized cue audio](#film.timeline_playback) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | Synthetic pictures in Chrome\. No final render or installed device test\. |
| [Sample a pose → set keyframes → blend shots → verify a frame → save and restore](function-atlas.html#workflow=film-motion) | [Non-destructive picture timeline](#film.picture_timeline) → [Timed captions and multi-picture compositing](#film.visual_layers) → [Layer keyframes and picture transitions](#film.motion) → [Film playhead, cross-clip preview and synchronized cue audio](#film.timeline_playback) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | Synthetic inputs on the local editor in Chrome\. No movie export or physical display measurements\. |
| [Check the saved cut → render → inspect progress → download → verify → release](function-atlas.html#workflow=film-render) | [Non-destructive picture timeline](#film.picture_timeline) → [Layer keyframes and picture transitions](#film.motion) → [Film playhead, cross-clip preview and synchronized cue audio](#film.timeline_playback) → [Export the saved timeline as MP4](#film.movie_render) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) | 本次未登记额外缺口（不表示完成） | Synthetic C006 and a local Linux editor\. No automated review, registration or publication\. |
| [Return the movie → compare two versions → designate a master → deliver and restore](function-atlas.html#workflow=film-delivery) | [Export the saved timeline as MP4](#film.movie_render) → [Shorts planning, edit handoff and review](#film.episode_authoring) → [Compare review movies and deliver a master](#film.master_delivery) → [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [完整工程归档和恢复](#storage.full-archive) | 本次未登记额外缺口（不表示完成） | One synthetic production on a local Linux editor\. A recipient ZIP and an editable author archive serve separate purposes\. |
| [Open an existing project → follow problems across tabs → search and select changes → review a batch → save and rerun](function-atlas.html#workflow=existing-godot-preview) | [桌面会话、服务进程与关闭保护](#host.desktop-session) → [Edit existing sources across a directory](#studio.source_workspace) → [Repair sources across an existing Godot project and rerun](#runtime.godot_project_preview) → [Bounded current-job raw output independent of status polling](#studio.project_job_output) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) | 本次未登记额外缺口（不表示完成） | Linux source build\. Manual edits and selection work without Lese\. The optional VM sees saved matches only\. Publication is recoverable\. Runs use trusted temporary copies\. |
| [Open an existing folder → check saved matches → edit selected drafts → review → confirm → undo](function-atlas.html#workflow=plain-source-folder) | [桌面会话、服务进程与关闭保护](#host.desktop-session) → [Edit existing sources across a directory](#studio.source_workspace) | 本次未登记额外缺口（不表示完成） | Linux development host\. Manual drafts work independently of the optional VM\. Source editing covers existing files only\. No job or project registration\. |
| [Open sources → analyze a file and related drafts → follow the result → preview formatting → review](function-atlas.html#workflow=source-language-review) | [桌面会话、服务进程与关闭保护](#host.desktop-session) → [Edit existing sources across a directory](#studio.source_workspace) → [Analyze an indexed source and review formatting in drafts](#studio.source_language) | 本次未登记额外缺口（不表示完成） | On-demand Linux source tools only\. The provider decides supported actions\. VM requests are saved-only\. Draft review stays explicit\. |
| [Build an assembly → play through repeated visits → inspect the same run → finish or cancel](function-atlas.html#workflow=extended-playtest) | [Review a selected scene or assembly from World](#build.selected_review) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [Run an extended 2D assembly playtest](#runtime.extended_playtest) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) | 本次未登记额外缺口（不表示完成） | One frozen assembly on the Linux source host\. Only the read step needs Lese\. Finite verification, player storage and standalone delivery retain separate paths\. |
| [Run a Lese draft → locate a compiler diagnostic → correct the draft and verify the run](function-atlas.html#workflow=lese-compiler-feedback) | [Inspect the saved World and review explicit Lese proposals](#studio.leselang_control) → [Locate a compiler error in the Lese control draft](#studio.leselang_compiler_diagnostics) | 本次未登记额外缺口（不表示完成） | A compiler failure has no author side effect\. Proposal review and explicit application remain independent\. |
| [Select assembly → build → inspect → deliver Linux game → check the task and launch the ZIP](function-atlas.html#workflow=linux-standalone) | [Review a selected scene or assembly from World](#build.selected_review) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [构建工作台、诊断、取消与进程回收](#build.workbench_lifecycle) → [后端派生工程清单、只读核对与服务回收](#backend.project_management) → [已核对生成工程的可移植交付包](#backend.project_delivery) → [Deliver a standalone Linux game](#build.standalone_distribution) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) | 本次未登记额外缺口（不表示完成） | The source inventory is shared\. No intermediate source ZIP is required\. Only the task read needs Lese\. Other workflow gaps retain their own scope\. |
| [Choose a saved course → bind the save companion → export → rebuild → Continue → recover on another launch](function-atlas.html#workflow=platformer-checkpoint-relaunch) | [内置脚本起始内容与普通TXT草稿保存](#script.authoring) → [已有行为的脚本引用与独立编辑交接](#behavior.script_links) → [按名称连接成员、实例与输入动作参数](#behavior.parameter_references) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [Selected game progress across hosted Godot launches](#runtime.game_progress) → [Save and resume a platformer checkpoint](#runtime.checkpoint_progress) → [Independent durable game-progress storage foundation](#storage.game_progress) → [Independent read-only Lese game-progress scope](#studio.leselang_progress_reads) | 本次未登记额外缺口（不表示完成） | Hosted Linux only\. The profile is separate from the author archive\. Lese reads are optional\. No persistent standalone or installed scope\. |
| [Earn progress → export → review against another root → continue → return a changed save → recover](function-atlas.html#workflow=player-slot-transfer) | [Selected game progress across hosted Godot launches](#runtime.game_progress) → [Independent durable game-progress storage foundation](#storage.game_progress) → [Transfer one player slot between local installations](#storage.progress_transfer) → [Independent read-only Lese game-progress scope](#studio.leselang_progress_reads) | 本次未登记额外缺口（不表示完成） | Two Linux hosted games and two separate roots per game with an additional isolated recovery root\. The workspaces, runtime tools and distribution packages are independent of player files\. |
| [Review Studio slot → save in game → cancel → re-open → continue → reject stale launch](function-atlas.html#workflow=editor-playtest-slot) | [Selected game progress across hosted Godot launches](#runtime.game_progress) → [Independent durable game-progress storage foundation](#storage.game_progress) → [Review an isolated playtest slot and resume a saved game in the editor](#runtime.editor_progress) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) | 本次未登记额外缺口（不表示完成） | Two reviewed Linux Godot assemblies in the source editor with their own Studio slots\. The default player root stays empty\. No installed or standalone save claim\. |
| [Export playtest save → compare → import → play → return → reject stale overwrite → replace → continue](function-atlas.html#workflow=editor-transfer-return) | [Review an isolated playtest slot and resume a saved game in the editor](#runtime.editor_progress) → [Transfer one player slot between local installations](#storage.progress_transfer) → [Send and return a reviewed playtest save across Studio installations](#storage.editor_transfer) → [Independent durable game-progress storage foundation](#storage.game_progress) → [Selected game progress across hosted Godot launches](#runtime.game_progress) | 本次未登记额外缺口（不表示完成） | Two local app data roots for each game and a new frozen assembly per editor opening\. Human confirmation remains mandatory\. No regular player or installed build claim\. |
| [Blocked slot → verify transaction → defer → restore or acknowledge → inspect → export → continue](function-atlas.html#workflow=editor-recovery-resume) | [Review an isolated playtest slot and resume a saved game in the editor](#runtime.editor_progress) → [Independent durable game-progress storage foundation](#storage.game_progress) → [Resume or acknowledge an interrupted Studio playtest save](#storage.editor_recovery) → [Send and return a reviewed playtest save across Studio installations](#storage.editor_transfer) → [Selected game progress across hosted Godot launches](#runtime.game_progress) | 本次未登记额外缺口（不表示完成） | Explicit review of the Studio save transaction in two local projects\. A separate test writer stopped after sync or publication\. No user installation was changed\. |
| [Select an action starter → set and verify values → save → reopen → play](function-atlas.html#workflow=action-reset-values) | [保存态脚本参数接口与当前绑定显式修复](#authoring.script_parameter_interface) → [Set individual shared values for retry or restart actions](#behavior.action_state_values) → [内置行为绑定、参数与信号原文编辑](#behavior.authoring) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) → [失败页重试关卡与显式状态初始化](#authoring.scene_retry) | 本次未登记额外缺口（不表示完成） | Both saved scripts exercised in the editor and real VM\. From-blank game checks action restart and menu retry\. The independent action retry port has separate native checks\. |
| [Inspect the restart action → review and save one replacement → rebuild → play both keys](function-atlas.html#workflow=input-map-restart-key) | [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [Replace one key in a registered input map](#authoring.input_map_rebind) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) | 本次未登记额外缺口（不表示完成） | A form save and a separate Lese approval produced identical files\. Rebuild and play are independent author actions\. |
| [Create a second map → review the assembly → build → play in both locations](function-atlas.html#workflow=alternate-game-layout) | [Create a separate project keyboard input map](#authoring.input_map_create) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [原地重启当前场景与指定共享值复位](#authoring.scene_restart) | 本次未登记额外缺口（不表示完成） | Creation produced one map and its own registration\. Assembly selection and play each required a separate action\. |
| [Switch to the original map → unlink → restore alternate map → verify later conflict](function-atlas.html#workflow=review-assembly-layout) | [Create a separate project keyboard input map](#authoring.input_map_create) → [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [Select or unlink a saved assembly input map](#authoring.assembly_input) | 本次未登记额外缺口（不表示完成） | Two valid maps and a registered assembly\. No build required for selection\. Changes take effect after rebuilding\. |
| [Review a shared key → locate the secondary assignment → repair once → confirm the resolved warning](function-atlas.html#workflow=inspect-layout-and-repair) | [Select or unlink a saved assembly input map](#authoring.assembly_input) → [Compare shortcut changes and repair blocked checkpoint controls](#authoring.input_impact) → [Replace one key in a registered input map](#authoring.input_map_rebind) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) → [Compare consecutive plan diagnostics](#build.diagnostic_changes) | 本次未登记额外缺口（不表示完成） | Two source-editor copies and a third concurrent writer\. No installed candidate or engine execution claim\. |
| [Find a missing shortcut → add the action → verify the original plan → save and continue from a new process](function-atlas.html#workflow=repair-missing-checkpoint-action) | [Compare shortcut changes and repair blocked checkpoint controls](#authoring.input_impact) → [Append an action to a saved keyboard layout](#authoring.input_map_action) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) → [Compare consecutive plan diagnostics](#build.diagnostic_changes) → [Save and resume a platformer checkpoint](#runtime.checkpoint_progress) | 本次未登记额外缺口（不表示完成） | A missing action in a saved map\. Separate game processes on Linux\. Hardware and installation checks remain open\. |
| [Locate an occupied secondary key → release it → add an alternative → verify both keys in fresh sessions](function-atlas.html#workflow=repair-and-extend-checkpoint-keys) | [Compare shortcut changes and repair blocked checkpoint controls](#authoring.input_impact) → [Edit the keys of an existing action](#authoring.input_map_bindings) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) → [Compare consecutive plan diagnostics](#build.diagnostic_changes) → [Save and resume a platformer checkpoint](#runtime.checkpoint_progress) | 本次未登记额外缺口（不表示完成） | A saved input map and reviewed assembly in a Linux checkout\. Hardware and installation checks remain open\. |
| [Prepare allowed save fields → review a slot → continue a game](function-atlas.html#workflow=draft-and-review-profile) | [Draft a game save profile](#runtime.progress_profile) → [Review an isolated playtest slot and resume a saved game in the editor](#runtime.editor_progress) → [Save and resume a platformer checkpoint](#runtime.checkpoint_progress) | 本次未登记额外缺口（不表示完成） | An optional profile route on a saved assembly\. Game behavior owns each actual save\. |
| [Select a saved field → check a short Lese program → review in the draft → confirm the saved source](function-atlas.html#workflow=lese-field-handoff) | [World／Object／Resource 观察投影与查询](#world.query) → [Review a provider-independent suggestion for one saved property](#studio.leselang_field_draft) → [单对象单属性语义修改](#world.property-set) | 本次未登记额外缺口（不表示完成） | The driver ends at a suggestion\. The author owns adoption, ordinary preview and publication\. Rechecking a missing receipt performs no write\. The author can review and confirm one inverse while its exact source and session still match\. |
| [Discuss an idea → select a saved field → inspect a suggestion → review and apply in World](function-atlas.html#workflow=lese-assistant-dialog) | [Discuss a creative goal and review one selected field in the assistant](#studio.leselang_assistant) → [Review a provider-independent suggestion for one saved property](#studio.leselang_field_draft) → [单对象单属性语义修改](#world.property-set) | 本次未登记额外缺口（不表示完成） | Discussion ends with plain text\. Selecting a field starts a new thread\. A suggestion fills the existing draft only after a fresh check and explicit adoption\. Publication remains a separate ordinary editor action\. |
| [Choose a template → run a Lese program on selected slots → review → edit or undo → save and reopen](function-atlas.html#workflow=lese-template-draft) | [Discuss a creative goal and review one selected field in the assistant](#studio.leselang_assistant) → [Fill selected template fields with a reusable Lese program](#studio.leselang_workload) → [字段表原位保真编辑](#authoring.field-edit) | 本次未登记额外缺口（不表示完成） | One ordinary document\. A model choice can be replaced with local replay\. The worker checks the program\. Only the field editor can take the batch and the author controls saving\. |
| [Verify a local rule → follow draft edits → keep or suggest → author takeover → save and reopen](function-atlas.html#workflow=lese-live-field-rule) | [Discuss a creative goal and review one selected field in the assistant](#studio.leselang_assistant) → [Fill selected template fields with a reusable Lese program](#studio.leselang_workload) → [Preview a local Lese rule as the author edits](#studio.leselang_field_rule) → [字段表原位保真编辑](#authoring.field-edit) | 本次未登记额外缺口（不表示完成） | One open document and one in-memory rule\. Only a fresh accepted batch can reach the ordinary field editor\. The CLI stops at a verified result\. |
| [Save a rule on a type → map another layout → rehearse locally → review in Fields → save and reopen](function-atlas.html#workflow=lese-template-rules) | [工程自定义类型、解析规则与文档模板](#project.type-templates) → [Keep a Lese rule on a document type and reuse it across drafts](#studio.leselang_template_rules) → [字段表原位保真编辑](#authoring.field-edit) | 本次未登记额外缺口（不表示完成） | One opt-in rule on a current draft\. A reusable definition carries source and typed selectors\. Each activation needs fresh permission\. CLI and sample previews stop at a checked result\. |
| [Change interface language → retain the active field draft → read translated feedback](function-atlas.html#workflow=language-draft-continuity) | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [中英日界面切换及草稿保留](#authoring.languages) → [字段表原位保真编辑](#authoring.field-edit) | 本次未登记额外缺口（不表示完成） | English, Japanese and Simplified Chinese in the local editor\. Authored labels and values keep their spelling\. Native IME behavior and device fonts require platform checks\. |
| [Identify the workspace → check its registry → rebind the external asset store → verify identities](function-atlas.html#workflow=workspace-asset-rebinding) | [程序/工程/本机数据隔离](#storage.application-isolation) → [工程核验、外置素材绑定和旧登记迁移](#storage.workspace-maintenance) → [通用解析、静态索引与阅读](#authoring.parse-index) | 本次未登记额外缺口（不表示完成） | Explicitly selected local workspace, external media and registry checks\. Rebinding leaves originals in place\. Full archive transfer and Android storage have separate contracts\. |
| [Open a local workspace → inspect saved content → check edit and read-only behavior](function-atlas.html#workflow=editor-read-only-service) | [程序/工程/本机数据隔离](#storage.application-isolation) → [本机编辑/只读服务与能力边界](#host.local-service) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 本次未登记额外缺口（不表示完成） | Local document service and read-only preview on Linux\. The service tests use disposable fixtures\. Installed desktop startup, external tools and device sessions have their own checks\. |
| [Create a flat Scene2D → edit inherited values → reopen, build and check the result](function-atlas.html#workflow=scene-v1-preservation) | [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v1 创建与来源保真的编辑](#scene.authoring_v1) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) | 本次未登记额外缺口（不表示完成） | Explicit v1 actor declarations, layout, media references and overrides in the source workflow\. The case preserves absent fields and does not require conversion to the newer instance or group formats\. |
| [Pause a field preview → keep handwritten fields → return the rest → adopt, undo and reopen](function-atlas.html#workflow=lese-field-handback) | [Keep a Lese rule on a document type and reuse it across drafts](#studio.leselang_template_rules) → [Fill selected template fields with a reusable Lese program](#studio.leselang_workload) → [Preview a local Lese rule as the author edits](#studio.leselang_field_rule) → [字段表原位保真编辑](#authoring.field-edit) | 本次未登记额外缺口（不表示完成） | Source 0\.4\.6\. A named template or a manually verified rule follows one open draft\. Resume checks current local inputs, preserving chosen values\. Adoption and saving remain separate author decisions\. CLI replay stops at review\. No cross-document delegation\. |
| [Compare saved scenes → edit one member → recheck the assembly → play the saved result](function-atlas.html#workflow=assembly-scene-review) | [项目级多场景组装、启动入口与统一工程交付](#build.project_assembly) → [Review a selected scene or assembly from World](#build.selected_review) → [Independent read-only Lese host-task scope](#studio.leselang_task_reads) → [Repair a diagnostic and review the original build target](#build.diagnostic_repair) → [执行后端能力、可信注册与通用编排](#execution.backend_middleware) | 本次未登记额外缺口（不表示完成） | After 0\.4\.6\. GUI and Lese can inspect the same consecutive pair independently\. Opening a current member uses the source-return path even when no diagnostic exists\. The author saves, rechecks, builds and plays explicitly\. No persistent history, automatic approval or installed-host claim\. In 0\.4\.8, scenePath isolates member moves\. Reopening the moved member checks registration and source again\. A delayed read cannot replace an active draft\. |
| [Choose an instance → trace a field to the projection or local override → inspect the original text](function-atlas.html#workflow=scene-field-origin) | [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [无需引擎的已保存场景预览](#scene.saved_preview) → [Actions and outputs for a saved object](#world.object_actions) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 本次未登记额外缺口（不表示完成） | The editor and the read-only World, CLI and Lese interfaces share the scene field model\. A saved read uses the saved revision\. Width and height have separate locations\. An approximate parent opens without selecting a value\. Opening a source grants no automatic update or save\. |
| [Review one instance → edit the source draft → save → check the assembly](function-atlas.html#workflow=scene-instance-edit) | [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [Scene2D v2 独立实例与定义复用](#scene.instances_v2) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [无需引擎的已保存场景预览](#scene.saved_preview) → [Actions and outputs for a saved object](#world.object_actions) → [Edit one Scene2D instance field](#scene.instance_field_edit) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [Review a selected scene or assembly from World](#build.selected_review) | 本次未登记额外缺口（不表示完成） | World and Lese field previews read saved values\. The author can apply a fresh review to one draft, undo, save and build\. Separate CLI builds of one reference game demonstrated the speed change in Godot\. Color and controls were verified through save and reopen\. |
| [Review shared defaults → give one instance an exception → return to review → save and recheck](function-atlas.html#workflow=scene-projection-uses) | [同一 OC 的子模板及多份用途投影创建／编辑](#projection.authoring) → [场景来源模型与修订守护的原文定位](#scene.source_model) → [Review shared Scene2D defaults](#scene.projection_uses) → [Actions and outputs for a saved object](#world.object_actions) → [Edit one Scene2D instance field](#scene.instance_field_edit) → [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) → [单对象单属性语义修改](#world.property-set) → [冻结输入、可移植计划与能力检查](#build.snapshot_plan) → [Godot 4 工程生成与运行协议](#runtime.godot_generated_project) | 本次未登记额外缺口（不表示完成） | The full form retains a single shared draft while the source editor owns an optional scene exception\. Each author save is independent\. The property editor can review one scalar\. Lese and World read saved data\. Chrome and staged Linux desktop checks cover the author path, and one separate three-build example checks movement in Godot\. |

## 功能与实现切片

四项分数按「实现／验证／解耦／交付」排列。详细逐项理由和证据类型可在交互图或 JSON 查询。现有与计划实现并列时，不互相继承成熟度。

<a id="authoring.parse-index"></a>
### 通用解析、静态索引与阅读

`authoring.parse-index` · 创作与工程 · 源码交付

入口：文档列表／筛选／详情；GET /api/index（轻量目录）；GET data/index.json（解析展示索引）；POST /api/rebuild

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **parse\.mjs / parser\.mjs 等**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/editor-index-refresh-2026-09-23/results\.json](../docs/test-results/editor-index-refresh-2026-09-23/results.json)、[docs/test-results/editor-filtering-2026-09-23/results\.json](../docs/test-results/editor-filtering-2026-09-23/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 本机服务与适配 | **core\.mjs / static-index\.mjs 等**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/editor-index-refresh-2026-09-23/results\.json](../docs/test-results/editor-index-refresh-2026-09-23/results.json)、[docs/test-results/editor-filtering-2026-09-23/results\.json](../docs/test-results/editor-filtering-2026-09-23/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 交互与渲染 | **app-render\.js / app-runtime\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/editor-index-refresh-2026-09-23/results\.json](../docs/test-results/editor-index-refresh-2026-09-23/results.json)、[docs/test-results/editor-filtering-2026-09-23/results\.json](../docs/test-results/editor-filtering-2026-09-23/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开、Android编辑子集；媒体/World另列。边界：原文权威；Markdown/TXT/JSON/YAML；展示索引与轻量目录是独立路径。

下一步：解析、布局与索引规则仍在 JS；Rust 下沉需保持原文范围与数值精度。

<a id="authoring.document-edit"></a>
### 源码／分段草稿、创建、保存与冲突

`authoring.document-edit` · 创作与工程 · 源码交付

入口：开始编辑／新建文档／保存；GET /api/doc；POST /api/doc

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-runtime\.js / app-editor-draft\.js / app-source-history\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/save-conflicts-2026-09-23/results\.json](../docs/test-results/save-conflicts-2026-09-23/results.json)、[docs/test-results/save-recovery-2026-09-23/results\.json](../docs/test-results/save-recovery-2026-09-23/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| 可移植 JS 语义 | **source-draft\.mjs / document-store\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/save-conflicts-2026-09-23/results\.json](../docs/test-results/save-conflicts-2026-09-23/results.json)、[docs/test-results/save-recovery-2026-09-23/results\.json](../docs/test-results/save-recovery-2026-09-23/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| 存储与事务 | **node-document-storage\.mjs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/save-conflicts-2026-09-23/results\.json](../docs/test-results/save-conflicts-2026-09-23/results.json)、[docs/test-results/save-recovery-2026-09-23/results\.json](../docs/test-results/save-recovery-2026-09-23/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| Android 宿主 | **platform\.mjs / mobile\_storage\.rs**；Android请求/存储/迁移适配；只覆盖已声明移动子集。 | 4 / 4 / 3 / 3 | [docs/test-results/save-conflicts-2026-09-23/results\.json](../docs/test-results/save-conflicts-2026-09-23/results.json)、[docs/test-results/save-recovery-2026-09-23/results\.json](../docs/test-results/save-recovery-2026-09-23/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| 可移植 JS 语义 | **Editor mode selection**；Order manual choices and startup discovery\. A late grant can update capabilities without changing the latest mode\. | 4 / 4 / 4 / 3 | [docs/test-results/editor-host-boundaries/README\.md](../docs/test-results/editor-host-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Editor preferences and shortcuts**；Read a mode, apply optional preference effects and dispatch existing keyboard actions\. | 4 / 4 / 4 / 3 | [docs/test-results/editor-host-boundaries/README\.md](../docs/test-results/editor-host-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Save feedback**；Translate save outcomes and report refresh failures without owning a write\. | 4 / 4 / 4 / 3 | [docs/test-results/editor-host-boundaries/README\.md](../docs/test-results/editor-host-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Mounted source tools**；Bind the five text tools to one live textarea and expose refresh, diagnostic and location actions\. | 4 / 4 / 4 / 3 | [docs/test-results/editor-host-boundaries/README\.md](../docs/test-results/editor-host-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Scene source tool assembly**；Bind each source host to its tool-specific capabilities, directory queries and the editor draft ports\. | 4 / 4 / 4 / 3 | [docs/test-results/scene-service-boundaries/README\.md](../docs/test-results/scene-service-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开、Android编辑子集；媒体/World另列。边界：保存与重建分离；冲突及失败保留草稿；Android 私有存储与恢复草稿已接入，桌面草稿不跨重启持久；当前已登记场景的原文草稿可只读预览并按hash定位，具体范围见scene.text_draft_preview；不扩展普通文档保存或多文件草稿事务。；Source 0.4.6. Overwrite requires a second confirmation for the displayed revision. A second conflict leaves the draft and its original lock intact.。

下一步：桌面持久草稿／永久撤销历史；从界面抽离统一草稿状态机。

<a id="authoring.field-edit"></a>
### 字段表原位保真编辑

`authoring.field-edit` · 创作与工程 · 源码交付

入口：开始编辑 → 字段编辑；POST /api/doc/fields

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-field-editor\.js / app-field-draft\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/field-editing-2026-09-24/results\.json](../docs/test-results/field-editing-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **fields\.mjs / field-changes\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/field-editing-2026-09-24/results\.json](../docs/test-results/field-editing-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **document-field-draft\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/field-editing-2026-09-24/results\.json](../docs/test-results/field-editing-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开、Android编辑子集；媒体/World另列。边界：仅编辑可映射的已有标量；保留 BOM/CRLF/注释/未改字节；JSON/YAML 层级编辑、锚点等回源码模式；Source 0.4.6. Fields preserves escaped CR and CRLF in unchanged JSON and YAML strings through reset and undo.。

下一步：新增／删除字段及结构变更；字段语义下沉 Rust；Android 素材选择未接。

<a id="project.type-templates"></a>
### 工程自定义类型、解析规则与文档模板

`project.type-templates` · 创作与工程 · 源码交付

入口：项目类型与模板；GET/POST /api/project；POST /api/project/preview

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-project-settings\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/project-settings-2026-09-23/results\.json](../docs/test-results/project-settings-2026-09-23/results.json)、[docs/test-results/project-snapshot-2026-09-23/results\.json](../docs/test-results/project-snapshot-2026-09-23/results.json)、[docs/test-results/template-http-2026-09-23/results\.json](../docs/test-results/template-http-2026-09-23/results.json) |
| 可移植 JS 语义 | **project\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/project-settings-2026-09-23/results\.json](../docs/test-results/project-settings-2026-09-23/results.json)、[docs/test-results/project-snapshot-2026-09-23/results\.json](../docs/test-results/project-snapshot-2026-09-23/results.json)、[docs/test-results/template-http-2026-09-23/results\.json](../docs/test-results/template-http-2026-09-23/results.json) |
| 本机服务与适配 | **project-definition\.mjs / project-service\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/project-settings-2026-09-23/results\.json](../docs/test-results/project-settings-2026-09-23/results.json)、[docs/test-results/project-snapshot-2026-09-23/results\.json](../docs/test-results/project-snapshot-2026-09-23/results.json)、[docs/test-results/template-http-2026-09-23/results\.json](../docs/test-results/template-http-2026-09-23/results.json) |

平台：桌面／本机编辑服务配置界面、Android可读取导入定义，配置界面未接入。边界：类型与模板属于工程；模板预览复用解析器；新增取消／放弃／返回已实现；Android 只读导入定义。

下一步：Android 配置界面；通用类型插件及模板包升级不是当前能力。

<a id="project.starter-packs"></a>
### 五类独立工程起始模板包

`project.starter-packs` · 创作与工程 · 源码交付

入口：桌面／Android 新建项目模板选择器

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **project-templates\.json / workspace-layout\.json**；声明式工程类型/模板或格式；不等于可执行脚本插件。 | 4 / 4 / 3 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/oc-templates/results\.json](../docs/test-results/oc-templates/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 存储与事务 | **workspace\.rs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/oc-templates/results\.json](../docs/test-results/oc-templates/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 交互与渲染 | **app\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/oc-templates/results\.json](../docs/test-results/oc-templates/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| Android 宿主 | **platform\.mjs**；Android请求/存储/迁移适配；只覆盖已声明移动子集。 | 4 / 4 / 3 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/oc-templates/results\.json](../docs/test-results/oc-templates/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |

平台：桌面／Android源码的新建入口、新选择器有浏览器/原生存储联调，安装窗口/设备待验。边界：空白、游戏、文学、戏剧、软件设计；完整定义副本+来源摘要；旧 OC 默认兼容；新选择器原生存储联调而非新设备验收。

下一步：第三方模板包安装／升级、可执行工程类型插件；Android 新选择器设备实测。

<a id="identity.registration-ownership"></a>
### 稳定身份、登记、归属及历史背景迁移

`identity.registration-ownership` · 创作与工程 · 源码交付

入口：workspace CLI register / verify / migration；文档和资源登记；角色背景附属树

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **document-model\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/document-migration-2026-09-23/results\.json](../docs/test-results/document-migration-2026-09-23/results.json)、[docs/test-results/archive-registry-2026-09-23/results\.json](../docs/test-results/archive-registry-2026-09-23/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **workspace\.mjs / workspace\.mjs 等**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/document-migration-2026-09-23/results\.json](../docs/test-results/document-migration-2026-09-23/results.json)、[docs/test-results/archive-registry-2026-09-23/results\.json](../docs/test-results/archive-registry-2026-09-23/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面/本机服务及Node维护CLI、Android保留身份和归属数据，语义管理入口未全部接入。边界：UUID 作为身份；背景保留角色原文或明确 part-of；共享归属允许多主人，循环拒绝；旧数据显式迁移。

下一步：当前登记与原文同步通过多条适配路径；后续统一可恢复语义命令覆盖剩余旧路径。

<a id="world.query"></a>
### World／Object／Resource 观察投影与查询

`world.query` · 语义与投影 · 源码交付

入口：世界与对象；GET /api/world；scripts/world.mjs

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-world-browser\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 Keep a hidden selection intact until an explicit click or Enter outside IME composition selects a single match\. Offer a path back without exposing actions on a filtered object\. | 4 / 4 / 2 / 3 | [docs/test-results/world-m1/results\.json](../docs/test-results/world-m1/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **world-projection\.mjs / world-query\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/world-m1/results\.json](../docs/test-results/world-m1/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-world-projection\.mjs / world\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/world-m1/results\.json](../docs/test-results/world-m1/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机编辑服务GUI及Node语义命令、Android未接入。边界：正文+登记派生只读观察快照，保留来源范围与修订；present-unverified 不代表资源字节已核验；Android 未接；World opens once the host advertises projection and the editor accepts its first project index. Workspace changes during a read still invalidate the result.。

下一步：World 核心 Rust 化；持久模型/协作权限/Android 适配未实现。

<a id="world.property-set"></a>
### 单对象单属性语义修改

`world.property-set` · 语义与投影 · 源码交付

入口：世界与对象 → 预览修改／应用；POST /api/world/commands: property.set；scripts/world.mjs

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **world-commands\.mjs / world-command-contract\.mjs 等**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 Share property preview verification and receipt matching between the author workflow and Lese\. Bind the reverse preview to the confirmed source and require the original revisions before dispatch\. | 4 / 4 / 3 / 3 | [docs/test-results/world-m2/results\.json](../docs/test-results/world-m2/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-world-commands\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/world-m2/results\.json](../docs/test-results/world-m2/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-world-browser\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 Reconcile uncertain saves without losing edits typed after the original request\. Keep single-field undo local to the confirmed object and the accepted catalog refresh\. | 4 / 4 / 2 / 3 | [docs/test-results/world-m2/results\.json](../docs/test-results/world-m2/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机编辑服务GUI及Node语义命令、Android未接入。边界：预览无写入、修订核对、保真单字段、受基线约束反向命令；与旧文档编辑共享锁；Local previews and undo for mapped scalars share the saved impact read. The multi-field conflict choices belong to the projection form.。

下一步：任意结构字段变化、通用撤销历史、Android 语义写入未实现。

<a id="world.changeset"></a>
### 批量属性提交、读取屏障与崩溃恢复

`world.changeset` · 语义与投影 · 源码交付

入口：世界与对象 → 待提交修改；POST /api/world/commands: changeset.apply / world.recover；GET /api/world/transaction

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **world-changeset\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/world-m3/results\.json](../docs/test-results/world-m3/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-world-commands\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/world-m3/results\.json](../docs/test-results/world-m3/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **world-transactions\.mjs / world-transaction-state\.mjs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/world-m3/results\.json](../docs/test-results/world-m3/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-world-browser\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/world-m3/results\.json](../docs/test-results/world-m3/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机编辑服务GUI及Node语义命令、Android未接入。边界：最多 32 个现有对象、每对象一个属性；持久意图+镜像+提交标记，全旧／全新恢复；Linux SIGKILL 实测，不等于硬件断电认证。

下一步：混合创建／关系／资源事务、同对象多字段、永久历史、Android 写入适配仍缺。

<a id="world.object-create"></a>
### 新对象正文与登记共同创建

`world.object-create` · 语义与投影 · 源码交付

入口：世界与对象 → 新建对象；POST /api/world/commands: object.create

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **world-object-create\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/world-create/results\.json](../docs/test-results/world-create/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-world-commands\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/world-create/results\.json](../docs/test-results/world-create/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **world-transactions\.mjs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/world-create/results\.json](../docs/test-results/world-create/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-world-browser\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/world-create/results\.json](../docs/test-results/world-create/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机编辑服务GUI及Node语义命令、Android未接入。边界：v2 事务意图共同发布两个新文件；与空正文区分；不允许任意附带关系；原生归档互操作已验。

下一步：更多对象类型的组合语义创建、Android 语义入口。

<a id="world.relation-add"></a>
### 引用／共享归属关系追加

`world.relation-add` · 语义与投影 · 源码交付

入口：世界与对象 → 添加关系；POST /api/world/commands: relation.add

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **world-relations\.mjs / world-record-edit\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/world-relations/results\.json](../docs/test-results/world-relations/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-world-commands\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/world-relations/results\.json](../docs/test-results/world-relations/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **world-transactions\.mjs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/world-relations/results\.json](../docs/test-results/world-relations/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-world-browser\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/world-relations/results\.json](../docs/test-results/world-relations/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机编辑服务GUI及Node语义命令、Android未接入。边界：part-of / references；追加单登记 token、保留未知内容；归属循环拒绝、引用循环允许；v3 日志核对其他登记图。

下一步：关系删除／更换与多关系批次尚无对应命令；Android 未接。

<a id="world.resource-bind"></a>
### 为对象追加已登记素材用途

`world.resource-bind` · 语义与投影 · 源码交付

入口：世界与对象 → 绑定资源；POST /api/world/commands: resource.bind

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **world-resources\.mjs / world-record-edit\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/world-resources/results\.json](../docs/test-results/world-resources/results.json)、[docs/test-results/release-0\.0\.5/results\.json](../docs/test-results/release-0.0.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-world-commands\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/world-resources/results\.json](../docs/test-results/world-resources/results.json)、[docs/test-results/release-0\.0\.5/results\.json](../docs/test-results/release-0.0.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **world-transactions\.mjs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/world-resources/results\.json](../docs/test-results/world-resources/results.json)、[docs/test-results/release-0\.0\.5/results\.json](../docs/test-results/release-0.0.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-world-browser\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/world-resources/results\.json](../docs/test-results/world-resources/results.json)、[docs/test-results/release-0\.0\.5/results\.json](../docs/test-results/release-0.0.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机编辑服务GUI及Node语义命令、Android未接入。边界：v4 日志；图片／音视频／字体／文本／其他及自定义 role；离线身份允许、文件不复制；绑定不等于正文播放器或字节验证。

下一步：解绑／更换及混合事务、Android 语义操作。

<a id="projection.authoring"></a>
### 同一 OC 的子模板及多份用途投影创建／编辑

`projection.authoring` · 语义与投影 · 源码交付

入口：世界与对象 → 创建／编辑投影；POST /api/world/commands: projection.create / projection.update

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-object-projection\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/oc-projections/results\.json](../docs/test-results/oc-projections/results.json)、[docs/test-results/oc-projection-edit/results\.json](../docs/test-results/oc-projection-edit/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 可移植 JS 语义 | **object-projection-template\.mjs / object-projection\.mjs 等**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/oc-projections/results\.json](../docs/test-results/oc-projections/results.json)、[docs/test-results/oc-projection-edit/results\.json](../docs/test-results/oc-projection-edit/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 本机服务与适配 | **node-world-commands\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/oc-projections/results\.json](../docs/test-results/oc-projections/results.json)、[docs/test-results/oc-projection-edit/results\.json](../docs/test-results/oc-projection-edit/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开。边界：投影独立 UUID、完整子模板快照、来源 OC 固定；v6/v7 事务；图像追加绑定；场景继承解析有效值；不改写原 OC 背景身份；模板/来源/保存路径改换以及批量投影编辑不在现有表单范围；历史图片绑定保留，可能扩大导出依赖；Android 无创作入口；新版 Tauri 安装窗口未验收；Local form review keeps independent changes and requests a choice on conflicting values. The saved scene impact list has explicit coverage limits.。

下一步：任意运行语义／行为契约、第三方模板插件、Android 投影界面与新版 Tauri 窗口验收。

<a id="media.embed-play"></a>
### 图片／视频／音频导入、引用、草稿预览与播放

`media.embed-play` · 素材与迁移 · 源码交付

入口：素材选择器／粘贴／拖入；GET/POST /api/assets；POST /api/assets/insert

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-media-editor\.js / app-media-render\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/media-insertion-2026-09-23/results\.json](../docs/test-results/media-insertion-2026-09-23/results.json)、[docs/test-results/native-current-2026-09-24/results\.json](../docs/test-results/native-current-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| 可移植 JS 语义 | **media-insertion\.mjs / media-format\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/media-insertion-2026-09-23/results\.json](../docs/test-results/media-insertion-2026-09-23/results.json)、[docs/test-results/native-current-2026-09-24/results\.json](../docs/test-results/native-current-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| 本机服务与适配 | **media-assets\.mjs / media-insertion\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/media-insertion-2026-09-23/results\.json](../docs/test-results/media-insertion-2026-09-23/results.json)、[docs/test-results/native-current-2026-09-24/results\.json](../docs/test-results/native-current-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开。边界：稳定引用/旧路径兼容；结构化补丁保真；素材导入先落盘、放弃草稿不自动删素材；本地播放受平台解码器能力限制。

下一步：Android 媒体访问／上传／播放器未接；资源垃圾回收不能以未保存草稿简单判断。

<a id="export.document-share"></a>
### 文档阅读分享包与受控下载生命周期

`export.document-share` · 素材与迁移 · 源码交付

入口：导出 → HTML / Markdown 分享；POST/GET /api/export

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-export\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/export-references-2026-09-23/results\.json](../docs/test-results/export-references-2026-09-23/results.json)、[docs/test-results/export-downloads-2026-09-24/results\.json](../docs/test-results/export-downloads-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| 本机服务与适配 | **export-package\.mjs / export-render\.mjs 等**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/export-references-2026-09-23/results\.json](../docs/test-results/export-references-2026-09-23/results.json)、[docs/test-results/export-downloads-2026-09-24/results\.json](../docs/test-results/export-downloads-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开。边界：选中文档+附属内容+所需素材，通用布局导出 ZIP；取消、流中断、名额和过期回收；共享内容与完整工程迁移分开；分享包不能用作完整项目恢复；Android 未接入；播放取决于阅读软件编解码支持。

下一步：Android 分享导出未接；新打包宿主保存窗口仍需当前安装包验收。

<a id="resource.package"></a>
### 选择式资源包依赖闭包、冲突预览与追加导入

`resource.package` · 素材与迁移 · 源码交付

入口：资源包面板；/api/resource-packages

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-resource-packages\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/resource-packages/results\.json](../docs/test-results/resource-packages/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/oc-projections/results\.json](../docs/test-results/oc-projections/results.json) |
| 可移植 JS 语义 | **resource-package\.mjs**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/resource-packages/results\.json](../docs/test-results/resource-packages/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/oc-projections/results\.json](../docs/test-results/oc-projections/results.json) |
| 本机服务与适配 | **resource-package-service\.mjs / resource-package-export\.mjs 等**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/resource-packages/results\.json](../docs/test-results/resource-packages/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/oc-projections/results\.json](../docs/test-results/oc-projections/results.json) |
| 存储与事务 | **resource-package-transaction\.mjs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/resource-packages/results\.json](../docs/test-results/resource-packages/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/oc-projections/results\.json](../docs/test-results/oc-projections/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开。边界：选择对象及依赖闭包；验证、冲突预览、独立持久导入事务；保留 UUID、归属和原字节；只读服务只开放清单／导出；Android 未接入资源包 UI；导入恢复中的 fence 不能按缓存清理；外部改动停止恢复；旧功能图 50 条链未包含此能力；0.0.10配方增量按当前原文派生全部模板/覆盖依赖，读包/导入重验类别与清单完整性；不写作者metadata，失效配方可完整备份但不能选择式迁移。；0.1.3之后项目级多Scene2D组装由build.project_assembly单列：新增项目计划／成员来源／闭包适配不改变本功能既有单场景评分和历史验收。。

下一步：Android 选择式导入导出未接；无升级覆盖或任意合并语义。

<a id="resource.original-export"></a>
### 单个登记素材原始字节再导出

`resource.original-export` · 素材与迁移 · 源码交付

入口：素材卡／资源包列表 → 导出原始文件；/api/export

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-media-editor\.js / app-resource-packages\.js 等**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/asset-export/results\.json](../docs/test-results/asset-export/results.json)、[docs/test-results/release-0\.0\.5/results\.json](../docs/test-results/release-0.0.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **export-package\.mjs / export-service\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/asset-export/results\.json](../docs/test-results/asset-export/results.json)、[docs/test-results/release-0\.0\.5/results\.json](../docs/test-results/release-0.0.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **export\.rs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/asset-export/results\.json](../docs/test-results/asset-export/results.json)、[docs/test-results/release-0\.0\.5/results\.json](../docs/test-results/release-0.0.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开。边界：以登记身份定位图片／视频／音频，保留字节与可携文件名；导出不改草稿和光标；微型视频测试只验证传输不是解码；不带 UUID 或元数据；跨工程保留身份应使用资源包；Android 未接入，新原生选择器窗口待验收；小视频 fixture 仅验证字节传输，不代表解码。

下一步：Android 未接；新版本原生保存对话框实测待补。

<a id="authoring.languages"></a>
### 中英日界面切换及草稿保留

`authoring.languages` · 创作与工程 · 源码交付

入口：设置 → 简体中文 / English / 日本語

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **index\.js / en\.js 等**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/trilingual-2026-09-24/results\.json](../docs/test-results/trilingual-2026-09-24/results.json)、[docs/test-results/translation-refinement-2026-09-24/results\.json](../docs/test-results/translation-refinement-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |
| 桌面宿主 | **preferences\.rs**；桌面系统能力和会话；不能替代Web/Android验收。 | 4 / 4 / 3 / 3 | [docs/test-results/trilingual-2026-09-24/results\.json](../docs/test-results/trilingual-2026-09-24/results.json)、[docs/test-results/translation-refinement-2026-09-24/results\.json](../docs/test-results/translation-refinement-2026-09-24/results.json)、[docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json) |

平台：桌面／本机浏览器／Android各自设置与草稿保留、作品内容维持原文，不作自动翻译。边界：界面与诊断本地化；切换保留草稿／焦点／选择；作者类型名、字段与正文不自动翻译。

下一步：新增功能文案持续覆盖；设备字体/输入法与更多原生平台仍需实测。

<a id="host.library"></a>
### 作品库、起始模板与最近工程

`host.library` · 宿主与存储 · 源码交付

入口：desktop/ui/app.js → library_state / new_workspace / choose_workspace / launch_workspace

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 桌面宿主 | **desktop\_host\.rs**；桌面系统能力和会话；不能替代Web/Android验收。 | 4 / 4 / 3 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 存储与事务 | **workspace\.rs / project\_templates\.rs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 工程定义与格式 | **project-templates\.json**；声明式工程类型/模板或格式；不等于可执行脚本插件。 | 4 / 4 / 3 / 3 | [docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |

平台：Tauri桌面作品库；新选择器尚待实际安装窗口验收、Android作品库入口见移动宿主条目；普通浏览器无原生作品库。边界：新增起始包选择器尚无当前0.0.7 Tauri窗口/安装包验收；打开任意文件夹先验证 v1/v2/v3，旧工程不强制迁移。

下一步：补验新模板选择器在安装包中的创建／重开与最近工程。

<a id="host.desktop-session"></a>
### 桌面会话、服务进程与关闭保护

`host.desktop-session` · 宿主与存储 · 源码交付

入口：launch_workspace → session.lock → Node sidecar ready → token/Cookie → editor；resume_editor / close_editor / __desktop/close-response

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 桌面宿主 | **desktop\_host\.rs / close\_state\.rs**；桌面系统能力和会话；不能替代Web/Android验收。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/scene-layout/results\.json](../docs/test-results/scene-layout/results.json)、[docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json) |
| 本机服务与适配 | **desktop-session\.mjs / doc-server\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/scene-layout/results\.json](../docs/test-results/scene-layout/results.json)、[docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json) |

平台：Tauri桌面会话、窗口及原生桥、当前实测以Linux历史安装为界；新布局关窗链待Tauri验收。边界：场景布局关闭保护有源码回归，新增界面尚未在新安装包上重新验收；跨重启任务身份与宿主崩溃恢复未实现。

下一步：新布局／Rust增量需要在真实Tauri窗口验收关闭保护。

<a id="storage.full-archive"></a>
### 完整工程归档和恢复

`storage.full-archive` · 宿主与存储 · 源码交付

入口：Library backup_workspace / restore_workspace, editor POST /api/export kind=workspace and Android archive transfer

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 存储与事务 | **workspace\.rs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/scene-selection/results\.json](../docs/test-results/scene-selection/results.json) |
| 本机服务与适配 | **export-package\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/scene-selection/results\.json](../docs/test-results/scene-selection/results.json) |
| Android 宿主 | **mobile\_archive\.rs**；Android请求/存储/迁移适配；只覆盖已声明移动子集。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/scene-selection/results\.json](../docs/test-results/scene-selection/results.json) |
| 桌面宿主 | **ZIP严格双头验证与两个原生导入入口**；桌面归档拒绝双头歧义后才解析与恢复，正常作者数据路径和身份规则保持。 | 4 / 4 / 3 / 2 | [docs/test-results/zip-security-2026-11-04/README\.md](../docs/test-results/zip-security-2026-11-04/README.md)、[docs/SECURITY\_ZIP\_2026-11-04\.md](../docs/SECURITY_ZIP_2026-11-04.md) |
| Android 宿主 | **ZIP严格双头验证与两个原生导入入口**；移动预检在暂存目录与项目发布前拒绝同类归档，宿主互通验证不外推设备验收。 | 4 / 4 / 3 / 2 | [docs/test-results/zip-security-2026-11-04/README\.md](../docs/test-results/zip-security-2026-11-04/README.md)、[docs/SECURITY\_ZIP\_2026-11-04\.md](../docs/SECURITY_ZIP_2026-11-04.md) |
| 交互与渲染 | **app-export\.js**；Guide complete archive downloads to the desktop Library and hand interrupted writes to a fresh World review\. Recovery and retry stay explicit\. | 4 / 4 / 3 / 2 | [docs/test-results/portable-author-games/README\.md](../docs/test-results/portable-author-games/README.md)、[docs/test-results/portable-author-games/results\.json](../docs/test-results/portable-author-games/results.json)、[docs/test-results/portable-author-games/verification\.json](../docs/test-results/portable-author-games/verification.json) |

平台：Tauri桌面导入／导出、本机浏览器仅完整包导出，恢复使用桌面宿主、Android私有目录与SAF完整包迁移。边界：最新 Rust 核心轮次未提供归档和移动存储辅助程序，该 19 项跳过不能覆盖旧证据；多 GiB 实作容量、空间耗尽和断电未验收；大作品测试按配置忽略；2026-11-04后续ZIP安全修复以9.0.5显式验证双头一致性，宿主MSRV1.88；新增实现单独记录，旧安装与旧评分不证明该补丁已交付设备。；Both Blank games passed Linux editor migration and reconstruction in the 0.4.1 working tree. The reviewed recovery link is local source work. Installed Studio and standalone game delivery remain separate.。

下一步：每次增加作者数据类型，补齐跨宿主往返与失败恢复。

<a id="export.jobs-delivery"></a>
### 导出准备、下载、原生保存及清理

`export.jobs-delivery` · 素材与迁移 · 源码交付

入口：POST /api/export prepare/release；GET /api/export Range/HEAD；POST /__desktop/export → save_editor_export

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **export-service\.mjs / doc-server-routes\.mjs 等**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **export\.rs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 桌面宿主 | **desktop\_host\.rs**；桌面系统能力和会话；不能替代Web/Android验收。 | 4 / 4 / 3 / 3 | [docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面／本机浏览器；具体界面与安装验收分开。边界：Windows/macOS 原生对话框和不同文件系统待验收；最新单素材任务扩展没有新原生窗口验收。

下一步：继续按取消、断连、未知原生保存结果做端到端检查。

<a id="storage.workspace-maintenance"></a>
### 工程核验、外置素材绑定和旧登记迁移

`storage.workspace-maintenance` · 宿主与存储 · 源码交付

入口：npm run workspace -- paths|register|verify|check-project|bind-assets|migrate-documents|apply-definition

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **workspace\.mjs / workspace\.mjs 等**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/document-migration-2026-09-23/results\.json](../docs/test-results/document-migration-2026-09-23/results.json)、[docs/test-results/asset-binding-2026-09-23/results\.json](../docs/test-results/asset-binding-2026-09-23/results.json)、[docs/test-results/project-definition-2026-09-23/results\.json](../docs/test-results/project-definition-2026-09-23/results.json) |

平台：Node CLI；显式选定工程后运行。边界：本轮只核对源码与旧报告，未对日常作品运行迁移；特定旧作品维护脚本不等同通用工作流。

下一步：维护工具继续限定在显式选择工程，保持旧格式兼容与事务屏障。

<a id="storage.application-isolation"></a>
### 程序/工程/本机数据隔离

`storage.application-isolation` · 宿主与存储 · 源码交付

入口：appStoragePaths、workspace layout、宿主 app_data_dir/app_config_dir

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **app-storage\.mjs / paths\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 工程定义与格式 | **workspace-layout\.json**；声明式工程类型/模板或格式；不等于可执行脚本插件。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **workspace\.rs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| Android 宿主 | **mobile\_storage\.rs**；Android请求/存储/迁移适配；只覆盖已声明移动子集。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：桌面应用目录及Node本机服务、Android应用私有工程／本机设置／恢复草稿。边界：v4 仍未实现，不能把 World 投影当作权威新格式；Android 私有目录；卸载或清除数据会删除作品。

下一步：构建会话跨重启的派生物清理和归属发现仍待接入。

<a id="host.android-editing"></a>
### Android 无 Node 编辑宿主

`host.android-editing` · 宿主与存储 · 源码交付

入口：mobile/library.js → 编辑器 → mobile/platform.mjs → mobile_storage

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| Android 宿主 | **library\.js / editor\.js 等**；Android请求/存储/迁移适配；只覆盖已声明移动子集。 The library shares a small error converter with the storage adapter and loads no editor modules or YAML parser on startup\. | 4 / 4 / 3 / 3 | [docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/project-templates/results\.json](../docs/test-results/project-templates/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |

平台：Android源码；旧模拟器证据限定当时版本、真机与新增模板入口待验收。边界：0.0.6 起始模板仅浏览器/真实存储联调，新 APK 未构建；World、媒体访问/管理、配置界面、资源包、场景/构建工作台均未接入；单文本1 MiB、每工程最多20000文档；实体手机待测。

下一步：按能力逐条接入媒体／World，补新模板的设备验收。

<a id="host.android-draft-recovery"></a>
### Android 草稿和新建恢复

`host.android-draft-recovery` · 宿主与存储 · 源码交付

入口：编辑变更/pagehide/visibility → 本机草稿存储 → 重开恢复；新建文档 → .viento/mobile-create 恢复意图

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| Android 宿主 | **drafts\.mjs / editor\.js 等**；Android请求/存储/迁移适配；只覆盖已声明移动子集。 | 4 / 4 / 3 / 3 | [docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[docs/test-results/editor-architecture/README\.md](../docs/test-results/editor-architecture/README.md) |

平台：Android源码；旧模拟器证据限定当时版本、真机与新增模板入口待验收。边界：恢复副本不是备份；低内存回收、输入法组合字、设备供应商差异待验收。

下一步：补更多真机/WebView生命周期和输入法恢复组合。

<a id="host.android-transfer"></a>
### Android SAF 完整工程迁移

`host.android-transfer` · 宿主与存储 · 源码交付

入口：作品库 → 系统文件选择器 → 导入/导出完整包

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| Android 宿主 | **mobile\_archive\.rs / mobile\_transfer\.rs**；Android请求/存储/迁移适配；只覆盖已声明移动子集。 | 4 / 4 / 3 / 3 | [docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| Android 宿主 | **ArchiveTransferPlugin\.kt**；Kotlin插件连接Android系统文件选择器，负责SAF流传输与状态回报。 | 4 / 4 / 3 / 3 | [docs/test-results/workflow-b\.4\.5/results\.json](../docs/test-results/workflow-b.4.5/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：Android源码；旧模拟器证据限定当时版本、真机与新增模板入口待验收。边界：ZIP1 GiB、解包4 GiB、50000条目；v1需先桌面升级；第三方云盘/外置提供方、复制时进程终止/权限撤回、真机未验收；0.0.7 APK 未构建。

下一步：新数据格式必须追加SAF设备往返，区分私有草稿和工程数据。

<a id="delivery.packaging"></a>
### 源码、桌面与移动资源交付

`delivery.packaging` · 验证与交付 · 源码交付

入口：desktop:prepare/build、mobile:prepare、desktop/package-source.py、手动 CI

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 构建与分发 | **prepare\.mjs / build\.mjs 等**；开发构建/资源准备与源码归档：0\.0\.8明确两crate和四官方样例闭包、排除targets/作者数据；临时快照回读不等于最终commit压缩包或安装验收。 Desktop preparation uses explicit service and command entries\. Staging and acceptance share one manifest reader\. | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json) |
| 构建与分发 | **prepare\.mjs**；开发时准备移动端离线静态资源及WASM；不提供Android场景运行入口。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json) |
| 验证与维护 | **desktop\.yml / check\.yml**；开发验证与维护工具；不属于作者运行语义。 | 3 / 1 / 3 / 3 | [docs/test-results/release-0\.0\.4/results\.json](../docs/test-results/release-0.0.4/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json) |

平台：开发与CI构建命令；非产品浏览器功能、当前Rust组合完成源码与资源验证，未验新安装包、Linux最近安装实测0.0.4；Windows/macOS与新Android包分别待验。边界：0.0.5–0.0.8均源码交付、无新安装包；资源准备或临时sourcearchive通过不能替代安装运行验收。；Windows/macOS原生验收未完成，Android发行签名未配置；CI手动触发只生成构件，不自动GitHub Release；共享Rust与累计场景/后端功能纳入0.0.8源码；本轮源码归档修复两crate与4官方样例闭包、所有crate target/作品排除，验证快照已删除，审计文案之后的最终Git提交不另冒充同一archive。。

下一步：对含Rust核心的实际安装包做Linux及Android验收；Windows/macOS待目标机验证。

<a id="delivery.generated-cleanup"></a>
### 构建缓存与磁盘清理

`delivery.generated-cleanup` · 验证与交付 · 源码交付

入口：npm run clean -- --dry-run / npm run clean

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 构建与分发 | **clean\.mjs**；开发构建或打包资源；不等于实际安装验收。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[docs/test-results/architecture-disk-maintenance/maintenance-regression\.json](../docs/test-results/architecture-disk-maintenance/maintenance-regression.json) |

平台：开发者Node清理CLI；实际工程外工具链需独立管理。边界：自定义Cargo target/临时模拟器不在默认清理范围；资源包事务目录不能当缓存；已有清理工具纳入源码发布；Rust目标与WASM清理扩展已纳入0.0.7源码；Working-tree developer maintenance shares one fixed26-path declaration between cleanup and source packaging, with pure selection, Node filesystem guards and the compatible CLI facade. rust/prepared/downloads scopes and byte estimates do not expand author, recovery, dist, historical evidence or global cache deletion authority; archive-only local/signing exclusions stay separate. No Studio GUI, World/Lese grant, runtime format, native core or installed-host change.。

下一步：补跨会话构建产物发现与保留策略，恢复日志不作缓存。

<a id="quality.validation-support"></a>
### 契约检查、回归与证据保存

`quality.validation-support` · 验证与交付 · 源码交付

入口：npm run check -- --app-only / core:test / desktop:test / 浏览器及原生专项脚本

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 验证与维护 | **check-project\.mjs / verify-doc-api-contract\.mjs 等**；开发验证与维护工具；不属于作者运行语义。 Optional Node reports identify skipped cases by file and source location\. | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/scene-selection/results\.json](../docs/test-results/scene-selection/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 本机服务与适配 | **doc-api-contract\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/scene-selection/results\.json](../docs/test-results/scene-selection/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |

平台：开发者CLI、自动化测试与CI配置、本地记录与CI运行结果分别取证。边界：测试总数不表示功能覆盖率；不同工具配置导致不同跳过数；当前轮次的工具、失败和跳过以bevy-backend/results.json为准；历史报告保留当时条件。；未验证的平台/尚未实现功能不能列为已测试。

下一步：每次验证记录实际工具与跳过项，持续补原生窗口／设备和大规模性能。

<a id="host.local-service"></a>
### 本机编辑/只读服务与能力边界

`host.local-service` · 宿主与存储 · 源码交付

入口：npm start / npm run browse → scripts/ops/site.mjs；GET /api/capabilities；本机请求鉴权与静态资源白名单

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **site\.mjs / site-launcher\.mjs 等**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json)、[docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **Registered feature routes**；Register method tables once and apply local service policy before passing a live request context to the selected handler\. | 4 / 4 / 4 / 3 | [docs/test-results/host-inspection-boundaries/README\.md](../docs/test-results/host-inspection-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/checks\.json](../docs/test-results/host-inspection-boundaries/checks.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 本机服务与适配 | **Per-request responses and file transfer**；Serve JSON, error envelopes and local files with per-request metadata, preserving frozen and shared values\. | 4 / 4 / 4 / 3 | [docs/test-results/host-inspection-boundaries/README\.md](../docs/test-results/host-inspection-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/checks\.json](../docs/test-results/host-inspection-boundaries/checks.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |

平台：Node CLI启动的本机浏览器编辑／只读服务、Tauri内部复用该服务；Android无Node服务。边界：不是公网托管或任意文件访问入口；只读服务不提供语义写入、工程设置、Build或导入；用户浏览器仍依赖本地服务。

下一步：继续区分浏览与编辑能力；新核心资源不得扩大文件访问范围。

<a id="scene.authoring_v1"></a>
### Scene2D v1 创建与来源保真的编辑

`scene.authoring_v1` · 场景与构建 · 源码交付

入口：构建与运行 → 编辑既有v1场景；scene.create / scene.update保留v1兼容

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-scene-create\.js**；界面状态、用户输入与结果呈现；不据此推断规则已迁Rust。 | 4 / 4 / 2 / 3 | [docs/test-results/scene-authoring/results\.json](../docs/test-results/scene-authoring/results.json)、[docs/test-results/scene-edit/results\.json](../docs/test-results/scene-edit/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **world-scene-create\.mjs / world-scene-update\.mjs 等**；共享JS契约/领域规划；纯规则与源范围编辑仍在这一层。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-authoring/results\.json](../docs/test-results/scene-authoring/results.json)、[docs/test-results/scene-edit/results\.json](../docs/test-results/scene-edit/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 存储与事务 | **world-transactions\.mjs**；作者数据修订、发布、锁或恢复；遵守现有事务边界。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-authoring/results\.json](../docs/test-results/scene-authoring/results.json)、[docs/test-results/scene-edit/results\.json](../docs/test-results/scene-edit/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：Linux本机编辑服务、新版Tauri窗口和Android未验收/未接入。边界：v1 扁平 actors 1–128 个，同一 objectId 只可出现一次；角色、图片、方向键和 idle/moving，非通用脚本/状态机；跨文件剧本原子提交尚无模型；新版界面新建默认v2；既有v1不会自动迁移，显式启用实例或逻辑分组并预览保存后才升级；增量分别见scene.instances_v2/scene.groups_v3。

下一步：保持v1冻结计划、生成器摘要与原文保真兼容；后续文本结构沿独立版本演进。

<a id="build.snapshot_plan"></a>
### 冻结输入、可移植计划与能力检查

`build.snapshot_plan` · 场景与构建 · 源码交付

入口：构建与运行 → 检查计划；scripts/project-build.mjs

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **build-plan\.mjs / project-build-contract\.mjs**；场景模型解析后按版本发射v1/v2计划DTO及能力校验；本行源码交付以旧v1为基线，v2的0\.0\.7源码范围另列独立实例。 | 4 / 4 / 3 / 3 | [docs/test-results/scene2d-build/results\.json](../docs/test-results/scene2d-build/results.json)、[docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 本机服务与适配 | **node-build-snapshot\.mjs / project-build\.mjs**；保存输入的本机冻结编排与宿主适配；新增独立只读draft捕获不得改变captureBuildSnapshot旧快照或使构建消费未保存文本。 | 4 / 4 / 3 / 3 | [docs/test-results/scene2d-build/results\.json](../docs/test-results/scene2d-build/results.json)、[docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json)、[docs/test-results/release-0\.0\.6/results\.json](../docs/test-results/release-0.0.6/results.json) |
| 本机服务与适配 | **Execution file I/O and deferred scene capture**；Load the planner for explicit scene capture\. Share bounded file reads with execution, project retention and delivery\. | 4 / 4 / 4 / 3 | [docs/test-results/snapshot-boundaries/README\.md](../docs/test-results/snapshot-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux本机编辑服务、新版Tauri窗口和Android未验收/未接入。边界：JSON范围、场景语义/投影继承与计划发射已分层；v1/v2作者对应plan1/2，v3逻辑组编译为plan2；来源/分组侧带信息不进入构建计划，原文仍进入冻结快照；仅 Scene2D 受限能力；尚未迁 Rust；不从任意故事正文自动推导可执行游戏；v2双身份冻结重放与v3逻辑组已纳入0.0.7源码；旧v1/v2计划、生成文件和后端摘要保持，v3仅使用现有v2运行协议；captureBuildSnapshot仍只读取保存文件且忽略未知draft选项；只读草稿捕获使用独立入口/身份域，不提供可执行快照或污染构建任务缓存。；0.0.8已交付行为另列behavior.scene_runtime：已登记v2/v3 scene显式behavior关系才组合plan/runtime3，源码/清单进入冻结原文；旧无行为计划与所有静态预览保持原版本。；0.1.3之后项目级多Scene2D组装由build.project_assembly单列：新增项目计划／成员来源／闭包适配不改变本功能既有单场景评分和历史验收。。

下一步：保留已接行为依赖与旧格式重放，完善后续层次/片段的冻结输入和来源边界。

<a id="execution.backend_middleware"></a>
### 执行后端能力、可信注册与通用编排

`execution.backend_middleware` · 场景与构建 · 源码交付

入口：engine/backend-capabilities.mjs→可信host registry/executor→Godot或Bevy adapter

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **backend-capabilities\.mjs：纯数据描述符和七操作支持检查**；严格分离冻结descriptor；七种执行操作/平台/plan schema/feature分别校验，未知数据不获权；无工具/文件/进程依赖。 | 4 / 4 / 4 / 3 | [docs/test-results/backend-middleware/results\.json](../docs/test-results/backend-middleware/results.json)、[docs/test-results/backend-middleware/packaged-resources\.json](../docs/test-results/backend-middleware/packaged-resources.json)、[docs/test-results/bevy-backend/workflow-real-initial\.log](../docs/test-results/bevy-backend/workflow-real-initial.log) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；固定可信后端与生命周期；中立files/resourceFiles输出先校验再发布，冻结工具/生成物/独立executionAdapter回放；HTTP不注册或选任意代码/路径。 | 4 / 4 / 4 / 3 | [docs/test-results/backend-middleware/results\.json](../docs/test-results/backend-middleware/results.json)、[docs/test-results/backend-middleware/browser/browser\.json](../docs/test-results/backend-middleware/browser/browser.json)、[docs/test-results/backend-middleware/packaged-resources\.json](../docs/test-results/backend-middleware/packaged-resources.json) |
| 执行后端 | **godot4-adapter\.mjs：具体工具、阶段、环境与固定生成分支**；包装旧Godot v1/v2冻结生成器及新增显式行为v3分支；具体命令/环境/阶段/缓存与通用宿主隔离，四operation实装，离屏/内嵌/GPU false；legacy兼容显式声明。 | 4 / 4 / 3 / 3 | [docs/test-results/backend-middleware/results\.json](../docs/test-results/backend-middleware/results.json)、[docs/test-results/backend-middleware/browser/browser\.json](../docs/test-results/backend-middleware/browser/browser.json)、[docs/test-results/backend-middleware/packaged-resources\.json](../docs/test-results/backend-middleware/packaged-resources.json) |
| 交互与渲染 | **app-project-build\.js**；根据完整纯描述符按操作开放任务入口；descriptor/后端变化撤销旧计划和产物批准，保留dirty/会话/异步归属与三语界面。 | 4 / 4 / 3 / 3 | [docs/test-results/backend-middleware/results\.json](../docs/test-results/backend-middleware/results.json)、[docs/test-results/backend-middleware/browser/browser\.json](../docs/test-results/backend-middleware/browser/browser.json)、[docs/test-results/backend-middleware/packaged-resources\.json](../docs/test-results/backend-middleware/packaged-resources.json) |
| 执行后端 | **Bevy Rust 独立适配器：固定工具链、离线编译、诊断与临时回收**；新增可信Rust执行实现消费原七操作契约；仅plan3和无头构建，能力与旧数据实现分开。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log)、[docs/test-results/bevy-rust-behaviors/adapter-final-after-json\.log](../docs/test-results/bevy-rust-behaviors/adapter-final-after-json.log) |

平台：Linux本机编辑服务、移动打包纯能力模块不代表Android执行服务、新版Tauri窗口/新安装和设备未验收。边界：0.0.8源码执行中间层独立于作者、plan和runtime格式；精确纯数据描述符分别声明build/headlessLogic/windowPreview/windowCapture/offscreenRender/embeddedViewport/gpuCompute，未知或不支持请求失败关闭。；宿主固定可信适配器、阶段及工具；HTTP和工程文件不能提交后端代码、可执行文件或输出路径，host固定选择已注册Godot/Bevy，网页没有选择器。；通用执行器消费中立files/resourceFiles/来源/产物契约，发布前检查相对路径、碰撞、入口和预算；Godot参数、环境、文件约定和缓存保留在具体适配器。；新构建/会话增加独立executionAdapter指纹；历史backend生成器摘要与协议不改；仅显式接受legacy的已知Godot允许旧记录缺新字段，其余冻结回放检查仍执行。；Godot4产品仅Linux及四种操作；offscreenRender/embeddedViewport/gpuCompute为false。Bevy另有真实无图headless实现；替代夹具/命名空间扩展不代表Nuis/ns-nova/yalivia/GPU实现。；服务返回platform/full descriptor/job.backendId/latestBuild.backendId；UI按操作判断，描述符或后端变化撤销旧计划/产物批准。没有新安装或设备验收。；Godot descriptor0.5.0 保留显式behavior.bindings/behavior.gdscript与plan3；Bevy adapter/tool0.3.0；两者声明runtime.control-replay与runtime.control-replay.instances，全局仅无行为plan1/2有限headless，按实例仅冻结plan2；可选数据参数不增加RPC/Entity或第八种操作。；0.0.9已交付的显式工具身份检查由execution.tool_identity独立列出；GET无子进程，ready不授予执行权，实际build/run仍fresh identify及冻结工具/adapter/产物守护；本功能既有评分不因该增量提升。；0.1.2后工作树另登记org.viento.bevy-rust0.1.0：显式behavior.rust与plan／runtime3，只build／headlessLogic，不继承旧Bevy有限回放；新增适配行单独计工作树成熟度。；0.1.3之后项目级多Scene2D组装由build.project_assembly单列：新增项目计划／成员来源／闭包适配不改变本功能既有单场景评分和历史验收。；The Godot interactive project run phase alone opts into a bounded output window. Cumulative output limits continue for other paths.；After import the Linux Godot adapter checks inventories of 16 or more scripts in two processes, with one phase deadline and output budget. Both must stop before cleanup. This changes the adapter fingerprint. No new engine runtime schema or execution grant.。

下一步：已有Rust作者通道独立登记；继续从真实共同需求定义资源、实时生命周期及目标平台接口，保持具体引擎命令和编译环境在适配器内。

<a id="runtime.godot_generated_project"></a>
### Godot 4 工程生成与运行协议

`runtime.godot_generated_project` · 场景与构建 · 源码交付

入口：buildProject/runProjectBuild → generateGodotProject → fixed Godot scene/runtime

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **godot4\.mjs / runtime\.gd**；冻结v1具体执行后端，原始生成器/脚本字节和后端摘要保留；v2由独立i104适配，作者数据权威不变。 | 4 / 4 / 3 / 3 | [docs/test-results/scene2d-build/results\.json](../docs/test-results/scene2d-build/results.json)、[docs/test-results/scene2d-build/window-session\.json](../docs/test-results/scene2d-build/window-session.json)、[docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json) |
| 本机服务与适配 | **node-project-build\.mjs**；通用executor按可信registry固定后端；执行相应plan/protocol并校验冻结输出，具体Godot命令/环境/文件名已从本模块移出；新增中间层交付另列。 | 4 / 4 / 3 / 3 | [docs/test-results/scene2d-build/results\.json](../docs/test-results/scene2d-build/results.json)、[docs/test-results/scene2d-build/window-session\.json](../docs/test-results/scene2d-build/window-session.json)、[docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json) |
| 执行后端 | **godot4-dispatch\.mjs / godot4-instances\.mjs / runtime-v2\.gd**；0\.0\.7源码交付的v2运行分支；v1仍由i074冻结生成器负责，版本选择及双身份事件不改变作者定义。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/runtime-review-tests\.log](../docs/test-results/scene-instances/runtime-review-tests.log)、[docs/test-results/scene-instances/packaged-resources\.json](../docs/test-results/scene-instances/packaged-resources.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：Linux本机编辑服务、新版Tauri窗口和Android未验收/未接入。边界：仅 Linux 启用；产物为需要 Godot 的工程，非独立发行程序；旧runtime.gd保持固定；当前显式GDScript Node参数/信号绑定另列behavior.scene_runtime，不支持任意方法RPC或热重载。；无嵌入视口/GPU 计算/物理/音频行为；v1与v2生成器/运行脚本字节冻结；v3作者逻辑组编译为既有plan2，运行层不接收groupId或组结构；实例/定义双身份继续沿用v2；0.0.8已交付中间层包装原冻结分支，新增executionAdapter指纹独立于历史生成器摘要；Godot参数/环境/缓存留在后端，第二Bevy实现只消费无图plan1/2，Godot原范围保留。。

下一步：保持旧v1/v2生成分支兼容；明确行为分支的作者契约与证据另列behavior.scene_runtime。

<a id="build.workbench_lifecycle"></a>
### 构建工作台、诊断、取消与进程回收

`build.workbench_lifecycle` · 场景与构建 · 源码交付

入口：web/modules/app-project-build.js → local build API → createProjectBuildService

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-project-build\.js**；界面状态、用户输入与结果呈现；按纯描述符分别判断操作并核对任务/产物后端身份，变更撤销旧批准；新增中间层交付另列。 | 4 / 4 / 2 / 3 | [docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json)、[docs/test-results/build-workbench/browser\.json](../docs/test-results/build-workbench/browser.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **project-build-service\.mjs / build-process\.mjs 等**；本机服务编排/生命周期，固定host选择的可信backend并返回平台/descriptor和任务/产物后端身份；HTTP不给实现/路径权限。 | 4 / 4 / 3 / 3 | [docs/test-results/build-workbench/results\.json](../docs/test-results/build-workbench/results.json)、[docs/test-results/build-workbench/browser\.json](../docs/test-results/build-workbench/browser.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **Run input composition**；Supply fresh selection and narrow callbacks to the control, physics and case editors\. | 4 / 4 / 4 / 3 | [docs/test-results/build-panels/README\.md](../docs/test-results/build-panels/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 可移植 JS 语义 | **Build reads and command admission**；Define the build request table, take one observation per poll and validate detached inputs before binding a run\. | 4 / 4 / 4 / 3 | [docs/test-results/build-service/README\.md](../docs/test-results/build-service/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 本机服务与适配 | **Build document routing**；Forward author document requests through their existing owners\. Only the build service can admit a host task\. | 4 / 4 / 4 / 3 | [docs/test-results/build-service/README\.md](../docs/test-results/build-service/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux本机编辑服务、新版Tauri窗口和Android未验收/未接入。边界：仅 Linux 本机编辑服务；只读浏览/Android 无入口；单服务单任务；任务身份只属于当前服务会话；SIGKILL/断电恢复及跨重启任务发现未实现；本会话仅保留最近三份自建输出，不自动删以前会话/CLI 产物；已交付界面按完整descriptor分别判断模式；描述符或backend身份变化撤销旧计划/产物批准，不新增第二引擎选择器。。

下一步：补跨重启任务与崩溃残留发现，目标系统分别验收。

<a id="scene.saved_preview"></a>
### 无需引擎的已保存场景预览

`scene.saved_preview` · 场景与构建 · 源码交付

入口：构建与运行 → 场景预览 → POST /api/scene-preview

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-scene-preview\.js / app-scene-preview-canvas\.js**；保存态和草稿预览在同视图显式分支；保存态入口仍只看磁盘，草稿只读能力单列scene\.text\_draft\_preview。 | 4 / 4 / 2 / 3 | [docs/test-results/scene-preview/results\.json](../docs/test-results/scene-preview/results.json)、[docs/test-results/scene-preview/browser\.json](../docs/test-results/scene-preview/browser.json)、[docs/test-results/scene-source-model/results\.json](../docs/test-results/scene-source-model/results.json) |
| 可移植 JS 语义 | **scene-preview-contract\.mjs**；既有保存态预览路径的共享JS传输契约；新增草稿源预算另列scene\.text\_draft\_preview源码评分，不据此推断语义已迁Rust。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-preview/results\.json](../docs/test-results/scene-preview/results.json)、[docs/test-results/scene-preview/browser\.json](../docs/test-results/scene-preview/browser.json)、[docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log) |
| 本机服务与适配 | **scene-preview-service\.mjs**；本机保存态预览保持资源冻结/释放及取消边界；新增只读draft分派与无sceneEditing限制另列scene\.text\_draft\_preview源码评分。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-preview/results\.json](../docs/test-results/scene-preview/results.json)、[docs/test-results/scene-preview/browser\.json](../docs/test-results/scene-preview/browser.json)、[docs/test-results/scene-source-model/results\.json](../docs/test-results/scene-source-model/results.json) |

平台：Linux本机编辑服务、新版Tauri窗口和Android未验收/未接入。边界：默认静态保存态，不推进运行输入/状态机；0.1.5后可选视觉动画附加能力独立归属scene.animation2d，未计入本项原交付评分。；字体/SVG 不保证和 Godot 像素一致；Linux 本机编辑服务入口，Android 未接入；缓存保留两份/128 MiB/十分钟；这不是大型场景性能验收；0.0.7按v2实例选择与定位，共享定义/图片不合并实例；具体交付见scene.instances_v2；v3逻辑分组通过独立sceneStructure侧带进入共享大纲；树与查询不改变plan2演员顺序或静态画布渲染；当前原文草稿是独立的scene.text_draft_preview源码能力；保存态刷新、图形布局和可执行构建不隐式消费未保存文本。；0.0.8已交付配方保存态/当前原文只读预览另列scene.composition；独立预览观察不成为原Scene2D可执行快照。；静态预览仅geometry，不校验或执行行为清单；保存态behavior错误仍可得到有效预览，不视为可构建证明。；可选includeAnimation在同份冻结source/plan上附加none/ready/invalid；静态与动画错误独立、图片仍受旧租约预算。原请求不变，草稿和配方不附加。。

下一步：在分组与搜索基础上验证更大场景的导航和按需资源加载，空间变换与可复用片段单独定义。

<a id="scene.layout_draft"></a>
### 布局草稿、多选与显式事务保存

`scene.layout_draft` · 场景与构建 · 源码交付

入口：场景预览 → 编辑场景布局 → 预览布局修改 → 保存布局

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **app-scene-layout\.js / app-scene-preview-canvas\.js**；选择、拖拽预览、坐标输入与渲染；只接受保存态sceneEditing，草稿预览无图形写入入口。关闭/初始化失败释放会话，Rust提供保存状态，JS校验回执并执行I/O。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-layout/results\.json](../docs/test-results/scene-layout/results.json)、[docs/test-results/scene-selection/results\.json](../docs/test-results/scene-selection/results.json)、[docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json) |
| 可移植 JS 语义 | **scene-layout\.mjs / world-scene-update\.mjs：作者源适配与保存命令**；作者源适配和scene\.update命令规划；从Rust快照读位置/dirty，保留源文本、继承/null与修订；没有JS历史栈。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-layout/results\.json](../docs/test-results/scene-layout/results.json)、[docs/test-results/scene-selection/results\.json](../docs/test-results/scene-selection/results.json)、[docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json) |
| 共享 Rust 核心 | **Cargo\.toml / lib\.rs 等**；布局编辑复用Rust几何与批次校验；同功能的权威位置/历史另绑定i095，作者源留在JS适配器，保存状态由独立Rust工作流提供，回执正文仍由JS校验。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/rust-core\.log](../docs/test-results/rust-studio-core/rust-core.log)、[docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json) |
| 共享 Rust 核心 | **layout\_draft\.rs：权威位置与有界历史**；布局界面与JS作者源适配共同消费Rust权威位置/dirty/撤销重做；生命周期结束close释放，不在JS保留第二份历史。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json)、[docs/test-results/rust-layout-history/selection-browser/browser\.json](../docs/test-results/rust-layout-history/selection-browser/browser.json)、[docs/test-results/rust-layout-history/layout-browser/browser\.json](../docs/test-results/rust-layout-history/layout-browser/browser.json) |
| 共享 Rust 核心 | **layout\_save\.rs：保存阶段、错误分类与请求令牌**；位置草稿共享Rust保存状态机；非editable阶段拒绝原生位置变更与历史操作，实际变更失效审阅。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-layout-save/results\.json](../docs/test-results/rust-layout-save/results.json)、[docs/test-results/rust-layout-save/layout-browser/browser\.json](../docs/test-results/rust-layout-save/layout-browser/browser.json)、[docs/test-results/rust-layout-save/selection-browser/browser\.json](../docs/test-results/rust-layout-save/selection-browser/browser.json) |

平台：Linux本机编辑服务、新版Tauri窗口和Android未验收/未接入。边界：布局草稿仅改现有角色position；v3逻辑组的后代多选另见scene.groups_v3，无空间父子变换/框选/旋转/缩放/分布；Rust持有初始/当前位置和100步撤销重做；32个会话、每会话1–128角色，关闭释放；仅内存非崩溃恢复；JS镜像Rust位置与保存快照；作者源适配、scene.update组装、回执正文/摘要及只读核对I/O仍在JS；界面保留选择、拖拽预览、未提交坐标输入、关闭保护和渲染；不是全Rust编辑器；已纳入0.0.7源码；新安装包/Tauri窗口/Android未验收；v2实例键由JS映射到既有Rust布局协议的opaque objectId；作者objectId仍指向定义，该几何操作域不解释完整场景；受限源码检查另列scene.source_layout；草稿预览仍不授予sceneEditing或World布局保存；当前源码草稿的本地坐标应用另列scene.source_layout，保存态事务仍要求先结束文本草稿。。

下一步：保留逻辑分组作者结构与稳定实例键，继续明确复用片段的几何编辑写回；原生安装与目标设备另验。

<a id="core.layout_rust"></a>
### 共享 Rust 布局规则与原子位置校验

`core.layout_rust` · 共享核心 · 源码交付

入口：protocolVersion 1: move / align / validateBatch

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Cargo\.toml / lib\.rs 等**；move/align/validateBatch纯几何协议；草稿状态由独立LayoutDraft消费，文件I/O与渲染在宿主。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/rust-core\.log](../docs/test-results/rust-studio-core/rust-core.log)、[docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json) |

平台：Rust原生测试与桌面浏览器WASM、移动资源准备不等于功能接入/设备验收。边界：本项限定确定性几何和位置批次校验；权威草稿/撤销历史另见core.history_migration；不含解析器/World/作者I/O/渲染；保存阶段由独立Rust工作流负责，回执正文校验仍在宿主；原生CLI测试不等于生产编辑器已改用原生进程；无Tauri/Godot/DOM依赖；用户脚本系统是另一层。

下一步：维持原几何、草稿和保存协议兼容；源码结构检查与补丁另列scene.source_layout，完整来源/字段语义按契约迁移，不引入渲染和文件I/O。

<a id="core.wasm_bridge"></a>
### Rust 核心 WASM 接入与分发资源

`core.wasm_bridge` · 共享核心 · 源码交付

入口：app-studio-core.js / node-studio-core.mjs → initializeStudioCore → synchronous dispatchStudioCore / dispatchStudioCoreDraft / dispatchStudioCoreSave / dispatchStudioCoreSource

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **wasm\.rs**；原生/WASM共有分派与拥有缓冲；一次input只能run一次，另有可选source能力版本导出，旧核心不伪装支持新操作。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/packaged-sources\.json](../docs/test-results/rust-studio-core/packaged-sources.json)、[docs/test-results/rust-studio-core/source-archive\.log](../docs/test-results/rust-studio-core/source-archive.log) |
| 可移植 JS 语义 | **studio-core\.mjs**；显式注入字节的同步桥，分别验证几何/草稿/保存/source域与响应；source有界正文由Rust检查和补丁，无JS规则回退。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/packaged-sources\.json](../docs/test-results/rust-studio-core/packaged-sources.json)、[docs/test-results/rust-studio-core/source-archive\.log](../docs/test-results/rust-studio-core/source-archive.log) |
| 交互与渲染 | **app-studio-core\.js**；浏览器受限加载WASM并注入纯桥接器；只处理超时/体积/加载失败，不含草稿或绘制规则。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/packaged-sources\.json](../docs/test-results/rust-studio-core/packaged-sources.json)、[docs/test-results/rust-studio-core/source-archive\.log](../docs/test-results/rust-studio-core/source-archive.log) |
| 本机服务与适配 | **node-studio-core\.mjs**；本机服务编排及宿主适配；领域计算与持久化按对应模块分工。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/packaged-sources\.json](../docs/test-results/rust-studio-core/packaged-sources.json)、[docs/test-results/rust-studio-core/source-archive\.log](../docs/test-results/rust-studio-core/source-archive.log) |
| 构建与分发 | **build-studio-core\.mjs / prepare\.mjs 等**；开发构建或打包资源；不等于实际安装验收。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/packaged-sources\.json](../docs/test-results/rust-studio-core/packaged-sources.json)、[docs/test-results/rust-studio-core/source-archive\.log](../docs/test-results/rust-studio-core/source-archive.log) |
| 构建与分发 | **prepare\.mjs**；开发时准备移动端离线静态资源及WASM；不提供Android场景运行入口。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/packaged-sources\.json](../docs/test-results/rust-studio-core/packaged-sources.json)、[docs/test-results/rust-studio-core/source-archive\.log](../docs/test-results/rust-studio-core/source-archive.log) |
| 共享 Rust 核心 | **Cargo\.toml / lib\.rs 等**；同一protocolVersion 1分派旧几何/草稿/保存和新增stateless source操作；source检查与补丁不创建或改变草稿registry。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-studio-core/results\.json](../docs/test-results/rust-studio-core/results.json)、[docs/test-results/rust-studio-core/rust-core\.log](../docs/test-results/rust-studio-core/rust-core.log)、[docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json) |
| 共享 Rust 核心 | **layout\_draft\.rs：权威位置与有界历史**；每个WASM实例/原生线程持有有界草稿registry；请求返回位置快照与状态，历史留在核心，close释放槽位。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json)、[docs/test-results/rust-layout-history/selection-browser/browser\.json](../docs/test-results/rust-layout-history/selection-browser/browser.json)、[docs/test-results/rust-layout-history/layout-browser/browser\.json](../docs/test-results/rust-layout-history/layout-browser/browser.json) |
| 共享 Rust 核心 | **layout\_save\.rs：保存阶段、错误分类与请求令牌**；layoutSave协议与layoutDraft共享会话，无第二套registry；每次完成匹配当前阶段和请求令牌。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-layout-save/results\.json](../docs/test-results/rust-layout-save/results.json)、[docs/test-results/rust-layout-save/layout-browser/browser\.json](../docs/test-results/rust-layout-save/layout-browser/browser.json)、[docs/test-results/rust-layout-save/selection-browser/browser\.json](../docs/test-results/rust-layout-save/selection-browser/browser.json) |
| 共享 Rust 核心 | **scene\_source\.rs：无状态严格JSON与精确坐标token补丁**；sceneSource\.inspect/patch独立操作域，原生/WASM运行同一有界源码规则；能力标志隔离旧核心，旧布局协议与源操作互不授权。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-scene-source/results\.json](../docs/test-results/rust-scene-source/results.json)、[docs/test-results/rust-scene-source/packaged-resources\.json](../docs/test-results/rust-scene-source/packaged-resources.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：Rust原生测试与桌面浏览器WASM、移动资源准备不等于功能接入/设备验收。边界：WASM承载几何、有界位置草稿、保存工作流及独立的stateless源码检查/补丁；每份input仅run一次，草稿/请求双身份拒绝完成重放。；JS严格校验各操作域及返回结构，拒绝跨域调用；布局历史不经JS往返，source操作单独接收有界正文并返回精确候选，不持有来源或保存权限。；缺失或损坏核心保留静态预览；可选viento_core_scene_source_version()===1声明源码能力，旧核心保留旧布局功能但拒绝新source操作；没有JS几何/历史/源码补丁回退。；打包准备通过不等于Android场景功能或新Tauri安装验收；源码开发需Rust/wasm目标，运行成品不需Rust工具链。

下一步：补当前保存工作流对应的真实Tauri安装包与目标WebView验证；移动场景功能仍独立推进。

<a id="behavior.gdscript_binding"></a>
### GDScript 行为绑定历史探针

`behavior.gdscript_binding` · 运行后端与演进 · 独立原型

入口：node docs/test-results/behavior-binding/run.mjs

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **run\.mjs / probe\.gd 等**；历史独立GDScript探针；不承担当前作者协议或其构建/迁移验证。 | 2 / 3 / 2 / 1 | [docs/test-results/behavior-binding/results\.json](../docs/test-results/behavior-binding/results.json)、[docs/test-results/behavior-binding/probe\.gd](../docs/test-results/behavior-binding/probe.gd) |

平台：Linux独立Godot探针。边界：仅2026-10-03独立探针，未验证产品快照/包迁移/UI；历史结果原字节保留。；该探针的实验身份/方法调用不是持久作者协议，也未覆盖热重载或大量对象。；当前产品受限绑定使用独立behavior.scene_runtime实现与新证据，不提升本探针成熟度。。

下一步：保留选型证据；当前作者链路参见behavior.scene_runtime，不用旧探针代替新产品验收。

<a id="scene.text_instances"></a>
### 文本驱动场景、定义/实例分离与场景树

`scene.text_instances` · 运行后端与演进 · 规划中

入口：开发路线：文本层次、复用片段与剧本事件（非现有产品入口）

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **文本层次、复用片段、剧本事件与场景树（未实现）**；完整文本场景系统的规划占位；稳定实例、逻辑分组和单源只读预览已另列源码切片，嵌套/跨文件片段、剧本事件、共享可写草稿和跨文件原子提交仍未实现。 | 1 / 0 / — / 0 | [docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json)、[docs/ROADMAP\.md](../docs/ROADMAP.md)、[docs/NEXT\_ARCHITECTURE\.zh-CN\.md](../docs/NEXT_ARCHITECTURE.zh-CN.md) |

平台：规划未接入产品。边界：Scene2D v2稳定实例和v3持久逻辑分组已分别形成scene.instances_v2与scene.groups_v3切片，不代表完整文本场景系统完成；actors仍为1–128个实例；逻辑组不改变坐标或绘制顺序，空间父子变换、剧本事件和跨文件原子提交仍未实现；单文件片段展开另列实验scene.composition；分组树与查询不等于大规模场景性能验收，也没有自动迁移旧作品；单场景原文草稿预览与坐标回写、配方六字段覆盖及恢复、共享片段字段与结构、放置、组织组和片段定义管理已有独立功能切片；scene.composition_materialize可把保存态配方生成独立运行场景。这里的规划缺口是空间父子变换、统一历史、剧本事件及嵌套／跨文件提交，不能将已实现子能力重复列为未接入。。

下一步：沿已实现实例／分组及配方创作分别推进空间层次、跨视图历史、剧本事件和跨文件事务；现有组织分组不会隐式施加空间变换。

<a id="runtime.bevy_rust"></a>
### Bevy/Rust 无头第二后端

`runtime.bevy_rust` · 运行后端与演进 · 源码交付

入口：已登记无图Scene2D→显式CLI或host选择→冻结构建→可信Bevy ECS程序→事件与离线回放

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **viento-bevy-runtime：锁定Bevy的可信无头ECS程序**；预编译可信Bevy程序检查数据并用真实ECS移动/状态，两个实例保留定义配对；无作者Rust编译或渲染能力。 | 4 / 4 / 3 / 3 | [docs/test-results/bevy-backend/runtime-proof\.json](../docs/test-results/bevy-backend/runtime-proof.json)、[docs/test-results/bevy-backend/adapter-real-final\.log](../docs/test-results/bevy-backend/adapter-real-final.log)、[docs/test-results/bevy-backend/workflow-real-initial\.log](../docs/test-results/bevy-backend/workflow-real-initial.log) |
| 可移植 JS 语义 | **scene-runtime-events\.mjs：中立Scene2D身份与生命周期准入**；中立runtime1/2身份/完整集合/数值/状态/生命周期校验，无引擎或宿主依赖。 | 4 / 4 / 4 / 3 | [docs/test-results/bevy-backend/adapter-real-final\.log](../docs/test-results/bevy-backend/adapter-real-final.log)、[docs/test-results/bevy-backend/workflow-real-initial\.log](../docs/test-results/bevy-backend/workflow-real-initial.log)、[docs/test-results/bevy-backend/packaged-resources\.json](../docs/test-results/bevy-backend/packaged-resources.json) |
| 执行后端 | **Bevy数据适配器：单场景及项目生成、阶段与事件桥接**；Bevy精确工具识别、noimage准入、单场景与项目schema1数据工程生成；项目逐场景检查，仅入口无头运行并桥接项目事件，不导入Godot模块。项目入口可按冻结数据进行有限全局或逐实例回放；当前工作树对入口plan2开放按冻结build/snapshot校验的验收与场景绑定用例及有序验收组保存／载入；切换、窗口、物理及键盘输入映射仍不支持。 | 4 / 4 / 3 / 3 | [docs/test-results/bevy-backend/adapter-real-final\.log](../docs/test-results/bevy-backend/adapter-real-final.log)、[docs/test-results/bevy-backend/workflow-real-initial\.log](../docs/test-results/bevy-backend/workflow-real-initial.log)、[docs/test-results/bevy-backend/packaged-resources\.json](../docs/test-results/bevy-backend/packaged-resources.json) |
| 本机服务与适配 | **node-execution-tool\.mjs / project-build\.mjs：可信host和CLI后端选择**；CLI显式backend/tool和host环境固定选择，沿用通用冻结executor；HTTP不选择可执行代码或路径。 | 4 / 4 / 4 / 3 | [docs/test-results/bevy-backend/workflow-real-initial\.log](../docs/test-results/bevy-backend/workflow-real-initial.log)、[docs/test-results/bevy-backend/packaged-resources\.json](../docs/test-results/bevy-backend/packaged-resources.json)、[docs/test-results/bevy-backend/results\.json](../docs/test-results/bevy-backend/results.json) |
| 交互与渲染 | **app-project-build\.js**；复用构建工作台观察host固定的Bevy，按descriptor开放plan/build/headless并禁window；三语/390px/dirty/caret保持，没有引擎选择下拉框。 | 4 / 4 / 3 / 3 | [docs/test-results/bevy-backend/browser/browser\.json](../docs/test-results/bevy-backend/browser/browser.json)、[docs/test-results/bevy-backend/packaged-resources\.json](../docs/test-results/bevy-backend/packaged-resources.json)、[docs/test-results/bevy-backend/results\.json](../docs/test-results/bevy-backend/results.json) |

平台：Linux可信本机CLI/编辑服务；源码与新安装验收分开、Android仅portable事件规则，无执行器/UI。边界：0.0.8源码交付；org.viento.bevy adapter/runtime0.3.0锁Bevy0.19.1；Linux plan/runtime1/2，仅build/headlessLogic，以及scene2d/input.arrows/state.movement/runtime.control-replay/runtime.control-replay.instances。旧0.1.0/0.2.0工具和记录需按精确身份重新构建。；同定义双实例保留instanceId/objectId配对；受控固定步方向输入只移动arrows实例，无实体键盘/图片/窗口或GPU验收。 按实例schema2仅冻结plan2，每步未列实例释放；完整trace仍返回全体演员。；Rust运行程序是独立可信本机工具，作者工程只生成scene-data.json；不动态运行Cargo或编译作者Rust源码。；中立事件模块无Node/DOM/Godot/Bevy imports；原Godot5文件保持字节，适配器各自负责命令/生成布局/工具身份。；host环境固定单backend，CLI可显式backend/tool；HTTP不接新代码/路径，原界面无引擎选择器；desktop资源带adapter但不带Bevybin，Android不带执行器。；不承诺作者Rust/GDScript跨语言互译；无BRP/反射/RPC/热更新/任意状态机/新安装包。；0.2.7 数据通道接入项目计划schema1及项目协议1；每个无图、无行为成员都经独立Bevy检查并保存在工程内，明确指定的入口成员执行无头运行，项目生命周期桥接到中立事件。真实Bevy双场景构建／运行、非入口错误定位、离线ZIP重定位运行分别测试。；项目支持冻结入口的有限方向控制回放；不提供场景切换、窗口或项目输入映射；项目计划schema2以及图片、行为、物理、声音、动画均拒绝。单场景原有有限回放不变；独立Bevy Rust作者后端未接入项目组装。适配器指纹变化，旧冻结构建需重建；未更新安装。；0.2.8源码可对项目计划1的入口Scene2D plan2执行验收，预期与执行结果分开；可显式保存／载入绑定入口场景的用例，草稿按项目与冻结身份隔离；0.2.8源码扩展了同入口有序验收组。。

下一步：继续按各后端能力单独接入项目输入映射、场景切换及更丰富的项目回放；作者源码另见独立behavior.bevy_rust，资源、图片／窗口与规模继续分别验收。

<a id="runtime.native_nuis"></a>
### Nuislang/ns-nova/yalivia 原生执行

`runtime.native_nuis` · 运行后端与演进 · 规划中

入口：ADR 0008 与长期架构（非产品入口）

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **Nuislang/ns-nova/yalivia 原生执行（未实现）**；规划占位，尚无生产实现；无Nuis构建执行、ns-nova/yalivia接入 | 1 / 0 / — / 0 | [docs/adr/0008-native-nuis-and-bootstrap-runtime\.md](../docs/adr/0008-native-nuis-and-bootstrap-runtime.md)、[docs/NEXT\_ARCHITECTURE\.zh-CN\.md](../docs/NEXT_ARCHITECTURE.zh-CN.md)、[docs/ROADMAP\.md](../docs/ROADMAP.md) |

平台：规划未接入产品。边界：无Nuis构建执行、ns-nova/yalivia接入；当前开发不以Nuislang就绪为前置；不可将项目内共享Rust算法称作ns-nova引擎接入；已实现描述符和host中间层只是接入起点；命名空间native extension身份/版本不代表原生代码或GPU可执行。。

下一步：等待原生公开契约并做最小适配器；不阻塞近期场景与行为。

<a id="studio.native_gui_gpu"></a>
### ns-nova GUI 与异构 GPU 扩展

`studio.native_gui_gpu` · 运行后端与演进 · 规划中

入口：长期架构与路线（非产品入口）

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **ns-nova GUI 与异构 GPU 扩展（未实现）**；规划占位，尚无生产实现；当前GUI仍Web/Canvas/Tauri | 1 / 0 / — / 0 | [docs/adr/0008-native-nuis-and-bootstrap-runtime\.md](../docs/adr/0008-native-nuis-and-bootstrap-runtime.md)、[docs/NEXT\_ARCHITECTURE\.zh-CN\.md](../docs/NEXT_ARCHITECTURE.zh-CN.md)、[docs/ROADMAP\.md](../docs/ROADMAP.md) |

平台：规划未接入产品。边界：当前GUI仍Web/Canvas/Tauri；无GPU计算/共享资源/嵌入运行视口；Godot GPU渲染不等于Viento拥有原生异构计算接口。

下一步：先明确GUI宿主与计算/资源扩展边界，再做可替换视图验证。

<a id="build.standalone_distribution"></a>
### Deliver a standalone Linux game

`build.standalone_distribution` · 运行后端与演进 · 源码交付

入口：Verified Godot assembly → View project details → Export Linux game → Create standalone game → download → extract and launch

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **Godot Linux exporter and release ports**；Apply the release ports only in a private copy, check the exported pack and run with the bundled font and sustained scheduler\. | 4 / 4 / 3 / 3 | [docs/test-results/linux-player/README\.md](../docs/test-results/linux-player/README.md)、[docs/test-results/linux-player/results\.json](../docs/test-results/linux-player/results.json)、[docs/test-results/linux-player/focused\.tap\.gz](../docs/test-results/linux-player/focused.tap.gz) |
| 可移植 JS 语义 | **Player source, tool pins and receipts**；Validate frozen assembly provenance, the release profile, inventory, live task states and the complete terminal receipt\. | 4 / 4 / 3 / 3 | [docs/test-results/linux-player/README\.md](../docs/test-results/linux-player/README.md)、[docs/test-results/linux-player/results\.json](../docs/test-results/linux-player/results.json)、[docs/test-results/linux-player/focused\.tap\.gz](../docs/test-results/linux-player/focused.tap.gz) |
| 构建与分发 | **Offline release kit, producer and archive verification**；Stage pinned inputs, reuse inspected generated files, stream and verify the ZIP, recheck the frozen source and publish a new CLI file\. Use a host-owned cache for staging and distinguish quota, volume and tool errors\. | 4 / 4 / 3 / 3 | [docs/test-results/linux-player/README\.md](../docs/test-results/linux-player/README.md)、[docs/test-results/linux-player/results\.json](../docs/test-results/linux-player/results.json)、[docs/test-results/linux-player/focused\.tap\.gz](../docs/test-results/linux-player/focused.tap.gz) |
| 本机服务与适配 | **Player task and download ownership**；Reserve the shared task slot through verification and track an expiring download separately from the public job\. | 4 / 4 / 3 / 3 | [docs/test-results/linux-player/README\.md](../docs/test-results/linux-player/README.md)、[docs/test-results/linux-player/results\.json](../docs/test-results/linux-player/results.json)、[docs/test-results/linux-player/focused\.tap\.gz](../docs/test-results/linux-player/focused.tap.gz) |
| 本机服务与适配 | **Lese observation of standalone player tasks**；Resolve studio\.task\.standalone under studio\.task\.read and recheck the owner before returning the public task and receipt\. | 4 / 4 / 3 / 3 | [docs/test-results/linux-player/README\.md](../docs/test-results/linux-player/README.md)、[docs/test-results/linux-player/results\.json](../docs/test-results/linux-player/results.json)、[docs/test-results/linux-player/focused\.tap\.gz](../docs/test-results/linux-player/focused.tap.gz) |
| 交互与渲染 | **Standalone delivery review and download**；Offer player delivery for an eligible build, show source and inventory, follow phases and expose cancellation, retry and download\. | 4 / 4 / 3 / 3 | [docs/test-results/linux-player/README\.md](../docs/test-results/linux-player/README.md)、[docs/test-results/linux-player/results\.json](../docs/test-results/linux-player/results.json)、[docs/test-results/linux-player/focused\.tap\.gz](../docs/test-results/linux-player/focused.tap.gz) |

平台：Linux x86_64 source host, editor and CLI、Official Godot 4.7.2 Linux release template, OpenGL 3.3、LeseLang 0.5.1 worker for optional task observation。边界：Preparation accepts a registered frozen Godot assembly. It keeps author archives, editable generated projects and executable ZIPs separate.；The release uses sustained scheduling, the original assembly and its media, bundled Noto Sans CJK and four notices. The progress port is disabled.；Task, download and build identities are independent. The host owns export and cancellation. Lese can inspect the current job and its public receipt.；Two isolated Linux launches per game with font inspection plus one ordinary launch used software graphics and silent audio. The installed editor, persistent player saves and other targets require their own checks.；The project host stages large files under its build cache. Storage quota and filesystem capacity failures are terminal and produce no success receipt.。

下一步：Repeat delivery on the installed candidate and test storage ownership before adding persistent player saves.

<a id="core.history_migration"></a>
### Rust布局草稿、原子批次与撤销历史

`core.history_migration` · 共享核心 · 源码交付

入口：protocolVersion 1: layoutDraft.create / setPositions / undo / redo / reset / read / close

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **layout\_draft\.rs：权威位置与有界历史**；权威位置与100步撤销重做；32个有界会话、原子校验、no-op保留redo、基线dirty、reset与显式close；不含保存回执/未知结果判定。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json)、[docs/test-results/rust-layout-history/selection-browser/browser\.json](../docs/test-results/rust-layout-history/selection-browser/browser.json)、[docs/test-results/rust-layout-history/layout-browser/browser\.json](../docs/test-results/rust-layout-history/layout-browser/browser.json) |
| 可移植 JS 语义 | **scene-layout\.mjs / world-scene-update\.mjs：作者源适配与保存命令**；把作者声明适配为Rust草稿，镜像返回位置/状态并显式dispose；源文本、候选scene\.update与回读校验仍在JS。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json)、[docs/test-results/rust-layout-history/selection-browser/browser\.json](../docs/test-results/rust-layout-history/selection-browser/browser.json)、[docs/test-results/rust-layout-history/layout-browser/browser\.json](../docs/test-results/rust-layout-history/layout-browser/browser.json) |
| 交互与渲染 | **app-scene-layout\.js / app-scene-preview-canvas\.js**；界面调用Rust历史并显示状态，管理输入/选择/渲染；正常关闭、初始化失败和外部dialog关闭均释放会话。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-layout-history/results\.json](../docs/test-results/rust-layout-history/results.json)、[docs/test-results/rust-layout-history/selection-browser/browser\.json](../docs/test-results/rust-layout-history/selection-browser/browser.json)、[docs/test-results/rust-layout-history/layout-browser/browser\.json](../docs/test-results/rust-layout-history/layout-browser/browser.json) |

平台：Rust原生库/JSON-lines CLI与桌面浏览器WASM、移动资源准备不等于场景功能接入或设备验收。边界：独立LayoutDraft持有权威初始/当前位置、dirty和100步批次撤销重做；不包含作者文本或资源；原生线程/WASM实例各自最多32会话；每会话1–128角色、非空且最多128 UTF-8 bytes的ID；单调u64句柄不复用；无效批次与no-op不改变位置或清除redo；历史截断后仍与最初基线比较dirty；reset清除两个历史方向；JS适配器保留作者源并构造scene.update；保存阶段和错误分类已接独立Rust工作流，回执内容/摘要验证仍在JS；会话仅内存，close或模块销毁释放；不提供跨重启历史，也不改变当前Scene2D格式和actor数量限制；原生与WASM共享实现，产品浏览器走WASM；新版Tauri安装包和Android未验收。

下一步：稳定实例与逻辑分组的后代选择复用opaque key和现有批次历史；片段/空间层级及原生GUI与设备接入单独验收。

<a id="core.save_state_migration"></a>
### Rust布局检查、保存与未知结果工作流

`core.save_state_migration` · 共享核心 · 源码交付

入口：protocolVersion 1: layoutSave.read / invalidate / begin / resolve / refreshed

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **layout\_save\.rs：保存阶段、错误分类与请求令牌**；Rust独立保存状态机：begin门禁、检查/保存/核对、错误分类、请求归属、刷新终态；随草稿释放。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-layout-save/results\.json](../docs/test-results/rust-layout-save/results.json)、[docs/test-results/rust-layout-save/layout-browser/browser\.json](../docs/test-results/rust-layout-save/layout-browser/browser.json)、[docs/test-results/rust-layout-save/selection-browser/browser\.json](../docs/test-results/rust-layout-save/selection-browser/browser.json) |
| 可移植 JS 语义 | **scene-layout\.mjs / world-scene-update\.mjs：作者源适配与保存命令**；源适配器缓存Rust保存快照；生成已审阅请求，保留作者源和修订，显式释放。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-layout-save/results\.json](../docs/test-results/rust-layout-save/results.json)、[docs/test-results/rust-layout-save/layout-browser/browser\.json](../docs/test-results/rust-layout-save/layout-browser/browser.json)、[docs/test-results/rust-layout-save/selection-browser/browser\.json](../docs/test-results/rust-layout-save/selection-browser/browser.json) |
| 交互与渲染 | **app-scene-layout\.js / app-scene-preview-canvas\.js**；输入与提示消费Rust状态，宿主执行HTTP/摘要/回读；每次await及finally检查异步归属，迟到响应无权解锁新操作。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-layout-save/results\.json](../docs/test-results/rust-layout-save/results.json)、[docs/test-results/rust-layout-save/layout-browser/browser\.json](../docs/test-results/rust-layout-save/layout-browser/browser.json)、[docs/test-results/rust-layout-save/selection-browser/browser\.json](../docs/test-results/rust-layout-save/selection-browser/browser.json) |
| 可移植 JS 语义 | **studio-core\.mjs**；保存操作独立域分派，严格验证phase/flags/requestId信封，错误核心响应不进入业务。 | 4 / 4 / 3 / 3 | [docs/test-results/rust-layout-save/results\.json](../docs/test-results/rust-layout-save/results.json)、[docs/test-results/rust-layout-save/layout-browser/browser\.json](../docs/test-results/rust-layout-save/layout-browser/browser.json)、[docs/test-results/rust-layout-save/selection-browser/browser\.json](../docs/test-results/rust-layout-save/selection-browser/browser.json) |

平台：Rust原生库/JSON-lines CLI与Linux本机浏览器WASM、新Tauri窗口与Android未验收/未接入。边界：独立LayoutSaveWorkflow与位置草稿共享生命周期，Rust管理阶段、错误分类、请求令牌、审阅失效和重复写入门禁；关闭/重开或新请求的迟到完成不能改变当前会话；确认保存后的刷新失败仍保持已保存；原文/回执内容与摘要校验、World双读与源读取、HTTP和实际scene.update事务仍在JS宿主适配；本地令牌不是服务器幂等键；会话仅内存；没有跨重启恢复，也不迁移作者正文或持久事务到纯核心。

下一步：沿现有来源模型推进语义下沉；独立实例继续复用保存工作流，补原生安装产物与目标WebView验收。

<a id="core.semantic_migration"></a>
### 解析、字段与 World 规划下沉 Rust

`core.semantic_migration` · 共享核心 · 规划中

入口：共享Rust路线：来源模型 → 字段／投影／World规划

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **解析、字段与 World 规划下沉 Rust（未实现）**；The broader parsing and World planning move is still planned\. See b1075 and b1076 for two bounded, implemented rules\. | 1 / 0 / — / 0 | [docs/ROADMAP\.md](../docs/ROADMAP.md)、[docs/ARCHITECTURE\.md](../docs/ARCHITECTURE.md) |

平台：规划未接入产品。边界：JS来源索引、完整场景模型、投影继承及计划接口已分离；这些完整语义与World规划尚未迁Rust。源码布局所需的严格结构检查与坐标补丁已单独落地为scene.source_layout，不代表本目标完成。；不得新建与作者原文竞争的属性数据库；Source 0.4.8 resolves instance field origins and compares saved scene reviews in Rust. See scene.source_model and build.selected_review for these two operations. Full World and build planning remain open.。

下一步：在已有Rust源码检查/数值补丁上继续逐条迁移完整语义，保留源范围、BOM/换行、UUID与事务边界，并删除被替代实现。

<a id="world.mixed_changeset"></a>
### 通用混合 ChangeSet

`world.mixed_changeset` · 语义与投影 · 规划中

入口：未来统一语义事务

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **通用混合 ChangeSet（未实现）**；规划占位，尚无生产实现；当前changeset\.apply仅现有对象属性修改 | 1 / 0 / — / 0 | [docs/ROADMAP\.md](../docs/ROADMAP.md)、[docs/WORLD\_TRANSACTIONS\.md](../docs/WORLD_TRANSACTIONS.md) |

平台：规划未接入产品。边界：当前changeset.apply仅现有对象属性修改；创建、关系、资源绑定不能混为一个通用批次。

下一步：先定义混合动作的提交／回滚、预览和读取屏障。

<a id="behavior.csharp_deferred"></a>
### C# 行为后端（暂缓）

`behavior.csharp_deferred` · 运行后端与演进 · 暂缓

入口：近期优先GDScript与Rust，C#暂缓

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **C\# 行为后端（暂缓）（未实现）**；规划占位，尚无生产实现；没有产品C\#行为适配器 | 1 / 0 / — / 0 | [docs/PROJECT\_BUILD\.md](../docs/PROJECT_BUILD.md)、[docs/ROADMAP\.md](../docs/ROADMAP.md) |

平台：规划未接入产品。边界：没有产品C#行为适配器；不新增.NET工具链作为Studio运行前提。

下一步：仅在明确需求和工具链成本可接受时重评，不列近期前置依赖。

<a id="maintenance.legacy_tools"></a>
### 旧作品专用维护脚本

`maintenance.legacy_tools` · 验证与交付 · 历史能力

入口：历史CLI工具，非通用工程创建入口

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 验证与维护 | **旧作品专用维护脚本（历史限定）**；历史维护入口，仅静态追溯；不纳入通用编辑核心。 | — / 1 / — / — | [docs/FUNCTION\_NETWORK\.md](../docs/FUNCTION_NETWORK.md)、[scripts/README\.md](../scripts/README.md) |

平台：历史Node/Python/Shell CLI；非新建通用工程入口。边界：保留历史作品专用脚本；不适用于任意新工程；本轮只核对历史目录，不声称新工作流经过运行验收。

下一步：新增通用能力应走项目定义/模板机制，历史脚本仅显式指定样例使用。

<a id="scene.source_model"></a>
### 场景来源模型与修订守护的原文定位

`scene.source_model` · 场景与构建 · 源码交付

入口：Scene preview → choose an instance → inspect a field or its width and height → open the verified source

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **json-source\.mjs / scene-model\.mjs / build-plan\.mjs**；Build Scene2D models and source ranges from original documents\. The host keeps numeric values and validates the result of the optional Rust field resolver\. | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-model/results\.json](../docs/test-results/scene-source-model/results.json)、[docs/test-results/scene-source-model/packaged-resources\.json](../docs/test-results/scene-source-model/packaged-resources.json)、[docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；携带位置到真实原文编辑器；保存态读盘核对修订，草稿分支只核对当前编辑文本hash/会话并移动光标，二者都保护dirty内容与异步所有权。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-model/results\.json](../docs/test-results/scene-source-model/results.json)、[docs/test-results/scene-source-model/browser-verified/browser\.json](../docs/test-results/scene-source-model/browser-verified/browser.json)、[docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json) |
| 本机服务与适配 | **node-build-snapshot\.mjs / project-build\.mjs**；保存态从同一冻结观察返回来源附加信息且旧快照兼容；独立draft观察绑定草稿正文hash，二者不可混用来源与编辑前提。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-model/results\.json](../docs/test-results/scene-source-model/results.json)、[docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json)、[docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json) |
| 本机服务与适配 | **scene-preview-service\.mjs**；预览转发各自捕获来源；草稿成功/失败带独立修订，资源错误仍指向实际字段；保存态来源/缓存行为保持。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-model/results\.json](../docs/test-results/scene-source-model/results.json)、[docs/test-results/scene-source-model/browser-verified/browser\.json](../docs/test-results/scene-source-model/browser-verified/browser.json)、[docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json) |
| 共享 Rust 核心 | **Scene2D occurrence field origins**；Resolve source ownership and custom mapping keys once per scene using typed presence flags\. Keep original text, numeric values and coordinates in the host\. | 4 / 4 / 4 / 3 | [docs/test-results/native-scene-review/preview-fields\.json](../docs/test-results/native-scene-review/preview-fields.json)、[docs/test-results/native-scene-review/native-axes\.json](../docs/test-results/native-scene-review/native-axes.json)、[docs/test-results/native-scene-review/field-visit\.json\.gz](../docs/test-results/native-scene-review/field-visit.json.gz) |

平台：Linux本机编辑服务、新版Tauri窗口和Android未验收/未接入。边界：Scene2D v1/v2/v3来源与计划拆分仍在可移植JS；v3逻辑组和组字段来源另见scene.groups_v3，空间层级与剧本语义未实现；JSON值由JSON.parse确定，CST只取UTF-16范围；上限8Mi单元/64层/100000值节点；运行拒绝解码后重复键；仅旧v1事务恢复保留最后键语义且无歧义范围，v2/v3恢复继续严格校验；来源和逻辑组侧带信息不进入冻结构建计划；v3作者文本仍进入快照，过期、近似范围不选择，未保存草稿保留；新Tauri安装产物及Android设备未验收；单场景草稿来源可按原样hash在当前编辑器定位，坏草稿诊断与最后有效画面各保留自己的修订；不是将保存态来源强行映射到未保存文本。；0.0.8已交付配方预览复用来源模型并将生成位置重映射到recipe真实贡献项；仅导航，不授予覆盖或布局写入，具体范围见scene.composition。；In 0.4.8, Rust selects the source of eight instance fields. JavaScript preserves original values, validates the model and locates UTF-16 ranges. A composite inherited size opens the parent. Width and height each identify an exact token. One saved observation shares definition inspection across occurrences.。

下一步：为共享模板与单次放置覆盖明确写回目标和历史边界，保持已有来源修订守护及旧冻结构建快照。

<a id="scene.instances_v2"></a>
### Scene2D v2 独立实例与定义复用

`scene.instances_v2` · 场景与构建 · 源码交付

入口：创建场景 → 复制实例/调整顺序；旧场景 → 启用场景实例 → 预览/保存；场景预览、布局与构建

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **json-source\.mjs / scene-model\.mjs / build-plan\.mjs**；解析并验证v2实例唯一性、定义依赖和有效字段；按场景版本发射模型/计划，保持v1兼容。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[docs/test-results/release-0\.4\.8/source-membership\.json](../docs/test-results/release-0.4.8/source-membership.json) |
| 可移植 JS 语义 | **scene-identity\.mjs：实例/定义身份选择**；共享实例身份选择；各宿主以稳定实例为交互/草稿键，定义UUID继续用于登记/资源依赖。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json)、[docs/test-results/scene-instances/packaged-resources\.json](../docs/test-results/scene-instances/packaged-resources.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **world-scene-create\.mjs / world-scene-update\.mjs 等**；保真编辑按实例匹配原文，显式v1升级与v2降级保护；定义/资源登记依赖去重。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[scripts/tests/scene-instances\.test\.mjs](../scripts/tests/scene-instances.test.mjs) |
| 存储与事务 | **world-transactions\.mjs**；复用既有两文件创建/更新事务及恢复守护，不引入实例登记文件或新事务协议。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[scripts/tests/scene-instances\.test\.mjs](../scripts/tests/scene-instances.test.mjs) |
| 交互与渲染 | **app-scene-create\.js**；新建v2、显式升级旧场景、复制新身份与排序；关联定义可复用，预览保存后才写作者文件。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json)、[docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-scene-preview\.js / app-scene-preview-canvas\.js**；预览、画布与来源按钮按实例选择，定义链接保持objectId，拒绝缺失/重复身份的v2响应。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[docs/test-results/project-architecture/README\.md](../docs/test-results/project-architecture/README.md) |
| 交互与渲染 | **app-scene-layout\.js / app-scene-preview-canvas\.js**；实例多选、位置输入、撤销/重做与显式保存；布局视图不合并共享定义的多个实例。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json)、[docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **scene-layout\.mjs / world-scene-update\.mjs：作者源适配与保存命令**；只在JS到既有Rust协议边界映射实例键；原声明objectId和instanceId原样保留，不宣称新增Rust实例语义。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json)、[docs/test-results/scene-instances/packaged-resources\.json](../docs/test-results/scene-instances/packaged-resources.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-build-snapshot\.mjs / project-build\.mjs**；同次冻结观察生成v2计划，素材按资源UUID去重；来源侧带信息按实例匹配，外层snapshot仍为1。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/scene-instances/runtime-review-tests\.log](../docs/test-results/scene-instances/runtime-review-tests.log)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **scene-preview-service\.mjs**；返回与计划相同的预览版本及每个实例来源；同次捕获按资源UUID去重，预览关闭/取消界限不变。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/browser/browser\.json](../docs/test-results/scene-instances/browser/browser.json)、[docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 执行后端 | **godot4-dispatch\.mjs / godot4-instances\.mjs / runtime-v2\.gd**；v2独立节点、protocol2及map2配对实例/定义；旧v1生成器字节冻结，诊断在展开前受容量和长度限制。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/runtime-review-tests\.log](../docs/test-results/scene-instances/runtime-review-tests.log)、[docs/test-results/scene-instances/packaged-resources\.json](../docs/test-results/scene-instances/packaged-resources.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 本机服务与适配 | **node-project-build\.mjs**；冻结快照重建后严格匹配计划、适配器协议/摘要和生成文件，再创建独立运行副本。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-instances/runtime-review-tests\.log](../docs/test-results/scene-instances/runtime-review-tests.log)、[docs/test-results/scene-instances/results\.json](../docs/test-results/scene-instances/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：Linux本机编辑服务、Chrome和真实Godot4、桌面/移动离线资源准备；新Tauri安装包与Android场景功能未验收/未接入。边界：作者Scene2D v2对应模型/构建计划第2版；instanceId是场景内稳定UUID，objectId仍引用已登记定义；演员数组始终为1–128个且决定绘制顺序；新建默认v2；v1显式升级经预览保存，关闭草稿不升级；禁止通过scene.update降级丢弃实例身份；复制生成新UUID，重排/位置覆盖独立；来源、选择、布局历史、事务恢复和迁移保留实例身份，资源/定义依赖去重；Rust几何/历史协议保持不变；JS将实例ID映射为opaque布局键，完整模型/事务写回/关系登记仍JS，source-only严格结构与数值补丁另由Rust执行；旧v1计划、快照、生成文件及后端摘要保持；v2运行协议/来源映射携带实例与定义双身份，导入诊断最多256条、每条4096字符；v3持久逻辑分组另见scene.groups_v3；没有空间父子变换、片段展开、剧本事件或任意作者脚本；源码/资源准备及Linux浏览器/Godot验证不等于Tauri安装或Android设备验收。

下一步：沿已实现的逻辑分组继续定义复用片段，明确展开来源、批量编辑及跨文件提交边界。

<a id="scene.groups_v3"></a>
### Scene2D v3 逻辑分组、共享大纲与后代选择

`scene.groups_v3` · 场景与构建 · 源码交付

入口：编辑场景 → 启用场景分组 → 组名/父组/实例归属；场景预览和布局 → 大纲搜索/折叠/选择后代

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-groups\.mjs：逻辑组验证与可查询大纲**；组拓扑、成员和深度/数量规则；按源顺序产生可查询大纲及后代实例选择。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/scene-groups/browser-final/browser\.json](../docs/test-results/scene-groups/browser-final/browser.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **scene-structure\.mjs：分组侧带与实例归属校验**；明确sceneStructure侧带契约，校验组与完整实例归属；不向plan2传递编辑器组织字段。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/scene-groups/packaged-resources\.json](../docs/test-results/scene-groups/packaged-resources.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **json-source\.mjs / scene-model\.mjs / build-plan\.mjs**；读取作者v3与组字段来源，model3编译plan2；旧模型、计划和严格恢复规则保持。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[docs/test-results/release-0\.4\.8/source-membership\.json](../docs/test-results/release-0.4.8/source-membership.json) |
| 可移植 JS 语义 | **world-scene-create\.mjs / world-scene-update\.mjs 等**；无损编辑以groupId匹配组片段，允许显式升级、拒绝降级；组操作不新增定义/素材依赖。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[scripts/tests/scene-groups\.test\.mjs](../scripts/tests/scene-groups.test.mjs) |
| 存储与事务 | **world-transactions\.mjs**；复用创建5/更新8双文件事务，组拓扑与身份参与恢复验证；不创建组元数据文件。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/group-core-tests\.log](../docs/test-results/scene-groups/group-core-tests.log)、[docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-scene-create\.js**；显式启用组、组名/父组/归属编辑和空组删除；升级及写入均经预览保存。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/browser-final/browser\.json](../docs/test-results/scene-groups/browser-final/browser.json)、[docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-scene-outline\.js：预览和布局共享场景大纲**；预览与布局共享搜索/折叠树，组点击选择完整后代，祖先保留且选择不改变绘制次序。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/browser-final/browser\.json](../docs/test-results/scene-groups/browser-final/browser.json)、[docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 交互与渲染 | **app-scene-preview\.js / app-scene-preview-canvas\.js**；保存态或单场景草稿预览消费独立分组侧带；演员/图片按plan2源顺序渲染，草稿仅查看不进入图形编辑。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/browser-final/browser\.json](../docs/test-results/scene-groups/browser-final/browser.json)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json)、[docs/test-results/scene-draft-preview/browser-final-verified/browser\.json](../docs/test-results/scene-draft-preview/browser-final-verified/browser.json) |
| 交互与渲染 | **app-scene-layout\.js / app-scene-preview-canvas\.js**；组后代映射为现有实例多选和一次位置历史批次；保存保留作者组结构。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/browser-final/browser\.json](../docs/test-results/scene-groups/browser-final/browser.json)、[docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **scene-layout\.mjs / world-scene-update\.mjs：作者源适配与保存命令**；v3布局核对源声明与分组侧带，位置变化保留groups和groupId；Rust协议与实现未改。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[scripts/tests/scene-groups\.test\.mjs](../scripts/tests/scene-groups.test.mjs) |
| 本机服务与适配 | **node-build-snapshot\.mjs / project-build\.mjs**；保存态同次冻结观察返回组侧带和来源，snapshot原文保留v3而可执行计划仍为2；草稿分支只返回独立预览身份，不提供build-snapshot。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json) |
| 本机服务与适配 | **scene-preview-service\.mjs**；预览协议仍为2，独立sceneStructure传递保存态或草稿分组；草稿来源绑定自身hash，图片缓存和关闭限制保持。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/browser-final/browser\.json](../docs/test-results/scene-groups/browser-final/browser.json)、[docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log) |
| 本机服务与适配 | **node-project-build\.mjs**；现有冻结重放重建v3作者观察得到plan2，检查既有v2后端摘要及生成文件。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[docs/test-results/project-architecture/README\.md](../docs/test-results/project-architecture/README.md) |
| 执行后端 | **godot4-dispatch\.mjs / godot4-instances\.mjs / runtime-v2\.gd**；v3组结构编译后复用未改动v2生成器/协议，无组节点、空间继承或任意作者脚本。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-groups/results\.json](../docs/test-results/scene-groups/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json)、[scripts/tests/scene-group-runtime\.test\.mjs](../scripts/tests/scene-group-runtime.test.mjs) |

平台：Linux本机编辑服务、Chrome和真实Godot4、桌面/移动离线资源准备；新安装包和目标设备未验收。边界：作者schema3要求groups数组0–128个，groupId为稳定UUID且与实例身份分离；父组可省略，拒绝空值、循环、孤立引用和超过16层的树；分组只组织编辑器；实例position仍为绝对坐标，actors数组继续决定绘制顺序，没有父子变换、继承可见性或组运行节点；新场景仍默认v2，启用分组为显式草稿升级；保存前不迁移，禁止降级；删除组仅允许空组，重命名/重排/改父组不重建实例身份；共享纯规则构建大纲，搜索保留祖先且命中组包含后代；后代选择按原演员顺序映射为既有Rust布局批次；来源按groupId/instanceId定位；无损源变换、两文件事务恢复和依赖包迁移保留逻辑组，无单独组登记数据库；model3编译为plan2并去除actor.groupId；sceneStructure侧带供编辑器消费，v1/v2后端脚本及摘要、运行协议均保持不变；领域校验、树模型和原文变换仍在JS；不是Rust语义迁移，也不是空间层次/片段/剧本事件；新Tauri安装包及Android场景功能未验收/未接入；单场景v3草稿的组变化可只读预览，组后代位置可通过scene.source_layout应用回源码；不写组登记，组结构仍随普通保存持久化。。

下一步：实验scene.composition已用稳定组身份展开现有v3；后续接配方来源/覆盖编辑，空间父子变换与大规模场景性能单独验证。

<a id="scene.text_draft_preview"></a>
### 当前场景原文草稿的只读预览与精确定位

`scene.text_draft_preview` · 场景与构建 · 源码交付

入口：编辑已登记场景原文 → 构建与运行 → 场景预览 → 预览当前草稿；POST /api/scene-preview 的 draft 分支

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-draft-preview\.mjs：单场景只读源覆盖与重新投影**；验证单源128KiB请求与已登记路径/磁盘基线；只覆盖克隆正文和SHA-256，再派生投影，保留关系/资源登记并拒绝未登记依赖。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **json-source\.mjs / scene-model\.mjs / build-plan\.mjs**；复用v1/v2/v3语义与严格源范围，将草稿来源hash带入诊断与组侧带；不经会改写作者原文的保存规划。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |
| 可移植 JS 语义 | **scene-preview-contract\.mjs**；预览路由与128KiB草稿源预算共用可移植契约；最坏JSON转义仍留在既有HTTP全包限制内，保存态请求保持兼容。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log)、[docs/test-results/scene-draft-preview/http\.log](../docs/test-results/scene-draft-preview/http.log)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json) |
| 本机服务与适配 | **node-build-snapshot\.mjs / project-build\.mjs**；独立captureSceneDraftPreview复用围栏/双读/图片hash冻结；生成域分离预览身份，排除可执行快照和编辑前提；captureBuildSnapshot继续只读磁盘。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log)、[docs/test-results/scene-draft-preview/http\.log](../docs/test-results/scene-draft-preview/http.log)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json) |
| 本机服务与适配 | **scene-preview-service\.mjs**；区分保存态与严格draft分支；沿用本机鉴权、串行取消及两份/128MiB/TTL资源边界，409基线冲突和诊断保留草稿修订，禁止sceneEditing。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-draft-preview/backend\.log](../docs/test-results/scene-draft-preview/backend.log)、[docs/test-results/scene-draft-preview/http\.log](../docs/test-results/scene-draft-preview/http.log)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json) |
| 交互与渲染 | **app-scene-preview\.js / app-scene-preview-canvas\.js**；显式预览草稿、独立来源提示和图形写入门禁；请求/解码原子替换，失败保留最后画面；同scene关闭编辑重开保留一份有界画面并释放服务器资源。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json)、[docs/test-results/scene-draft-preview/browser-final-verified/browser\.json](../docs/test-results/scene-draft-preview/browser-final-verified/browser.json)、[docs/test-results/scene-source-layout/results\.json](../docs/test-results/scene-source-layout/results.json) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；从当前场景编辑器提取原样草稿和磁盘基线hash；来源导航核对草稿hash、会话与内容后只移动选区，迟到结果/不匹配修订不覆盖编辑内容。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-draft-preview/host-ui\.log](../docs/test-results/scene-draft-preview/host-ui.log)、[docs/test-results/scene-draft-preview/results\.json](../docs/test-results/scene-draft-preview/results.json)、[docs/test-results/scene-draft-preview/browser-final-verified/browser\.json](../docs/test-results/scene-draft-preview/browser-final-verified/browser.json) |
| 可移植 JS 语义 | **Scene draft observation before asynchronous work**；Validate bounded text, source revision and relative path\. Keep these values stable across the previous request, deferred loading and digest work\. | 4 / 4 / 4 / 3 | [docs/test-results/snapshot-boundaries/README\.md](../docs/test-results/snapshot-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux本机编辑服务与Chrome；真实HTTP、宿主编辑器和浏览器验收范围见当前报告、新Tauri安装产物及Android场景预览未验收/未接入。边界：仅当前已登记场景的一份原文草稿，UTF-8最多128 KiB；严格sceneId/sourcePath/baseSourceRevision/content契约，孤立代理字符、额外字段和超限请求拒绝，HTTP整体请求仍受既有1 MiB限制；以磁盘SHA-256修订为基线，替换克隆观察中的场景正文和源修订后重新派生World投影；角色/投影/素材及关系绑定继续使用已保存登记，缺失或未关联依赖只诊断，不写正文或metadata；草稿身份与构建快照分域；来源按原样BOM/CRLF/Unicode正文hash绑定，返回draft修订与v3组织侧带，不返回sceneEditing或可执行build-snapshot，不创建构建任务或缓存；有效结果原子替换；错误、外部基线冲突或迟到响应保留最后有效画面和来源修订。同一场景可关闭预览、编辑原文、重开自动预览草稿；关闭释放服务端资源，仅保留一份有界解码画面，换场景/失去能力/销毁清理；精确来源定位只校验当前编辑器草稿并移动光标；原文变化、近似范围、场景切换和异步所有权失效均保留内容。投影来源继续走保存态来源路径；草稿预览不授予图形场景表单或World布局保存；来源仍与当前源码一致时可进入独立scene.source_layout本地坐标回写。构建只捕获保存输入，即使传入未知draft选项也不会构建草稿。；只读覆盖与重新投影仍是JS；宿主冻结、HTTP和浏览器渲染分别负责I/O与界面。完整场景/投影语义未下沉Rust，没有多文件原子保存或完整剧本系统；单场景源码坐标回写另列scene.source_layout，新Tauri安装产物和Android场景功能未验收/未接入。；当前草稿为配方时走scene.composition的专用只读模型；来源贡献可导航，仍不允许scene.source_layout回写生成坐标。。

下一步：在已接入的单场景坐标回写上明确跨视图历史、多文件片段来源与提交边界；目标设备另行验收。

<a id="scene.source_layout"></a>
### 当前源码草稿的布局调整与精确回写

`scene.source_layout` · 场景与构建 · 源码交付

入口：源码模式编辑已登记场景 → 预览当前草稿 → 调整草稿布局 → 预览布局修改 → 应用到文本草稿 → 主编辑器普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-source-layout\.mjs / scene-layout\.mjs：源码桥接、预览守护与共用Rust几何会话**；将源码交给Rust检查并请求精确补丁，JS只解码及匹配有效preview、来源hash/基线与v3侧带；prepare重算候选，宿主仍须await后owner核验。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-layout/engine-final\.log](../docs/test-results/scene-source-layout/engine-final.log)、[docs/test-results/scene-source-layout/results\.json](../docs/test-results/scene-source-layout/results.json)、[docs/test-results/scene-source-layout/app-check-verified\.log](../docs/test-results/scene-source-layout/app-check-verified.log) |
| 共享 Rust 核心 | **layout\_draft\.rs：权威位置与有界历史**；复用未改动LayoutDraft持有位置与100批次undo/redo；本地源码会话与保存态会话隔离，共享有界32槽位与dispose边界。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-layout/engine-final\.log](../docs/test-results/scene-source-layout/engine-final.log)、[docs/test-results/scene-source-layout/results\.json](../docs/test-results/scene-source-layout/results.json)、[docs/test-results/scene-source-layout/app-check-verified\.log](../docs/test-results/scene-source-layout/app-check-verified.log) |
| 交互与渲染 | **app-scene-layout\.js / app-scene-preview-canvas\.js**；共用画布/选择与几何操作，source-mode审阅并应用完整proposal；本地pending不设置World busy，取消保留文本，成功刷新草稿。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-layout/results\.json](../docs/test-results/scene-source-layout/results.json)、[docs/test-results/scene-source-layout/app-check-verified\.log](../docs/test-results/scene-source-layout/app-check-verified.log)、[docs/test-results/scene-source-layout/browser-render/browser\.json](../docs/test-results/scene-source-layout/browser-render/browser.json) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；源码模式提取并校验当前scene注册/path/session/token/baseline/全文；prepare后再次核验owner，应用到内存且不重置保存版本。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-layout/results\.json](../docs/test-results/scene-source-layout/results.json)、[docs/test-results/scene-source-layout/app-check-verified\.log](../docs/test-results/scene-source-layout/app-check-verified.log)、[docs/test-results/scene-source-layout/browser-render/browser\.json](../docs/test-results/scene-source-layout/browser-render/browser.json) |
| 交互与渲染 | **app-scene-preview\.js / app-scene-preview-canvas\.js**；来源一致的有效草稿显示独立调整入口；旧画面/错误/切scene不能授予写回，应用成功继续草稿刷新而非保存态invalidate。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-layout/results\.json](../docs/test-results/scene-source-layout/results.json)、[docs/test-results/scene-source-layout/app-check-verified\.log](../docs/test-results/scene-source-layout/app-check-verified.log)、[docs/test-results/scene-source-layout/browser-render/browser\.json](../docs/test-results/scene-source-layout/browser-render/browser.json) |
| 构建与分发 | **prepare\.mjs**；移动离线资源携带同一Rust source核心与桥接；通用解析及完整模型仍JS，保留原YAML vendor与后端json-source重定位，不提供Android场景入口。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-source-layout/results\.json](../docs/test-results/scene-source-layout/results.json)、[docs/test-results/scene-source-layout/app-check-verified\.log](../docs/test-results/scene-source-layout/app-check-verified.log)、[docs/test-results/scene-source-layout/packaged-resources\.json](../docs/test-results/scene-source-layout/packaged-resources.json) |
| 共享 Rust 核心 | **scene\_source\.rs：无状态严格JSON与精确坐标token补丁**；Rust对源码执行严格JSON/身份/位置/组检查，以原UTF-8 token范围生成仅坐标补丁；无状态、无持久化、无几何会话副作用，完整Scene2DModel另由JS验证。 | 4 / 4 / 4 / 3 | [docs/test-results/rust-scene-source/results\.json](../docs/test-results/rust-scene-source/results.json)、[docs/test-results/rust-scene-source/packaged-resources\.json](../docs/test-results/rust-scene-source/packaged-resources.json)、[docs/test-results/release-0\.0\.7/results\.json](../docs/test-results/release-0.0.7/results.json) |

平台：Linux本机编辑服务与Chrome；真实业务与回归范围见本轮报告、桌面/移动离线资源与隔离模块运行通过；新版Tauri安装窗口和Android场景功能未验收/未接入。边界：仅当前已登记场景的源码模式；v1/v2/v3及1–128实例，原文前后均限128KiB UTF-8，不支持新建未登记文档、字段/分段模式或跨文档写回；草稿预览的path、保存基线、SHA-256、schema、实例身份/顺序/位置与v3侧带必须一致；错误草稿保留的旧画面无回写权限；共用Rust几何与LayoutDraft的100批次历史及32会话表；新增stateless sceneSource.inspect/patch不占用草稿槽位，source-only对象仍不暴露command/beginSave或World保存前提。旧几何/历史/保存操作和场景后端不变。；Rust严格扫描JSON并检查v1/v2/v3身份/坐标与组关系，按UTF-8字节范围仅替换变化position的数值token；前后128KiB、64层/100000值节点、128实例/组及16层组关系。BOM/CRLF、未改指数/负零/转义及其他原文保留，decoded重复键/字面孤立代理字符/伪造候选拒绝。；完整候选审阅后由宿主复查sceneId、path、会话/token、摘要、编辑会话基线和原文，再写编辑器内存；hash返回后再次检查归属，取消/失败保留草稿；应用不读写磁盘，保留原文档保存版本；外部文件变化仍可本地应用，之后预览/普通保存各自按原基线拒绝过期结果或覆盖。dirty按编辑器基线比较；不调用scene.update、不修改metadata/素材/OC/投影或创建构建任务；只有本次布局会话的局部undo；没有跨源码/表单/布局统一历史、跨重启布局恢复、多文件事务或剧本/空间变换。本版为源码交付，新安装产物/设备未验收；JS只负责本切片的解码、预览元数据与hash/owner；完整Scene2DModel、投影继承、依赖/登记、来源导航及事务JSON/CST仍在JS。前端源码布局不再加载YAML，也无JS补丁回退；旧WASM缺少源码能力时保留旧布局操作并拒绝新源操作。。

下一步：复用片段已另列scene.composition实验；源码补丁仍只改当前普通场景，配方覆盖写回、跨文件提交与跨视图历史须独立契约。

<a id="scene.composition"></a>
### 文件内场景片段、配方预览、单实例覆盖与迁移实验

`scene.composition` · 场景与构建 · 源码交付

入口：普通已登记JSON源码编辑/保存与资源包；保存/草稿配方预览、贡献导航及当前源码的单实例覆盖对话框；scene:compose只读CLI

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\.rs：无状态文件内片段组合**；纯Rust检查并展开recipe，明确声明/展开上限及稳定映射，输出既有v3和无宿主来源指针；不接World或文件。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition/results\.json](../docs/test-results/scene-composition/results.json)、[docs/test-results/scene-composition/packaged-resources\.json](../docs/test-results/scene-composition/packaged-resources.json)、[docs/test-results/scene-composition-workflow/results\.json](../docs/test-results/scene-composition-workflow/results.json) |
| 可移植 JS 语义 | **scene-composition\.mjs / studio-core\.mjs：可移植组合调用与响应守护**；同步调用Rust组合/独立可选覆盖补丁；校验来源归属、唯一目标语义与真实有序changedPaths，并重新严格展开回执。坏回执关闭runtime；缺patch能力保留旧域，无JS算法回退。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition/results\.json](../docs/test-results/scene-composition/results.json)、[docs/test-results/scene-composition/packaged-resources\.json](../docs/test-results/scene-composition/packaged-resources.json)、[docs/test-results/scene-composition-workflow/results\.json](../docs/test-results/scene-composition-workflow/results.json) |
| 本机服务与适配 | **scene-compose\.mjs：独立文件/已登记快照的只读JSON输出**；有界独立文件或已登记World快照，核对可选源修订与全部声明依赖；输出scene或带原字节摘要/origin的bundle，不写/注册/构建作品。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition/results\.json](../docs/test-results/scene-composition/results.json)、[docs/test-results/scene-composition/packaged-resources\.json](../docs/test-results/scene-composition/packaged-resources.json)、[docs/test-results/scene-composition-workflow/results\.json](../docs/test-results/scene-composition-workflow/results.json) |
| 可移植 JS 语义 | **scene-composition-document\.mjs：配方文档识别与源码派生依赖**；普通文档顶层格式识别，复用Rust校验并从全部模板/覆盖只读派生对象与图片依赖；分类和引用检查不写元数据、不复制组合算法。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-workflow/results\.json](../docs/test-results/scene-composition-workflow/results.json)、[docs/test-results/scene-composition-workflow/packaged-resources\.json](../docs/test-results/scene-composition-workflow/packaged-resources.json)、[docs/test-results/scene-composition-workflow/browser/browser\.json](../docs/test-results/scene-composition-workflow/browser/browser.json) |
| 本机服务与适配 | **resource-package-service\.mjs / resource-package-export\.mjs 等**；资源包目录合并源码派生边和原文指纹；读包/导入重新检查真实recipe与分类/requirements完整性、目标现存来源；保留已有持久导入机制。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-workflow/results\.json](../docs/test-results/scene-composition-workflow/results.json)、[docs/test-results/scene-composition-workflow/packaged-resources\.json](../docs/test-results/scene-composition-workflow/packaged-resources.json)、[docs/test-results/scene-composition-workflow/browser/browser\.json](../docs/test-results/scene-composition-workflow/browser/browser.json) |
| 可移植 JS 语义 | **scene-composition-preview\.mjs：只读展开模型与贡献来源映射**；合并临时派生与作者依赖，复用v3模型并把场景/诊断/字段映射配方原字节；保留投影来源，不输出synthetic观察或写权限。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-preview/browser/browser\.json](../docs/test-results/scene-composition-preview/browser/browser.json)、[docs/test-results/scene-composition-preview/results\.json](../docs/test-results/scene-composition-preview/results.json)、[docs/test-results/scene-composition-preview/packaged-resources\.json](../docs/test-results/scene-composition-preview/packaged-resources.json) |
| 本机服务与适配 | **node-build-snapshot\.mjs / project-build\.mjs**；保存/草稿配方捕获使用原源fence及冻结图片，独立预览身份无build snapshot；原captureBuildSnapshot继续只处理已登记Scene2D。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-preview/browser/browser\.json](../docs/test-results/scene-composition-preview/browser/browser.json)、[docs/test-results/scene-composition-preview/results\.json](../docs/test-results/scene-composition-preview/results.json)、[docs/test-results/scene-composition-preview/packaged-resources\.json](../docs/test-results/scene-composition-preview/packaged-resources.json) |
| 本机服务与适配 | **scene-preview-service\.mjs**；HTTP预览保留配方元数据、真实来源和组织大纲，资源缓存/摘要/释放沿旧规则；拒绝把配方响应变成sceneEditing。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-preview/browser/browser\.json](../docs/test-results/scene-composition-preview/browser/browser.json)、[docs/test-results/scene-composition-preview/results\.json](../docs/test-results/scene-composition-preview/results.json)、[docs/test-results/scene-composition-preview/packaged-resources\.json](../docs/test-results/scene-composition-preview/packaged-resources.json) |
| 本机服务与适配 | **project-build-service\.mjs / build-process\.mjs 等**；状态分别列可构建Scene2D与可预览配方；不因普通recipe文档启动后端任务，缺Godot时仍提供本机静态预览。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-preview/browser/browser\.json](../docs/test-results/scene-composition-preview/browser/browser.json)、[docs/test-results/scene-composition-preview/results\.json](../docs/test-results/scene-composition-preview/results.json)、[docs/test-results/scene-composition-preview/packaged-resources\.json](../docs/test-results/scene-composition-preview/packaged-resources.json) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；画布/大纲与贡献导航保留dirty/修订；普通Scene2D写入和构建入口关闭，独立覆盖入口需当前源码身份/能力。父控制器验证候选并传live守护，主编辑器复核提案后仅替换同一原文草稿。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-preview/browser/browser\.json](../docs/test-results/scene-composition-preview/browser/browser.json)、[docs/test-results/scene-composition-preview/results\.json](../docs/test-results/scene-composition-preview/results.json)、[docs/test-results/scene-composition-preview/packaged-resources\.json](../docs/test-results/scene-composition-preview/packaged-resources.json) |
| 共享 Rust 核心 | **scene\_composition\_patch\.rs：稳定目标的六字段保真覆盖补丁**；严格校验整份配方后按稳定目标生成保真六字段set补丁，前后展开/预算均检查；不改共享片段/其他放置/身份，不创建会话或执行I/O。 | 4 / 3 / 4 / 3 | [docs/test-results/scene-composition-overrides/core-bridge\.log](../docs/test-results/scene-composition-overrides/core-bridge.log)、[docs/test-results/scene-composition-overrides/results\.json](../docs/test-results/scene-composition-overrides/results.json)、[docs/test-results/scene-composition-overrides/packaged-resources\.json](../docs/test-results/scene-composition-overrides/packaged-resources.json) |
| 可移植 JS 语义 | **scene-composition-overrides\.mjs：绑定原文与预览的覆盖提案及复核**；从当前源与真实预览派生局部编辑状态；提案只包含实际改值，prepare重验hash/目标与精确核心输出，异步前分离输入，无保存副作用。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-overrides/results\.json](../docs/test-results/scene-composition-overrides/results.json)、[docs/test-results/scene-composition-overrides/packaged-resources\.json](../docs/test-results/scene-composition-overrides/packaged-resources.json)、[docs/test-results/scene-composition-overrides/browser/browser\.json](../docs/test-results/scene-composition-overrides/browser/browser.json) |
| 交互与渲染 | **app-scene-composition-overrides\.js：实例覆盖检查与草稿应用对话框**；单实例表单→完整候选检查/审阅→live守护的显式内存应用；原文/保存基线保持，普通保存负责磁盘；取消/过期/迟到不写。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-overrides/results\.json](../docs/test-results/scene-composition-overrides/results.json)、[docs/test-results/scene-composition-overrides/packaged-resources\.json](../docs/test-results/scene-composition-overrides/packaged-resources.json)、[docs/test-results/scene-composition-overrides/browser/browser\.json](../docs/test-results/scene-composition-overrides/browser/browser.json) |

平台：Linux本机编辑服务与Chrome配方预览/局部覆盖原文草稿；Node只读CLI/资源包；共享Rust原生/WASM展开与保真补丁、实际打包资源隔离检查与安装/Android设备范围按本轮报告区分。边界：0.0.8源码实验性功能：recipe v1复用普通已登记.json文档与原编辑/保存/冲突；workspace v2/v3配方可只读预览，不新增项目类型、World/journal命令、workspace/Scene2D/运行协议。；配方1–32片段，各含演员及逻辑组；1–128次放置，显式local key→UUID完整映射；声明与展开分别限128演员/128组及16层，重排不改身份。；放置先合并白名单覆盖再应用位置偏移，越界整批拒绝；继承字段省略与imageResourceId:null区分，覆盖不改变定义/身份/分组/继承开关。；Rust严格JSON/重复键/形状/引用/身份/覆盖/预算检查；无状态无I/O，不使用32槽布局会话。原生和WASM共用，不分配或散列生成UUID。；来源sidecar记录模板/放置/身份及贡献JSON Pointer；CLI保留原字节SHA-256，登记模式增加objectId/sourcePath/worldId/worldRevision来源；不授予World/sceneEditing权限。；当前顶层format选择配方工作流，删除后回归普通JSON；Rust校验后从全部模板/覆盖派生对象/图片依赖，含unused/被覆盖项，null忽略；不按文件名猜、不自动写metadata。；配方依赖合并作者已有关系，导出闭包与读包/导入重验实际字节；依赖必须正确列入documents/assets或有指纹requirements，目标同UUID不能补清单漏项；投影闭包沿旧规则。；未完成原文可普通保存和完整备份，无效配方不能展开/选择式打包；生成v3经已有scene.create单独登记，编辑它不会回写配方。；保存态与当前单文档草稿先复用原观察/修订守护，内部克隆展开为v3并合并派生和手工依赖；完整模型/投影/图片规则共用，内部观察不返回、不持久化。；配方标题/画布/背景、演员/组声明和诊断映射实际原文；多贡献主位置近似，template/override/offset/identity各可精确导航。继承尺寸/图片继续指向投影，旧revision不能误选新文本。；独立预览身份绑定配方原文/World修订与冻结图片，不返回sceneEditing或执行snapshot；配方从构建Scene2D清单分离，Scene2D表单/拖动/草稿布局不接生成坐标。；单实例覆盖仅对当前同路径/摘要/保存基线源码会话开放；独立Rust可选操作按placementId+actorKey设置六字段，前后128KiB/完整展开校验，保留其余原始字节，未改字段保留继承。；提案与准备应用分离异步输入，桥接拒绝非目标语义/伪造路径/重复键回执；宿主检查完整模型/真实图片并复核live会话才改内存，实际保存复用普通编辑器冲突机制；取消/迟到/过期不改原草稿。；0.0.10源码纳入单实例六字段恢复、单/多位置画布、共享演员声明SET/恢复、整组offset，以及独立演员/放置/组织组/定义结构创作和定义重命名；九入口分离审批与局部历史，生成场景编辑不反向修改配方。空间层次、其他字段批次与跨视图历史仍未接入。；无嵌套/跨文件片段、通用表达式、脚本、组空间变换或多文件事务；没有新安装包、Tauri窗口或Android配方入口验收。。

下一步：在字段、位置及独立演员/放置/组/定义结构和重命名切片之后，分别定义空间层次与跨视图历史；嵌套/跨文件/多文件提交另立契约。

<a id="behavior.scene_runtime"></a>
### 场景实例的GDScript参数、信号与冻结迁移

`behavior.scene_runtime` · 场景与构建 · 源码交付

入口：已登记scene→behavior关系→JSON绑定清单/TXT源码→检查计划/构建/无头测试→行为事件与源诊断

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-behaviors\.mjs：严格清单、依赖与可移植绑定计划**；可移植显式绑定规则与plan3组合；保存语法和执行契约分开，不填World空字段。 | 4 / 4 / 4 / 3 | [docs/test-results/scene-behavior-runtime/results\.json](../docs/test-results/scene-behavior-runtime/results.json)、[docs/test-results/scene-behavior-runtime/packaged-resources\.json](../docs/test-results/scene-behavior-runtime/packaged-resources.json)、[docs/test-results/release-0\.0\.8/results\.json](../docs/test-results/release-0.0.8/results.json) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；复用保存态捕获与冻结回放，精确诊断范围来自冻结原文，服务仅返回计数和可信DTO。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-runtime/results\.json](../docs/test-results/scene-behavior-runtime/results.json)、[docs/test-results/scene-behavior-runtime/browser/browser\.json](../docs/test-results/scene-behavior-runtime/browser/browser.json)、[docs/test-results/scene-behavior-runtime/packaged-resources\.json](../docs/test-results/scene-behavior-runtime/packaged-resources.json) |
| 执行后端 | **godot4-behaviors\.mjs / behavior-runtime\.gd：独立Node参数/信号**；独立Node源码生成/编译、export与signal类型检查、可信身份及生命周期；不改旧生成字节。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-runtime/results\.json](../docs/test-results/scene-behavior-runtime/results.json)、[docs/test-results/scene-behavior-runtime/packaged-resources\.json](../docs/test-results/scene-behavior-runtime/packaged-resources.json)、[docs/test-results/release-0\.0\.8/results\.json](../docs/test-results/release-0.0.8/results.json) |
| 交互与渲染 | **app-project-build\.js**；行为数量/事件三语可读文本和源诊断，保留rawlog和任意文档草稿运行保护。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-runtime/results\.json](../docs/test-results/scene-behavior-runtime/results.json)、[docs/test-results/scene-behavior-runtime/browser/browser\.json](../docs/test-results/scene-behavior-runtime/browser/browser.json)、[docs/test-results/release-0\.0\.8/results\.json](../docs/test-results/release-0.0.8/results.json) |
| 本机服务与适配 | **resource-package-service\.mjs / resource-package-export\.mjs 等**；按实际绑定原文重新验证scene/script及actor闭包、requirement指纹与并发读取；普通保存/fullbackup保持原规则。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-runtime/results\.json](../docs/test-results/scene-behavior-runtime/results.json)、[docs/test-results/scene-behavior-runtime/packaged-resources\.json](../docs/test-results/scene-behavior-runtime/packaged-resources.json)、[docs/test-results/release-0\.0\.8/results\.json](../docs/test-results/release-0.0.8/results.json) |

平台：Linux本机编辑服务与真实Chrome/Godot4、移动仅纯规则与完整作者数据存储互通，不代表行为执行或UI接入、Tauri新安装及Android设备未验收。边界：0.0.8源码交付；明确选择绑定文档的Scene2D v2/v3才生成plan/runtime3；旧无行为v1/v2分支保持，Worldv1.behaviorBindings仍为[]。；严格可移植manifest1：最多32bindings/8sources，TXT每份64KiB合计512KiB；场景与源码必须有非part-of出向登记，稳定实例/定义依赖完整。；Godot4仅GDScript独立Node：无参构造、脚本自身标量export、最多4个明确类型信号参数；每binding独立对象，事件绑定身份可信且限制ready/finished生命周期。；作者源码随冻结快照；回放重新规划、核对指纹/工具/每份输出；TXT编译定位原文行，参数类型运行错误定位manifest指针，sourceRange由冻结作者文本补充。；选择包重派生场景/源码直接依赖并要求清单或pin；包内scene不得借ambientactor，外部pinnedscene可沿已锁关系读取传递actor并hash/fence复验；完整备份允许未完成原文。；静态预览只geometry，不验证或运行bindings；GUI展示计数/安全文本事件和诊断，不执行脚本，未保存任意doc继续阻止build/run。；本Godot／GDScript专题的脚本以用户权限运行，无沙箱承诺；不包含任意方法RPC、热更新、通用状态机、Nuis、GPU、Android执行器或新安装验收。Bevy Rust作者执行现由独立behavior.bevy_rust接入，不能由本专题旧证据推导其成熟度。内置参数／信号、首次声明和TXT草稿分别见behavior.authoring、behavior.creation、script.authoring；作者入口本身不授予执行权。。

下一步：内置脚本、首次多绑定和参数／信号编辑已分别接通；引用与回源由behavior.script_links负责，独立Rust通道见behavior.bevy_rust。继续定义已有声明迁移、解绑／热更新和规模验证；各后端分别验收。

<a id="runtime.objects_inspection"></a>
### 运行对象、位置采样与冻结来源只读观察

`runtime.objects_inspection` · 场景与构建 · 源码交付

入口：构建任务→当前owned运行job.runtime→本地名称/实例/定义检索、原文声明；POST /api/project-build action:inspect

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-runtime-query\.mjs：稳定身份与采样观察核心**；冻结身份/来源与纯采样状态独立于引擎与视图，query分离完整DTO并按AND过滤；原事件准入仍属于adapter。 | 4 / 4 / 4 / 3 | [docs/test-results/runtime-object-inspection/core-query-final\.log](../docs/test-results/runtime-object-inspection/core-query-final.log)、[docs/test-results/runtime-object-inspection/host-real\.log](../docs/test-results/runtime-object-inspection/host-real.log)、[docs/test-results/runtime-object-inspection/packaged-resources\.json](../docs/test-results/runtime-object-inspection/packaged-resources.json) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；验证全部frozen产物后建立观察，runtime progress/终态session与独立job视图；strictinspect只读当前ownedrun且不查tool或占槽。 | 4 / 4 / 4 / 3 | [docs/test-results/runtime-object-inspection/host-real\.log](../docs/test-results/runtime-object-inspection/host-real.log)、[docs/test-results/runtime-object-inspection/browser/browser\.json](../docs/test-results/runtime-object-inspection/browser/browser.json)、[docs/test-results/runtime-object-inspection/packaged-resources\.json](../docs/test-results/runtime-object-inspection/packaged-resources.json) |
| 交互与渲染 | **app-project-build\.js**；消费归属匹配的job\.runtime，本地过滤和三语采样标签、名称安全文本与冻结source导航，保持焦点/dirty/迟到归属保护。 | 4 / 4 / 3 / 3 | [docs/test-results/runtime-object-inspection/ui-final\.log](../docs/test-results/runtime-object-inspection/ui-final.log)、[docs/test-results/runtime-object-inspection/browser/browser\.json](../docs/test-results/runtime-object-inspection/browser/browser.json)、[docs/test-results/runtime-object-inspection/packaged-resources\.json](../docs/test-results/runtime-object-inspection/packaged-resources.json) |

平台：Linux本机CLI/编辑服务与工作台，实际浏览器/准备资源证据分列、Android仅可移植观察模块；无对象UI/执行器/设备验收、Tauri新安装和窗口未验收。边界：0.0.8源码交付；普通观察消费既有 plan/runtime1/2/3，无程序DTO保持；有限控制 plan1/2 可选 control 摘要和完整步骤样本，不改变作者格式或 adapter contract1。；仅从已验证冻结plan捕获actor身份、名称与来源；protocol1按objectId，2/3按instanceId且核对objectId，不暴露引擎Entity/节点/句柄。；waiting只有metadata/null样本；ready/finished提供完整坐标；state改变状态并使旧位置positionCurrent=false，diagnostic/behavior不改变观察，不提供实时反射。；host在frozen/source/adapter/tool/artifact验证后建立视图，runtime progress先于raw ready；128条事件ring不裁剪完整128actor视图，取消/错误/超时会话保留最后有效样本。；inspect只接受当前owned runjob UUID及可选instanceId/objectId小写UUID，AND过滤无匹配[]，无active/tool availability门禁，不启动任务/占槽/读作者源；foreign/nonrun/missing/unavailable拒绝。；UI核对scene/backend/descriptor/build/snapshot/protocol归属，本地检索、三语、采样阶段和source守护，dirty/creating/busy禁跳转并保护光标，切换清理旧对象。；本只读观察专题不含连续位置采样、组件反射／RPC／运行修改、BRP、资源通道、GPU、跨会话历史采用或Android对象UI；独立Rust行为见behavior.bevy_rust，其运行证据不由本专题旧评分代替。；有限方向回放另外准入 VIENTO_TRACE 全体样本；phase仍ready，positionSample control/零基positionStep；state可使样本stale，有效finished清步骤标记；来源仍由冻结计划提供。 按实例输入继续复用完整trace schema1及原观察DTO；稀疏输入不省略未列实例的样本。。

下一步：有限固定步骤采样已接入；连续实时采样、组件查询和运行修改仍需明确时间/顺序/预算/所有权，不写作者权威数据。

<a id="runtime.control_replay"></a>
### 有限方向程序、跨后端回放与完整步骤采样

`runtime.control_replay` · 场景与构建 · 源码交付

入口：构建任务 → 编辑控制回放 / 控制回放；project-build run --control-program

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-control-program\.mjs：有限程序及原序trace准入**；纯程序/联合预算与原序trace准入，无模拟或引擎依赖。 | 4 / 3 / 4 / 3 | [docs/test-results/runtime-control-replay/portable-tests\.log](../docs/test-results/runtime-control-replay/portable-tests.log)、[docs/test-results/runtime-control-replay/runtime-proof\.json](../docs/test-results/runtime-control-replay/runtime-proof.json)、[docs/test-results/runtime-control-replay/engine-tests-final\.log](../docs/test-results/runtime-control-replay/engine-tests-final.log) |
| 可移植 JS 语义 | **scene-runtime-query\.mjs：稳定身份与采样观察核心**；可选control进度/positionStep与pushSample；旧DTO逐字段保持，来源冻结且查询分离。 | 4 / 3 / 4 / 3 | [docs/test-results/runtime-control-replay/portable-tests\.log](../docs/test-results/runtime-control-replay/portable-tests.log)、[docs/test-results/runtime-control-replay/cli-tests-final\.log](../docs/test-results/runtime-control-replay/cli-tests-final.log)、[docs/test-results/runtime-control-replay/host-ui-tests\.log](../docs/test-results/runtime-control-replay/host-ui-tests.log) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；冻结程序SHA/独立会话与strict HTTP/CLI，仅可信描述符数据参数；取消/错误保留有效样本。 | 4 / 3 / 4 / 3 | [docs/test-results/runtime-control-replay/cli-tests-final\.log](../docs/test-results/runtime-control-replay/cli-tests-final.log)、[docs/test-results/runtime-control-replay/host-ui-tests\.log](../docs/test-results/runtime-control-replay/host-ui-tests.log)、[docs/test-results/runtime-control-replay/browser-final/browser\.json](../docs/test-results/runtime-control-replay/browser-final/browser.json) |
| 执行后端 | **control-runtime\.gd / control\.tscn：独立Godot固定步控制驱动**；Godot独立可信控制驱动消费bool程序并报告固定步trace，原5/GDS2文件保持。 | 3 / 3 / 3 / 3 | [docs/test-results/runtime-control-replay/engine-tests-final\.log](../docs/test-results/runtime-control-replay/engine-tests-final.log)、[docs/test-results/runtime-control-replay/cli-tests-final\.log](../docs/test-results/runtime-control-replay/cli-tests-final.log)、[docs/test-results/runtime-control-replay/browser-final/browser\.json](../docs/test-results/runtime-control-replay/browser-final/browser.json) |
| 执行后端 | **viento-bevy-runtime：锁定Bevy的可信无头ECS程序**；Bevy可信ECS工具0\.3\.0执行同程序、jointbudget和稳定实例trace，不编译作者Rust。 | 3 / 3 / 3 / 3 | [docs/test-results/runtime-control-replay/runtime-proof\.json](../docs/test-results/runtime-control-replay/runtime-proof.json)、[docs/test-results/runtime-control-replay/engine-tests-final\.log](../docs/test-results/runtime-control-replay/engine-tests-final.log)、[docs/test-results/runtime-control-replay/cli-tests-final\.log](../docs/test-results/runtime-control-replay/cli-tests-final.log) |
| 交互与渲染 | **app-project-build\.js**；独立回放/JSON editor按cap与plan/budget开放，消费host步骤观察和安全三语labels；旧runpayload保持。 | 4 / 3 / 3 / 3 | [docs/test-results/runtime-control-replay/host-ui-tests\.log](../docs/test-results/runtime-control-replay/host-ui-tests.log)、[docs/test-results/runtime-control-replay/browser-final/browser\.json](../docs/test-results/runtime-control-replay/browser-final/browser.json)、[docs/test-results/runtime-control-replay/packaged-resources\.json](../docs/test-results/runtime-control-replay/packaged-resources.json) |
| 交互与渲染 | **Control program editor**；Select global or per-instance input on the current build\. | 4 / 4 / 4 / 3 | [docs/test-results/build-panels/README\.md](../docs/test-results/build-panels/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux本机编辑服务/CLI；实际浏览器与准备资源分别记录、Android只复用pure规则，未接执行器/界面/设备、Tauri新安装与窗口未验收。边界：0.0.8源码交付；只支持 runtime.control-replay capability、无作者行为 scene2d plan/runtime1/2、有限 headless；window/capture/interactive/plan3拒绝。；viento-runtime-control schema1 只有 fixedDelta 与 steps 的四向精确bool；1..64步，0<dt<=.25秒，总时长<=8秒，最后全释放；actors*steps<=1024联合预算执行前拒绝。 本功能保留schema1全局基础；schema2的独立实例路由另见runtime.instance_control。；纯模块不执行访问器、不接原型/隐藏字段/稀疏数组/循环/paths/Entity，输入分离深冻结；host记录canonicalJSON SHA、程序与有效样本。；VIENTO_TRACE schema1 按连续0基stepIndex返回全体actor身份/有限position/idle|moving；只在validready与finished之间，结束步长/演员值必须匹配程序与lastsample。；runtime与trace逐行原序，不先处理整块finished；无效结束不覆盖样本，取消/错误不补造完成；旧no-control观察和默认smoke保留。；Godot独立可信控制驱动保留原5文件/GDS行为2文件；Bevy可信工具0.3.0处理自身ECS，固定Bevy0.19.1、不编译作者Rust；工具/bin不进作者迁移包。；schema1 CLI只run可选16KiB JSON文件；HTTP只run新增controlProgram数据，UI编辑/进度/三语步骤样本与草稿守护；没有stdin、RPC、实时键盘、反射、渲染/GPU、安装或Android执行器。；0.2.7源码 Bevy 数据通道明确声明 project.control-replay，可对冻结项目入口执行全局有限方向回放，样本与项目访问记录归属入口；项目验收用例／批次、场景切换、物理和键盘输入仍未接入。；0.2.8源码新增project.runtime-case：Bevy项目计划1的入口plan2可做验收；校验冻结构建、快照、入口和实例，验收与执行状态分开。可显式保存／载入入口场景用例；按作者场景修订保存并比较冻结修订；0.2.8源码扩展了同入口有序验收组。。

下一步：schema1全局基础保持；按实例有限输入另列runtime.instance_control。独立behavior.bevy_rust暂不接此有限回放；Rust行为回放、实时采样、运行资源、窗口输入和规模仍分别验收。

<a id="runtime.instance_control"></a>
### 按实例独立有限输入与稀疏步骤路由

`runtime.instance_control` · 场景与构建 · 源码交付

入口：已验证冻结plan2 → 输入示例的目标/显式生成输入示例或JSON → 控制回放；CLI run --control-program schema2

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-control-program\.mjs：有限程序及原序trace准入**；schema2严格分离冻结、目标提前检查、双预算；原trace逐行准入共用，无移动模拟。 | 4 / 3 / 4 / 3 | [docs/test-results/runtime-instance-control/portable-tests-final\.log](../docs/test-results/runtime-instance-control/portable-tests-final.log)、[docs/test-results/runtime-instance-control/browser-final/browser\.json](../docs/test-results/runtime-instance-control/browser-final/browser.json)、[docs/test-results/runtime-instance-control/packaged-resources\.json](../docs/test-results/runtime-instance-control/packaged-resources.json) |
| 可移植 JS 语义 | **scene-runtime-query\.mjs：稳定身份与采样观察核心**；observer构造复用schema2 plan校验，fulltrace/control摘要与旧DTO保留，位置仍从后端准入帧记录。 | 4 / 3 / 4 / 3 | [docs/test-results/runtime-instance-control/portable-tests-final\.log](../docs/test-results/runtime-instance-control/portable-tests-final.log)、[docs/test-results/runtime-instance-control/browser-final/browser\.json](../docs/test-results/runtime-instance-control/browser-final/browser.json)、[docs/test-results/runtime-instance-control/packaged-resources\.json](../docs/test-results/runtime-instance-control/packaged-resources.json) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；owned frozen实例目标缓存、双capability与SHA/样本绑定，未知目标提前拒绝；CLI16/256KiB和独立会话保持。 | 4 / 3 / 4 / 3 | [docs/test-results/runtime-instance-control/engine-tests-final\.log](../docs/test-results/runtime-instance-control/engine-tests-final.log)、[docs/test-results/runtime-instance-control/cli-tests\.log](../docs/test-results/runtime-instance-control/cli-tests.log)、[docs/test-results/runtime-instance-control/browser-final/browser\.json](../docs/test-results/runtime-instance-control/browser-final/browser.json) |
| 执行后端 | **control-runtime\.gd / control\.tscn：独立Godot固定步控制驱动**；Godot0\.5\.0可信GDS control driver按step instanceId路由与release未列，旧生成/行为文件字节保持。 | 3 / 3 / 3 / 3 | [docs/test-results/runtime-instance-control/engine-tests-final\.log](../docs/test-results/runtime-instance-control/engine-tests-final.log)、[docs/test-results/runtime-instance-control/cli-tests\.log](../docs/test-results/runtime-instance-control/cli-tests.log)、[docs/test-results/runtime-instance-control/browser-final/browser\.json](../docs/test-results/runtime-instance-control/browser-final/browser.json) |
| 执行后端 | **viento-bevy-runtime：锁定Bevy的可信无头ECS程序**；Bevy0\.3\.0可信ECS工具按稳定instanceId每步方向与release，独立验证原生输入/预算，不编译作者Rust。 | 3 / 3 / 3 / 3 | [docs/test-results/runtime-instance-control/engine-tests-final\.log](../docs/test-results/runtime-instance-control/engine-tests-final.log)、[docs/test-results/runtime-instance-control/runtime-proof\.json](../docs/test-results/runtime-instance-control/runtime-proof.json)、[docs/test-results/runtime-instance-control/browser-final/browser\.json](../docs/test-results/runtime-instance-control/browser-final/browser.json) |
| 交互与渲染 | **app-project-build\.js**；当前ownedbuild目标列表（末尾UUID短标识在前，title及value完整）、显式生成schema2示例与JSON保留、未知实例本地拒绝、三语提示和完整步骤观察。 | 4 / 3 / 3 / 3 | [docs/test-results/runtime-instance-control/browser-final/browser\.json](../docs/test-results/runtime-instance-control/browser-final/browser.json)、[docs/test-results/runtime-instance-control/packaged-resources\.json](../docs/test-results/runtime-instance-control/packaged-resources.json)、[docs/test-results/runtime-instance-control/results\.json](../docs/test-results/runtime-instance-control/results.json) |

平台：Linux本机CLI/编辑服务，实际两引擎/浏览器/准备资源证据分列、Android仅pure规则复用，无执行器/UI/设备验收、Tauri新安装与窗口未验收。边界：0.0.8源码交付；同时要求runtime.control-replay及runtime.control-replay.instances、无行为冻结plan/runtime2、有限headless；plan1即使empty inputs也拒绝，plan3/window/capture/interactive不支持。；viento-runtime-control schema2精确顶层format/schemaVersion/fixedDelta/steps；每步精确inputs，每行instanceId+四向bool；0..128行/步，总输入行<=1024，1..64步、0<dt<=.25、总时长<=8、最后inputs空或每行全false。；instanceId只准入冻结plan2实际实例集合；same-step重复拒绝、跨step可重复，定义UUID不能冒充实例，未知目标runtime_control_target_missing；合法实际instanceId与objectId相同仍按成员判断。；每步未列实例全部释放，不粘住上一输入；controls none/零速度保持原规则；具体移动/归一化在受信任Godot或Bevy runtime，可移植层只验证数据/身份/预算/trace。；actors*steps<=1024继续独立检查，因为每步trace返回全部冻结演员；trace schema1/protocol2及观察control/positionStep形状不变，无程序旧DTO与schema1全局语义保持。；CLI schema2控制文件<=256KiB，schema1旧16KiB限制保留；host记录冻结规范程序SHA及有效样本，verifiedownedbuild持有中立controlTargets；HTTP不接作者路径/工具/code/Entity，未知目标在启动任务前拒绝。；Godot adapter0.5.0用独立可信GDS driver；Bevy adapter/native0.3.0锁Bevy0.19.1，工具升级需重建；旧Godot5/GDS2/WASM2及历史证据原字节保留。；UI实例列表以instanceId末尾8位在前、name在后，窄屏区分同名/同前缀实例；title及实际值保留完整instanceId；选择目标不改JSON，显式生成才替换为已验证四步示例；poll/reopen/locale保留输入与草稿守护，不写作者工程。；仅有限按实例方向输入；没有实时输入／RPC／反射／运行组件修改、渲染／GPU、跨会话恢复、Tauri新安装或Android执行器。独立Rust作者通道behavior.bevy_rust尚未接入这条按实例回放路径。；0.2.7源码 Bevy 项目组装的入口 plan 2 可逐实例回放；目标和联合预算只从冻结入口派生，同名或其他成员实例不因此获得访问资格。。

下一步：保持有限路由和完整采样的共同粒度；类型化事件、资源、实时采样与可变组件只有出现实际共同需求才另立契约。

<a id="execution.tool_identity"></a>
### 可信工具身份检查、状态DTO与候选失效

`execution.tool_identity` · 场景与构建 · 源码交付

入口：工作台“检查工具身份” → POST /api/project-build 精确action:tool-check；源码CLI --command tool-check → 同一可信host probe

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **execution-tool-status\.mjs：纯数据工具状态契约**；严格纯状态准入/冻结，同一DTO供Node与浏览器消费，拒路径/代码/访问器/污染；pending不携身份。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-tool-probe/results\.json](../docs/test-results/runtime-tool-probe/results.json)、[docs/test-results/runtime-tool-probe/core-probe-tests\.log](../docs/test-results/runtime-tool-probe/core-probe-tests.log)、[docs/test-results/runtime-tool-probe/packaged-resources\.json](../docs/test-results/runtime-tool-probe/packaged-resources.json) |
| 本机服务与适配 | **node-execution-tool-probe\.mjs：可信身份探测与候选签名**；固定host工具的无进程候选观察、显式adapter\.identify、总预算/取消与候选前后核对，只输出中立身份。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-tool-probe/results\.json](../docs/test-results/runtime-tool-probe/results.json)、[docs/test-results/runtime-tool-probe/engine-probes\.log](../docs/test-results/runtime-tool-probe/engine-probes.log)、[docs/test-results/runtime-tool-probe/core-probe-tests\.log](../docs/test-results/runtime-tool-probe/core-probe-tests.log) |
| 本机服务与适配 | **project-build-service\.mjs / build-process\.mjs 等**；精确tool-check鉴权、单owned检查/构建槽、会话缓存与关闭回收；不覆盖job/最新产物/计划或作者树，执行仍重新识别。 成功catalog\+owned构建/运行的来源离线只读降级；新plan/build仍fresh源并提前拒绝。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-tool-probe/results\.json](../docs/test-results/runtime-tool-probe/results.json)、[docs/test-results/runtime-tool-probe/core-probe-tests\.log](../docs/test-results/runtime-tool-probe/core-probe-tests.log)、[docs/test-results/runtime-tool-probe/browser/browser\.json](../docs/test-results/runtime-tool-probe/browser/browser.json) |
| 交互与渲染 | **app-project-build\.js**；显式检查及三语受控状态文本，纯DTO/backend核对、dirty草稿和旧无DTO兼容、checking与请求归属守护，丢响应只GET。 来源不可读提示与工具身份分开，源问题只阻止新计划/构建。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-tool-probe/results\.json](../docs/test-results/runtime-tool-probe/results.json)、[docs/test-results/runtime-tool-probe/core-probe-tests\.log](../docs/test-results/runtime-tool-probe/core-probe-tests.log)、[docs/test-results/runtime-tool-probe/browser/browser\.json](../docs/test-results/runtime-tool-probe/browser/browser.json) |
| 验证与维护 | **node-execution-tool\.mjs / project-build\.mjs：可信host和CLI后端选择**；独立源码CLI工具检查：仅固定注册host backend/tool与有界deadline，不打开作者工程、不生成场景输出。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-tool-probe/results\.json](../docs/test-results/runtime-tool-probe/results.json)、[docs/test-results/runtime-tool-probe/engine-probes\.log](../docs/test-results/runtime-tool-probe/engine-probes.log)、[docs/test-results/runtime-tool-probe/core-probe-tests\.log](../docs/test-results/runtime-tool-probe/core-probe-tests.log) |
| 执行后端 | **Bevy Rust 独立适配器：固定工具链、离线编译、诊断与临时回收**；固定Cargo/rustc1\.95\.0及两者字节身份，拒代理和工具漂移，复用现有identify与冻结守护。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log)、[docs/test-results/bevy-rust-behaviors/adapter-final-after-json\.log](../docs/test-results/bevy-rust-behaviors/adapter-final-after-json.log) |

平台：Linux可信CLI/本机编辑服务与工作台；实测范围独立报告、可移植DTO可准备到桌面/移动资源，无Android检查或执行入口、新Tauri安装/窗口与其他目标设备未验收。边界：0.0.9源码交付；原0.0.8阶段协议与边界保留。原专题在0.0.8之后、0.0.9交付前核验；工具检查与构建/运行分别准入，ready只记录检查时身份，不审批场景、授权执行、生成输出或自动重建。；viento-execution-tool-status schema1精确format/schemaVersion/backendId/status/reason/identity；unchecked/checking/ready/unavailable，只有ready携带version/完整二进制SHA256裸64hex/platform/arch；严格分离冻结、拒额外字段/getter/污染，DTO无路径、原始日志或执行代码。；GET只观察文件X_OK、解析路径及stat，绝不启动子进程；候选key仅宿主私有，基于realpath/dev/ino/size/mtimeNs/ctimeNs/mode，改变时会话缓存回到unchecked，不隐式探测。未检查候选沿旧available兼容行为，显式失败后available=false，成功重检恢复。；显式探测复用固定可信adapter.identify，不另写版本兼容规则；12s总终止预算覆盖候选与identify，子进程既有10s/合并输出1MiB、二进制读取512MiB上限保持；abort后等待回收而非遗留Promise.race，取消/超时或前后候选改变均不得缓存ready。；POST只允许{action:tool-check}，沿本机编辑鉴权，拒scene/backend/tool/path/output等附加字段；一个service同时一个检查或构建任务，close取消并等待检查。HTTP断开或网页关面板不取消宿主探测，完成结果须仍属同owner/未关闭service。；检查不创建/替换job/latestBuild，不改计划批准、运行样本、作者文件或草稿；构建和运行继续fresh identify，对照冻结工具版本/SHA与adapter/产物/来源守护，成功检查不能绕过runtime_tool_changed重建要求。；工作台消费同一纯DTO并核对backendId，旧服务无DTO隐藏检查入口；中英日文本与checking提示，dirty/creating草稿可检查但不保存/丢弃，异步请求守护和响应丢失只读刷新不重复发起检查。；独立CLI只接受固定已注册backend、可信host工具配置及1..12000ms预算，不读作者工程、不接场景/输出/控制程序/window/capture/interactive输入；ok按ready判断，公共JSON无本机路径。；Godot adapter0.5.0、Bevy adapter/native0.3.0/Bevy0.19.1、注册器及旧Godot/GDS/native/WASM冻结生成器不改；新辅助层不改变历史executionAdapter指纹、runtime/作者协议或增加第八种执行操作。；已成功读取catalog并拥有本会话已验证构建或其owned运行后，作者源暂不可读可只读降级至缓存目录，catalogDiagnostic仅返回固定code=build_catalog_unavailable；run/inspect/cancel/tool-check继续服务冻结产物。plan/build仍强制读取当前源，失败在创建job前拒绝；没有成功catalog或owned产物不能借此降级，恢复后的成功刷新清除诊断。UI来源提示独立于工具状态，仅阻止新的计划/构建，不把工具ready或冻结运行观察覆盖为源错误。；能力范围仅Linux本机检查；资源准备/纯DTO复用不表示Android工具执行器、Tauri新安装/窗口、Windows/macOS设备或新发行验收。；Bevy Rust工作树增量通过同一identify端口固定具体Cargo／rustc1.95.0，拒rustup代理；Cargo字节SHA与含rustc摘要的版本身份进入现有冻结守护，新适配行不提升旧安装或跨平台分数。。

下一步：继续按真实共同需求补工具诊断和目标平台验收；检查时身份不得取代运行前重新校验和冻结产物重建守护。

<a id="runtime.verification_cases"></a>
### 有限运行验收用例与步骤预期评判

`runtime.verification_cases` · 场景与构建 · 源码交付

入口：工作台编辑／明确生成用例→运行验收；CLI run --runtime-case；owned HTTP runtimeCase纯数据

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **runtime-verification-case\.mjs：纯用例准入与样本评判**；纯case严格分离冻结、目标/预算与samples评判；引擎完成事实由host传入，不模拟移动或执行。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-verification-cases/results\.json](../docs/test-results/runtime-verification-cases/results.json)、[docs/test-results/runtime-verification-cases/browser/browser\.json](../docs/test-results/runtime-verification-cases/browser/browser.json)、[docs/test-results/runtime-verification-cases/packaged-resources\.json](../docs/test-results/runtime-verification-cases/packaged-resources.json) |
| 本机服务与适配 | **node-project-build\.mjs**；通用冻结executor组合控制与真实采样，独立caseSHA/记录；断言失败和取消持久化分别处理。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-verification-cases/results\.json](../docs/test-results/runtime-verification-cases/results.json)、[docs/test-results/runtime-verification-cases/browser/browser\.json](../docs/test-results/runtime-verification-cases/browser/browser.json)、[docs/test-results/runtime-verification-cases/packaged-resources\.json](../docs/test-results/runtime-verification-cases/packaged-resources.json) |
| 本机服务与适配 | **project-build-service\.mjs / build-process\.mjs 等**；owned单槽精确payload、beforeawait分离与prejob目标准入、commit点和独立verification。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-verification-cases/results\.json](../docs/test-results/runtime-verification-cases/results.json)、[docs/test-results/runtime-verification-cases/browser/browser\.json](../docs/test-results/runtime-verification-cases/browser/browser.json)、[docs/test-results/runtime-verification-cases/packaged-resources\.json](../docs/test-results/runtime-verification-cases/packaged-resources.json) |
| 交互与渲染 | **app-project-build\.js**；明确JSON/完整采样baseline生成、三语逐行显示和纯评判再次校验；不自动写作者，文本/光标守护。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-verification-cases/results\.json](../docs/test-results/runtime-verification-cases/results.json)、[docs/test-results/runtime-verification-cases/browser/browser\.json](../docs/test-results/runtime-verification-cases/browser/browser.json)、[docs/test-results/runtime-verification-cases/packaged-resources\.json](../docs/test-results/runtime-verification-cases/packaged-resources.json) |
| 验证与维护 | **node-execution-tool\.mjs / project-build\.mjs：可信host和CLI后端选择**；源码CLI只finiteheadless/regular256KiB case，与control程序/窗口/非run互斥；冻结来源。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-verification-cases/results\.json](../docs/test-results/runtime-verification-cases/results.json)、[docs/test-results/runtime-verification-cases/browser/browser\.json](../docs/test-results/runtime-verification-cases/browser/browser.json)、[docs/test-results/runtime-verification-cases/packaged-resources\.json](../docs/test-results/runtime-verification-cases/packaged-resources.json) |
| 交互与渲染 | **Runtime case editor**；Keep a scene draft separate from each frozen project entry and validate the case before submission\. | 4 / 4 / 4 / 3 | [docs/test-results/build-panels/README\.md](../docs/test-results/build-panels/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux固定可信Godot/Bevy CLI与本机GUI服务、可移植pure DTO/评判可准备到桌面/移动资源、安装Tauri/Android设备未验收。边界：0.0.9源码交付；原0.0.8阶段协议与边界保留。原专题在0.0.8之后、0.0.9交付前核验；仅无行为冻结plan2、control program1/2、真实有限无头运行；旧plan1控制与所有旧作者/计划/trace/adapter/native/WASM不变。；纯viento-runtime-case schema1精确format/schemaVersion/program/checks；1–128稳定实例+零基步骤检查，至少position或state，重复实例步拒绝；position精确value[有限x,y]+有限非负显式tolerance，逐轴绝对差<=tol，无隐藏epsilon或模拟运动。；复用控制原预算/目标与严格trace；每步全体定义/实例配对且连续0起prefix，纯评判再审查样本，不伪造ready/finished/缺样本/引擎事实，不携路径/代码/后端/Entity。；complete只由可信宿主成功且完整运行确认；passed/failed/incomplete独立于执行status；cancel/timeout/protocolfailed或缺样本整体incomplete，逐行保留已观察actual/expected/比较，缺失unavailable。；host预FS验证输入/互斥finiteheadless，冻结plan目标在identify和session前准入；控制program与case各canonicalSHA，session追加verification但不改作者/生成库存；最终保存中的取消也持久化cancelled/incomplete，service用已完成record作为结果提交点。；service只owned build/headless/case数据、beforeawait分离与beforejobslot准入；CLI regular256KiB用例，互斥control-program/window/capture/interactive与非run/tool-check，JSON文件不接最终symlink。；GUI独立文本保留poll/lang/reopen选区，中英日显示执行与逐行验收；显式从owned成功完整control末步采样生成位置/state检查，tol0.0001，生成会覆盖输入但不自动学期望或写作者。；可移植JS契约与宿主执行/GUI分开；准备mobile仅纯case/control模块及已准入desktop数据评判，非Android执行或设备验收。；0.2.8源码：Bevy数据后端project plan1且冻结入口为Scene2D plan2时，以project.runtime-case执行验收；校验build/snapshot/入口和实例，失败或取消不标通过。可显式保存／载入场景绑定用例，按项目与冻结身份隔离草稿；窗口及其他后端项目不因此支持。。

下一步：分别定义工程内用例登记／保存／迁移、更广运行观察和作者行为检查；保留真实引擎完成与预期比较的边界。

<a id="runtime.case_documents"></a>
### 工程验收用例保存、重用与稳定身份迁移

`runtime.case_documents` · 场景与构建 · 源码交付

入口：工程验收用例→刷新/明确载入/保存/另存→资源包或完整迁移→同场景冻结运行；CLI兼容包装

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **runtime-case-document\.mjs：可移植工程包装与场景绑定**；纯工程文档识别、case分离与场景/实例/定义依赖守护；不读文件或模拟运行。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-documents/results\.json](../docs/test-results/runtime-case-documents/results.json)、[docs/test-results/runtime-case-documents/browser/browser\.json](../docs/test-results/runtime-case-documents/browser/browser.json)、[docs/test-results/runtime-case-documents/packaged-resources\.json](../docs/test-results/runtime-case-documents/packaged-resources.json) |
| 本机服务与适配 | **runtime-case-documents\.mjs：fresh作者目录与原子保存守护**；fresh作者catalog/load/save，双修订与publication再观察，既有事务复用。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-documents/results\.json](../docs/test-results/runtime-case-documents/results.json)、[docs/test-results/runtime-case-documents/browser/browser\.json](../docs/test-results/runtime-case-documents/browser/browser.json)、[docs/test-results/runtime-case-documents/packaged-resources\.json](../docs/test-results/runtime-case-documents/packaged-resources.json) |
| 存储与事务 | **node-document-storage\.mjs**；普通原子文档writer的可选发布守护；case新登记失败仅回滚本次descriptor。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-documents/results\.json](../docs/test-results/runtime-case-documents/results.json)、[docs/test-results/runtime-case-documents/browser/browser\.json](../docs/test-results/runtime-case-documents/browser/browser.json)、[docs/test-results/runtime-case-documents/packaged-resources\.json](../docs/test-results/runtime-case-documents/packaged-resources.json) |
| 交互与渲染 | **app-runtime-case-documents\.js：独立用例文档交互**；独立用例文档controller、auth headers、显式载入和写入、迟到回执/草稿守护。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-documents/results\.json](../docs/test-results/runtime-case-documents/results.json)、[docs/test-results/runtime-case-documents/browser/browser\.json](../docs/test-results/runtime-case-documents/browser/browser.json)、[docs/test-results/runtime-case-documents/packaged-resources\.json](../docs/test-results/runtime-case-documents/packaged-resources.json) |
| 交互与渲染 | **app-project-build\.js**；构建工作台传递scene/context和纯case，冻结运行与作者保存分别准入。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-documents/results\.json](../docs/test-results/runtime-case-documents/results.json)、[docs/test-results/runtime-case-documents/browser/browser\.json](../docs/test-results/runtime-case-documents/browser/browser.json)、[docs/test-results/runtime-case-documents/packaged-resources\.json](../docs/test-results/runtime-case-documents/packaged-resources.json) |
| 存储与事务 | **resource-package-service\.mjs / resource-package-export\.mjs 等**；选择包source-derived依赖与optional scenechildren、requirements/真实target核验及字节稳定迁移。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-documents/results\.json](../docs/test-results/runtime-case-documents/results.json)、[docs/test-results/runtime-case-documents/browser/browser\.json](../docs/test-results/runtime-case-documents/browser/browser.json)、[docs/test-results/runtime-case-documents/packaged-resources\.json](../docs/test-results/runtime-case-documents/packaged-resources.json) |
| 验证与维护 | **node-execution-tool\.mjs / project-build\.mjs：可信host和CLI后端选择**；CLI兼容原case与保存包装，scene绑定守护与旧有限模式/文件边界。 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-documents/results\.json](../docs/test-results/runtime-case-documents/results.json)、[docs/test-results/runtime-case-documents/browser/browser\.json](../docs/test-results/runtime-case-documents/browser/browser.json)、[docs/test-results/runtime-case-documents/packaged-resources\.json](../docs/test-results/runtime-case-documents/packaged-resources.json) |

平台：Linux本机作者服务、工作台与可信Godot/Bevy CLI、纯模块可准备到移动资源；无Android引擎服务、未更新安装包或验收Tauri/设备。边界：0.0.9源码交付；原0.0.8阶段协议与边界保留。原专题在0.0.8之后、0.0.9交付前核验；作者文档与原运行case分离，原场景/计划/控制/trace/native/WASM及adapter不变。；严格四字段viento-runtime-case-document schema1，sceneObjectId唯一关联权威，case原DTO；256KiB UTF8/重复键/结构/稳定实例与定义登记边检查。；普通文档UUID/类型登记与原子正文写，source SHA CAS及scene SHA/record在publish前再观察；拒force及互斥create/update，失败撤回本操作descriptor/临时正文，精确原文保持。；新独立GUI文档控制器，显式fresh catalog/load/save/new，token仅authheaders，错误/冲突/late响应保留草稿和光标；pending save关闭标未确认，readonly关闭不标；三语窄屏。；正文派生case→scene依赖、scene可选children；catalog/reader/import检查声明、instance/definition边和目标hash，只有已声明pinned requirement availability在reader延期，import完整复查。；路径迁移保留全部UUID/BOM/CRLF/作者字节，无UUID clone/自动预期学习；完整archive保留损坏可修正文，selective package拒不完整用例。；保存与引擎任务槽解耦，fresh作者读取不能用frozen缓存代替；已载入纯case可sourceoffline对同scene frozen运行，scene绑定不符在job/session前拒。；准备桌面实际Node/双引擎与原生完整归档；移动仅可移植规则与准入desktop采样，不是Android执行/界面/安装验收。。

下一步：继续扩展作者行为和更丰富运行观察；不从稳定ID迁移推导UUID克隆或跨引擎任意脚本转换。

<a id="runtime.case_suites"></a>
### 同场景有序验收组与宿主批次调度

`runtime.case_suites` · 场景与构建 · 源码交付

入口：已保存用例→按顺序选入/保存组→owned suite-run→成员结果/取消；CLI --runtime-suite

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **runtime-case-suite\.mjs：纯组准入、依赖、联合预算与汇总**；组成员、共享场景准入、联合预算与独立结果汇总 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 可移植 JS 语义 | **runtime-case-document\.mjs：可移植工程包装与场景绑定**；沿用原用例绑定及抽出的共享场景依赖检查 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 本机服务与适配 | **runtime-author-documents / runtime-case-suites：共享作者守护与整批捕获**；复用原作者原子保存和修订保护，一次捕获全体成员 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 本机服务与适配 | **node-runtime-case-suite\.mjs：复用有限会话的宿主顺序调度**；宿主顺序旧无头会话、取消等待退出和独立回执 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；构建/快照共同验证与owner准入复查，旧后端执行器不改 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 存储与事务 | **resource-package-service\.mjs / resource-package-export\.mjs 等**；组→成员→场景闭包、requirements/目标字节核验与路径稳定迁移 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 交互与渲染 | **app-runtime-case-suites\.js：独立组编辑与进度展示**；显式有序成员/保存/载入/另存及批次结果，保留未知回执状态 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 交互与渲染 | **app-project-build\.js**；父工作台只调用宿主批次与状态轮询，单case生成严格区分 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |
| 验证与维护 | **node-execution-tool\.mjs / project-build\.mjs：可信host和CLI后端选择**；CLI互斥组模式，注册UUID/相对path与可信工具边界 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-suites/results\.json](../docs/test-results/runtime-case-suites/results.json)、[docs/test-results/runtime-case-suites/browser/browser\.json](../docs/test-results/runtime-case-suites/browser/browser.json)、[docs/test-results/runtime-case-suites/packaged-resources\.json](../docs/test-results/runtime-case-suites/packaged-resources.json) |

平台：Linux本机workbench/Node/CLI可信Godot与Bevy、纯规则可准备到移动资源；不含Android引擎宿主、0.0.9源码交付；未验收新安装/设备。。边界：0.2.8源码以project.runtime-case-suite接通Bevy数据通道project plan1入口Scene2D plan2的有序验收组；组及成员绑定场景，可跨使用同一入口的项目复用，项目草稿与结果按backend/target/build/snapshot/entry隔离。；启动捕获组与成员修订并核对冻结构建、快照、入口及生成物能力；单份断言失败继续，执行失败、超时或取消停止余项，报告使用冻结入口上下文；不增加场景切换、物理、项目输入映射或窗口。；选择资源包时直接选择组或入口场景的子内容并核对预览；仅选组装不保证携带验收组。；0.0.9源码交付；原0.0.8阶段协议与边界保留。原专题在0.0.8之后、0.0.9交付前核验；组与用例正文分开，原控制/trace/作者场景/plan/adapter/native/WASM保持。；严格四字段viento-runtime-case-suite schema1，16KiB、1–16同场景注册JSON成员、稳定UUID有序不重复；actor×总steps≤4096/总checks≤1024，全部预检后才分配job。；共享场景准入在成员正文延期时仍检查包内已知scene，reader只声明requirements缺正文延期，import真实目标再核验；完整迁移/路径变化保持原字节与UUID。；共享作者writer复用原登记锁、原子正文、source/scene SHA与publication guards；fresh组/成员来源，GUI显式保存/载入/另存，未知回执阻止重复写。；Node一次捕获所有成员与版本，逐成员复用现有headless executor，每份再检查frozen build/snapshot/tool；等待时被prune的owner在job前拒绝。；断言failed继续，进程/协议失败、timeout/cancel停余项为not-run；保持partial samples，等待reap释放唯一slot；final committed结果不被迟到cancel重写。；独立suite缓存原子receipt记录顺序/版本/session/counts，执行status与汇总status分开；GUI不启动队列、不从suite last samples生成单case。；真实Linux Chrome及prepared Node/Godot/Bevy/native archive限定验证；mobile仅pure数据，不是Android执行/安装验收。。

下一步：分别定义更丰富状态检查、作者行为、嵌套或并行组；不推导自动更新预期、UUID克隆或引擎脚本互译。

<a id="runtime.case_reports"></a>
### 当前批次成员详情与独立报告导出

`runtime.case_reports` · 场景与构建 · 源码交付

入口：已完成suite成员→当前owned job/member只读回读→预期/实际详情→显式JSON下载

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **runtime-case-report\.mjs：严格便携报告与完整重新评价**；纯报告契约、完整重新评价和数据预算 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-reports/results\.json](../docs/test-results/runtime-case-reports/results.json)、[docs/test-results/runtime-case-reports/browser/browser\.json](../docs/test-results/runtime-case-reports/browser/browser.json)、[docs/test-results/runtime-case-reports/packaged-resources\.json](../docs/test-results/runtime-case-reports/packaged-resources.json) |
| 本机服务与适配 | **runtime-case-reports / project-build-service：可信文件pin和当前成员只读归属**；可信报告文件pin/稳定回读与当前任务归属 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-reports/results\.json](../docs/test-results/runtime-case-reports/results.json)、[docs/test-results/runtime-case-reports/browser/browser\.json](../docs/test-results/runtime-case-reports/browser/browser.json)、[docs/test-results/runtime-case-reports/packaged-resources\.json](../docs/test-results/runtime-case-reports/packaged-resources.json) |
| 本机服务与适配 | **node-runtime-case-suite\.mjs：复用有限会话的宿主顺序调度**；终态成员保存报告、保留断言及IO失败停止余项 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-reports/results\.json](../docs/test-results/runtime-case-reports/results.json)、[docs/test-results/runtime-case-reports/browser/browser\.json](../docs/test-results/runtime-case-reports/browser/browser.json)、[docs/test-results/runtime-case-reports/packaged-resources\.json](../docs/test-results/runtime-case-reports/packaged-resources.json) |
| 交互与渲染 | **app-runtime-case-report\.js：独立三语详情与显式JSON导出**；实例步骤预期/实际/容差及显式独立JSON下载 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-reports/results\.json](../docs/test-results/runtime-case-reports/results.json)、[docs/test-results/runtime-case-reports/browser/browser\.json](../docs/test-results/runtime-case-reports/browser/browser.json)、[docs/test-results/runtime-case-reports/packaged-resources\.json](../docs/test-results/runtime-case-reports/packaged-resources.json) |
| 交互与渲染 | **app-project-build\.js**；父工作台接详情callback，保持编辑稿/引擎任务独立 | 3 / 3 / 4 / 3 | [docs/test-results/runtime-case-reports/results\.json](../docs/test-results/runtime-case-reports/results.json)、[docs/test-results/runtime-case-reports/browser/browser\.json](../docs/test-results/runtime-case-reports/browser/browser.json)、[docs/test-results/runtime-case-reports/packaged-resources\.json](../docs/test-results/runtime-case-reports/packaged-resources.json) |

平台：Linux本机workbench/Node可信Godot与Bevy、纯报告入口可准备到移动资源；没有Android报告宿主或引擎验收、0.0.9源码交付；未验收新安装/设备。。边界：0.0.9源码交付；原0.0.8阶段协议与边界保留。原专题在0.0.8之后、0.0.9交付前核验；report输出格式独立，不改作者case/suite/scene、plan/control/trace、adapter/native/WASM。；严格八字段viento-runtime-case-report schema1，十字段捕获上下文、实例目标、终态、原用例/采样与完整重新评价；UTF8 compact+newline≤2MiB，原64step/128actor/1024actor-step/128check预算。；纯validator只证明结构/评价一致，录入context为provenance，不能认证任意外部JSON的引擎执行或原作者字节；不合成事件/采样交错回放。；可信宿主固定member-UUID文件，wx0600临时+exclusive原子发布，读取拒绝符号链接/文件替换并核对rawSHA/context/definitionSHA；私有pin/路径不进入HTTP。；调度器保存committed叶结果后再发布reportAvailable；保存失败停止余项但保留真实execution/assertions/samples，末成员完整汇总不掩盖报告IO错误。；只允许当前service当前suite job/member UUID回读，不占执行slot、不读作者/工具/build；源离线/build被清理可读，新job/close/迟到owner拒绝，旧cache不扫描接管。；独立三语GUI核验context及public叶counts/state；可查看前面failed/partial报告，explicit Blob下载，不写草稿/自动预期，不导入外部report。；本轮实际Chrome/pinnedNode双引擎与mobile pure范围见results；无新installer/已安装Tauri/Androidhost或device。。

下一步：单独设计跨重启报告历史、缓存管理和批次报告包；更广状态预期与引擎行为能力沿原边界演进。

<a id="scene.composition_inheritance"></a>
### 单实例六字段恢复继承与原子混合补丁

`scene.composition_inheritance` · 场景与构建 · 源码交付

入口：当前配方预览的实例覆盖对话框→选择恢复/其他字段设置→完整候选检查→原文草稿应用→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\_patch\.rs：稳定目标的六字段保真覆盖补丁**；复用无状态Rust保真覆盖补丁，原子set/reset只作用稳定目标，最后条目删除保留空数组，不写文件。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-inheritance/core-tests\.log](../docs/test-results/scene-composition-inheritance/core-tests.log)、[docs/test-results/scene-composition-inheritance/focused-tests\.log](../docs/test-results/scene-composition-inheritance/focused-tests.log)、[docs/test-results/scene-composition-inheritance/boundary-review\.json](../docs/test-results/scene-composition-inheritance/boundary-review.json) |
| 可移植 JS 语义 | **scene-composition\.mjs / studio-core\.mjs：可移植组合调用与响应守护**；共享ABI以独立edit能力隔离旧set/expand；严格核对完整预期语义与输入/候选原文，不新增JS删除算法。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-inheritance/core-tests\.log](../docs/test-results/scene-composition-inheritance/core-tests.log)、[docs/test-results/scene-composition-inheritance/focused-tests\.log](../docs/test-results/scene-composition-inheritance/focused-tests.log)、[docs/test-results/scene-composition-inheritance/boundary-review\.json](../docs/test-results/scene-composition-inheritance/boundary-review.json) |
| 可移植 JS 语义 | **scene-composition-overrides\.mjs：绑定原文与预览的覆盖提案及复核**；恢复集合从实际覆盖自有键派生，混合提案排除重复set；来源摘要/保存基线/精确回执在apply重新核对。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-inheritance/core-tests\.log](../docs/test-results/scene-composition-inheritance/core-tests.log)、[docs/test-results/scene-composition-inheritance/focused-tests\.log](../docs/test-results/scene-composition-inheritance/focused-tests.log)、[docs/test-results/scene-composition-inheritance/boundary-review\.json](../docs/test-results/scene-composition-inheritance/boundary-review.json) |
| 交互与渲染 | **app-scene-composition-overrides\.js：实例覆盖检查与草稿应用对话框**；对六组显示恢复/取消恢复，位置/尺寸成对、保留旧输入，dirty/签名/批准含恢复选择；缺edit隐藏入口。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-inheritance/core-tests\.log](../docs/test-results/scene-composition-inheritance/core-tests.log)、[docs/test-results/scene-composition-inheritance/focused-tests\.log](../docs/test-results/scene-composition-inheritance/focused-tests.log)、[docs/test-results/scene-composition-inheritance/boundary-review\.json](../docs/test-results/scene-composition-inheritance/boundary-review.json) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用父预览完整候选与主编辑器live来源守护，仅内存应用，再普通保存；依赖/冲突/过期保持草稿。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-inheritance/core-tests\.log](../docs/test-results/scene-composition-inheritance/core-tests.log)、[docs/test-results/scene-composition-inheritance/focused-tests\.log](../docs/test-results/scene-composition-inheritance/focused-tests.log)、[docs/test-results/scene-composition-inheritance/boundary-review\.json](../docs/test-results/scene-composition-inheritance/boundary-review.json) |

平台：Linux本机编辑服务与Chrome三语配方源码草稿；Rust原生与WASM共享补丁、准备资源和移动纯模块范围按本轮结果；无Android恢复宿主/界面或设备验收。边界：0.0.10源码交付；独立于既有场景组合的单实例六字段恢复能力，原recipe/World/Scene2D/运行协议保持。；六字段position/size/color/speed/controls/imageResourceId按稳定placementId+actorKey定位，位置和尺寸各整体恢复；set与reset互斥且原子，changedPaths使用输入覆盖索引及固定字段顺序。；只删除当前实例实际覆盖键，最后值删除时移除该演员覆盖条目并保留overrides数组；不存在键的reset不创建空覆盖，显式图片null仍为不用图片，与字段删除恢复片段/投影分开。；Rust严格重验输入/候选及128KiB预算，保真删除键值或条目及必要分隔符，其他片段/实例/身份/组/偏移/字节不变；不做I/O或布局会话。；独立viento_core_scene_composition_edit_version()==1与supportsStudioCoreCompositionEdit；缺新edit保留旧set/expand/source/geometry，原请求/提案形状无reset时不变，坏ABI回执关闭runtime。；可移植propose排除选中reset字段的set，完整候选预览重新解析继承与依赖；GUI不猜继承值，显示恢复前输入并可取消恢复，选择进入dirty/签名/批准失效守护。；父预览与主编辑器继续复查当前源码/path/token/hash/保存基线，仅内存应用；取消/迟到/过期/缺依赖不写作者数据，普通保存负责持久化和外部冲突。；原生与WASM、专项/边界审阅及真实Chrome证据单独保存在本轮目录；打包/完整应用按最终结果，不冒充新安装包、Tauri窗口或Android设备。。

下一步：现有字段/画布/偏移入口保持；共享演员、整份放置、组织组、定义增删和定义重命名各列独立切片。后续空间层次、跨视图历史、嵌套/跨文件/规模以及多placement偏移或其他字段批次单独定义和验收。

<a id="scene.composition_canvas"></a>
### 配方单实例画布位置与原文草稿写回

`scene.composition_canvas` · 场景与构建 · 源码交付

入口：当前配方有效预览选择实例→调整此实例布局→拖动/方向键/场景坐标→完整候选检查→原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\_patch\.rs：稳定目标的六字段保真覆盖补丁**；复用既有Rust position-only保真set补丁及完整前后expand，作者身份和范围外字节保持，无核心改动。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-canvas/core-layout-tests\.log](../docs/test-results/scene-composition-canvas/core-layout-tests.log)、[docs/test-results/scene-composition-canvas/results\.json](../docs/test-results/scene-composition-canvas/results.json)、[docs/test-results/scene-composition-canvas/focused-tests\.log](../docs/test-results/scene-composition-canvas/focused-tests.log) |
| 可移植 JS 语义 | **scene-source-layout\.mjs / scene-layout\.mjs：源码桥接、预览守护与共用Rust几何会话**；复用共享Rust geometry/draft历史及原位dirty，不传生成副本给普通Scene2D CST回写。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-canvas/core-layout-tests\.log](../docs/test-results/scene-composition-canvas/core-layout-tests.log)、[docs/test-results/scene-composition-canvas/results\.json](../docs/test-results/scene-composition-canvas/results.json)、[docs/test-results/scene-composition-canvas/focused-tests\.log](../docs/test-results/scene-composition-canvas/focused-tests.log) |
| 可移植 JS 语义 | **scene-composition-layout\.mjs：固定实例场景位置转局部覆盖**；固定instance模型/source绑定，world-local换算/未动轴与双范围准入，原子geometry修改和旧set提案。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-canvas/core-layout-tests\.log](../docs/test-results/scene-composition-canvas/core-layout-tests.log)、[docs/test-results/scene-composition-canvas/results\.json](../docs/test-results/scene-composition-canvas/results.json)、[docs/test-results/scene-composition-canvas/focused-tests\.log](../docs/test-results/scene-composition-canvas/focused-tests.log) |
| 交互与渲染 | **app-scene-composition-layout\.js：独立画布与当前实例门禁**；独立single-instance画布/方向键/场景坐标、movable门禁、批准失效与取消/释放，父完整候选检查。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-canvas/core-layout-tests\.log](../docs/test-results/scene-composition-canvas/core-layout-tests.log)、[docs/test-results/scene-composition-canvas/results\.json](../docs/test-results/scene-composition-canvas/results.json)、[docs/test-results/scene-composition-canvas/focused-tests\.log](../docs/test-results/scene-composition-canvas/focused-tests.log) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用当前预览/主原文owner/hash/基线；共享父canonical完整提案\+result身份守护兼容合法child复制，仅内存应用后普通Save。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-canvas/core-layout-tests\.log](../docs/test-results/scene-composition-canvas/core-layout-tests.log)、[docs/test-results/scene-composition-canvas/results\.json](../docs/test-results/scene-composition-canvas/results.json)、[docs/test-results/scene-composition-canvas/focused-tests\.log](../docs/test-results/scene-composition-canvas/focused-tests.log) |

平台：Linux本机编辑服务源码与独立三语配方布局；当前WASM/Rust geometry复用、准备desktop513/mobile203与移动9纯模块+原WASM各5案例；Chrome154画布7/继承9与三语390px另证，无Android布局宿主/界面或设备验收。边界：0.0.10源码交付（审查基线9065667）；独立单实例position-only切片，原recipe/World/Scene2D/运行协议及Rust/WASM源码保持。；有效同一路径/摘要/保存基线预览绑定一个instanceId及placementId+actorKey；仅该UUID进入Rust geometry，完整场景作冻结参照，同定义兄弟不可移动。；拖动/方向键/数值输入使用展开后的场景中心，既有Rust移动/吸附/dirty/最多100步历史复用；画布movableIds门禁同时保护指针及键盘，旧普通布局默认行为保持。；纯helper将场景位置减去固定作者offset，只发旧set形状的position；未动轴沿用原局部值避免浮点逆减漂移，原位不出提案，world/local各±100000在历史修改前拒绝。；source/model/身份在首次await前分离；非法/foreign/multi修改不改变位置、dirty、历史或redo，退出及过期打开释放共有32槽会话，不维护第二份JS位置历史。；原文补丁及prepareApply复用已有单实例覆盖契约，范围外字节/模板/偏移/图片/null/分组/兄弟/稳定UUID不变；不使用生成/actors坐标补丁、scene.update或layoutSave保存。；父控制器检查完整模型/真实图片，GUI批准和source token/owner双重失效守护；应用只改当前原文内存，普通Save保留保存基线与外部冲突，取消/迟到不写作者数据。共享父完成回调核对完整canonical提案快照及同一result身份，兼容两个child的合法分离复制，改变字段仍拒绝。；仅单实例位置画布，无multi/align/共享模板/偏移编辑/跨视图统一历史；恢复位置继承仍用独立覆盖表单。专项、真实Chrome、全量和prepared按本轮结果分别标注，不冒称新安装/Tauri窗口/Android设备。。

下一步：现有字段/画布/偏移入口保持；共享演员、整份放置、组织组、定义增删和定义重命名各列独立切片。后续空间层次、跨视图历史、嵌套/跨文件/规模以及多placement偏移或其他字段批次单独定义和验收。

<a id="scene.composition_batch_canvas"></a>
### 配方多实例画布与原子位置批次

`scene.composition_batch_canvas` · 场景与构建 · 源码交付

入口：当前配方有效预览→调整配方布局→搜索/分组/多选整体移动或六向对齐→完整候选和目标列表检查→整批原文草稿应用→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\_patch\.rs：原子多目标局部位置与独立能力桥接**；独立Rust原子多目标position-only字节补丁，完整前后展开/最终预算和桥接能力/语义回执守护。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-batch-canvas/core-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-tests.log)、[docs/test-results/scene-composition-batch-canvas/core-focus-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-focus-tests.log)、[docs/test-results/scene-composition-batch-canvas/ui-tests-final\.log](../docs/test-results/scene-composition-batch-canvas/ui-tests-final.log) |
| 可移植 JS 语义 | **scene-source-layout\.mjs / scene-layout\.mjs：源码桥接、预览守护与共用Rust几何会话**；复用已有单会话Rust geometry/吸附/按尺寸align/100批次dirty历史，不为每实例创建独立历史。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-batch-canvas/core-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-tests.log)、[docs/test-results/scene-composition-batch-canvas/core-focus-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-focus-tests.log)、[docs/test-results/scene-composition-batch-canvas/ui-tests-final\.log](../docs/test-results/scene-composition-batch-canvas/ui-tests-final.log) |
| 可移植 JS 语义 | **scene-composition-batch-layout\.mjs：完整来源绑定与净位置批次**；完整source/model/所有稳定目标绑定，world-local双边界预检、净变化原子proposal和独立prepareApply。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-batch-canvas/core-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-tests.log)、[docs/test-results/scene-composition-batch-canvas/core-focus-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-focus-tests.log)、[docs/test-results/scene-composition-batch-canvas/ui-tests-final\.log](../docs/test-results/scene-composition-batch-canvas/ui-tests-final.log) |
| 交互与渲染 | **app-scene-composition-batch-layout\.js：独立多选/大纲/原文审批**；独立三语batch画布与大纲多选/search/group、审批targetlist/raw签名/异步owner/取消释放。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-batch-canvas/core-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-tests.log)、[docs/test-results/scene-composition-batch-canvas/core-focus-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-focus-tests.log)、[docs/test-results/scene-composition-batch-canvas/ui-tests-final\.log](../docs/test-results/scene-composition-batch-canvas/ui-tests-final.log) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用当前预览及主原文owner/hash/保存基线，完整candidate/全部targets/图片检查后原子内存应用，普通Save。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-batch-canvas/core-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-tests.log)、[docs/test-results/scene-composition-batch-canvas/core-focus-tests\.log](../docs/test-results/scene-composition-batch-canvas/core-focus-tests.log)、[docs/test-results/scene-composition-batch-canvas/ui-tests-final\.log](../docs/test-results/scene-composition-batch-canvas/ui-tests-final.log) |

平台：Linux本机编辑服务与Chrome配方原文/独立三语批次画布；共享Rust原生/WASM位置补丁与几何历史、实际桌面/移动准备副本按本轮报告；移动仅隔离纯模块，无Android画布宿主/界面或设备验收。边界：0.0.10源码交付（审查基线9065667）；独立批次切片，原recipe/World/Scene2D/执行协议及旧单实例helper/控制器/浏览器脚本保持。；当前同路径/摘要/保存基线有效配方绑定全部1–128个instanceId及placementId+actorKey；不同定义或同定义多个实例独立，组织侧带按原身份核对。；选择/检索/折叠/分组后代只属于独立视图，不改绘制顺序或原文，不以父预览selected授予来源写入权；默认当前actor或首实例。；复用一个Rust geometry会话的整体拖动、键盘、32像素锚点吸附、按有效尺寸六向对齐及最多100步历史；一次动作整批撤销，退出/失效打开释放共有32槽会话。；纯helper按每目标offset从world转local，未动轴沿用原局部值；world/local各±100000在任何几何/dirty/undo/redo改变前整批检查，任一非法/重复/foreign拒绝不留部分状态。；propose仅按作者放置/片段演员顺序携净变化目标及position，回到原位不出空覆盖；选集改变不删除本会话其他净变化目标。；Rust sceneComposition.patchPositions无状态原子合并1–128稳定放置/局部键位置目标，扫描一次组合精确编辑，同放置新增共用容器；前后完整展开和最终128KiB预算核对，范围外字节/BOM/行尾/未改数值/null/身份/组保持。；独立viento_core_scene_composition_positions_version()==1、supportsStudioCoreCompositionPositions与dispatcher；旧set/edit/expand域不接新op且继续可用，无JS补丁回退。桥接拒绝非目标语义/错误路径/坏回执。；prepareApply重验分离来源/hash/保存基线/全部UUID目标/规范顺序和整份精确回执，宿主完整预览所有目标及真实素材；最后live owner/token守护仅替换原文内存，普通Save处理持久化和外部冲突。；未完成raw数值锁换选/移动/对齐，静默字段变动不能绕过批准；纯换选可保留已检查几何，输入/历史变动失效。pending锁作者操作，late open/check/apply不影响新session，合法分离提案completion核对完整canonical快照和同一result。；独立三语界面复制并释放previewimages，不新取World图片清单；共享片段/偏移/其他属性/元数据/映射不改，无跨文件事务或跨视图统一撤销。；原生/WASM、相关专项、Chrome三语390px、完整应用与准备副本分别保存新证据；旧历史/评分/单实例字节保留，不推导新安装/Tauri窗口/Android画布宿主设备或执行引擎成熟度。。

下一步：现有字段/画布/偏移入口保持；共享演员、整份放置、组织组、定义增删和定义重命名各列独立切片。后续空间层次、跨视图历史、嵌套/跨文件/规模以及多placement偏移或其他字段批次单独定义和验收。

<a id="scene.composition_fragment_editor"></a>
### 共享片段演员六字段设置与关联覆盖审阅

`scene.composition_fragment_editor` · 场景与构建 · 源码交付

入口：当前配方预览选演员→编辑共享片段→raw声明显式勾选SET→全部引用/masks与完整候选检查→原文草稿→普通Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\_patch\.rs：原子共享演员声明与独立能力桥接**；独立fragment能力及六字段原子保真SET，完整展开所有放置/offset/预算。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-editor/core-tests\.log](../docs/test-results/scene-composition-fragment-editor/core-tests.log)、[docs/test-results/scene-composition-fragment-editor/core-fmt\.log](../docs/test-results/scene-composition-fragment-editor/core-fmt.log)、[docs/test-results/scene-composition-fragment-editor/core-clippy\.log](../docs/test-results/scene-composition-fragment-editor/core-clippy.log) |
| 可移植 JS 语义 | **scene-composition-fragments\.mjs：raw声明及全引用掩蔽绑定**；raw声明和全引用/masks绑定、净声明proposal与严格分离prepareApply。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-editor/core-tests\.log](../docs/test-results/scene-composition-fragment-editor/core-tests.log)、[docs/test-results/scene-composition-fragment-editor/core-fmt\.log](../docs/test-results/scene-composition-fragment-editor/core-fmt.log)、[docs/test-results/scene-composition-fragment-editor/core-clippy\.log](../docs/test-results/scene-composition-fragment-editor/core-clippy.log) |
| 交互与渲染 | **app-scene-composition-fragments\.js：显式SET/关联影响/原文审批**；独立三语显式字段选择、关联掩蔽及完整原文审批/raw签名/异步归属。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-editor/core-tests\.log](../docs/test-results/scene-composition-fragment-editor/core-tests.log)、[docs/test-results/scene-composition-fragment-editor/core-fmt\.log](../docs/test-results/scene-composition-fragment-editor/core-fmt.log)、[docs/test-results/scene-composition-fragment-editor/core-clippy\.log](../docs/test-results/scene-composition-fragment-editor/core-clippy.log) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用父完整候选/图片/全部target来源和主owner/token内存应用，普通Save。 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-editor/core-tests\.log](../docs/test-results/scene-composition-fragment-editor/core-tests.log)、[docs/test-results/scene-composition-fragment-editor/core-fmt\.log](../docs/test-results/scene-composition-fragment-editor/core-fmt.log)、[docs/test-results/scene-composition-fragment-editor/core-clippy\.log](../docs/test-results/scene-composition-fragment-editor/core-clippy.log) |

平台：Linux本机编辑服务与Chrome三语共享字段源码草稿；共享Rust原生/WASM原子声明补丁、桌面/移动准备副本范围按本轮报告；mobile仅隔离纯模块，不代表Android作者编辑宿主/设备或引擎执行。边界：0.0.10源码交付（审查基线9065667）；独立共享声明切片，只编辑现有fragmentId/actorKey演员六字段，不新增作者格式/World命令/执行协议。；表单仅raw作者声明，未声明留空；明确勾选才启用并发送字段，位置/尺寸成对；绝不拿selected实例有效值/局部覆盖补模板默认值。；SET-only position/size/color/speed/controls/imageResourceId非空子集，提案只净声明变化；已声明同值无变化，未声明显式添加当前effective同值仍是源码变化。；全部同fragment/key引用按作者放置顺序列{instanceId,placementId,overrides}，overrides固定六字段顺序；目标集合/顺序/局部掩蔽属于canonical审批回执，不仅列可见变化实例。；局部覆盖继续优先，逐实例显示净字段参与共享变化或被覆盖掩蔽；全遮蔽明确只改声明仍允许检查/应用；objectId/UUID/groupKey/组/继承开关/placement/override保持。；独立fragment ABI探针/supports/dispatcher与sceneComposition.patchFragmentActor；旧set/edit/positions/expand不accept新op，缺cap只关闭新入口，无JS字节补丁回退。；Rust复用严格scanner和保真JSON编辑，原子SET模板后完整展开所有放置；local/world各轴±100000及前后128KiB UTF8校验，保留其他原字节/BOM/行尾/数值写法。；imageResourceId:null仅原模板useProjectionDefaults=true；图片清单由父preview已有只读World读取并guard，独立UI不请求World/HTTP、无Canvas/图片副本或geometry/history会话。；纯helper首次await前分离source/model，绑定全相关稳定实例及来源；prepare重算source/hash/保存基线/targets集合和顺序/masks/精确afterContent/changedPaths，遗漏或伪造回执拒绝。；父preview检查完整候选/真实图片与全部sourceLocations目标；raw字段/checkbox签名及canonical候选绑定批准，pending锁操作，late open/check/apply和静默变化不授权修改新owner。；主编辑器最后live source owner/token及canonical回执守护仅更新内存；合法分离提案可完成，取消保留原草稿，普通Save处理持久化和外部冲突。；无模板字段reset/remove、结构创作、offset编辑、跨文件提交或跨视图统一undo；旧single/batch/override路径及历史证据保持，不提升Godot/Bevy/Android/安装成熟度。。

下一步：现有字段/画布/偏移入口保持；共享演员、整份放置、组织组、定义增删和定义重命名各列独立切片。后续空间层次、跨视图历史、嵌套/跨文件/规模以及多placement偏移或其他字段批次单独定义和验收。

<a id="scene.composition_fragment_inheritance"></a>
### 共享片段可选声明恢复与原子设置删除

`scene.composition_fragment_inheritance` · 场景与构建 · 源码交付

入口：当前配方预览→编辑共享片段→选择允许的声明恢复/其他字段设置→全引用掩蔽与完整候选检查→原文草稿→普通Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\_fragment\_patch\.rs：共享声明原子SET/RESET与独立fragment\_edit能力**；独立fragment\_edit原子SET/RESET及完整展开/偏移/预算、旧SET兼容 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-inheritance/core-fmt\.log](../docs/test-results/scene-composition-fragment-inheritance/core-fmt.log)、[docs/test-results/scene-composition-fragment-inheritance/core-clippy\.log](../docs/test-results/scene-composition-fragment-inheritance/core-clippy.log)、[docs/test-results/scene-composition-fragment-inheritance/core-wasm-build\.log](../docs/test-results/scene-composition-fragment-inheritance/core-wasm-build.log) |
| 可移植 JS 语义 | **scene-composition-fragments\.mjs：raw声明及全引用掩蔽绑定**；复用raw声明helper新增proposeEdit/reset与全引用masks严格prepare | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-inheritance/core-fmt\.log](../docs/test-results/scene-composition-fragment-inheritance/core-fmt.log)、[docs/test-results/scene-composition-fragment-inheritance/core-clippy\.log](../docs/test-results/scene-composition-fragment-inheritance/core-clippy.log)、[docs/test-results/scene-composition-fragment-inheritance/core-wasm-build\.log](../docs/test-results/scene-composition-fragment-inheritance/core-wasm-build.log) |
| 交互与渲染 | **app-scene-composition-fragments\.js：显式SET/关联影响/原文审批**；同表单五声明恢复、raw保留/互斥/net影响及来源批准守护 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-inheritance/core-fmt\.log](../docs/test-results/scene-composition-fragment-inheritance/core-fmt.log)、[docs/test-results/scene-composition-fragment-inheritance/core-clippy\.log](../docs/test-results/scene-composition-fragment-inheritance/core-clippy.log)、[docs/test-results/scene-composition-fragment-inheritance/core-wasm-build\.log](../docs/test-results/scene-composition-fragment-inheritance/core-wasm-build.log) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用父完整candidate/图片/targets审批和主owner/token内存应用，普通Save | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-inheritance/core-fmt\.log](../docs/test-results/scene-composition-fragment-inheritance/core-fmt.log)、[docs/test-results/scene-composition-fragment-inheritance/core-clippy\.log](../docs/test-results/scene-composition-fragment-inheritance/core-clippy.log)、[docs/test-results/scene-composition-fragment-inheritance/core-wasm-build\.log](../docs/test-results/scene-composition-fragment-inheritance/core-wasm-build.log) |

平台：Linux本机编辑服务与Chrome三语共享声明原文草稿；共享Rust原生/WASM原子保真补丁、桌面/隔离移动准备仅pure helper及实际WASM；无Android作者编辑宿主/设备或引擎执行。边界：0.0.10源码交付（审查基线9065667）；复用现有共享演员及作者格式，独立fragment_edit能力与操作，不重标原SET或执行/设备交付。；只移除现有fragmentId/actorKey可选字段；position必需禁止删除，size/color/speed/controls仅source useProjectionDefaults=true可删，imageResourceId任一继承状态可删；不更换定义/身份/组/继承开关/placement/override。；图片声明删除在flagtrue时重新继承投影，flagfalse时无图；显式null表示不用图片，与删除分开。原声明/局部覆盖优先级保持。；values与reset原始意图先严格验证无重复/未知/重叠，再只携净设置及实际存在的删除；新proposeEdit({values,reset})始终包含规范顺序reset，旧propose SET形状和旧cap继续可用。；Rust无状态原子设置/删除，保真必要分隔符与非目标字节/BOM/行尾/极端未改数值，完整展开全部放置并检查local/world坐标及前后128KiB预算，不分配UUID或几何历史。；独立viento_core_scene_composition_fragment_edit_version()==1/supportsStudioCoreCompositionFragmentEdit/dispatcher/editFragmentActor，旧操作域拒绝新op；缺新cap仅禁恢复，旧SET真实继续，无fakevalue删除或JS补丁回退。；GUI五个恢复选项默认不选，未声明/不允许删除禁用，无PositionReset；SET/RESET同字段互斥，取消恢复保留原始输入，表单不猜投影/effective结果。；影响列表只取净values键和reset，全部同fragment/key引用及固定六字段masks按source顺序进入canonical提案；局部覆盖仍优先，全掩蔽仍允许只改声明。；prepare在await前分离source/proposal，重算摘要/保存基线/全targets/顺序/masks/精确afterContent/changedPaths；父完整候选与实际图片检查，raw/checkbox/reset/canonical签名绑定批准。；pending锁全部操作；静默变动/过期owner/token/late open/check/apply不授权新session。主宿主最终live守护仅更新内存，普通Save保留原基线及外部冲突；取消不改作者数据。；Rust/native-WASM/UI/宿主/Chrome/prepared真实证据与旧历史分别保存；无共享结构/offset/跨文件/跨视图统一undo，无新安装/Tauri窗口/Android编辑宿主设备或执行引擎声明。。

下一步：现有字段/画布/偏移入口保持；共享演员、整份放置、组织组、定义增删和定义重命名各列独立切片。后续空间层次、跨视图历史、嵌套/跨文件/规模以及多placement偏移或其他字段批次单独定义和验收。

<a id="scene.composition_placement_editor"></a>
### 整组放置偏移与全成员原文审批

`scene.composition_placement_editor` · 场景与构建 · 源码交付

入口：当前配方预览选任一实例→调整整组偏移→raw坐标对/删除缺省→全部演员及组映射/原文差异/完整候选检查→原文草稿→普通Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\_placement\_patch\.rs：独立整组offset保真原子设置/删除**；独立placement cap/editPlacementOffset原子保真设置/删除与全展开边界 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-placement-offset/browser/browser\.json](../docs/test-results/scene-composition-placement-offset/browser/browser.json)、[docs/test-results/scene-composition-placement-offset/inheritance-regression/browser\.json](../docs/test-results/scene-composition-placement-offset/inheritance-regression/browser.json)、[docs/test-results/scene-composition-placement-offset/core-fmt\.log](../docs/test-results/scene-composition-placement-offset/core-fmt.log) |
| 可移植 JS 语义 | **scene-composition-placement\.mjs：全演员/组来源与精确offset提案**；rawoffset/全部actor-groupprovenance与sourceorder canonical提案/prepare | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-placement-offset/browser/browser\.json](../docs/test-results/scene-composition-placement-offset/browser/browser.json)、[docs/test-results/scene-composition-placement-offset/inheritance-regression/browser\.json](../docs/test-results/scene-composition-placement-offset/inheritance-regression/browser.json)、[docs/test-results/scene-composition-placement-offset/core-fmt\.log](../docs/test-results/scene-composition-placement-offset/core-fmt.log) |
| 交互与渲染 | **app-scene-composition-placement\.js：rawoffset/全成员/原文差异审批**；独立offset数值对/restore/全成员/只读差异与原始输入批准守护 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-placement-offset/browser/browser\.json](../docs/test-results/scene-composition-placement-offset/browser/browser.json)、[docs/test-results/scene-composition-placement-offset/inheritance-regression/browser\.json](../docs/test-results/scene-composition-placement-offset/inheritance-regression/browser.json)、[docs/test-results/scene-composition-placement-offset/core-fmt\.log](../docs/test-results/scene-composition-placement-offset/core-fmt.log) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用父完整candidate/图片/全目标来源和主owner/token仅内存应用，普通Save | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-placement-offset/browser/browser\.json](../docs/test-results/scene-composition-placement-offset/browser/browser.json)、[docs/test-results/scene-composition-placement-offset/inheritance-regression/browser\.json](../docs/test-results/scene-composition-placement-offset/inheritance-regression/browser.json)、[docs/test-results/scene-composition-placement-offset/core-fmt\.log](../docs/test-results/scene-composition-placement-offset/core-fmt.log) |

平台：Linux本机编辑服务与Chrome三语配方原文offset表单；共享Rust原生/WASM无状态补丁、prepared桌面/隔离移动仅purehelper和实际WASM，无Android作者编辑宿主或设备验收。边界：0.0.10源码交付（审查基线9065667）；独立placement cap1/操作/纯提案/GUI，原recipe/World/Scene2D/执行协议与旧作者入口保持。；现有placement的offset在每个演员localposition覆盖之后相加，影响全部映射演员；组织groups只分组无transform。其他placement/sharedfragment/override/groupstructure/UUID不变。；offset为raw有限数值对或nullabsence，UI缺声明留空并另说明effective[0,0]；明确SET零和删除显式零是不同原文变化，同已声明数值无净变化。；UI restore仅declared offset可用，保留未完成原始输入，取消restore重新开放原输入；完整数值对各轴±100000，全演员world边界任一越界候选原子拒绝。；Rust无状态editPlacementOffset复用strictscanner与保真JSONpatch，前后完整展开与128KiB预算；BOM/CRLF/未改极端数字/其他原文保持，不分配身份或几何历史。；独立viento_core_scene_composition_placement_version()==1/supportsStudioCoreCompositionPlacement/dispatcher；旧域拒绝新op，缺cap仅关新入口，旧set/edit/fragment/geometry操作保留，无JS回退。；createSceneCompositionPlacementDraft首次await前分离source/model，复用完整预览绑定并额外核对所有actor/groupprovenance；selected实例只选定placement，不将globalviewselection作为权限。；proposal严格绑定scene/source/hash/保存基线/instance/placement/fragment/offset及sourceorder全targets{instanceId,actorKey}/groups{groupId,groupKey}/exactafterContent/changedPaths；prepare重算全身份映射/顺序/回执。；独立表单显示全实例及组织组、只读source diff和完整candidate，raw/reset与canonical签名绑定批准；父预览完整模型/图片/所有target来源守护，pending锁操作，silent/late/stale不授权新session。；主编辑器最后live owner/token守护仅内存应用，ordinarySave持久化及外部冲突；取消保留作者草稿，合法分离复制回执可完成。无Canvas/媒体副本/geometry会话、结构/其他字段/跨文或统一undo。；本轮Rust/真实native-WASM/UI/宿主/Chrome/prepared证据另存；旧历史评分/作者切片/Godot后端字节保护，不声明新安装/Tauri窗口/Android编辑设备、GPU或执行引擎成熟度。。

下一步：现有字段/画布/偏移入口保持；共享演员、整份放置、组织组、定义增删和定义重命名各列独立切片。后续空间层次、跨视图历史、嵌套/跨文件/规模以及多placement偏移或其他字段批次单独定义和验收。

<a id="backend.project_management"></a>
### 后端派生工程清单、只读核对与服务回收

`backend.project_management` · 场景与构建 · 源码交付

入口：成功构建→统一清单→后端工程列表／owned buildId检查→来源／工具／库存／资源副本／证据／保留原因

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **backend-project\.mjs：版本化来源、库存与生命周期纯清单**；纯schema1来源／库存／预算／冻结DTO | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-management/core-regression-final\.log](../docs/test-results/backend-project-management/core-regression-final.log)、[docs/test-results/backend-project-management/retention-boundary-final\.log](../docs/test-results/backend-project-management/retention-boundary-final.log)、[docs/test-results/backend-project-management/backend-cache-final\.log](../docs/test-results/backend-project-management/backend-cache-final.log) |
| 本机服务与适配 | **node-backend-project：冻结再生成与完整工程只读核对**；完整冻结计划和已知byte来源核对 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-management/core-regression-final\.log](../docs/test-results/backend-project-management/core-regression-final.log)、[docs/test-results/backend-project-management/retention-boundary-final\.log](../docs/test-results/backend-project-management/retention-boundary-final.log)、[docs/test-results/backend-project-management/backend-cache-final\.log](../docs/test-results/backend-project-management/backend-cache-final.log) |
| 本机服务与适配 | **宿主工程所有权、保留、工程列表与CLI检查**；创建者所有权／安全普通回收／CLI冷检查 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-management/core-regression-final\.log](../docs/test-results/backend-project-management/core-regression-final.log)、[docs/test-results/backend-project-management/retention-boundary-final\.log](../docs/test-results/backend-project-management/retention-boundary-final.log)、[docs/test-results/backend-project-management/backend-cache-final\.log](../docs/test-results/backend-project-management/backend-cache-final.log) |
| 交互与渲染 | **三语后端工程详情与历史选择**；三语只读列表／详情与延迟批准守护 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-management/core-regression-final\.log](../docs/test-results/backend-project-management/core-regression-final.log)、[docs/test-results/backend-project-management/retention-boundary-final\.log](../docs/test-results/backend-project-management/retention-boundary-final.log)、[docs/test-results/backend-project-management/backend-cache-final\.log](../docs/test-results/backend-project-management/backend-cache-final.log) |

平台：Linux本机编辑服务与CLI；实际Godot4.7.2／Bevy0.19.1可信无头程序，Chrome154三语390px、prepared桌面／移动纯DTO一致性；无新安装Tauri窗口／Androidhost或设备验收。边界：0.0.10源码交付（审查基线9065667）；作者workspace仍权威，Godot原生生成工程与Bevy数据包复用schema1管理清单。；清单记录冻结来源、backend／adapter／tool身份、入口、生成／资源副本／作者源码副本角色；build／snapshot／source-map三个证据按精确bytes SHA锁定，无本机工具路径或执行权限。；纯DTO严格分离冻结及pretty UTF-8 4MiB预算；Node重新恢复冻结计划／生成器／适配器／source-map／库存与字节，无工具进程、作者源读取、修复或采纳。；旧无manifest只读派生recorded=false，新manifest语义／证据篡改拒绝；extra文件／目录／链接／sessions明示complete=false，不深入陌生树，不等于可删或可执行授权。；详情仅opaque buildId；本会话创建时物理目录inode/Symbol ledger/manifest hash不能从磁盘清单重新伪造删除所有权。跨服务恢复另列backend.project_catalog，恢复条目统一preserved。；每backend分目录；最多3份自动普通输出，prune先核原样bytes/tree后quarantine并再次核对；修改／新增／根替换／硬链接／报告或删除失败明确preserved。失败partial输入同样receipt保护，无并发同UID事务锁承诺。；GUI三语／390px只读来源与库存，详情owner／late／close／场景及后端身份守护，选择旧详情不改变latest运行；无任意本机path输入。；CLI冷inspect支持相对目录与source offline，run／suite从冻结backend选择对应env工具；运行仍独立验证执行字节及工具，清单不成为脚本输入。；Godot已知GD UID／资源import sidecars按可信生成路径清理，adapter指纹变化需旧构建重建，冻结7生成／runtime字节及协议保持。；持久catalog与冻结工程选择另列backend.project_catalog；本清单切片不提供生成工程回导／手动强删／任意独立发行／新ns-nova执行／Androidhost能力。；Bevy Rust工作树源工程显示独立bevy-rust-project类别、Cargo入口和源码交付限制；沿用已有纯清单、库存核对和owner守护。新增详情证据列在behavior.bevy_rust，旧管理评分保持。；0.1.3之后项目级多Scene2D组装由build.project_assembly单列：新增项目计划／成员来源／闭包适配不改变本功能既有单场景评分和历史验收。。

下一步：持久创建者索引和跨服务恢复已另列backend.project_catalog；继续定义生成工程作者化／导入、显式删除、跨缓存迁移和独立发行，不扫描缓存自动收养。

<a id="backend.project_catalog"></a>
### 后端工程持久列表、冻结选择与旧执行链对接

`backend.project_catalog` · 场景与构建 · 源码交付

入口：创建成功→原子宿主索引→重启历史列表→显式核验选择→原运行／控制／用例／验收组

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **backend-project\.mjs：版本化来源、库存与生命周期纯清单**；复用严格纯清单DTO，不添加宿主IO至领域 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-catalog/results\.json](../docs/test-results/backend-project-catalog/results.json)、[docs/test-results/backend-project-catalog/full-check-frozen\.log](../docs/test-results/backend-project-catalog/full-check-frozen.log)、[docs/test-results/backend-project-catalog/full-check-initial\.log](../docs/test-results/backend-project-catalog/full-check-initial.log) |
| 本机服务与适配 | **本机创建登记、原子索引与恢复身份guard**；持久索引与只读／运行恢复身份，清理权限分离 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-catalog/results\.json](../docs/test-results/backend-project-catalog/results.json)、[docs/test-results/backend-project-catalog/full-check-frozen\.log](../docs/test-results/backend-project-catalog/full-check-frozen.log)、[docs/test-results/backend-project-catalog/full-check-initial\.log](../docs/test-results/backend-project-catalog/full-check-initial.log) |
| 本机服务与适配 | **服务重启历史、显式运行选择与冻结控制上下文**；恢复列表／冻结选择与原控制验收服务对接 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-catalog/results\.json](../docs/test-results/backend-project-catalog/results.json)、[docs/test-results/backend-project-catalog/full-check-frozen\.log](../docs/test-results/backend-project-catalog/full-check-frozen.log)、[docs/test-results/backend-project-catalog/full-check-initial\.log](../docs/test-results/backend-project-catalog/full-check-initial.log) |
| 交互与渲染 | **三语历史来源、当前运行目标与强制刷新**；明确运行工程／来源与三语强制刷新 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-catalog/results\.json](../docs/test-results/backend-project-catalog/results.json)、[docs/test-results/backend-project-catalog/full-check-frozen\.log](../docs/test-results/backend-project-catalog/full-check-frozen.log)、[docs/test-results/backend-project-catalog/full-check-initial\.log](../docs/test-results/backend-project-catalog/full-check-initial.log) |

平台：Linux本机服务Godot4.7.2／Bevy0.19.1及Chrome154三语390px、桌面prepared副本；Android仅已有pureDTO保持，无安装或设备验收。边界：0.0.10源码交付（审查基线9065667）；只登记创建成功工程，恢复读入不生成删除ledger或隐式当前运行目标。；Node索引绑定backend／namespace、relative目录、source UUID／path、物理dev／ino与manifestSHA，strictdetached输入、256条／1MiB预算、跨进程锁／原子发布，不扫描陌生目录。；catalog恢复只列表，无作者正文、资源、工具探测／生成进程；显式选择完整inspect当前generator／adapter／bytes，重新绑定冻结control targets后复用原execute路径。；可读作品小清单的workspaceUUID另外核对，离线仍可检查与选取；新服务提供仅冻结场景，旧cachedscenes保留并通过全局sourceoffline诊断阻止author动作。；旧详情检查不会设置运行目标；选择epoch／job／latest／root／manifest／close前后守护；状态GET不重发select，lostresponse只GETreconcile。；显式Refresh强制核对索引与作者状态；prev记录变化或缺失撤销选择，currentwriteownership不因索引缺项而丢失；activejob保持已准入上下文直到结束。；恢复工程统一preserved，selection不获得自动回收权；currentpristine3回收更新索引／quarantine路径；unknown／manual／sessions继续保留。；Godot1图片／2实例／3 GDS与Bevy2真实重启后运行；两实例后端另接4步控制、三断言、两成员组／叶报告，作者与frozenbytes保持。；中英日390px、实际Chrome来源离线／lateclose／forcedrefresh与Bevy数据工程另证；prepared副本只证明sourcecopy与copyhost／pureVM，不提升Tauri安装或Androidhost成熟度。；CLI及本轮前未登记输出不自动入GUI，只有冷inspect；root／cache路径变化不自动迁移，索引本机状态不进作者包；无手动删除／回导／独立发行／native ns-nova。；0.1.3之后项目级多Scene2D组装由build.project_assembly单列：新增项目计划／成员来源／闭包适配不改变本功能既有单场景评分和历史验收。。

下一步：明确移除登记与删除产物的审阅边界、跨路径缓存迁移、可见保留预算；旧会话报告历史恢复单独接入。

<a id="scene.composition_structure_editor"></a>
### 共享片段演员增删、全放置身份与原文创作

`scene.composition_structure_editor` · 场景与构建 · 源码交付

入口：源码配方预览→编辑片段结构→新增/移除成员→全放置身份和覆盖影响→完整检查→原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **scene\_composition\_structure\_patch\.rs：原子模板演员和全放置身份增删**；独立structure能力与原子保真全映射增删 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-structure/results\.json](../docs/test-results/scene-composition-structure/results.json)、[docs/test-results/scene-composition-structure/core-native-test\.log](../docs/test-results/scene-composition-structure/core-native-test.log)、[docs/test-results/scene-composition-structure/app-check\.log](../docs/test-results/scene-composition-structure/app-check.log) |
| 可移植 JS 语义 | **scene-composition-structure\.mjs：冻结原文目录与exact结构提案**；未放置片段原文目录、影响身份与精确回执 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-structure/results\.json](../docs/test-results/scene-composition-structure/results.json)、[docs/test-results/scene-composition-structure/core-native-test\.log](../docs/test-results/scene-composition-structure/core-native-test.log)、[docs/test-results/scene-composition-structure/app-check\.log](../docs/test-results/scene-composition-structure/app-check.log) |
| 交互与渲染 | **app-scene-composition-structure\.js：成员创作与全放置审阅**；显式成员创作、稳定UUID、全影响与原文审阅 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-structure/results\.json](../docs/test-results/scene-composition-structure/results.json)、[docs/test-results/scene-composition-structure/core-native-test\.log](../docs/test-results/scene-composition-structure/core-native-test.log)、[docs/test-results/scene-composition-structure/app-check\.log](../docs/test-results/scene-composition-structure/app-check.log) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用父完整候选和主编辑器来源守护/普通保存 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-structure/results\.json](../docs/test-results/scene-composition-structure/results.json)、[docs/test-results/scene-composition-structure/core-native-test\.log](../docs/test-results/scene-composition-structure/core-native-test.log)、[docs/test-results/scene-composition-structure/app-check\.log](../docs/test-results/scene-composition-structure/app-check.log) |

平台：Linux本机编辑服务和Chrome三语配方结构表单；Rust原生/WASM、prepared桌面/移动纯helper一致性；无Android编辑宿主或设备验收。边界：0.0.10源码交付（审查基线9065667）；已有recipe v1生成普通Scene2D v3，不升级作者/World/执行格式。；一个操作原子新增完整演员声明与全部相关放置显式instance UUID，或移除模板演员/所有actorIds成员/该键覆盖条目；组和其他身份/字段/原文保持。；新ID拒已有实例/组/placement和配方身份碰撞，不从局部key/数组索引派生；每放置ID在一次待审操作和重检间保持，Rust/helper不分配ID。；全部相关placement必须按作者顺序完整映射；未放置fragment可空targets/instances，所有fragment至少一演员、声明与展开128/source128KiB/最终坐标各自准入。；未放置片段检查声明及登记依赖，没有有效实例渲染；未声明投影默认资源的实际字节/effective值在将来放置时另外检查，不声明此处已验。；Rust独立可选structure cap/dispatcher保真splice；旧expand/fragment/set/reset/positions/placement操作与探针保持，缺cap仅关新入口，无JS规则回退。；纯helper在首次await前分离source/model；冻结public片段目录，私有snapshot生成exact edit/targets/afterContent/changedPaths；prepare重算来源hash/base/影响/精确回执。；GUI toolbar不依赖选中演员，允许unused；注册定义/兼容游戏投影/已登记图片/组织组选项，中英日及390px；原始输入/owner/完整候选审批绑定。；父控制器完整preview+真实依赖，并从Rust展开核对全演员/组身份和来源；允许selected opener删除。主编辑器最后核owner/token仅内存应用，ordinarySave保存/外部冲突。；真实Chrome新增/移除/取消/保存重开/图片拒绝/外部冲突与旧single/batch回归另证；prepared桌面及标准VM移动pure+WASM不代表新版安装或Android编辑/设备。；片段/组/placement增删、跨文件/嵌套、空间transform、统一历史、可执行recipe和运行引擎扩展不在此切片。。

下一步：整份放置、组织组、定义增删与定义重命名已分别列为独立切片；继续定义空间层次、场景文本组织和跨视图历史合同。

<a id="scene.authoring_workflow"></a>
### 独立场景创作流程、候选验收与宿主接口

`scene.authoring_workflow` · 场景与构建 · 源码交付

入口：六个独立配方编辑区→自身能力与来源→完整候选审阅→同源草稿应用→宿主导航→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **scene-authoring-candidate\.mjs：固定语义候选回执验收**；来源摘要和独立domain目标验收 | 3 / 3 / 4 / 3 | [docs/test-results/scene-authoring-workflow/results\.json](../docs/test-results/scene-authoring-workflow/results.json)、[docs/test-results/scene-authoring-workflow/app-check\.log](../docs/test-results/scene-authoring-workflow/app-check.log)、[docs/test-results/scene-authoring-workflow/new-tests\.log](../docs/test-results/scene-authoring-workflow/new-tests.log) |
| 可移植 JS 语义 | **scene-authoring-workflow\.mjs：独立入口生命周期与窄状态**；可注入异步owner、窄状态和私有回执 | 3 / 3 / 4 / 3 | [docs/test-results/scene-authoring-workflow/results\.json](../docs/test-results/scene-authoring-workflow/results.json)、[docs/test-results/scene-authoring-workflow/app-check\.log](../docs/test-results/scene-authoring-workflow/app-check.log)、[docs/test-results/scene-authoring-workflow/new-tests\.log](../docs/test-results/scene-authoring-workflow/new-tests.log) |
| 交互与渲染 | **app-scene-authoring\.js：来源、目录、预览与界面连接**；六独立UI的browser连接和宿主导航交接 | 3 / 3 / 4 / 3 | [docs/test-results/scene-authoring-workflow/results\.json](../docs/test-results/scene-authoring-workflow/results.json)、[docs/test-results/scene-authoring-workflow/app-check\.log](../docs/test-results/scene-authoring-workflow/app-check.log)、[docs/test-results/scene-authoring-workflow/new-tests\.log](../docs/test-results/scene-authoring-workflow/new-tests.log) |
| 交互与渲染 | **app-source-location\.js / app-runtime\.js / app-scene-preview\.js**；复用未改原文宿主最后检查与普通保存 | 3 / 3 / 4 / 3 | [docs/test-results/scene-authoring-workflow/results\.json](../docs/test-results/scene-authoring-workflow/results.json)、[docs/test-results/scene-authoring-workflow/app-check\.log](../docs/test-results/scene-authoring-workflow/app-check.log)、[docs/test-results/scene-authoring-workflow/new-tests\.log](../docs/test-results/scene-authoring-workflow/new-tests.log) |

平台：Linux本机服务/Chrome六创作入口、prepared桌面和标准VM移动纯层；非安装/设备。边界：0.0.10源码交付；九创作入口分别维护输入、审批、选择和局部历史，没有跨区统一撤销。；纯candidate固定八种kind：instance（覆盖／单实例布局共用）、positions、fragment、placement、structure、placements、groups、definitions；核对摘要、来源及完整目标，unknown kind与bad shape闭合拒绝。；纯workflow使用注入来源/目录/预览/摘要/应用/成功通知接口，不导入DOM、HTTP、Node或具体执行引擎。；每入口仅暴露六个公共来源字段和自己的能力，不读取兄弟flag、构建结果或后端工程；执行中编辑等原权限仍关闭。；提案与model/actor在await前分离，open/review/apply各自epoch拒绝late/reentrant响应；关闭/文档/source token变化失效，旧临时preview仍尽力释放。；应用成功合法推进source token，完成仅接纳本入口exact结果回执/完整提案/当前owner；跨区回执和重放拒绝，纯层不聚焦或关闭窗口。；web adapter绑定九创作UI及HTTP/catalog；构建父仅交接窗口归属和成功导航，source host保留最后检查、内存应用、baseline和普通Save。3D只读来源视图独立，不借用配方候选或执行权限。；最初六入口抽取时，Rust/WASM、recipe/World/runtime格式、六domain补丁和UI/sourcehost原字节保持；旧桥接测试仅更新共享函数identity断言并保留双方完整审阅/释放保护。后续结构领域按各自专题证据接入，未改原数据协议。；最初抽取专题的固定Node全量、51新专项与37真实Chrome流程按当时六入口范围保留；后续三个结构入口的验证另列各专题。prepared标准VM复用不计安装窗口／Android编辑设备验收。；普通场景事务、执行生命周期、人机工程新面板/键盘/焦点交互、跨文件历史和自动保存不在这次接口拆分。。

下一步：沿独立来源、审阅、应用和导航接口继续场景结构创作，再逐区验证面板、键盘、焦点与跨区历史。

<a id="studio.system_modules"></a>
### Studio 系统装配与工程增量能力需求

`studio.system_modules` · 工程与工作台 · 源码交付

入口：工程模板／清单需求→固定模块规划→各区显式接口→宿主服务准入→原文普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **studio-modules\.mjs：系统注册与增量需求规划**；固定注册、依赖和局部需求诊断 | 3 / 3 / 4 / 3 | [docs/test-results/studio-system-modules/results\.json](../docs/test-results/studio-system-modules/results.json)、[docs/test-results/studio-system-modules/app-check\.log](../docs/test-results/studio-system-modules/app-check.log)、[docs/test-results/studio-system-modules/new-tests\.log](../docs/test-results/studio-system-modules/new-tests.log) |
| 交互与渲染 | **Studio view assembly and host diagnostics**；启动装配与各区窄接口 | 3 / 3 / 3 / 3 | [docs/test-results/studio-system-modules/results\.json](../docs/test-results/studio-system-modules/results.json)、[docs/test-results/studio-system-modules/app-check\.log](../docs/test-results/studio-system-modules/app-check.log)、[docs/test-results/studio-system-modules/new-tests\.log](../docs/test-results/studio-system-modules/new-tests.log) |
| 工程定义与格式 | **studioProfile：工程定义、原生模板与迁移声明**；工程声明与新增配置快照 | 3 / 3 / 3 / 3 | [docs/test-results/studio-system-modules/results\.json](../docs/test-results/studio-system-modules/results.json)、[docs/test-results/studio-system-modules/app-check\.log](../docs/test-results/studio-system-modules/app-check.log)、[docs/test-results/studio-system-modules/new-tests\.log](../docs/test-results/studio-system-modules/new-tests.log) |
| 桌面宿主 | **studioProfile：工程定义、原生模板与迁移声明**；原生模板复制、旧摘要和迁移保留 | 3 / 3 / 3 / 3 | [docs/test-results/studio-system-modules/results\.json](../docs/test-results/studio-system-modules/results.json)、[docs/test-results/studio-system-modules/app-check\.log](../docs/test-results/studio-system-modules/app-check.log)、[docs/test-results/studio-system-modules/new-tests\.log](../docs/test-results/studio-system-modules/new-tests.log) |

平台：Linux实际HTTP／Chrome、原生模板归档与prepared桌面／移动纯层；非安装／设备。边界：0.0.10源码交付；系统基础边界，而非全部功能内部拆分。；当前八固定模块／24声明能力按依赖注册；重复提供者／缺依赖／循环／版本错误闭合拒绝，没有动态代码路径。3D模块依赖普通文档模块，不依赖World或构建。；工程studioProfile是增量required／optional数据；缺实际3D核心／Rust作者执行／未来API不关闭普通正文模块，静态active不授予写或运行权限，也不证明工具已安装。；新增配置严格校验并在await前分离，已有未来／无效声明原样读取和备份迁移，仅产生局部诊断。；GUI只在启动时装配七个区域（原六区加独立3D视图），各区拿自己的端口；正文模块保留既有宿主权威，media可选拿导出函数；私有controller和作者内容不外泄，只读snapshot供后续诊断面板。；正文宿主保留source／草稿／普通Save权威，语言先初始化；实际capability检测与工程加载接入compositionroot。；原生模板可选复制studioProfile，有字段纳入provenance；无字段旧包序列化和digest不变，戏剧scene依旧prose。；World与构建区内部仍聚合，原2D预览仍受构建区可用性约束；独立3D只读视图另列scene.primitives3d。不提供热卸载、插件执行或权限沙箱，也不声称全部内部功能已拆分。；系统基础专题当时七模块／22能力，51新专项、53原生PASS与1旧full-size忽略、7实际Chrome流程和prepared标准VM分别保留；后续第八3D模块与24声明能力的验证另列scene.primitives3d。无安装／Android设备验收。。

下一步：沿接口继续拆正文生命周期、World命令与2D场景预览／执行贡献；独立3D表示、计划和视图已列首切片，资源、空间层级、行为和进一步工程模板需求分别接入。

<a id="scene.composition_placements_editor"></a>
### 整份片段放置新增、保真复制与移除

`scene.composition_placements_editor` · 场景与构建 · 源码交付

入口：当前配方原文预览→管理片段放置→完整候选及身份审阅→应用原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **placements\_patch\.rs：独立整份放置CST补丁**；严格输入/展开预算及原文CST修改 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-placement-structure/results\.json](../docs/test-results/scene-composition-placement-structure/results.json)、[docs/test-results/scene-composition-placement-structure/app-check\.log](../docs/test-results/scene-composition-placement-structure/app-check.log)、[docs/test-results/scene-composition-placement-structure/core-results\.json](../docs/test-results/scene-composition-placement-structure/core-results.json) |
| 可移植 JS 语义 | **scene-composition-placements\.mjs：纯提案与创作回执**；来源提案、全身份复核和独立创作回执 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-placement-structure/results\.json](../docs/test-results/scene-composition-placement-structure/results.json)、[docs/test-results/scene-composition-placement-structure/app-check\.log](../docs/test-results/scene-composition-placement-structure/app-check.log)、[docs/test-results/scene-composition-placement-structure/core-results\.json](../docs/test-results/scene-composition-placement-structure/core-results.json) |
| 交互与渲染 | **整份放置管理：独立表单、预览连接与原文宿主**；各自表单、目录与完整预览连接 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-placement-structure/results\.json](../docs/test-results/scene-composition-placement-structure/results.json)、[docs/test-results/scene-composition-placement-structure/app-check\.log](../docs/test-results/scene-composition-placement-structure/app-check.log)、[docs/test-results/scene-composition-placement-structure/core-results\.json](../docs/test-results/scene-composition-placement-structure/core-results.json) |
| 存储与事务 | **整份放置管理：独立表单、预览连接与原文宿主**；原文内存应用及既有普通Save冲突边界 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-placement-structure/results\.json](../docs/test-results/scene-composition-placement-structure/results.json)、[docs/test-results/scene-composition-placement-structure/app-check\.log](../docs/test-results/scene-composition-placement-structure/app-check.log)、[docs/test-results/scene-composition-placement-structure/core-results\.json](../docs/test-results/scene-composition-placement-structure/core-results.json) |

平台：Linux实际HTTP/Chrome中英日390px原文创作、共享Rust原生/WASM和实际桌面/移动准备副本；非安装或Android设备。边界：0.0.10源码交付（审查基线9065667）；recipe/World/Scene2D/后端协议不变，未增加系统注册模块或声明能力。；新增已有片段（含原未使用片段）或复制已有放置均追加一个数组项，分配一次新的placement/全actor/group UUID；定义objectId可复用。；复制原placement CST，仅替换身份值token；保留原offset省略/显式零、六字段局部覆盖/null、顺序、空数组、数值词法和原文格式。；移除一份已有放置及其全部映射/覆盖，允许移除预览选中演员；不能删除最后一份放置。；独立可选placements_version=1和三操作；缺能力只关闭新入口，旧核心/六编辑入口保持。128KiB和完整展开的128演员/组/放置预算继续生效。；纯接口在await前分离输入；宿主重构动作、全部身份与原文补丁，完整候选检查新消费的投影/图片及全部actor/group贡献来源。；独立创作kind=placements与单placement offset编辑分开；各区不互相导入，原文仍只应用内存后普通Save处理持久化和外部冲突。；2744全应用、64新增JS、138共享核心（10新增）、8实际Chrome流程及114桌面/移动prepared标准VM案例分别记录，专项与全量重叠。；新操作只追加/移除整份放置；无重排、片段/组定义结构编辑、空间变换、多文件事务或跨视图统一历史，无安装/设备验收。。

下一步：片段演员、组织组、定义结构与重命名已另列独立创作能力；继续定义放置重排、空间层次、跨视图历史和规模边界。

<a id="scene.composition_groups_editor"></a>
### 共享片段组织组新增、名称／父组编辑、演员归组与空叶组移除

`scene.composition_groups_editor` · 场景与构建 · 源码交付

入口：当前配方原文预览→编辑组织分组→全放置组织关系及候选审阅→应用原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **groups\_patch\.rs：独立组织组四动作CST补丁**；严格组动作/全展开预算及原文CST修改 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-group-authoring/results\.json](../docs/test-results/scene-composition-group-authoring/results.json)、[docs/test-results/scene-composition-group-authoring/app-check\.log](../docs/test-results/scene-composition-group-authoring/app-check.log)、[docs/test-results/scene-composition-group-authoring/core-results\.json](../docs/test-results/scene-composition-group-authoring/core-results.json) |
| 可移植 JS 语义 | **scene-composition-groups\.mjs：全放置组织提案与创作回执**；来源提案、全身份及组名/父组/成员复核和独立创作回执 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-group-authoring/results\.json](../docs/test-results/scene-composition-group-authoring/results.json)、[docs/test-results/scene-composition-group-authoring/app-check\.log](../docs/test-results/scene-composition-group-authoring/app-check.log)、[docs/test-results/scene-composition-group-authoring/core-results\.json](../docs/test-results/scene-composition-group-authoring/core-results.json) |
| 交互与渲染 | **组织组创作：独立表单、预览连接与原文宿主**；各自表单、目录与完整预览连接 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-group-authoring/results\.json](../docs/test-results/scene-composition-group-authoring/results.json)、[docs/test-results/scene-composition-group-authoring/app-check\.log](../docs/test-results/scene-composition-group-authoring/app-check.log)、[docs/test-results/scene-composition-group-authoring/core-results\.json](../docs/test-results/scene-composition-group-authoring/core-results.json) |
| 存储与事务 | **组织组创作：独立表单、预览连接与原文宿主**；原文内存应用及既有普通Save冲突边界 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-group-authoring/results\.json](../docs/test-results/scene-composition-group-authoring/results.json)、[docs/test-results/scene-composition-group-authoring/app-check\.log](../docs/test-results/scene-composition-group-authoring/app-check.log)、[docs/test-results/scene-composition-group-authoring/core-results\.json](../docs/test-results/scene-composition-group-authoring/core-results.json) |

平台：Linux实际HTTP/Chrome中英日390px原文创作、共享Rust原生/WASM和实际桌面/移动准备副本；非安装或Android设备。边界：0.0.10源码交付（审查基线9065667）；recipe/World/Scene2D/后端协议不变，未增加系统注册模块或声明能力。；新增共享片段组织组，一次分配各引用放置的新group UUID；现有组局部键与全部actor/placement身份保持，未放置片段使用空目标列表。；名称和父组全量编辑、单演员归组或取消归组仅改共享声明；无净变化保留原字节，name保留原字符串，父组不得形成环或超过16层。；仅删除无直接演员和直接子组的空叶组并移除各放置映射；无隐式提升/成员转移，可删除最后组，保留groups:[]与groupIds:{}。；独立可选groups_version=1和四操作；缺能力只关闭新入口，旧核心/七编辑入口保持。128KiB和完整展开的128演员/组/放置及16层预算继续生效。；纯接口在await前分离输入；宿主重构动作、全部身份与精确原文补丁，完整候选检查投影/图片、全部actor/group贡献来源以及组名/父组/有序演员归属。；独立创作kind=groups与其余七区分开；各区不互相导入，源宿主仍只应用内存后普通Save处理持久化和外部冲突。；2816全应用、72新增JS、150共享核心（12新增）、10实际Chrome流程及142桌面/移动prepared标准VM案例分别记录，专项与全量重叠。；新操作仅组织分组；演员有效字段/绘制顺序/offset/局部覆盖原文保持；无片段定义编辑、重排、空间变换、多文件事务或跨视图统一历史，无安装/设备验收。。

下一步：定义结构与重命名已另列独立能力；继续定义组空间变换、重排及跨视图历史，保持组织组与空间层级分离。

<a id="scene.composition_definitions_editor"></a>
### 共享片段定义新增、独立复制与未放置定义移除

`scene.composition_definitions_editor` · 场景与构建 · 源码交付

入口：当前配方原文预览→管理片段定义→完整来源与候选审阅→应用原文草稿→普通保存；放置仍由独立入口处理

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **definitions\_patch\.rs：定义三动作及来源定位CST接口**；定义三动作/全展开预算及原文CST定位与修改 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-definition-authoring/results\.json](../docs/test-results/scene-composition-definition-authoring/results.json)、[docs/test-results/scene-composition-definition-authoring/app-check\.log](../docs/test-results/scene-composition-definition-authoring/app-check.log)、[docs/test-results/scene-composition-definition-authoring/core-results\.json](../docs/test-results/scene-composition-definition-authoring/core-results.json) |
| 可移植 JS 语义 | **scene-composition-definitions\.mjs：完整原始定义提案与来源创作回执**；来源提案、完整有效字段及贡献来源复核和独立创作回执 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-definition-authoring/results\.json](../docs/test-results/scene-composition-definition-authoring/results.json)、[docs/test-results/scene-composition-definition-authoring/app-check\.log](../docs/test-results/scene-composition-definition-authoring/app-check.log)、[docs/test-results/scene-composition-definition-authoring/core-results\.json](../docs/test-results/scene-composition-definition-authoring/core-results.json) |
| 交互与渲染 | **片段定义：独立表单、预览连接与原文宿主**；各自表单、目录与完整预览连接 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-definition-authoring/results\.json](../docs/test-results/scene-composition-definition-authoring/results.json)、[docs/test-results/scene-composition-definition-authoring/app-check\.log](../docs/test-results/scene-composition-definition-authoring/app-check.log)、[docs/test-results/scene-composition-definition-authoring/core-results\.json](../docs/test-results/scene-composition-definition-authoring/core-results.json) |
| 存储与事务 | **片段定义：独立表单、预览连接与原文宿主**；原文内存应用及既有普通Save冲突边界 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-definition-authoring/results\.json](../docs/test-results/scene-composition-definition-authoring/results.json)、[docs/test-results/scene-composition-definition-authoring/app-check\.log](../docs/test-results/scene-composition-definition-authoring/app-check.log)、[docs/test-results/scene-composition-definition-authoring/core-results\.json](../docs/test-results/scene-composition-definition-authoring/core-results.json) |

平台：Linux实际HTTP/Chrome中英日390px原文创作、共享Rust原生/WASM和实际桌面/移动准备副本；非安装或Android设备。边界：0.0.10源码交付（审查基线9065667）；recipe/World/Scene2D/后端协议不变，未增加系统注册模块或声明能力。；新增完整原始片段定义，界面先选择一个演员；复制仅替换所复制fragmentId值token并追加独立未放置定义；全原始声明和局部键保持。；仅移除没有任何原始placement引用的定义；至少保留一个定义，没有隐式删除放置或实例、身份分配、重排或重命名。；定义操作targets严格为空；完整展开后有效演员字段、绘制顺序和组织关系保持；删除未使用定义后重新验证JSON Pointer、UTF-16范围和有序贡献来源。；独立可选definitions_version=1与Rust CST操作；缺能力只关闭新入口，旧八个入口保持，128KiB、32定义和完整展开128演员/组/放置预算继续生效。；未放置定义候选校验全部原始对象和显式图片注册引用；有效投影和实际图片字节仍在首次放置复核，未扩大未放置依赖协议。；纯提案与独立kind=definitions接入第九创作域；宿主先分离输入、完整候选校验，再只应用内存原文，普通Save仍处理持久化及外部冲突。；2889全应用、73新增JS、163共享核心、11实际Chrome流程及166桌面/移动prepared标准VM案例分别记录，专项与全量重叠。；浏览器不能访问Node依赖；来源范围校验复用Rust CST定位接口，保持原静态资源边界；初次全量及浏览器失败保留。。

下一步：片段重命名另列scene.composition_definition_rename；继续定义重排、空间层次、嵌套或跨文件复用及跨视图历史合同。

<a id="scene.composition_definition_rename"></a>
### 共享片段重命名与全部放置引用同步

`scene.composition_definition_rename` · 场景与构建 · 源码交付

入口：原文配方预览→管理片段定义→重命名→完整来源候选审阅→草稿应用→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **definition\_rename\.rs：保真标识与全部引用原子修改**；保真原子更新及完整原文/展开预算 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-rename/results\.json](../docs/test-results/scene-composition-fragment-rename/results.json)、[docs/test-results/scene-composition-fragment-rename/core-results\.json](../docs/test-results/scene-composition-fragment-rename/core-results.json)、[docs/test-results/scene-composition-fragment-rename/core-independent-audit\.json](../docs/test-results/scene-composition-fragment-rename/core-independent-audit.json) |
| 可移植 JS 语义 | **定义rename提案与独立核心桥的完整意图/字节复核**；完整意图/精确字节复核及九域既有候选来源 | 3 / 3 / 4 / 3 | [docs/test-results/scene-composition-fragment-rename/results\.json](../docs/test-results/scene-composition-fragment-rename/results.json)、[docs/test-results/scene-composition-fragment-rename/core-results\.json](../docs/test-results/scene-composition-fragment-rename/core-results.json)、[docs/test-results/scene-composition-fragment-rename/core-independent-audit\.json](../docs/test-results/scene-composition-fragment-rename/core-independent-audit.json) |
| 交互与渲染 | **定义管理内重命名、引用审阅及可选能力守护**；三语重命名表单、引用及稳定身份审阅 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-fragment-rename/results\.json](../docs/test-results/scene-composition-fragment-rename/results.json)、[docs/test-results/scene-composition-fragment-rename/core-results\.json](../docs/test-results/scene-composition-fragment-rename/core-results.json)、[docs/test-results/scene-composition-fragment-rename/core-independent-audit\.json](../docs/test-results/scene-composition-fragment-rename/core-independent-audit.json) |
| 存储与事务 | **定义管理内重命名、引用审阅及可选能力守护**；仅应用内存，普通保存负责持久化 | 3 / 3 / 3 / 3 | [docs/test-results/scene-composition-fragment-rename/results\.json](../docs/test-results/scene-composition-fragment-rename/results.json)、[docs/test-results/scene-composition-fragment-rename/core-results\.json](../docs/test-results/scene-composition-fragment-rename/core-results.json)、[docs/test-results/scene-composition-fragment-rename/core-independent-audit\.json](../docs/test-results/scene-composition-fragment-rename/core-independent-audit.json) |

平台：Linux实际HTTP/Chrome中英日390px、Rust原生/WASM与桌面/移动实际准备副本；非安装或设备。边界：0.0.10源码交付；recipe/Scene2D/World/元数据/构建及后端协议不变；重命名复用九创作入口／八候选kind，当前系统另有八模块／24声明能力。；独立可选definition_rename_version=1；Rust原子修改定义及所有匹配放置fragmentId值；旧definitions三动作和只读locator保持。；区分大小写的原有64字符本地标识，重名冲突拒绝；同decoded标识原生严格byte-noop，纯提案拒绝unchanged。；前后完整展开及128KiB预算；保留UUID/局部键/顺序/坐标/覆盖/偏移/BOM/CRLF/数值拼写等无关字节，没有隐式生成实例或重排。；既有八字段提案/空targets和definitions工作流；source-ordered路径与完整actor/group贡献及UTF-16定位重新校验，旧片段标识不能伪装新来源。；JS桥完整意图语义和原始字符串token清单复核，Rust保持修改权威，无Node/DOM/文件IO或新JSON/YAML解析器。；能力缺失或不支持仅禁用重命名；新增/复制/未引用删除仍可审阅应用，普通Save承担持久化与冲突。；2943完整应用、172Rust、9实际Chrome流程及186prepared标准VM案例分别记录；专项与全量重叠，不代表安装或Android设备。；作者/历史日志/外部工具保持，当前文档与新增证据单独绑定，初次准备与浏览器失败保留。。

下一步：独立定义片段重排、空间层次、跨文件复用及跨视图历史契约。

<a id="scene.primitives3d"></a>
### 独立 3D 方块表示、只读 GPU 预览与静态 Godot 导出

`scene.primitives3d` · 场景与构建 · 源码交付

入口：JSON 原文→可选 Rust 校验→独立 WebGL2 预览；同源 CLI→3D 派生计划→可检查 Godot 工程→有限探针

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **严格 3D 图元校验与精确来源范围**；严格源校验、预算与身份来源 | 3 / 3 / 4 / 3 | [docs/test-results/scene3d-primitives/results\.json](../docs/test-results/scene3d-primitives/results.json)、[docs/test-results/scene3d-primitives/core-results\.json](../docs/test-results/scene3d-primitives/core-results.json)、[docs/test-results/scene3d-primitives/core-final-confirmation-label\.json](../docs/test-results/scene3d-primitives/core-final-confirmation-label.json) |
| 可移植 JS 语义 | **可选核心桥、只读模型与独立 3D 计划**；完整语义/范围复核及后端独立计划 | 3 / 3 / 4 / 3 | [docs/test-results/scene3d-primitives/results\.json](../docs/test-results/scene3d-primitives/results.json)、[docs/test-results/scene3d-primitives/core-results\.json](../docs/test-results/scene3d-primitives/core-results.json)、[docs/test-results/scene3d-primitives/core-final-confirmation-label\.json](../docs/test-results/scene3d-primitives/core-final-confirmation-label.json) |
| 交互与渲染 | **独立只读来源端口、WebGL2 视图和三语交互**；来源只读、独立 GPU 视图、失败与释放 | 3 / 3 / 3 / 3 | [docs/test-results/scene3d-primitives/results\.json](../docs/test-results/scene3d-primitives/results.json)、[docs/test-results/scene3d-primitives/core-results\.json](../docs/test-results/scene3d-primitives/core-results.json)、[docs/test-results/scene3d-primitives/core-final-confirmation-label\.json](../docs/test-results/scene3d-primitives/core-final-confirmation-label.json) |
| 本机服务与适配 | **可检查 Godot3D 工程导出与有限实际探针**；新目录导出、库存和私有执行凭据 | 3 / 3 / 3 / 3 | [docs/test-results/scene3d-primitives/results\.json](../docs/test-results/scene3d-primitives/results.json)、[docs/test-results/scene3d-primitives/core-results\.json](../docs/test-results/scene3d-primitives/core-results.json)、[docs/test-results/scene3d-primitives/core-final-confirmation-label\.json](../docs/test-results/scene3d-primitives/core-final-confirmation-label.json) |
| 执行后端 | **可检查 Godot3D 工程导出与有限实际探针**；静态 Godot 图元与有限树/变换探针 | 3 / 3 / 3 / 3 | [docs/test-results/scene3d-primitives/results\.json](../docs/test-results/scene3d-primitives/results.json)、[docs/test-results/scene3d-primitives/core-results\.json](../docs/test-results/scene3d-primitives/core-results.json)、[docs/test-results/scene3d-primitives/core-final-confirmation-label\.json](../docs/test-results/scene3d-primitives/core-final-confirmation-label.json) |

平台：Linux 实际 HTTP/Chrome WebGL2 软件 GPU，中英日 390px、Rust 原生/WASM、实际 Godot4.7.2 无头探针、桌面/移动准备副本；非安装/设备。边界：0.0.10源码交付（审查基线9065667）；新增独立 schema1，不改变原 2D 作者格式、创作域、构建及运行协议。；严格 128KiB JSON、1–128 方块、稳定 UUID、透视相机和方向光；Rust 定位原文对象 UTF-16 范围。；RH/Y-up/−Z forward、米、度、显式 EulerXYZ；归一化极小方向向量，保留作者原数值与顺序。；第八系统模块仅依赖文档模块；24 声明能力与实际核心、WebGL2、工具检测分离，缺失读取端口仅关闭新视图。；来源只读端口绑定文档、会话和原文字节；旧响应无权更新新窗口；普通 Save 持久化，视角操作不改原文。；WebGL2 窗口关闭释放资源，无效草稿保留最近有效模型；中英日窄屏及真实软件 GPU 像素证明单独记录。；独立 kind:scene3d 计划与 Godot 适配，原始 source.json 和五文件库存可检查；旧后端能力注册不变。；全新目录排他导出、私有当前创建凭据、一次有限执行和生成文件核验；不认领外部工程，也不声称同 UID 进程沙箱。；3042 全应用、184 Rust、7 实际浏览器流程、206 prepared VM 案例及实际 Godot 探针分开记录；专项重叠，不作合计。；39 旧作者文件、3457 旧证据及 4 外部工具原字节保留；新增两个 3D 作者示例。没有安装包或 Android 设备验收。。

下一步：分别定义模型资源引用、空间层级、OC 投影、作者修改事务和行为能力，后续独立接 Bevy/NS-Nova。

<a id="scene.transform_authoring3d"></a>
### 独立 3D 对象变换原文创作

`scene.transform_authoring3d` · 场景与构建 · 源码交付

入口：已有 JSON 编辑会话→选择单对象/显式变换字段→Rust 数字补丁→完整候选审阅→原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **3D单对象CST数字补丁与完整原文校验**；strict source patch | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-transform-authoring/results\.json](../docs/test-results/scene3d-transform-authoring/results.json)、[docs/test-results/scene3d-transform-authoring/core-results\.json](../docs/test-results/scene3d-transform-authoring/core-results.json)、[docs/test-results/scene3d-transform-authoring/core-document-review\.json](../docs/test-results/scene3d-transform-authoring/core-document-review.json) |
| 可移植 JS 语义 | **可选补丁桥与私有冻结原文提案**；branded proposal and receipt validation | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-transform-authoring/results\.json](../docs/test-results/scene3d-transform-authoring/results.json)、[docs/test-results/scene3d-transform-authoring/core-results\.json](../docs/test-results/scene3d-transform-authoring/core-results.json)、[docs/test-results/scene3d-transform-authoring/core-document-review\.json](../docs/test-results/scene3d-transform-authoring/core-document-review.json) |
| 交互与渲染 | **独立三语对象变换输入与完整候选审阅**；independent review and cancellation | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-transform-authoring/results\.json](../docs/test-results/scene3d-transform-authoring/results.json)、[docs/test-results/scene3d-transform-authoring/core-results\.json](../docs/test-results/scene3d-transform-authoring/core-results.json)、[docs/test-results/scene3d-transform-authoring/core-document-review\.json](../docs/test-results/scene3d-transform-authoring/core-document-review.json) |
| 交互与渲染 | **原文会话权限守护与独立系统端口**；document/session-owned draft port | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-transform-authoring/results\.json](../docs/test-results/scene3d-transform-authoring/results.json)、[docs/test-results/scene3d-transform-authoring/core-results\.json](../docs/test-results/scene3d-transform-authoring/core-results.json)、[docs/test-results/scene3d-transform-authoring/core-document-review\.json](../docs/test-results/scene3d-transform-authoring/core-document-review.json) |
| 可移植 JS 语义 | **原文会话权限守护与独立系统端口**；registered optional authoring module | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-transform-authoring/results\.json](../docs/test-results/scene3d-transform-authoring/results.json)、[docs/test-results/scene3d-transform-authoring/core-results\.json](../docs/test-results/scene3d-transform-authoring/core-results.json)、[docs/test-results/scene3d-transform-authoring/core-document-review\.json](../docs/test-results/scene3d-transform-authoring/core-document-review.json) |

平台：Linux实际HTTP/Chrome，三语390px；软件WebGL预览回归、共享Rust原生/WASM与桌面/移动prepared纯层；非设备验收。边界：0.0.10/base3a91e84 之后未发布工作树增量；独立第九模块及25项声明能力，不扩充旧只读预览端口。；位置、XYZ欧拉旋转、尺寸非空子集及稳定UUID；CST仅改净变化数字，保留BOM/CRLF、无关词元、其他对象及全部场景语义。；原生/WASM可选补丁ABI；native合法noop由portable提案层拒绝，未修改候选没有应用审批。；私有冻结提案品牌，路径/token/完整原文/保存基线/当前SHA及文档/加载/草稿epoch共同守护；每次等待后重新检查。；独立三语表单保留未应用输入和完整候选，静默输入/目标变化、取消或迟到回执不可应用旧审批。；只更新内存草稿，普通Save保留磁盘冲突；旧预览独立消费新原文，缺失WebGL/World/构建不关闭字段编辑。；原生、WASM、完整应用、实际HTTP浏览器和216prepared案例分别记录；没有新安装包、设备或硬件GPU验收。。

下一步：独立明确结构增删、模型资源、空间层级和跨对象变换；不将此表单解释为3D gizmo或执行事务。

<a id="scene.object_authoring3d"></a>
### 独立 3D 对象新增、复制与移除

`scene.object_authoring3d` · 场景与构建 · 源码交付

入口：已有 JSON 编辑会话→选择对象操作／新身份→完整候选审阅→原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **3D对象数组CST结构补丁与完整候选验证**；strict structure patch | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-object-authoring/core-results\.json](../docs/test-results/scene3d-object-authoring/core-results.json)、[docs/test-results/scene3d-object-authoring/core-native-test\.log](../docs/test-results/scene3d-object-authoring/core-native-test.log)、[docs/test-results/scene3d-object-authoring/core-clippy\.log](../docs/test-results/scene3d-object-authoring/core-clippy.log) |
| 可移植 JS 语义 | **可选对象补丁桥与独立冻结品牌及来源快照**；private object intent and complete receipt validation | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-object-authoring/core-results\.json](../docs/test-results/scene3d-object-authoring/core-results.json)、[docs/test-results/scene3d-object-authoring/core-native-test\.log](../docs/test-results/scene3d-object-authoring/core-native-test.log)、[docs/test-results/scene3d-object-authoring/core-clippy\.log](../docs/test-results/scene3d-object-authoring/core-clippy.log) |
| 交互与渲染 | **独立三语对象管理及数量／身份完整审阅**；independent source review and cancellation | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-object-authoring/core-results\.json](../docs/test-results/scene3d-object-authoring/core-results.json)、[docs/test-results/scene3d-object-authoring/core-native-test\.log](../docs/test-results/scene3d-object-authoring/core-native-test.log)、[docs/test-results/scene3d-object-authoring/core-clippy\.log](../docs/test-results/scene3d-object-authoring/core-clippy.log) |
| 交互与渲染 | **共享文档来源守护与独立对象端口及能力注册**；document-owned guarded in-memory apply | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-object-authoring/core-results\.json](../docs/test-results/scene3d-object-authoring/core-results.json)、[docs/test-results/scene3d-object-authoring/core-native-test\.log](../docs/test-results/scene3d-object-authoring/core-native-test.log)、[docs/test-results/scene3d-object-authoring/core-clippy\.log](../docs/test-results/scene3d-object-authoring/core-clippy.log) |
| 可移植 JS 语义 | **共享文档来源守护与独立对象端口及能力注册**；optional authoring-only module registration | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-object-authoring/core-results\.json](../docs/test-results/scene3d-object-authoring/core-results.json)、[docs/test-results/scene3d-object-authoring/core-native-test\.log](../docs/test-results/scene3d-object-authoring/core-native-test.log)、[docs/test-results/scene3d-object-authoring/core-clippy\.log](../docs/test-results/scene3d-object-authoring/core-clippy.log) |

平台：Linux实际HTTP/Chrome与三语390px；软件GPU预览另记、共享Rust原生/WASM和桌面/移动prepared纯层；非设备验收。边界：0.0.10/base3a91e84 之后未发布工作树；第十固定模块、26项声明能力，不扩充旧只读预览端口。；严格 schema1 方块，1–128对象及128KiB UTF-8整份输入／候选预算；新身份拒绝冲突，删除最后对象拒绝。；复制完整原CST对象，只替换新UUID与明确改变的名称词元；同值escaped名称、escaped键、数值词元及全部源对象保持。；增删只改对象数组必要结构，保留其他对象身份、顺序与原声明，以及相机、光、顶层原文和BOM/CRLF。；与变换提案各有私有冻结品牌；共享五字段来源检查及宿主应用守护，不共享控制器、审批或Save/World/渲染/执行权限。；路径/token/当前raw/保存基线/当前SHA、文档与加载／草稿epoch每次等待后复核；并发赢家保留，迟到回执不覆盖。；普通Save仍保护外部冲突；关闭预览/变换/World/build或缺失WebGL不关闭结构审阅；三语切换保留作者名称、新身份及审批。；实际原生/WASM、浏览器、完整应用及prepared纯层证据分别记录，不代表新安装、Android设备或硬件GPU验收。。

下一步：空间层级、模型资源及多对象事务分别设计；不把结构表单当成3D gizmo、执行场景或128对象以上规模验收。

<a id="scene.environment_authoring3d"></a>
### 独立3D作者相机、方向光与背景编辑

`scene.environment_authoring3d` · 场景与构建 · 源码交付

入口：当前JSON原文→显式环境字段→完整候选审阅→原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **3D环境原子CST叶值补丁与完整候选校验**；atomic complete environment patch | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-environment-authoring/baseline\.json](../docs/test-results/scene3d-environment-authoring/baseline.json)、[docs/test-results/scene3d-environment-authoring/source-freeze\.json](../docs/test-results/scene3d-environment-authoring/source-freeze.json)、[docs/test-results/scene3d-environment-authoring/core-results\.json](../docs/test-results/scene3d-environment-authoring/core-results.json) |
| 可移植 JS 语义 | **可选环境补丁桥与原文值库存及独立品牌**；private environment intent and bound raw value receipt | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-environment-authoring/baseline\.json](../docs/test-results/scene3d-environment-authoring/baseline.json)、[docs/test-results/scene3d-environment-authoring/source-freeze\.json](../docs/test-results/scene3d-environment-authoring/source-freeze.json)、[docs/test-results/scene3d-environment-authoring/core-results\.json](../docs/test-results/scene3d-environment-authoring/core-results.json) |
| 交互与渲染 | **独立三语环境字段审阅和取消**；independent localized author environment review | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-environment-authoring/baseline\.json](../docs/test-results/scene3d-environment-authoring/baseline.json)、[docs/test-results/scene3d-environment-authoring/source-freeze\.json](../docs/test-results/scene3d-environment-authoring/source-freeze.json)、[docs/test-results/scene3d-environment-authoring/core-results\.json](../docs/test-results/scene3d-environment-authoring/core-results.json) |
| 交互与渲染 | **文档来源会话守护与独立环境模块接线**；document-owned guarded unsaved source apply | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-environment-authoring/baseline\.json](../docs/test-results/scene3d-environment-authoring/baseline.json)、[docs/test-results/scene3d-environment-authoring/source-freeze\.json](../docs/test-results/scene3d-environment-authoring/source-freeze.json)、[docs/test-results/scene3d-environment-authoring/core-results\.json](../docs/test-results/scene3d-environment-authoring/core-results.json) |
| 可移植 JS 语义 | **文档来源会话守护与独立环境模块接线**；optional authoring-only environment module | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-environment-authoring/baseline\.json](../docs/test-results/scene3d-environment-authoring/baseline.json)、[docs/test-results/scene3d-environment-authoring/source-freeze\.json](../docs/test-results/scene3d-environment-authoring/source-freeze.json)、[docs/test-results/scene3d-environment-authoring/core-results\.json](../docs/test-results/scene3d-environment-authoring/core-results.json) |

平台：Linux实际HTTP/Chrome三语390px与软件GPU预览、共享Rust原生/WASM与桌面/移动prepared纯层；非安装或设备。边界：0.0.10/base3a91e84之后未发布工作树；第十一固定模块、27项声明能力，旧readonly来源端口不扩权。；严格非空camera/light/background叶字段；原文及完整最终场景各验证一次，跨字段原子候选允许有效最终结果，不验证临时中间状态。；仅净变化数字/颜色值token可替换，固定净路径顺序；保留全部对象、所有键、未选字段、BOM/CRLF及词法。；环境、对象与变换提案各有私有冻结品牌；共享五字段来源守护与文档宿主审批，草稿改变使其他旧审批失效。；作者环境只读原文声明，预览临时orbit/zoom不填入表单；WebGL/World/build/其他创作入口缺失不关闭独立环境编辑。；三语表单显式勾选、完整候选审阅、取消与失主等待守护；Apply仅改草稿，普通Save处理磁盘持久化及外部冲突。；独立审核实证回执字段名交换错误；修后property key tokens不可替换，完整语义及净value token联合绑定。初始失败与修后记录均保存。；原生/WASM、完整应用、实际Chrome/SwiftShader和prepared标准VM各自验证，不作重复加总，未作新安装、Android设备或硬件GPU验收。。

下一步：模型资源、空间层级、材料和多对象编辑事务分别定义；此字段编辑不代表3D gizmo、场景运行或全局撤销实现。

<a id="scene.properties_authoring3d"></a>
### 独立3D对象名称与颜色编辑

`scene.properties_authoring3d` · 场景与构建 · 源码交付

入口：当前JSON原文→指定稳定UUID与明确名称／颜色→完整候选审阅→原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **3D名称与颜色CST值补丁及完整候选验证**；atomic string-value patch and complete scene validation | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-property-authoring/baseline\.json](../docs/test-results/scene3d-property-authoring/baseline.json)、[docs/test-results/scene3d-property-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-property-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-property-authoring/core-results\.json](../docs/test-results/scene3d-property-authoring/core-results.json) |
| 可移植 JS 语义 | **可选属性补丁桥与独立冻结品牌**；private property intent and bound raw string receipt | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-property-authoring/baseline\.json](../docs/test-results/scene3d-property-authoring/baseline.json)、[docs/test-results/scene3d-property-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-property-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-property-authoring/core-results\.json](../docs/test-results/scene3d-property-authoring/core-results.json) |
| 交互与渲染 | **独立三语对象属性审阅与原名称保留**；independent localized property review and original name retention | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-property-authoring/baseline\.json](../docs/test-results/scene3d-property-authoring/baseline.json)、[docs/test-results/scene3d-property-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-property-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-property-authoring/core-results\.json](../docs/test-results/scene3d-property-authoring/core-results.json) |
| 交互与渲染 | **文档来源守护与独立属性模块装配**；document-owned guarded unsaved source apply | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-property-authoring/baseline\.json](../docs/test-results/scene3d-property-authoring/baseline.json)、[docs/test-results/scene3d-property-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-property-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-property-authoring/core-results\.json](../docs/test-results/scene3d-property-authoring/core-results.json) |
| 可移植 JS 语义 | **文档来源守护与独立属性模块装配**；optional independent authoring property module | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-property-authoring/baseline\.json](../docs/test-results/scene3d-property-authoring/baseline.json)、[docs/test-results/scene3d-property-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-property-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-property-authoring/core-results\.json](../docs/test-results/scene3d-property-authoring/core-results.json) |

平台：Linux实际HTTP/Chrome三语390px与软件GPU预览、共享Rust原生/WASM及桌面/移动prepared纯层。边界：0.0.10/base3a91e84之后未发布工作树，第十二固定模块、28项声明能力，只依赖文档模块。；名称沿用旧解析规则：1–256个Unicode码点，不trim或规范化空白；颜色六位hex及大小写原样。；原文与完整最终场景各验证一次，只替换净授权字符串值词元；保留全部键、数字、BOM/CRLF、几何与非目标对象。；四种3D提案各有私有冻结品牌，共享五字段来源与宿主等待守护；旧readonly端口保持三字段。；三语表单默认不选字段，原name含CRLF/CR时未编辑选中保留作者原串；完整审阅、取消及失主等待守护独立。；Apply仅修改内存草稿，普通Save保持持久及外部冲突权威；不依赖preview、World、build或其他编辑控制器。；原生/WASM、完整应用、实际Chrome/SwiftShader与prepared纯层分别验证，无新安装或设备验收。。

下一步：模型素材、空间层级、材料、多对象事务与gizmo分别定义；属性字段不构成完整材料编辑。

<a id="scene.navigation3d"></a>
### 3D对象检索、临时聚焦与原文定位

`scene.navigation3d` · 场景与构建 · 源码交付

入口：当前JSON原文→Rust有效模型→独立文字检索／临时聚焦→稳定UUID重解析→返回原文声明

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **只读显示索引与私有原文定位回执**；validated-model display index and native exact-location private receipt | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-navigation/baseline\.json](../docs/test-results/scene3d-navigation/baseline.json)、[docs/test-results/scene3d-navigation/source-freeze-verified\.json](../docs/test-results/scene3d-navigation/source-freeze-verified.json)、[docs/test-results/scene3d-navigation/renderer-results\.json](../docs/test-results/scene3d-navigation/renderer-results.json) |
| 交互与渲染 | **完整方块临时镜头与浮动原点渲染**；temporary whole-box framing and view-local float32 origin | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-navigation/baseline\.json](../docs/test-results/scene3d-navigation/baseline.json)、[docs/test-results/scene3d-navigation/source-freeze-verified\.json](../docs/test-results/scene3d-navigation/source-freeze-verified.json)、[docs/test-results/scene3d-navigation/renderer-results\.json](../docs/test-results/scene3d-navigation/renderer-results.json) |
| 交互与渲染 | **独立3D检索选择与聚焦／返回原文界面**；localized readonly stable selection and independent view navigation | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-navigation/baseline\.json](../docs/test-results/scene3d-navigation/baseline.json)、[docs/test-results/scene3d-navigation/source-freeze-verified\.json](../docs/test-results/scene3d-navigation/source-freeze-verified.json)、[docs/test-results/scene3d-navigation/renderer-results\.json](../docs/test-results/scene3d-navigation/renderer-results.json) |
| 交互与渲染 | **当前原文选择与一次性焦点宿主守护**；document-owned selection and guarded once-only focus | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-navigation/baseline\.json](../docs/test-results/scene3d-navigation/baseline.json)、[docs/test-results/scene3d-navigation/source-freeze-verified\.json](../docs/test-results/scene3d-navigation/source-freeze-verified.json)、[docs/test-results/scene3d-navigation/renderer-results\.json](../docs/test-results/scene3d-navigation/renderer-results.json) |

平台：Linux实际HTTP/Chrome中英日390px与SwiftShader、共享Rust有效来源与桌面/移动prepared纯模块。边界：0.0.10/base3a91e84之后未发布增量，仍十二固定模块／28项能力，没有作者格式或执行协议升级。；索引只投影已通过Rust校验的对象名称、UUID与来源，字面大小写查询只影响显示，不重新解析作者语义。；筛选隐藏选择时保留UUID和声明并提示；有效刷新重排保留身份，无效原文保留最近有效画面。；按实际GPU画布视场角和包围球聚焦完整方块，临时裁剪及浮动原点属于渲染；重置和刷新恢复作者相机。；只读来源仍为sourcePath/token/content三字段，可选locateSource只拥有selection/scroll/once-focus；不取得草稿应用、Save、World或后端。；宿主重新native parse定位UUID，完整内容/文档/会话/基线/版本和调用方审批在等待后保持，拒绝旧范围和晚到焦点。；BOM/CRLF/CR/nonBMP的native原文UTF16范围仅映射到完整匹配的textarea LF显示，raw作者字节与Save基线保持。；实际Chrome/软件WebGL、完整应用和桌面/移动纯准备副本分别记录，不声称新安装/Android/硬件GPU验收。。

下一步：空间层级、模型素材、行为与多对象创作分别实现；当前检索列表不形成3D树、碰撞或gizmo。

<a id="scene.picking3d"></a>
### 3D画布几何选择与双击聚焦

`scene.picking3d` · 场景与构建 · 源码交付

入口：有效Rust模型→实际Float32绘图帧→可见方块表面命中→稳定UUID选择／明确临时聚焦

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **实际绘图矩阵的纯方块表面命中**；Renderer-owned geometry and gestures, or model-owned independent readonly selection; no author or host grant\. | 4 / 3 / 4 / 3 | [docs/test-results/scene3d-picking/baseline\.json](../docs/test-results/scene3d-picking/baseline.json)、[docs/test-results/scene3d-picking/source-freeze-final\.json](../docs/test-results/scene3d-picking/source-freeze-final.json)、[docs/test-results/scene3d-picking/renderer-results\.json](../docs/test-results/scene3d-picking/renderer-results.json) |
| 交互与渲染 | **私有绘图帧与可撤销画布手势适配**；Renderer-owned geometry and gestures, or model-owned independent readonly selection; no author or host grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-picking/baseline\.json](../docs/test-results/scene3d-picking/baseline.json)、[docs/test-results/scene3d-picking/source-freeze-final\.json](../docs/test-results/scene3d-picking/source-freeze-final.json)、[docs/test-results/scene3d-picking/renderer-results\.json](../docs/test-results/scene3d-picking/renderer-results.json) |
| 交互与渲染 | **独立预览的稳定选择与临时聚焦接线**；Renderer-owned geometry and gestures, or model-owned independent readonly selection; no author or host grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-picking/baseline\.json](../docs/test-results/scene3d-picking/baseline.json)、[docs/test-results/scene3d-picking/source-freeze-final\.json](../docs/test-results/scene3d-picking/source-freeze-final.json)、[docs/test-results/scene3d-picking/renderer-results\.json](../docs/test-results/scene3d-picking/renderer-results.json) |

平台：Linux实际HTTP/Chrome中英日390px与SwiftShader、桌面／移动prepared纯Float32命中模块。边界：0.0.10之后未发布视图增量，保持12固定模块／28声明能力、作者格式、Rust／WASM及后端协议。；纯命中仅消费最近绘图的矩阵与CSS坐标，不读作者正文、原文范围、宿主或具体引擎。；使用相同浮动原点及实际上传矩阵，真实入口／出口表面必须在齐次裁剪内，近面不形成新几何。；最近表面遮挡优先，完全同深度按现有LEQUAL顺序选择后声明；不宣称抗锯齿与深度量化逐像素ID一致。；超过4CSSpx才旋转，返回起点仍为拖动；取消、多指、滚轮、手势中的位置／尺寸变化、模型变化及意外丢失捕获撤销旧手势；正常抬起释放保持原生双击。；渲染只通知UUID与冻结focus提示；独立预览核当前画布／适配器／文档／模型后共用选择路径。；筛选及空白点击保持当前选择；旧有效画面可查看，但其原文定位仍须宿主完整来源一致。；Chrome软件WebGL、正式应用、独立三角面参考及prepared纯VM分别记录，不提升安装／设备成熟度。。

下一步：空间结构、素材和多对象创作分别推进；点击选择不构成编辑gizmo、碰撞、像素ID缓冲或新的作者规则。

<a id="scene.selection_feedback3d"></a>
### 3D稳定选择的实体边缘反馈

`scene.selection_feedback3d` · 场景与构建 · 源码交付

入口：列表／画布稳定UUID→只读临时选择→原实体同pass边带→原遮挡／裁剪→明确双击临时聚焦

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **原实体单pass视觉选择及几何帧守护**；Renderer-owned display feedback and private geometric frame identity, or independent model-owned selection synchronization; no semantic or source-writing grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-selection-feedback/baseline\.json](../docs/test-results/scene3d-selection-feedback/baseline.json)、[docs/test-results/scene3d-selection-feedback/source-freeze-confirmed\.json](../docs/test-results/scene3d-selection-feedback/source-freeze-confirmed.json)、[docs/test-results/scene3d-selection-feedback/source-phase-confirmation\.json](../docs/test-results/scene3d-selection-feedback/source-phase-confirmation.json) |
| 交互与渲染 | **独立预览的稳定选择反馈同步与三语说明**；Renderer-owned display feedback and private geometric frame identity, or independent model-owned selection synchronization; no semantic or source-writing grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-selection-feedback/baseline\.json](../docs/test-results/scene3d-selection-feedback/baseline.json)、[docs/test-results/scene3d-selection-feedback/source-freeze-confirmed\.json](../docs/test-results/scene3d-selection-feedback/source-freeze-confirmed.json)、[docs/test-results/scene3d-selection-feedback/source-phase-confirmation\.json](../docs/test-results/scene3d-selection-feedback/source-phase-confirmation.json) |

平台：Linux实际HTTP/Chrome中英日390px与SwiftShader、桌面／移动prepared实际copiedrenderer＋注入GLspy。边界：0.0.10之后未发布视图增量；十二模块／28声明能力、原文作者格式、Rust／WASM、宿主和后端保持。；原实体片元着色通过局部面坐标和导数辨识真实边缘；双tone不修改作者颜色或几何。；单一原实体pass，Float32矩阵、LEQUAL深度和声明顺序保持；没有对角线、裁剪cap、膨胀几何或透视通道。；几何完全一致的私有反馈重绘保留tap.frame，普通重绘、模型、相机、尺寸和分配变化仍撤销旧资格。；独立GUI selected仍为唯一选择事实源；可选setter仅消费UUID/null，重复值不重绘，不取得写入或Save资格。；过滤、Reset、lastvalid画面保持选择；刷新重排／删除身份按原选择守护，原文定位仍须完整来源一致。；相关442/renderer67/UI196/独立23/portable298与真实Chrome33分别记录，重叠计数不相加。；首次浏览器近裁剪错误属于producer假设，初败与完整脚本保持；最终两harness变化由source phase明确绑定。；导数线宽近似；极细几何不保证内部可辨，隐藏对象通过列表／声明／聚焦确认；不宣称像素ID、安装或设备验收。。

下一步：空间结构、模型素材与作者批次继续各自推进；本反馈不构成gizmo、层级、材质或统一场景事务。

<a id="scene.translation_authoring3d"></a>
### 3D多对象原子整体移动

`scene.translation_authoring3d` · 场景与构建 · 源码交付

入口：独立多选／偏移→Rust一次计算校验→完整候选审阅→当前原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **原子共同偏移与保真位置数字补丁**；Independent native atomic semantic, accessor-safe optional bridge, privately branded proposal, isolated UI or source host; explicit port and draft ownership, no renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-translation-authoring/baseline\.json](../docs/test-results/scene3d-translation-authoring/baseline.json)、[docs/test-results/scene3d-translation-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-translation-authoring/source-hashes-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-hashes-confirmed.json) |
| 可移植 JS 语义 | **可选translation桥接与完整回执数字词元见证**；Independent native atomic semantic, accessor-safe optional bridge, privately branded proposal, isolated UI or source host; explicit port and draft ownership, no renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-translation-authoring/baseline\.json](../docs/test-results/scene3d-translation-authoring/baseline.json)、[docs/test-results/scene3d-translation-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-translation-authoring/source-hashes-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-hashes-confirmed.json) |
| 可移植 JS 语义 | **独立私有多对象提案与来源摘要准备**；Independent native atomic semantic, accessor-safe optional bridge, privately branded proposal, isolated UI or source host; explicit port and draft ownership, no renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-translation-authoring/baseline\.json](../docs/test-results/scene3d-translation-authoring/baseline.json)、[docs/test-results/scene3d-translation-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-translation-authoring/source-hashes-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-hashes-confirmed.json) |
| 交互与渲染 | **独立多选偏移表单与三语完整候选审批**；Independent native atomic semantic, accessor-safe optional bridge, privately branded proposal, isolated UI or source host; explicit port and draft ownership, no renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-translation-authoring/baseline\.json](../docs/test-results/scene3d-translation-authoring/baseline.json)、[docs/test-results/scene3d-translation-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-translation-authoring/source-hashes-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-hashes-confirmed.json) |
| 交互与渲染 | **第十三模块独立端口与共享最后草稿守护**；Independent native atomic semantic, accessor-safe optional bridge, privately branded proposal, isolated UI or source host; explicit port and draft ownership, no renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-translation-authoring/baseline\.json](../docs/test-results/scene3d-translation-authoring/baseline.json)、[docs/test-results/scene3d-translation-authoring/source-freeze-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-freeze-confirmed.json)、[docs/test-results/scene3d-translation-authoring/source-hashes-confirmed\.json](../docs/test-results/scene3d-translation-authoring/source-hashes-confirmed.json) |

平台：Linux实际HTTP/Chrome中英日390px与SwiftShader、desktop/mobile prepared标准VM纯入口与隔离端口。边界：0.0.10之后未发布增量；十三固定模块／29声明能力，scene3d schema与后端、原四域、renderer保持。；1–128个现有不同UUID，共同XYZ偏移各轴±200000，全部最终position各轴±100000。；一份原model/CST合并位置数字词元，完整最终原文≤128KiB；任一失败无部分移动，目标与路径按sourceorder。；五字段来源、本域私有品牌、完整before/afterObjects与候选；复制／另外四域品牌不能转移审批。；独立UI选择不借preview选择；检索保持隐藏目标，zero或全部舍入无净变化不形成审批。；原文／表单／query／owner／关闭撤销approval；三digest与最后会话守护，完整内存write一次，Save继续基线冲突。；全应用、Rust、portable和真实Chrome分别记录，重叠测试不相加；真实Save与Conflict只在disposable workspace。；标准VM只证明实际copied模块，不取得Node/DOM/fetch/process；Chrome软件GPU与设备／安装交付分开。。

下一步：空间结构、模型素材、批次旋转缩放和统一历史仍分别设计；本域不构成层级、gizmo或跨文件提交。

<a id="scene.alignment_authoring3d"></a>
### 3D多对象参照轴位置对齐

`scene.alignment_authoring3d` · 场景与构建 · 源码交付

入口：独立多选／所选参照／世界轴→Rust原子位置词元补丁→完整审阅→当前原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **明确所选参照的原子世界轴位置数字补丁**；Independent native position semantics, optional accessor-safe receipt bridge, sixth private proposal, explicit UI or guarded source-host port\. Authored world-axis reference only; no renderer, bounding-box, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-alignment-authoring/baseline\.json](../docs/test-results/scene3d-alignment-authoring/baseline.json)、[docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final\.json](../docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final.json)、[docs/test-results/scene3d-alignment-authoring/source-phase-confirmation\.json](../docs/test-results/scene3d-alignment-authoring/source-phase-confirmation.json) |
| 可移植 JS 语义 | **独立alignment可选桥接与完整位置词元回执见证**；Independent native position semantics, optional accessor-safe receipt bridge, sixth private proposal, explicit UI or guarded source-host port\. Authored world-axis reference only; no renderer, bounding-box, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-alignment-authoring/baseline\.json](../docs/test-results/scene3d-alignment-authoring/baseline.json)、[docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final\.json](../docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final.json)、[docs/test-results/scene3d-alignment-authoring/source-phase-confirmation\.json](../docs/test-results/scene3d-alignment-authoring/source-phase-confirmation.json) |
| 可移植 JS 语义 | **第六私有对齐提案与五字段来源摘要准备**；Independent native position semantics, optional accessor-safe receipt bridge, sixth private proposal, explicit UI or guarded source-host port\. Authored world-axis reference only; no renderer, bounding-box, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-alignment-authoring/baseline\.json](../docs/test-results/scene3d-alignment-authoring/baseline.json)、[docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final\.json](../docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final.json)、[docs/test-results/scene3d-alignment-authoring/source-phase-confirmation\.json](../docs/test-results/scene3d-alignment-authoring/source-phase-confirmation.json) |
| 交互与渲染 | **独立多选参照轴表单与三语完整候选审批**；Independent native position semantics, optional accessor-safe receipt bridge, sixth private proposal, explicit UI or guarded source-host port\. Authored world-axis reference only; no renderer, bounding-box, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-alignment-authoring/baseline\.json](../docs/test-results/scene3d-alignment-authoring/baseline.json)、[docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final\.json](../docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final.json)、[docs/test-results/scene3d-alignment-authoring/source-phase-confirmation\.json](../docs/test-results/scene3d-alignment-authoring/source-phase-confirmation.json) |
| 交互与渲染 | **第十四模块明确来源端口与最后整份草稿守护**；Independent native position semantics, optional accessor-safe receipt bridge, sixth private proposal, explicit UI or guarded source-host port\. Authored world-axis reference only; no renderer, bounding-box, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-alignment-authoring/baseline\.json](../docs/test-results/scene3d-alignment-authoring/baseline.json)、[docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final\.json](../docs/test-results/scene3d-alignment-authoring/source-hashes-browser-final.json)、[docs/test-results/scene3d-alignment-authoring/source-phase-confirmation\.json](../docs/test-results/scene3d-alignment-authoring/source-phase-confirmation.json) |

平台：Linux隔离副本实际HTTP/Chrome三语390px与SwiftShader、desktop/mobile prepared标准VM与注入端口。边界：0.0.10之后未发布增量；十四固定模块／30声明能力，作者schema、预览渲染、后端及原五创作域保持。；2–128个现有不同小写UUID，参照必须由用户明确指定且属于所选；axis只接受作者世界x/y/z。；直接设置为原参照对象该轴position坐标，不做差值累加、AABB、旋转包围盒、表面或视角对齐；不改其他轴、尺寸、旋转或身份。；同份原model/CST合并净变化位置数字词元，完整原文与最终原文各≤128KiB；目标／路径按sourceorder，不净变的指数／负零词元保持。；独立可选ABI仅依赖parse；第六私有提案品牌与五字段来源、完整before/afterObjects绑定；克隆及原五域提案不能借用审批。；独立UI不借预览选择或相机；检索保持隐藏目标／明确参照，撤销参照不会自动重选，原文／表单／query／关闭／owner变更撤销approval。；异步摘要前捕获来源与意图，宿主重核会话与整份候选并仅一次写内存；普通Save继续拥有磁盘、基线和冲突权威。；本轮全应用／native／WASM／prepared／真实Chrome分证，实际测试在隔离副本及临时作品执行；源码写回另由具体审阅记录确认，不提高安装／设备成熟度。；标准VM无Node/DOM/fetch/process，只取得注入DTO/hash与fakeGL端口；Chrome为SwiftShader软件WebGL，不作硬件GPU、Android或已安装版验收。。

下一步：旋转包围盒／表面对齐、批量复制、空间层级、模型素材、gizmo与统一历史仍分别设计，不以位置坐标对齐冒充几何布局。

<a id="scene.distribution_authoring3d"></a>
### 3D多对象单轴位置等距分布

`scene.distribution_authoring3d` · 场景与构建 · 源码交付

入口：独立多选／作者世界轴→原坐标排序与固定两端→Rust原子位置词元补丁→完整审阅→当前原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **固定两端并验证精度的原子等距位置数字补丁**；Independent native equal-gap position semantics, strict binary64 representability and fixed endpoints, optional complete receipt bridge, seventh private proposal, explicit UI or guarded source-host port\. No geometry, renderer, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-distribution-authoring/baseline\.json](../docs/test-results/scene3d-distribution-authoring/baseline.json)、[docs/test-results/scene3d-distribution-authoring/source-hashes-final\.json](../docs/test-results/scene3d-distribution-authoring/source-hashes-final.json)、[docs/test-results/scene3d-distribution-authoring/source-freeze-final\.json](../docs/test-results/scene3d-distribution-authoring/source-freeze-final.json) |
| 可移植 JS 语义 | **独立distribution可选桥接与双顺序完整词元回执见证**；Independent native equal-gap position semantics, strict binary64 representability and fixed endpoints, optional complete receipt bridge, seventh private proposal, explicit UI or guarded source-host port\. No geometry, renderer, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-distribution-authoring/baseline\.json](../docs/test-results/scene3d-distribution-authoring/baseline.json)、[docs/test-results/scene3d-distribution-authoring/source-hashes-final\.json](../docs/test-results/scene3d-distribution-authoring/source-hashes-final.json)、[docs/test-results/scene3d-distribution-authoring/source-freeze-final\.json](../docs/test-results/scene3d-distribution-authoring/source-freeze-final.json) |
| 可移植 JS 语义 | **第七私有分布提案与五字段来源摘要准备**；Independent native equal-gap position semantics, strict binary64 representability and fixed endpoints, optional complete receipt bridge, seventh private proposal, explicit UI or guarded source-host port\. No geometry, renderer, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-distribution-authoring/baseline\.json](../docs/test-results/scene3d-distribution-authoring/baseline.json)、[docs/test-results/scene3d-distribution-authoring/source-hashes-final\.json](../docs/test-results/scene3d-distribution-authoring/source-hashes-final.json)、[docs/test-results/scene3d-distribution-authoring/source-freeze-final\.json](../docs/test-results/scene3d-distribution-authoring/source-freeze-final.json) |
| 交互与渲染 | **独立多选世界轴表单与原生排序三语候选审批**；Independent native equal-gap position semantics, strict binary64 representability and fixed endpoints, optional complete receipt bridge, seventh private proposal, explicit UI or guarded source-host port\. No geometry, renderer, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-distribution-authoring/baseline\.json](../docs/test-results/scene3d-distribution-authoring/baseline.json)、[docs/test-results/scene3d-distribution-authoring/source-hashes-final\.json](../docs/test-results/scene3d-distribution-authoring/source-hashes-final.json)、[docs/test-results/scene3d-distribution-authoring/source-freeze-final\.json](../docs/test-results/scene3d-distribution-authoring/source-freeze-final.json) |
| 交互与渲染 | **第十五模块明确来源端口与最后整份草稿守护**；Independent native equal-gap position semantics, strict binary64 representability and fixed endpoints, optional complete receipt bridge, seventh private proposal, explicit UI or guarded source-host port\. No geometry, renderer, backend or Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-distribution-authoring/baseline\.json](../docs/test-results/scene3d-distribution-authoring/baseline.json)、[docs/test-results/scene3d-distribution-authoring/source-hashes-final\.json](../docs/test-results/scene3d-distribution-authoring/source-hashes-final.json)、[docs/test-results/scene3d-distribution-authoring/source-freeze-final\.json](../docs/test-results/scene3d-distribution-authoring/source-freeze-final.json) |

平台：Linux隔离副本实际HTTP/Chrome三语390px与SwiftShader、desktop/mobile prepared标准VM与注入端口。边界：0.0.10之后未发布增量；十五固定模块／31声明能力，作者schema、预览渲染、后端及原六创作域保持。；显式选择3–128个不同现有小写UUID，axis只接受作者世界x/y/z；原轴坐标数值升序，重合坐标包括±0均以原声明顺序打破平局。；两端保留原坐标与原数字词元；中间位置严格按binary64 start+(end-start)*(i/(n-1))先比例、乘跨度、再加起点，不作AABB、尺寸、表面、屏幕或透视分布。；零跨度合法原文无净变化；正跨度完整计算序列包括两端必须有限、在position边界内且严格递增，精度不足整批拒绝，不把折叠或重叠默认为成功。；一份原model/CST合并所有净变化位置数字词元，完整原文与最终候选各≤128KiB；instanceIds及净路径按sourceorder，orderedInstanceIds另表原数值排序；其他轴、UUID、旋转、尺寸、环境和词法保持。；独立可选ABI只依赖parse；第七私有品牌与五字段来源及完整before/afterObjects绑定；六个原域品牌和克隆不能借用审批。；独立UI不借预览选择或临时相机；检索保持隐藏目标，不在UI计算分布；表单、query、原文、归属、旧行事件和关闭改变撤销approval，异步摘要前捕获全部来源。；宿主重核会话与整份候选，仅一次写内存草稿；普通Save仍掌管磁盘、基线及外部冲突，原世界查询及后端不授予新编辑权。；本轮full/native/WASM/copied/实际Chrome分别记录，测试在隔离副本及临时作品执行；实际源码写回由独立记录确认，无新commit/push/安装或设备交付。；标准VM无Node/DOM/fetch/process，只有显式DTO/hash/fakeGL端口；Chrome使用SwiftShader软件WebGL，不宣称Android或硬件GPU验收。。

下一步：批量复制、几何包围盒布局、空间层级、模型素材、gizmo和跨视图统一历史仍需分别设计，不以作者位置等距分布代替。

<a id="scene.copy_authoring3d"></a>
### 3D多对象原文保真批量复制

`scene.copy_authoring3d` · 场景与构建 · 源码交付

入口：独立选择来源与新UUID／共同XYZ位移→Rust原子保真副本→完整审阅→当前原文草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **原子保真副本、身份与最终场景预算**；Independent atomic CST copying, complete slot-aware receipt bridge, eighth private proposal, explicit UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-copy-authoring/baseline\.json](../docs/test-results/scene3d-copy-authoring/baseline.json)、[docs/test-results/scene3d-copy-authoring/source-hashes-final\.json](../docs/test-results/scene3d-copy-authoring/source-hashes-final.json)、[docs/test-results/scene3d-copy-authoring/source-freeze-final\.json](../docs/test-results/scene3d-copy-authoring/source-freeze-final.json) |
| 可移植 JS 语义 | **独立copy桥接与槽位保真完整回执见证**；Independent atomic CST copying, complete slot-aware receipt bridge, eighth private proposal, explicit UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-copy-authoring/baseline\.json](../docs/test-results/scene3d-copy-authoring/baseline.json)、[docs/test-results/scene3d-copy-authoring/source-hashes-final\.json](../docs/test-results/scene3d-copy-authoring/source-hashes-final.json)、[docs/test-results/scene3d-copy-authoring/source-freeze-final\.json](../docs/test-results/scene3d-copy-authoring/source-freeze-final.json) |
| 可移植 JS 语义 | **第八私有复制提案及五字段摘要准备**；Independent atomic CST copying, complete slot-aware receipt bridge, eighth private proposal, explicit UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-copy-authoring/baseline\.json](../docs/test-results/scene3d-copy-authoring/baseline.json)、[docs/test-results/scene3d-copy-authoring/source-hashes-final\.json](../docs/test-results/scene3d-copy-authoring/source-hashes-final.json)、[docs/test-results/scene3d-copy-authoring/source-freeze-final\.json](../docs/test-results/scene3d-copy-authoring/source-freeze-final.json) |
| 交互与渲染 | **显式UUID映射、动态容量与三语复制审阅**；Independent atomic CST copying, complete slot-aware receipt bridge, eighth private proposal, explicit UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-copy-authoring/baseline\.json](../docs/test-results/scene3d-copy-authoring/baseline.json)、[docs/test-results/scene3d-copy-authoring/source-hashes-final\.json](../docs/test-results/scene3d-copy-authoring/source-hashes-final.json)、[docs/test-results/scene3d-copy-authoring/source-freeze-final\.json](../docs/test-results/scene3d-copy-authoring/source-freeze-final.json) |
| 交互与渲染 | **第十六模块独立来源及完整草稿最终守护**；Independent atomic CST copying, complete slot-aware receipt bridge, eighth private proposal, explicit UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-copy-authoring/baseline\.json](../docs/test-results/scene3d-copy-authoring/baseline.json)、[docs/test-results/scene3d-copy-authoring/source-hashes-final\.json](../docs/test-results/scene3d-copy-authoring/source-hashes-final.json)、[docs/test-results/scene3d-copy-authoring/source-freeze-final\.json](../docs/test-results/scene3d-copy-authoring/source-freeze-final.json) |

平台：Linux隔离HTTP/Chrome三语390px与SwiftShader、desktop/mobile准备副本标准VM。边界：0.0.10之后未发布增量；十六固定模块／32声明能力。作者schema、预览、后端及原七创作域保持。；每个不同现有来源UUID对应独立新UUID，规范映射和追加副本按原声明顺序；全部原声明及其文本原样保留。；请求1–127对映射，实际同时受来源数量和最终128对象预算限制，最大成功批次64；不截断超量选择。；共同XYZ按binary64逐分量相加，偏移每轴±200000，副本最终位置每轴±100000；名称、旋转、尺寸和颜色继承。零偏移也创建新身份，可能重叠。；复制整段来源CST，仅替换新UUID及净变化位置数字词元。单次固定尾部插入和完整最终解析／128KiB预算，任一目标无效整批拒绝。；独立可选ABI与第八私有提案品牌，五字段来源、前后对象诊断和完整回执绑定。七旧域和克隆不能借用审批。；桥接以原生model／sourceLocations及联合字符串数字词元见证定位身份与位置槽位；名称等于UUID或旋转等于位置也不能授权修改别的槽位。；独立来源端口只改草稿；查询、表单、映射、来源、取消、旧行和异步归属变化撤销审批，普通Save处理持久化及冲突。；全3752、Rust290、准备副本362及真实Chrome40流程在隔离副本完成；实际工程写回单独记录，不提高安装、设备或硬件GPU成熟度。。

下一步：包围盒布局、层级、模型资源、gizmo和跨视图统一历史需分别设计。

<a id="scene.removal_authoring3d"></a>
### 3D多对象原文保真原子批量移除

`scene.removal_authoring3d` · 场景与构建 · 源码交付

入口：显式来源选择→Rust一次原子移除→待删除与全部保留声明审阅→当前原文草稿→普通保存／冲突

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **原CST连续run原子移除与完整来源预算**；Independent atomic CST removal, exact UTF16 complete-cut receipt bridge, ninth private proposal, explicit survivor-aware UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-removal-authoring/baseline\.json](../docs/test-results/scene3d-removal-authoring/baseline.json)、[docs/test-results/scene3d-removal-authoring/core-results\.json](../docs/test-results/scene3d-removal-authoring/core-results.json)、[docs/test-results/scene3d-removal-authoring/core-fmt-initial\.log](../docs/test-results/scene3d-removal-authoring/core-fmt-initial.log) |
| 可移植 JS 语义 | **独立removal桥接与UTF16完整切除回执见证**；Independent atomic CST removal, exact UTF16 complete-cut receipt bridge, ninth private proposal, explicit survivor-aware UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-removal-authoring/baseline\.json](../docs/test-results/scene3d-removal-authoring/baseline.json)、[docs/test-results/scene3d-removal-authoring/core-results\.json](../docs/test-results/scene3d-removal-authoring/core-results.json)、[docs/test-results/scene3d-removal-authoring/core-fmt-initial\.log](../docs/test-results/scene3d-removal-authoring/core-fmt-initial.log) |
| 可移植 JS 语义 | **第九私有移除提案与五字段摘要重算守护**；Independent atomic CST removal, exact UTF16 complete-cut receipt bridge, ninth private proposal, explicit survivor-aware UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-removal-authoring/baseline\.json](../docs/test-results/scene3d-removal-authoring/baseline.json)、[docs/test-results/scene3d-removal-authoring/core-results\.json](../docs/test-results/scene3d-removal-authoring/core-results.json)、[docs/test-results/scene3d-removal-authoring/core-fmt-initial\.log](../docs/test-results/scene3d-removal-authoring/core-fmt-initial.log) |
| 交互与渲染 | **显式选择、保留对象数量与三语移除完整审阅**；Independent atomic CST removal, exact UTF16 complete-cut receipt bridge, ninth private proposal, explicit survivor-aware UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-removal-authoring/baseline\.json](../docs/test-results/scene3d-removal-authoring/baseline.json)、[docs/test-results/scene3d-removal-authoring/core-results\.json](../docs/test-results/scene3d-removal-authoring/core-results.json)、[docs/test-results/scene3d-removal-authoring/core-fmt-initial\.log](../docs/test-results/scene3d-removal-authoring/core-fmt-initial.log) |
| 交互与渲染 | **第十七模块独立来源与当前草稿最终归属守护**；Independent atomic CST removal, exact UTF16 complete-cut receipt bridge, ninth private proposal, explicit survivor-aware UI or guarded source-host port\. No renderer/backend/Save grant\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-removal-authoring/baseline\.json](../docs/test-results/scene3d-removal-authoring/baseline.json)、[docs/test-results/scene3d-removal-authoring/core-results\.json](../docs/test-results/scene3d-removal-authoring/core-results.json)、[docs/test-results/scene3d-removal-authoring/core-fmt-initial\.log](../docs/test-results/scene3d-removal-authoring/core-fmt-initial.log) |

平台：Linux隔离HTTP／Chrome三语390px与软件WebGL实测、desktop／mobile准备副本标准VM。边界：0.0.10之后未发布增量；十七固定模块／33声明能力。严格3D作者schema、旧八创作域、只读预览和后端语义保持。；精确四字段请求 scene3d.removeObjects；选择1–128个不同现有小写UUID，必须至少保留一个对象，实际最大成功移除127。全选、重复、未知或空选择整批拒绝，不截断选择。；完整原文解析和128KiB／128对象预算优先于移除意图；删除无效对象不能修复无效原文，超预算来源不能靠删除绕过预算。；复用原CST连续run分隔符切除，一组原区间、一次拼接、一次完整最终解析；保留声明及原文区间外字节不变，幸存对象顺序、身份、名称、变换、颜色和场景环境保持。；独立可选ABI viento_core_scene3d_removal_version v1；四字段回执规范instanceIds按原声明顺序，changedPaths用原objects索引，而非删除后索引。；桥接以原生model和UTF16 sourceLocations独立复现原文删除区间，要求完整afterContent相等，再要求完整过滤后model相等；无需引入新JSON作者语义解析器。；第九WeakSet私有品牌与精确十一字段深冻结提案；五字段来源在异步摘要前捕获，摘要后重算完整候选。旧八品牌十六方向及序列化克隆不能借用移除审批。；独立document来源端口只改草稿，默认不选择；查询只过滤列表，隐藏已选对象仍参与。全选保留完整选择并解释必须保留一对象，raw checkbox/query/source与旧行变化撤销审批。；已记录307 Rust（新17）、新增桥接与纯提案24、旧核心作者245、30 CLI／WASM向量、独立16及准备副本378项。HTTP／Chrome报告按各自来源SHA和当轮流程判定；最终来源刷新与全链复验由收尾记录，不把准备副本或软件GPU当成安装／设备验收。。

下一步：包围盒布局、层级、模型资源、gizmo和跨视图统一历史需分别设计。

<a id="scene.framing3d"></a>
### 3D全场景临时取景

`scene.framing3d` · 场景与构建 · 源码交付

入口：当前有效预览模型→全部旋转角点包围→实际画布比例临时相机→三语取景／重置

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **旋转方块全景包围与临时相机纯数学**；View-only full loaded scene framing; no author state, source-write port or backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-scene-framing/regression\.json](../docs/test-results/scene3d-scene-framing/regression.json)、[docs/test-results/scene3d-scene-framing/browser-verified/browser\.json](../docs/test-results/scene3d-scene-framing/browser-verified/browser.json)、[docs/test-results/scene3d-scene-framing/legacy-browser/browser\.json](../docs/test-results/scene3d-scene-framing/legacy-browser/browser.json) |
| 交互与渲染 | **全景GPU取景、手势清理与绘制失败反馈**；View-only full loaded scene framing; no author state, source-write port or backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-scene-framing/regression\.json](../docs/test-results/scene3d-scene-framing/regression.json)、[docs/test-results/scene3d-scene-framing/browser-verified/browser\.json](../docs/test-results/scene3d-scene-framing/browser-verified/browser.json)、[docs/test-results/scene3d-scene-framing/legacy-browser/browser\.json](../docs/test-results/scene3d-scene-framing/legacy-browser/browser.json) |
| 交互与渲染 | **现有只读预览的可选全景入口与三语状态**；View-only full loaded scene framing; no author state, source-write port or backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-scene-framing/regression\.json](../docs/test-results/scene3d-scene-framing/regression.json)、[docs/test-results/scene3d-scene-framing/browser-verified/browser\.json](../docs/test-results/scene3d-scene-framing/browser-verified/browser.json)、[docs/test-results/scene3d-scene-framing/legacy-browser/browser\.json](../docs/test-results/scene3d-scene-framing/legacy-browser/browser.json) |

平台：本机浏览器和桌面源码；实际Chrome显式ANGLE/SwiftShader，默认headless合成异常单独保留、桌面与移动准备副本的纯模块；设备未验收。边界：完整当前有效预览的1–128个方块参与，不受搜索、隐藏选择或当前所选对象影响。；纯数学保守包围、GPU适配和可选界面方法分开；17模块／33能力，无新作者ABI、宿主端口或引擎协议。；取景保持当前观看方向与FOV，临时裁剪及缩放范围独立；重置与成功刷新恢复作者相机。；无效草稿继续查看旧有效模型且保留诊断；取景不会授权原文定位、草稿应用或普通保存。；实际绘图失败清除命中资格并报告绘制中断，校验拒绝不修改相机；细小远物体不承诺像素可辨识。；只验证源码、复制资源与软件WebGL，不提升安装、设备或硬件GPU验收。。

下一步：六向标准观察已由独立工作树功能接入；相机平移、正交观察、模型素材和空间层级继续分别推进。

<a id="scene.standard_views3d"></a>
### 3D六向标准观察与极点导航

`scene.standard_views3d` · 场景与构建 · 源码交付

入口：有效预览→方向选择→临时up与整景取景→极点缩放／拖动／点选→作者相机重置

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **六向临时相机基底与极点连续轨道**；Explicit temporary view basis and six-direction navigation only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-standard-views/results\.json](../docs/test-results/scene3d-standard-views/results.json)、[docs/test-results/scene3d-standard-views/browser/browser\.json](../docs/test-results/scene3d-standard-views/browser/browser.json)、[docs/test-results/scene3d-standard-views/prepared\.json](../docs/test-results/scene3d-standard-views/prepared.json) |
| 交互与渲染 | **六向临时相机基底与极点连续轨道**；Explicit temporary view basis and six-direction navigation only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-standard-views/results\.json](../docs/test-results/scene3d-standard-views/results.json)、[docs/test-results/scene3d-standard-views/browser/browser\.json](../docs/test-results/scene3d-standard-views/browser/browser.json)、[docs/test-results/scene3d-standard-views/prepared\.json](../docs/test-results/scene3d-standard-views/prepared.json) |
| 交互与渲染 | **标准方向GPU适配与共享原子取景**；Explicit temporary view basis and six-direction navigation only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-standard-views/results\.json](../docs/test-results/scene3d-standard-views/results.json)、[docs/test-results/scene3d-standard-views/browser/browser\.json](../docs/test-results/scene3d-standard-views/browser/browser.json)、[docs/test-results/scene3d-standard-views/prepared\.json](../docs/test-results/scene3d-standard-views/prepared.json) |
| 交互与渲染 | **三语方向选择与只读会话守卫**；Explicit temporary view basis and six-direction navigation only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-standard-views/results\.json](../docs/test-results/scene3d-standard-views/results.json)、[docs/test-results/scene3d-standard-views/browser/browser\.json](../docs/test-results/scene3d-standard-views/browser/browser.json)、[docs/test-results/scene3d-standard-views/prepared\.json](../docs/test-results/scene3d-standard-views/prepared.json) |

平台：实际HTTP浏览器与显式ANGLE/SwiftShader软件WebGL2、桌面／移动资源副本纯模块，未验安装或Android设备。边界：前后左右俯仰六向精确观察，透视投影与全部当前有效对象，筛选和选择不缩小范围。；纯数学、GPU适配、三语界面独立，显式up仅属于临时视图；作者schema、Rust、宿主和后端不变。；俯视上方−Z、仰视上方+Z；屏幕局部轴连续旋转，滚轮保持精确方向，reset/refresh恢复作者相机。；失效来源保留最近有效预览与诊断，不授予来源定位或草稿写入权；部分绘图失败撤销命中帧并报告。；254项相关回归、真实Chrome软件WebGL七类流程、520截图像素检查与资源副本分证；无全量／安装／设备新结论。。

下一步：相机平移、正交观察及坐标提示分别定义视图状态；模型素材与空间层级继续独立推进。

<a id="scene.pan3d"></a>
### 3D临时镜头平移与独立手势模式

`scene.pan3d` · 场景与构建 · 源码交付

入口：有效预览→选择旋转／平移或临时修饰手势→屏幕平面移动镜头→保持选择与原文→恢复作者相机

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **屏幕平面临时相机平移与逐轴精度守护**；Temporary screen-plane camera translation and independent drag-mode handling only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-pan/report\.json](../docs/test-results/scene3d-pan/report.json)、[docs/test-results/scene3d-pan/targeted-tests\.tap](../docs/test-results/scene3d-pan/targeted-tests.tap)、[docs/test-results/scene3d-pan/browser/browser\.json](../docs/test-results/scene3d-pan/browser/browser.json) |
| 交互与渲染 | **屏幕平面临时相机平移与逐轴精度守护**；Temporary screen-plane camera translation and independent drag-mode handling only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-pan/report\.json](../docs/test-results/scene3d-pan/report.json)、[docs/test-results/scene3d-pan/targeted-tests\.tap](../docs/test-results/scene3d-pan/targeted-tests.tap)、[docs/test-results/scene3d-pan/browser/browser\.json](../docs/test-results/scene3d-pan/browser/browser.json) |
| 交互与渲染 | **独立拖动模式、修饰手势与GPU平移回滚**；Temporary screen-plane camera translation and independent drag-mode handling only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-pan/report\.json](../docs/test-results/scene3d-pan/report.json)、[docs/test-results/scene3d-pan/targeted-tests\.tap](../docs/test-results/scene3d-pan/targeted-tests.tap)、[docs/test-results/scene3d-pan/browser/browser\.json](../docs/test-results/scene3d-pan/browser/browser.json) |
| 交互与渲染 | **三语拖动方式切换与只读会话接线**；Temporary screen-plane camera translation and independent drag-mode handling only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-pan/report\.json](../docs/test-results/scene3d-pan/report.json)、[docs/test-results/scene3d-pan/targeted-tests\.tap](../docs/test-results/scene3d-pan/targeted-tests.tap)、[docs/test-results/scene3d-pan/browser/browser\.json](../docs/test-results/scene3d-pan/browser/browser.json) |

平台：HTTP 浏览器／WebGL2 只读视图；实际环境见专题记录、桌面／移动资源副本，未验新安装或 Android 设备。边界：相机与目标一起在当前屏幕平面平移，保持方向、距离、FOV、裁剪和临时 up；目标深度几何跟随 CSS 拖动。；CSS 画布尺寸与实际绘图缓冲比例分开，支持六向和自由视角；溢出、位移精度丢失及 Float32 上传失败拒绝。；setDragMode/snapshot.dragMode 显式报告临时手势模式；Shift 左拖和中键仅对按下时的手势生效，平移不点选或双击聚焦。；纯数学、GPU 手势适配和三语只读界面分开，旧手势停止与绘制失败回滚均不取得作者、保存、World 或执行权限。；专题回归、浏览器与准备副本各自记录实际范围，不将旧证据重标为本轮全量、安装、Android 设备或硬件 GPU 验收。。

下一步：正交观察、坐标提示和多指手势分别定义新边界；作者对象移动、空间层级与模型素材继续独立推进。

<a id="scene.orthographic3d"></a>
### 3D只读正交观察与模式相关取景

`scene.orthographic3d` · 场景与构建 · 源码交付

入口：有效预览→透视／正交切换→模式相关观察／聚焦／平移→保持作者相机与来源

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **纯投影矩阵与正交旋转几何取景**；Temporary projection matrices, mode-aware framing and read-only projection switching only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orthographic/report\.json](../docs/test-results/scene3d-orthographic/report.json)、[docs/test-results/scene3d-orthographic/targeted-tests\.tap](../docs/test-results/scene3d-orthographic/targeted-tests.tap)、[docs/test-results/scene3d-orthographic/browser/browser\.json](../docs/test-results/scene3d-orthographic/browser/browser.json) |
| 交互与渲染 | **纯投影矩阵与正交旋转几何取景**；Temporary projection matrices, mode-aware framing and read-only projection switching only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orthographic/report\.json](../docs/test-results/scene3d-orthographic/report.json)、[docs/test-results/scene3d-orthographic/targeted-tests\.tap](../docs/test-results/scene3d-orthographic/targeted-tests.tap)、[docs/test-results/scene3d-orthographic/browser/browser\.json](../docs/test-results/scene3d-orthographic/browser/browser.json) |
| 交互与渲染 | **私有投影模式、共享绘图命中与失败回滚**；Temporary projection matrices, mode-aware framing and read-only projection switching only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orthographic/report\.json](../docs/test-results/scene3d-orthographic/report.json)、[docs/test-results/scene3d-orthographic/targeted-tests\.tap](../docs/test-results/scene3d-orthographic/targeted-tests.tap)、[docs/test-results/scene3d-orthographic/browser/browser\.json](../docs/test-results/scene3d-orthographic/browser/browser.json) |
| 交互与渲染 | **三语透视／正交切换与只读会话守护**；Temporary projection matrices, mode-aware framing and read-only projection switching only; no author state, source writes, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orthographic/report\.json](../docs/test-results/scene3d-orthographic/report.json)、[docs/test-results/scene3d-orthographic/targeted-tests\.tap](../docs/test-results/scene3d-orthographic/targeted-tests.tap)、[docs/test-results/scene3d-orthographic/browser/browser\.json](../docs/test-results/scene3d-orthographic/browser/browser.json) |

平台：HTTP 浏览器／WebGL2 只读视图；实际环境见专题记录、桌面／移动资源副本，未验新安装或 Android 设备。边界：纯 cameraProjection4 只返回投影矩阵，lookAt 单独负责相机基底；默认透视逐项保持，正交尺度匹配当前目标深度。；模式切换保留临时 camera、目标中心、裁剪、选择、拖动方式和聚焦距离边界，停止旧手势；其他深度尺寸依投影改变。；单对象和整景聚焦按当前投影框定旋转角点，平移接口不变；正交不同深度几何采用相同屏幕位移。；setProjectionMode/snapshot.projectionMode 显式隔离视图状态，Float32 预检与绘制失败回滚不取得作者、保存或后端权限。；重置／成功刷新恢复作者 camera 并保留投影，关闭重开默认透视；不写入 schema、元数据或 Godot 导出。；专题回归、浏览器与准备副本分别记录实际范围，旧证据不重标，不推断全量、安装、Android 设备或硬件 GPU 验收。。

下一步：坐标提示、多指导航与视图状态管理分别定义边界；作者投影格式、模型素材和空间层级继续独立推进。

<a id="scene.orientation3d"></a>
### 3D坐标方向提示与成功视图观察

`scene.orientation3d` · 场景与构建 · 源码交付

入口：有效绘图→冻结视图回执→纯三轴朝向→被动三语SVG提示→失效隐藏

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **纯相机基底到世界正轴方向**；Pure world-axis orientation, frozen successful-view observation and passive indicator only; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orientation/report\.json](../docs/test-results/scene3d-orientation/report.json)、[docs/test-results/scene3d-orientation/targeted-tests\.tap](../docs/test-results/scene3d-orientation/targeted-tests.tap)、[docs/test-results/scene3d-orientation/browser/browser\.json](../docs/test-results/scene3d-orientation/browser/browser.json) |
| 交互与渲染 | **纯相机基底到世界正轴方向**；Pure world-axis orientation, frozen successful-view observation and passive indicator only; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orientation/report\.json](../docs/test-results/scene3d-orientation/report.json)、[docs/test-results/scene3d-orientation/targeted-tests\.tap](../docs/test-results/scene3d-orientation/targeted-tests.tap)、[docs/test-results/scene3d-orientation/browser/browser\.json](../docs/test-results/scene3d-orientation/browser/browser.json) |
| 交互与渲染 | **成功视图冻结回执与失效观察隔离**；Pure world-axis orientation, frozen successful-view observation and passive indicator only; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orientation/report\.json](../docs/test-results/scene3d-orientation/report.json)、[docs/test-results/scene3d-orientation/targeted-tests\.tap](../docs/test-results/scene3d-orientation/targeted-tests.tap)、[docs/test-results/scene3d-orientation/browser/browser\.json](../docs/test-results/scene3d-orientation/browser/browser.json) |
| 交互与渲染 | **独立被动SVG方向提示与三语无障碍说明**；Pure world-axis orientation, frozen successful-view observation and passive indicator only; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orientation/report\.json](../docs/test-results/scene3d-orientation/report.json)、[docs/test-results/scene3d-orientation/targeted-tests\.tap](../docs/test-results/scene3d-orientation/targeted-tests.tap)、[docs/test-results/scene3d-orientation/browser/browser\.json](../docs/test-results/scene3d-orientation/browser/browser.json) |
| 交互与渲染 | **预览所属视图回执守护与三语角落接线**；Pure world-axis orientation, frozen successful-view observation and passive indicator only; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-orientation/report\.json](../docs/test-results/scene3d-orientation/report.json)、[docs/test-results/scene3d-orientation/targeted-tests\.tap](../docs/test-results/scene3d-orientation/targeted-tests.tap)、[docs/test-results/scene3d-orientation/browser/browser\.json](../docs/test-results/scene3d-orientation/browser/browser.json) |

平台：HTTP 浏览器／WebGL2 有效视图与独立 SVG；实际环境见专题记录、桌面／移动资源副本，未验新安装或 Android 设备。边界：orientationAxes 仅使用相机基底，输出冻结正 X/Y/Z 的屏幕右／下分量和朝观察者为正的 depth，独立于投影、FOV 与作者语义。；onViewChange 只发布成功视图的冻结 camera/projectionMode 或失效 null；同状态去重，观察者异常不改变绘图或释放结果。；独立组件使用 ownerDocument，三轴端点按深度排序；正方向标签与颜色同时可辨，空心背向、实心朝向或处于平面，极点及共线标签避免重叠。；约 96px 被动 SVG 不拦截指针，无 live 朗读；三语说明只翻译固定词，不读取作者名称或文本。；会话入口守护所属实例和当前有效画面；无 GPU、失效、失败或关闭时隐藏，无效新草稿仍对应最近有效预览。；无定时轮询、原文重解析、保存、点击方向、对象操纵、测量或坐标网格；不增加 schema、Rust、模块、能力或后端权限。；专题回归、浏览器与准备副本分别保留实际范围，旧证据不重标，不推断全量、安装、Android 设备或硬件 GPU 验收。。

下一步：多指导航、视图状态管理与独立网格分别定义边界；可交互方向控件、测量及对象操纵需要另行设计。

<a id="scene.touch_navigation3d"></a>
### 3D双指目标平面平移与捏合导航

`scene.touch_navigation3d` · 场景与构建 · 源码交付

入口：有效预览→两触控升级→越过阈值→中心锚定的平移与捏合→成功绘图→整次结束不误选

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **目标平面中心锚定的纯双指相机数学**；Pure target-plane touch camera math, renderer-owned touch lifecycle and conditional UI hint; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-touch/report\.json](../docs/test-results/scene3d-touch/report.json)、[docs/test-results/scene3d-touch/targeted-tests\.tap](../docs/test-results/scene3d-touch/targeted-tests.tap)、[docs/test-results/scene3d-touch/browser/browser\.json](../docs/test-results/scene3d-touch/browser/browser.json) |
| 交互与渲染 | **目标平面中心锚定的纯双指相机数学**；Pure target-plane touch camera math, renderer-owned touch lifecycle and conditional UI hint; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-touch/report\.json](../docs/test-results/scene3d-touch/report.json)、[docs/test-results/scene3d-touch/targeted-tests\.tap](../docs/test-results/scene3d-touch/targeted-tests.tap)、[docs/test-results/scene3d-touch/browser/browser\.json](../docs/test-results/scene3d-touch/browser/browser.json) |
| 交互与渲染 | **两触控输入生命周期与单次GPU提交**；Pure target-plane touch camera math, renderer-owned touch lifecycle and conditional UI hint; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-touch/report\.json](../docs/test-results/scene3d-touch/report.json)、[docs/test-results/scene3d-touch/targeted-tests\.tap](../docs/test-results/scene3d-touch/targeted-tests.tap)、[docs/test-results/scene3d-touch/browser/browser\.json](../docs/test-results/scene3d-touch/browser/browser.json) |
| 交互与渲染 | **按本地渲染支持显示三语触控说明**；Pure target-plane touch camera math, renderer-owned touch lifecycle and conditional UI hint; no author source, save, host IO or execution-backend authority\. | 4 / 3 / 3 / 3 | [docs/test-results/scene3d-touch/report\.json](../docs/test-results/scene3d-touch/report.json)、[docs/test-results/scene3d-touch/targeted-tests\.tap](../docs/test-results/scene3d-touch/targeted-tests.tap)、[docs/test-results/scene3d-touch/browser/browser\.json](../docs/test-results/scene3d-touch/browser/browser.json) |

平台：HTTP 浏览器／WebGL2 触控指针流程，具体环境见专题记录、桌面／移动资源副本，未验新安装或 Android 实机。边界：touchCamera 只消费临时相机、两组 CSS 触点、视口尺寸／绘图比例和距离界限；返回冻结相机或 null，不取得 DOM、来源或设备状态。；两组间距至少 4 CSS px，目标深度世界锚点跟随两指中心；使用实际夹取的缩放比例，方向与临时 up 保持，透视其他深度仍有视差。；渲染器只由两个明确 touch 指针升级，任一指累计移动超过 4px 后启动；同一动画帧合并两指最新坐标后一次绘制并更新基准，避免缩放限幅下事件先后造成纯平移尺度漂移，反向捏合立即响应。；平移与缩放作为单次完整候选预检和绘制；失败不部分提交，实际绘图失败清除命中帧与方向回执，既有取景边界保持。超出默认缩放区间的作者视角在本段使用相对距离范围，避免开始双指时跳动；范围在本段固定，已有聚焦范围原样沿用。；任意抬指、取消、丢失捕获、第三指或混合输入及视口／模型／视图变更结束整轮，不降级为残留单指误选；重新主触点才可开始。正常抬指提交末批有效位移；取消／视图变更撤销待处理输入与排帧，晚回调按手势会话守护。只有输入触发排帧，无轮询；无帧调度环境可同步适配。；supportsTouchNavigation 仅为渲染器本地 UI 提示，三语说明按支持显示；鼠标及单指原路径保持，无新按钮、module、声明能力、Rust、schema、保存或后端权限。；无双指旋转、惯性或作者变换；专题记录说明实际范围，不推断 Android 实机、硬件 GPU 或新安装产物验收。。

下一步：视图状态管理、独立网格、双指旋转与惯性分别定义交互边界；模型素材、空间层级与作者变换继续独立推进。

<a id="scene.fog3d"></a>
### 可组合3D距离雾声明、编辑与引擎适配

`scene.fog3d` · 场景与构建 · 源码交付

入口：环境表单→Rust保真提案→草稿与普通保存→只读预览／Godot工程与实际属性探针

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Rust距离雾声明与保真补丁**；雾组件声明、来源绑定、渲染和宿主执行分别适配；复用既有环境域，不新增模板或隐式保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-fog/results\.json](../docs/test-results/scene3d-fog/results.json)、[docs/test-results/scene3d-fog/browser-aligned/browser\.json](../docs/test-results/scene3d-fog/browser-aligned/browser.json)、[docs/test-results/scene3d-fog/godot\.json](../docs/test-results/scene3d-fog/godot.json) |
| 工程定义与格式 | **Rust距离雾声明与保真补丁**；雾组件声明、来源绑定、渲染和宿主执行分别适配；复用既有环境域，不新增模板或隐式保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-fog/results\.json](../docs/test-results/scene3d-fog/results.json)、[docs/test-results/scene3d-fog/browser-aligned/browser\.json](../docs/test-results/scene3d-fog/browser-aligned/browser.json)、[docs/test-results/scene3d-fog/godot\.json](../docs/test-results/scene3d-fog/godot.json) |
| 可移植 JS 语义 | **雾组件提案与三语环境表单**；雾组件声明、来源绑定、渲染和宿主执行分别适配；复用既有环境域，不新增模板或隐式保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-fog/results\.json](../docs/test-results/scene3d-fog/results.json)、[docs/test-results/scene3d-fog/browser-aligned/browser\.json](../docs/test-results/scene3d-fog/browser-aligned/browser.json)、[docs/test-results/scene3d-fog/godot\.json](../docs/test-results/scene3d-fog/godot.json) |
| 交互与渲染 | **雾组件提案与三语环境表单**；雾组件声明、来源绑定、渲染和宿主执行分别适配；复用既有环境域，不新增模板或隐式保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-fog/results\.json](../docs/test-results/scene3d-fog/results.json)、[docs/test-results/scene3d-fog/browser-aligned/browser\.json](../docs/test-results/scene3d-fog/browser-aligned/browser.json)、[docs/test-results/scene3d-fog/godot\.json](../docs/test-results/scene3d-fog/godot.json) |
| 交互与渲染 | **只读WebGL指数雾适配**；雾组件声明、来源绑定、渲染和宿主执行分别适配；复用既有环境域，不新增模板或隐式保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-fog/results\.json](../docs/test-results/scene3d-fog/results.json)、[docs/test-results/scene3d-fog/browser-aligned/browser\.json](../docs/test-results/scene3d-fog/browser-aligned/browser.json)、[docs/test-results/scene3d-fog/godot\.json](../docs/test-results/scene3d-fog/godot.json) |
| 执行后端 | **Godot原生雾映射与实际属性核对**；雾组件声明、来源绑定、渲染和宿主执行分别适配；复用既有环境域，不新增模板或隐式保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-fog/results\.json](../docs/test-results/scene3d-fog/results.json)、[docs/test-results/scene3d-fog/browser-aligned/browser\.json](../docs/test-results/scene3d-fog/browser-aligned/browser.json)、[docs/test-results/scene3d-fog/godot\.json](../docs/test-results/scene3d-fog/godot.json) |
| 本机服务与适配 | **Godot原生雾映射与实际属性核对**；雾组件声明、来源绑定、渲染和宿主执行分别适配；复用既有环境域，不新增模板或隐式保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-fog/results\.json](../docs/test-results/scene3d-fog/results.json)、[docs/test-results/scene3d-fog/browser-aligned/browser\.json](../docs/test-results/scene3d-fog/browser-aligned/browser.json)、[docs/test-results/scene3d-fog/godot\.json](../docs/test-results/scene3d-fog/godot.json) |

平台：HTTP浏览器／WebGL2软件GPU实际像素、Godot4有限无头属性探针、桌面／移动资源副本，未验安装或Android实机。边界：可选fog颜色／密度组件直接属于场景，不按游戏类型细分模板；旧场景不自动添加。；Rust负责schema1增量与原文修改，可选能力独立；共享提案和现有环境编辑器守护来源、审阅和草稿应用，普通保存独立。；WebGL2按当前临时相机的径向距离绘制指数雾，背景独立、选择边缘可读；Godot使用原生Environment并核对实际属性。；不包含时间采样、雨雪粒子、天气玩法订阅、3D Bevy 或跨引擎像素等价；本轮仅源码与资源副本。。

下一步：按实际场景需要独立接入粒子与资源、空间区域、时间变化及玩法读取，继续保持作者声明和引擎渲染分离。

<a id="scene.particles3d"></a>
### 通用3D粒子场、雨雪参数与显式时刻预览

`scene.particles3d` · 场景与构建 · 源码交付

入口：环境参数→Rust确定性分布／时刻→草稿普通保存→WebGL实例绘制／Godot工程

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Rust粒子声明、保真补丁与确定性采样**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |
| 工程定义与格式 | **Rust粒子声明、保真补丁与确定性采样**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |
| 可移植 JS 语义 | **粒子严格桥接与环境作者表单**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |
| 交互与渲染 | **粒子严格桥接与环境作者表单**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |
| 交互与渲染 | **独立临时播放时钟与来源会话协调**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |
| 交互与渲染 | **WebGL粒子实例渲染适配**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 4 / 4 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |
| 执行后端 | **Godot粒子工程与受限验证适配**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 3 / 3 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |
| 本机服务与适配 | **Godot粒子工程与受限验证适配**；声明、采样、时钟、作者编辑、绘制与执行宿主各有独立接口，不共享保存权限。 | 3 / 3 / 4 / 3 | [docs/test-results/scene3d-particles/results\.json](../docs/test-results/scene3d-particles/results.json)、[docs/test-results/scene3d-particles/core/core-results\.json](../docs/test-results/scene3d-particles/core/core-results.json)、[docs/test-results/scene3d-particles/prepared\.json](../docs/test-results/scene3d-particles/prepared.json) |

平台：HTTP浏览器／WebGL2软件GPU、Godot4可检查工程与隔离图形验证、桌面／移动准备副本，未验安装或实机。边界：可选粒子场属于场景；范围、尺寸和速度组合表现雨雪，不细分模板、不自动添加旧声明。；Rust无时钟；纯桥接、表单、临时播放控制与渲染器分离，播放不取得写入或后端执行权限。；粒子不成为可选中作者对象；Godot默认无头dummy无法回读非空实例时明确报告验证不可用，图形验证单独记录。；当前轴对齐盒状粒子，无纹理、透明度、碰撞、天气玩法或Bevy3D。。

下一步：按实际场景需求接入粒子素材、空间区域和玩法读取，保留中立采样与引擎扩展边界。

<a id="backend.project_delivery"></a>
### 已核对生成工程的可移植交付包

`backend.project_delivery` · 场景与构建 · 源码交付

入口：冻结构建→只读核对→三语交付审阅→准备ZIP→浏览器／桌面保存→独立内容核验

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **交付审阅纯契约**；纯审阅契约、宿主字节及生命周期、交互渲染分别持有独立接口。 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-delivery/results\.json](../docs/test-results/backend-project-delivery/results.json)、[docs/test-results/backend-project-delivery/browser-release/browser\.json](../docs/test-results/backend-project-delivery/browser-release/browser.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 本机服务与适配 | **宿主交付计划、ZIP核验与任务生命周期**；纯审阅契约、宿主字节及生命周期、交互渲染分别持有独立接口。 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-delivery/results\.json](../docs/test-results/backend-project-delivery/results.json)、[docs/test-results/backend-project-delivery/browser-release/browser\.json](../docs/test-results/backend-project-delivery/browser-release/browser.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 交互与渲染 | **内置交付审阅、下载和保存控制器**；纯审阅契约、宿主字节及生命周期、交互渲染分别持有独立接口。 | 3 / 3 / 4 / 3 | [docs/test-results/backend-project-delivery/results\.json](../docs/test-results/backend-project-delivery/results.json)、[docs/test-results/backend-project-delivery/browser-release/browser\.json](../docs/test-results/backend-project-delivery/browser-release/browser.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 执行后端 | **Bevy Rust Cargo 源工程生成器与稳定来源映射**；交付完整Cargo源工程和锁文件，只有已登记源码库存进入ZIP，运行target与二进制不进入产物。 | 4 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/generator-tests\.log](../docs/test-results/bevy-rust-behaviors/generator-tests.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 执行后端 | **Godot声音工程生成与来源诊断适配**；声音生成工程纳入实际WAV原字节和独立脚本库存，异地交付仍要求Godot工具。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/godot-summary\.json](../docs/test-results/scene-audio/godot-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |

平台：本地HTTP浏览器下载与Godot重定位导入、桌面保存协议回归与资源副本；无新安装／Android实机验收。边界：只消费宿主已登记且完整核对的成功构建；请求绑定构建、快照与清单指纹，不接受目录或工具路径。；交付仅包含登记的project文件、素材／脚本副本、三语说明和SHA清单；作者快照、缓存、日志与清单外文件不入包。；准备持有任务占用直到流结束，服务关闭取消并等待；原生保存窗口阻止关闭，浏览器发起下载后由TTL清理，避免下载准入竞争。；纯清单契约、Node文件与ZIP适配、UI和宿主注入接口分离；校验只证明包内一致性，不授予执行或导入权限。；Godot生成工程仍需兼容Godot；旧Bevy数据包需可信程序。0.1.2后工作树的bevy-rust-project另交付Cargo源码与锁文件，需接收方工具链和缓存；三者均非独立游戏发行，新Rust生成器映射单独计工作树成熟度。；当前直接接收Scene2D后端构建目录；保存配方可先经scene.composition_materialize生成独立Scene2D，再走此交付。直接Composition／Scene3D统一组装、可执行发行与LSP服务仍另行接入。；0.1.3之后项目级多Scene2D组装由build.project_assembly单列：新增项目计划／成员来源／闭包适配不改变本功能既有单场景评分和历史验收。。

下一步：Retain the generated-source channel alongside standalone Linux delivery. Check other target and backend combinations independently.

<a id="behavior.authoring"></a>
### 内置行为绑定、参数与信号原文编辑

`behavior.authoring` · 场景与构建 · 源码交付

入口：已有登记绑定JSON→编辑场景行为→稳定实例／已关联TXT／typed参数／信号（可选读取已保存场景音轨／命名动画片段并显式填入文本）→依赖核对与完整审阅→应用源码草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **行为原文补丁、私有提案与共享JSON索引**；行为语义保持现有严格协议，纯提案仅持有原文和稳定身份，不进入宿主IO。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-authoring/summary\.json](../docs/test-results/scene-behavior-authoring/summary.json)、[docs/test-results/scene-behavior-authoring/browser-smoke\.json](../docs/test-results/scene-behavior-authoring/browser-smoke.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 本机服务与适配 | **只读行为选项、登记依赖与摘要核对**；只读依赖选项与候选复验沿既有World观察和关系规则，不扩展执行或元数据写入。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-authoring/summary\.json](../docs/test-results/scene-behavior-authoring/summary.json)、[docs/test-results/scene-behavior-authoring/browser-smoke\.json](../docs/test-results/scene-behavior-authoring/browser-smoke.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 交互与渲染 | **独立文档来源与内存草稿应用宿主**；文档宿主以完整来源和已核对场景守护可选音轨目录，读前后复验来源并封装纯品牌；读取与既有提案审阅／草稿应用端口独立，不获得Save权威。 0\.1\.6后工作树另接独立动画目录与子组件；来源和行身份、三语节点保持及显式填入复核见新证据，旧评分对象保持。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-authoring/summary\.json](../docs/test-results/scene-behavior-authoring/summary.json)、[docs/test-results/scene-behavior-authoring/browser-smoke\.json](../docs/test-results/scene-behavior-authoring/browser-smoke.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 交互与渲染 | **三语行为表单与独立系统装配**；独立三语表单读取并暂选音轨，只有显式填入才改变当前string参数；稳定行身份与会话守护隔离迟到结果，读取不锁普通编辑／审阅／应用，也不取得兄弟声音控制器或Save权威。 0\.1\.6后工作树另接独立动画目录与子组件；来源和行身份、三语节点保持及显式填入复核见新证据，旧评分对象保持。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-authoring/summary\.json](../docs/test-results/scene-behavior-authoring/summary.json)、[docs/test-results/scene-behavior-authoring/browser-smoke\.json](../docs/test-results/scene-behavior-authoring/browser-smoke.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 可移植 JS 语义 | **场景音轨目录契约与行为来源品牌快照**；共享严格目录校验与私有品牌将已保存场景音轨约束到行为来源；显式选择只产生普通UUID文本，不识别变量用途、不形成跨文件受保护引用。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-behavior-audio-picker/README\.md](../docs/test-results/scene-behavior-audio-picker/README.md)、[docs/RELEASE\_0\.1\.5\.md](../docs/RELEASE_0.1.5.md)、[docs/test-results/release-0\.1\.5/preflight\.json](../docs/test-results/release-0.1.5/preflight.json) |
| 本机服务与适配 | **已保存场景音轨的只读World服务与HTTP路由**；现有World读取边界解析唯一audio关系和已保存清单，独立认证HTTP读取只返回受限目录；不读取素材字节、不保存、不执行，也不接管行为编辑审批。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-behavior-audio-picker/README\.md](../docs/test-results/scene-behavior-audio-picker/README.md)、[docs/RELEASE\_0\.1\.5\.md](../docs/RELEASE_0.1.5.md)、[docs/test-results/release-0\.1\.5/preflight\.json](../docs/test-results/release-0.1.5/preflight.json) |
| 可移植 JS 语义 | **场景动画目录契约与行为来源品牌快照**；无IO契约使用已有Rust检查动画，限制128KiB动画与32KiB行为来源；品牌快照只生成普通字符串编号，不推断脚本用途。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-behavior-animation-picker/README\.md](../docs/test-results/scene-behavior-animation-picker/README.md)、[docs/test-results/scene-behavior-animation-picker/summary\.json](../docs/test-results/scene-behavior-animation-picker/summary.json)、[docs/test-results/scene-behavior-animation-picker/preservation\.json](../docs/test-results/scene-behavior-animation-picker/preservation.json) |
| 本机服务与适配 | **已保存场景动画的只读World服务与认证路由**；唯一双向动画关系、一致World快照与受限正文读取独立提供目录，HTTP经过作者认证及JSON检查；不读取素材、不要求完整构建、不写文件。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-animation-picker/README\.md](../docs/test-results/scene-behavior-animation-picker/README.md)、[docs/test-results/scene-behavior-animation-picker/summary\.json](../docs/test-results/scene-behavior-animation-picker/summary.json)、[docs/test-results/scene-behavior-animation-picker/preservation\.json](../docs/test-results/scene-behavior-animation-picker/preservation.json) |
| 交互与渲染 | **三语行为动画片段选择子组件**；子组件只持有目录与暂选，显式填入经父表单核对当前string行；独立于音轨助手、审阅和Save，来源/行/会话变化丢弃迟到回复。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-animation-picker/README\.md](../docs/test-results/scene-behavior-animation-picker/README.md)、[docs/test-results/scene-behavior-animation-picker/summary\.json](../docs/test-results/scene-behavior-animation-picker/summary.json)、[docs/test-results/scene-behavior-animation-picker/preservation\.json](../docs/test-results/scene-behavior-animation-picker/preservation.json) |

平台：当前本机编辑服务与浏览器；实测范围以新专题为准、已有运行后端验收仍沿原专题，本轮不新增执行、安装或Android实机声明。边界：独立第18模块org.viento.scene-behaviors提供scene.authoring.behaviors；仅当前本机编辑服务，不代表Android行为编辑或新安装验收。；固定原场景、后端和语言；新增UUID由界面分配，保留已有bindingId，同实例可多行为，1–32条绑定且不能删除最后一条。；只选择已登记且由清单引用的TXT与所属场景实例；沿既有场景／角色／源码关系规则核对，不建立关联、不新建绑定文档。；参数保留文本／数字／布尔类型，信号映射遵守原预算；具体脚本导出类型和实际信号仍由后端构建／运行验证，界面不执行脚本。；JS私有提案与无浏览器第三方依赖的JSON索引保留未修改原文；同结构只改叶值，集合结构变化只重写选中容器，未知schema或重复键不自动清洗。；检查／应用核对原文字节、来源修订、保存基线、编辑会话与依赖摘要；仅同步修改内存，普通保存持有磁盘写入与外部冲突权限。；本表单不新建清单或关联；首次创建有独立behavior.creation入口，引用和回源由behavior.script_links负责。中立表单可编辑有效Rust声明，具体执行由独立behavior.bevy_rust接入；场景／后端／语言迁移、LSP、热更新及3D行为仍未接入。；0.1.5收录可选音轨编号助手：只读当前行为所属已保存场景及其唯一显式audio关系，保持作者轨道顺序、角色和UUID；不以资源字节可读或PCM／哈希验证作为目录读取前提。；目录快照绑定行为原文五字段与场景描述；不自动识别track_id等名称，任意string参数均须先选择再显式填入普通文本，number／boolean不出现选择器。填入不建立静态引用、保护未来轨道删除或自动更新行为源码。；读取与暂选不改表单、审阅或文件；等待和失败不阻塞普通检查／应用，来源及会话守护丢弃迟到结果，私有参数行身份防止切换绑定、删除或改类型后误填。三语切换保持输入与暂选，Cancel不写入；Apply仍仅更新原文草稿。；本次增量不增加Studio模块或能力：仍为21模块／40能力；不改变作者schema、后端协议或Rust ABI，不执行脚本／声音，不等于安装、Android实机或新的Godot／Bevy运行验收。；0.1.5收录本功能的0.1.4后工作树增量；发布检查见release-0.1.5，历史专题及评分按原范围保留，不把源码交付推导为安装、设备或新增后端执行验收。；0.1.6后工作树另增动画片段助手：按名称、时间和完整UUID选择已保存片段；动画语义复用Rust，目录只验证声明与归属，不读取图片或证明完整构建。音轨/动画服务能力独立，三语更新原参数节点保留焦点/选区；仍是普通string，无静态引用或删除保护。新证据只含源码HTTP、Chrome与另行Godot运行，模块/能力保持22/43，不提升旧交付评分。。

下一步：首次创建见behavior.creation与behavior.multi_creation，内置TXT草稿见script.authoring，已有脚本引用和回源见behavior.script_links；音轨与动画片段助手仅减少普通string输入，后续继续推进显式引用契约、源码体验与标准LSP接口，不能把现有字符串推导为受保护引用。

<a id="behavior.creation"></a>
### 从已保存场景首次创建行为声明与关联

`behavior.creation` · 场景与构建 · 源码交付

入口：构建与运行选择已保存Scene2D→添加场景行为→已登记TXT与稳定实例→完整原文及关联审阅→三文件可恢复保存→打开原文→既有参数／信号编辑

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **中立首次行为创建、三文件规划及冻结依赖校验**；无副作用规则只规划声明、登记和恢复所需观察，具体提交与执行留在宿主。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-creation/README\.md](../docs/test-results/scene-behavior-creation/README.md)、[docs/test-results/scene-behavior-creation/summary\.json](../docs/test-results/scene-behavior-creation/summary.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 本机服务与适配 | **World命令适配、混合创建事务与v9恢复**；单命令将三目标变更交给受锁和摘要守护的v9事务；冻结只读依赖不作为恢复写入目标。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-creation/README\.md](../docs/test-results/scene-behavior-creation/README.md)、[docs/test-results/scene-behavior-creation/summary\.json](../docs/test-results/scene-behavior-creation/summary.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 本机服务与适配 | **首次创建只读实例与TXT目录服务**；只读目录共用核心场景准入和World快照，不分配UUID、不生成文件、不检测或运行工具。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-creation/README\.md](../docs/test-results/scene-behavior-creation/README.md)、[docs/test-results/scene-behavior-creation/summary\.json](../docs/test-results/scene-behavior-creation/summary.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |
| 交互与渲染 | **三语首次创建控制器、构建入口与原文导航宿主**；首次创建控制器、构建父宿主和原文导航独立归属；后续已有清单编辑仍走原私有草稿提案。 | 3 / 4 / 3 / 3 | [docs/test-results/scene-behavior-creation/README\.md](../docs/test-results/scene-behavior-creation/README.md)、[docs/test-results/scene-behavior-creation/summary\.json](../docs/test-results/scene-behavior-creation/summary.json)、[docs/RELEASE\_0\.1\.1\.md](../docs/RELEASE_0.1.1.md) |

平台：本机Linux编辑服务、HTTP与浏览器；验证范围以首次创建专题为准、工作树功能；未声明新安装产物或Android设备可用。边界：现有org.viento.build模块提供scene.authoring.behavior-creation；该专题初次接入19模块／36项声明能力，当前系统20／37，入口实际可用仍取决于宿主behavior.create命令。；已发布首界面从Scene2D v2／v3生成一条Godot4／GDScript绑定，参数和信号初始为空；0.1.2之后多绑定清单另列behavior.multi_creation，原中立事务复用且不新增执行支持。；新文档UUID与bindingId由界面一次分配，输入修改撤销预览但保持身份；已有任何behavior关联，包括失效关联，都不允许再首次创建。；可移植规划复用严格行为声明、角色实例、已登记TXT、完整Scene2D计划和版本检查；只读选项不暴露脚本正文或本机路径。；一次事务只新建声明正文和登记，并保真追加原场景登记的唯一behavior边；新声明只派生场景与脚本references，原场景、角色和脚本正文保持。；宿主以登记锁和完整World重查提交三文件；v9恢复先核摘要和冻结依赖证据，再整体回退或补齐，不读取或覆盖当前只读作者依赖。；保存后的原文导航独立核身份、路径、修订和会话；继续使用既有行为编辑器的typed参数／信号审阅、草稿应用与普通保存。创建不解析或执行脚本，也不取得工具路径。；本首次创建专题限Linux编辑服务；新增Rust声明选项另映射behavior.bevy_rust，不用旧Godot证据证明Rust执行。已有声明场景／后端／语言迁移、LSP、Scene3D行为、安装更新及Android实机仍待接入。。

下一步：首次多绑定与已有声明新增引用分别由behavior.multi_creation和behavior.script_links接通；新Rust通道另列behavior.bevy_rust。标准LSP、已有声明迁移与3D验收继续单独推进。

<a id="script.authoring"></a>
### 内置脚本起始内容与普通TXT草稿保存

`script.authoring` · 编辑与创作 · 源码交付

入口：新建脚本→起始内容／工程类型／TXT路径→完整预览→普通原文草稿→编辑与保存→首次行为创建→参数／信号→运行交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **已知脚本起始内容与纯草稿提案**；可移植纯规划只选择起始内容和校验当前TXT草稿上下文；保存与执行归宿主。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 4 / 3 / 3 | [docs/test-results/script-authoring/focused-final\.log](../docs/test-results/script-authoring/focused-final.log)、[docs/test-results/script-authoring/full-check\.log](../docs/test-results/script-authoring/full-check.log)、[docs/test-results/script-authoring/browser-verified/browser\.json](../docs/test-results/script-authoring/browser-verified/browser.json) |
| 交互与渲染 | **独立三语脚本创建与完整原文预览**；独立视图保存本地设置、展示全文、检查归属并交接普通草稿。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 4 / 3 / 3 | [docs/test-results/script-authoring/focused-final\.log](../docs/test-results/script-authoring/focused-final.log)、[docs/test-results/script-authoring/full-check\.log](../docs/test-results/script-authoring/full-check.log)、[docs/test-results/script-authoring/browser-verified/browser\.json](../docs/test-results/script-authoring/browser-verified/browser.json) |
| 交互与渲染 | **编辑器同步草稿交接与独立模块装配**；最小同步宿主端口复用普通新文档保存与登记，独立模块不依赖构建或行为控制器。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 4 / 3 / 3 | [docs/test-results/script-authoring/focused-final\.log](../docs/test-results/script-authoring/focused-final.log)、[docs/test-results/script-authoring/full-check\.log](../docs/test-results/script-authoring/full-check.log)、[docs/test-results/script-authoring/browser-verified/browser\.json](../docs/test-results/script-authoring/browser-verified/browser.json) |

平台：本机编辑服务与Chrome；中英日和390px布局、工作树功能；桌面／移动仅资源准备核对。边界：独立org.viento.scripts模块声明authoring.script；该专题初次接入19模块／36项声明能力，当前系统20／37，入口仍取决于当前工程、编辑宿主及未保存状态。；源码版提供两份Godot／GDScript起始内容；0.1.2后工作树另有Bevy Rust空ready、参数／信号及固定步移动起始内容，分别映射在behavior.bevy_rust与behavior.bevy_fixed_step。已有文档类型均可承载TXT，无需专用script类型。；纯JS规划只验证有界上下文、类型目录与正文目录内TXT路径，返回深冻结私有提案；没有文件IO、UUID、自动绑定、工具安装或执行。；独立三语弹窗保留本地选择与全文预览；取消、失效会话、原有未保存草稿或后台保存期间不能覆盖编辑器。；宿主同步交接为有未保存保护的普通源码草稿；普通保存独占正文及元数据登记，重名或保存失败仍保留草稿供修正。；保存后TXT可由首次创建或独立behavior.script_links引用；新增Rust起始内容不授予编译执行权，其后端成熟度见behavior.bevy_rust。语法高亮、LSP与Scene3D行为仍待接入。；本轮真实Linux浏览器与Godot流程；桌面／移动资源准备不等于安装包或Android实机验收。；0.1.6后增加godot-project-animation-event普通TXT起始内容：event_name默认checkpoint，clip_id留空选整份动画；先订阅，收到事件才select/play，退出取消。已有11项起始内容原文保持，未新增脚本格式或隐藏绑定。；The Godot course starter adds an ordinary TXT behavior and ten scalar defaults. The existing form controls every draft and save. Full member and gravity checks require the unmodified LF starter and an assembly.；Character health is an editable Godot starter for a character body in an assembly. The author chooses a key per character and connects feedback and navigation separately.。

下一步：普通源码编辑增强分别见原文编辑相关切片；已有脚本引用和行为回源由behavior.script_links接通，语法高亮及标准LSP接口仍待推进。

<a id="authoring.source-indentation"></a>
### 通用原文多行缩进与原生撤销

`authoring.source-indentation` · 编辑与创作 · 源码交付

入口：普通源码／新脚本草稿→缩进单位与当前行／选区→增加或减少缩进→原生撤销／重做→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **纯原文缩进、初始单位提示与UTF-16选区规划**；纯文本变换独立于语言、DOM和持久化；映射UTF-16选区及全文预算。 | 4 / 4 / 3 / 3 | [docs/test-results/source-editing/browser-1791856760717/report\.json](../docs/test-results/source-editing/browser-1791856760717/report.json)、[docs/test-results/source-editing/focused-final\.log](../docs/test-results/source-editing/focused-final.log)、[docs/test-results/source-editing/full-check\.log](../docs/test-results/source-editing/full-check.log) |
| 交互与渲染 | **原生文本事务、独立缩进工具条与三语视图**；独立DOM控制器只处理用户选择、原生事务及浏览器历史，不取得保存或后端接口。 | 4 / 4 / 3 / 3 | [docs/test-results/source-editing/browser-1791856760717/report\.json](../docs/test-results/source-editing/browser-1791856760717/report.json)、[docs/test-results/source-editing/focused-final\.log](../docs/test-results/source-editing/focused-final.log)、[docs/test-results/source-editing/full-check\.log](../docs/test-results/source-editing/full-check.log) |
| 交互与渲染 | **正文编辑来源及普通input草稿宿主**；原文宿主仅提供编辑状态／来源，input沿现有草稿和普通保存。 | 4 / 4 / 3 / 3 | [docs/test-results/source-editing/browser-1791856760717/report\.json](../docs/test-results/source-editing/browser-1791856760717/report.json)、[docs/test-results/source-editing/focused-final\.log](../docs/test-results/source-editing/focused-final.log)、[docs/test-results/source-editing/full-check\.log](../docs/test-results/source-editing/full-check.log) |

平台：Linux本机编辑服务与真实Chrome、桌面／移动仅准备资源，其他WebView原生撤销兼容性另验。边界：属于既有正文编辑模块；保持19模块、36项声明能力，不依赖脚本类型、Godot或行为绑定。；纯规则只接收规范LF文本、UTF-16选区、方向和显式单位，返回单一整行替换与新选区；输入及结果全文上限4Mi UTF-16。；可选Tab、2或4空格；新载入正文的首处非空行缩进仅提供初始提示，不是语言识别或自动格式化。首行BOM保持字节0，后续行不隐式清洗。；仅可写源码界面可用，Ctrl／Cmd方括号不占用普通Tab或Shift／Alt组合；IME、模态、保存／加载与readOnly均保护原文。；一次原生insertText事务沿浏览器历史撤销重做；无法编辑时不以.value或setRangeText覆盖回退。有原生input时不额外合成事件。；普通input继续脏状态、草稿恢复与普通保存；沿用现有换行序列化，改动区采用首个原换行，未改前后行保持字节。；Linux Chrome验证了真实输入、选区、撤销、三语390px与BOM／CRLF保存；资源准备不等于Tauri或Android安装验收，也不增加LSP、语法高亮或执行能力。。

下一步：继续独立接入源码行号／诊断呈现与标准文档／LSP端口；已有行为关系管理属于另一路径，不扩展文本工具权限。

<a id="authoring.source-position"></a>
### 通用原文行列位置与只读跳转

`authoring.source-position` · 编辑与创作 · 源码交付

入口：当前源码选区→逻辑行列与总行数→按行定位／取消→继续原生编辑与普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **纯LF／UTF-16有界行索引与位置查询**；只读LF／UTF-16索引，不持有正文写入或宿主接口。 | 4 / 4 / 3 / 3 | [docs/test-results/source-navigation/browser-1791861708197/report\.json](../docs/test-results/source-navigation/browser-1791861708197/report.json)、[docs/test-results/source-navigation/full-final\.log](../docs/test-results/source-navigation/full-final.log)、[docs/test-results/source-navigation/summary\.json](../docs/test-results/source-navigation/summary.json) |
| 交互与渲染 | **只读源码位置栏、跳转窗口与软换行测量**；独立行列栏和模态导航，只改选区与滚动。 | 4 / 4 / 3 / 3 | [docs/test-results/source-navigation/browser-1791861708197/report\.json](../docs/test-results/source-navigation/browser-1791861708197/report.json)、[docs/test-results/source-navigation/full-final\.log](../docs/test-results/source-navigation/full-final.log)、[docs/test-results/source-navigation/focused-handoff-final\.log](../docs/test-results/source-navigation/focused-handoff-final.log) |
| 交互与渲染 | **共同正文来源上下文与延迟脚本焦点保护**；正文来源及编辑门禁共享，延迟脚本焦点保留新位置。 | 4 / 4 / 3 / 3 | [docs/test-results/source-navigation/browser-1791861708197/report\.json](../docs/test-results/source-navigation/browser-1791861708197/report.json)、[docs/test-results/source-navigation/full-final\.log](../docs/test-results/source-navigation/full-final.log)、[docs/test-results/source-navigation/focused-handoff-final\.log](../docs/test-results/source-navigation/focused-handoff-final.log) |

平台：Linux本机编辑服务与真实Chrome、桌面／移动仅准备资源，其他WebView与设备另验。边界：属于既有正文模块，保持19模块／36项声明能力；不依赖语言、工程模板、行为绑定或执行后端。；纯索引接受最大4Mi UTF-16的规范LF文本，冻结查询接口；1基逻辑行和UTF-16列，初始BOM不计列，尾LF保留空行。；界面仅读取正文并改变选区／滚动，不写value、合成input、执行文本事务或调用保存；反向选区使用活动端。；跳转绑定来源标识和精确原文；关闭与焦点恢复后再核对归属，失效会话不能定位另一份文档。；保留原生软换行，用可丢弃的实际排版镜像测量目标；Ctrl／Cmd+G局限正文，IME、模态、加载／保存及只读状态受保护。；真实Chrome验证只读导航、原生撤销重做、三语390px与BOM／CRLF普通保存；修复脚本窗口延迟关闭回调覆盖新光标的竞态。；资源准备不等于安装或设备验收；侧边逐行行号、诊断呈现、LSP和其他WebView兼容性另行推进。。

下一步：继续以独立视图接入诊断呈现和标准LSP端口；侧边行号需单独适配软换行布局。

<a id="authoring.source-diagnostic"></a>
### 源码旁的单条诊断上下文与安全定位

`authoring.source-diagnostic` · 编辑与创作 · 源码交付

入口：构建诊断→核对来源与精确范围→源码旁保留诊断→修改后待复验→普通保存与显式重新检查

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **冻结诊断展示快照与有界标量契约**；有界展示数据，无宿主、构建与执行依赖。 | 4 / 4 / 3 / 3 | [docs/test-results/source-diagnostics/browser-1791864433041/report\.json](../docs/test-results/source-diagnostics/browser-1791864433041/report.json)、[docs/test-results/source-diagnostics/full-verified\.log](../docs/test-results/source-diagnostics/full-verified.log)、[docs/test-results/source-diagnostics/summary\.json](../docs/test-results/source-diagnostics/summary.json) |
| 交互与渲染 | **独立只读诊断面板、失效状态与三语窄屏布局**；只读当前上下文，不获取保存或重新检查接口。 | 4 / 4 / 3 / 3 | [docs/test-results/source-diagnostics/browser-1791864433041/report\.json](../docs/test-results/source-diagnostics/browser-1791864433041/report.json)、[docs/test-results/source-diagnostics/full-verified\.log](../docs/test-results/source-diagnostics/full-verified.log)、[docs/test-results/source-diagnostics/focused-final\.log](../docs/test-results/source-diagnostics/focused-final.log) |
| 交互与渲染 | **全文折行测量与共享源码显露适配器**；独立DOM全文测量，供多个导航入口复用。 测量镜像继承来源实际语言（含未知作者语言空串），使混合语言全文折行与实际 textarea 一致。 | 4 / 4 / 3 / 3 | [docs/test-results/source-diagnostics/browser-1791864433041/report\.json](../docs/test-results/source-diagnostics/browser-1791864433041/report.json)、[docs/test-results/source-diagnostics/position-regression-final/report\.json](../docs/test-results/source-diagnostics/position-regression-final/report.json)、[docs/test-results/source-diagnostics/full-verified\.log](../docs/test-results/source-diagnostics/full-verified.log) |
| 交互与渲染 | **构建诊断映射、原文核对与焦点交接守护**；来源核对、标量映射和焦点恢复权限属于宿主。 | 4 / 4 / 3 / 3 | [docs/test-results/source-diagnostics/browser-1791864433041/report\.json](../docs/test-results/source-diagnostics/browser-1791864433041/report.json)、[docs/test-results/source-diagnostics/full-verified\.log](../docs/test-results/source-diagnostics/full-verified.log)、[docs/test-results/source-diagnostics/focused-final\.log](../docs/test-results/source-diagnostics/focused-final.log) |

平台：Linux本机编辑服务与真实Chrome、桌面／移动仅准备资源；Android构建入口及设备另验。边界：属于现有正文模块，保持19模块／36项声明能力；独立诊断快照不接收构建任务、后端对象或执行权限。；冻结且有界的标量快照描述代码、级别、消息、来源和定位状态；仅exact含规范LF／UTF-16范围。版本及字符边界由宿主和视图各自核对。；面板只展示和清理，不能保存、重新构建或编辑正文；首次输入后持续标记待复验，撤销相同原文也不认定错误解决。；明确区分精确、旧版本、近似及无范围；文档切换清除旧上下文，失败读取、未保存草稿和过期导航不能错误绑定。；独立DOM显露适配器为行号／来源跳转测量完整排版，保留软换行；来源激活延迟焦点，并在focus后重新核对归属和新弹窗。；后续用户点击、按键或指针操作取消旧延迟焦点的选区恢复；普通原生撤销、草稿、保存及冲突规则继续由正文宿主维护。；Linux Chrome实测静态构建错误到源码、三语390px、只读上下文、原生历史及BOM／CRLF保存；准备资源不代表安装、设备或新语言执行验收。。

下一步：工程问题总表、持续诊断和标准LSP文档端口分别推进；不会由这一展示组件隐式执行。

<a id="authoring.source-search"></a>
### 通用原文查找替换与单次原生撤销

`authoring.source-search` · 编辑与创作 · 源码交付

入口：当前源码→字面查找与匹配导航→当前或全部替换→原生撤销／重做→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **字面匹配与有界单一替换规划**；无DOM和文件接口的纯文本规则，输出不可变匹配与编辑计划。 | 4 / 4 / 3 / 3 | [docs/test-results/source-search/browser-1791869406177/report\.json](../docs/test-results/source-search/browser-1791869406177/report.json)、[docs/test-results/source-search/full-final\.log](../docs/test-results/source-search/full-final.log)、[docs/test-results/source-search/resources\.json](../docs/test-results/source-search/resources.json) |
| 交互与渲染 | **独立查找替换视图、原生事务与三语布局**；只操作当前源码选区及受守护的原生文本事务；不接保存或执行端口。 | 4 / 4 / 3 / 3 | [docs/test-results/source-search/browser-1791869406177/report\.json](../docs/test-results/source-search/browser-1791869406177/report.json)、[docs/test-results/source-search/full-final\.log](../docs/test-results/source-search/full-final.log)、[docs/test-results/source-search/resources\.json](../docs/test-results/source-search/resources.json) |
| 交互与渲染 | **普通源码宿主接线与媒体输入归属**；原有草稿与普通保存负责持久化，媒体适配器核对真实文本输入归属。 | 4 / 4 / 3 / 3 | [docs/test-results/source-search/browser-1791869406177/report\.json](../docs/test-results/source-search/browser-1791869406177/report.json)、[docs/test-results/source-search/full-final\.log](../docs/test-results/source-search/full-final.log)、[docs/test-results/source-search/resources\.json](../docs/test-results/source-search/resources.json) |

平台：Linux本机编辑服务与真实Chrome、桌面／移动仅准备资源，其他WebView原生编辑兼容性另验。边界：属于既有正文编辑模块，保持19模块／36项声明能力；不依赖语言、工程模板、行为关系或执行后端。；纯规划接受规范LF原文和UTF-16选区；字面非重叠匹配，默认区分大小写，忽略大小写使用Unicode简单折叠而不改变来源偏移。；替换当前要求精确选中匹配；全部替换返回最小包围范围，一次原生insertText形成可一次撤销的编辑；替换值不解释$&、$1或反斜杠。；原文与最终结果最多4Mi UTF-16，查询4096、替换输入65536、匹配10000；超限完整拒绝，选区不切开有效代理对。；来源令牌、原文、输入选项、焦点及选区在原生编辑前核对；IME、模态、忙碌与切换来源期间保护正文。媒体导入只接收宿主确认归属的输入框，不借辅助查找字段回退修改源码。；普通input继续负责草稿、脏状态及诊断待复验；普通保存继续保留BOM／原换行风格和外部冲突。切换或重新加载正文清除旧查找上下文。；Linux真实Chrome验证导航、原生历史、三语390px、素材事件隔离与目标唯一的BOM／CRLF保存；资源准备不代表安装或设备验收。正则、全工程替换及LSP另行推进。。

下一步：继续独立接入工程问题总表与标准文档／LSP端口；跨文档搜索和编辑必须另行定义来源、事务与撤销。

<a id="build.task-problems"></a>
### 当前构建任务的问题筛选与来源导航

`build.task-problems` · 构建与运行 · 源码交付

入口：当前任务诊断→严重度／文字筛选→展开定位详情→核对原文版本→编辑保存与显式重验

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **有界单任务问题快照与字面筛选**；纯数据验证和不可变筛选不取得DOM、文件或执行接口。 | 4 / 4 / 3 / 3 | [docs/test-results/project-problems/browser-1791870888844/report\.json](../docs/test-results/project-problems/browser-1791870888844/report.json)、[docs/test-results/project-problems/full-final\.log](../docs/test-results/project-problems/full-final.log)、[docs/test-results/project-problems/resources\.json](../docs/test-results/project-problems/resources.json) |
| 交互与渲染 | **独立问题列表、三语筛选与稳定行节点**；视图维护筛选、展开状态和导航归属，不传递构建任务对象。 | 4 / 4 / 3 / 3 | [docs/test-results/project-problems/browser-1791870888844/report\.json](../docs/test-results/project-problems/browser-1791870888844/report.json)、[docs/test-results/project-problems/full-final\.log](../docs/test-results/project-problems/full-final.log)、[docs/test-results/project-problems/resources\.json](../docs/test-results/project-problems/resources.json) |
| 交互与渲染 | **任务观察映射与异步来源归属核对**；宿主把现有诊断映射为独立快照，读取／摘要后重验结果归属，再交接现有来源与焦点逻辑。 | 4 / 4 / 3 / 3 | [docs/test-results/project-problems/browser-1791870888844/report\.json](../docs/test-results/project-problems/browser-1791870888844/report.json)、[docs/test-results/project-problems/full-final\.log](../docs/test-results/project-problems/full-final.log)、[docs/test-results/project-problems/resources\.json](../docs/test-results/project-problems/resources.json) |

平台：Linux本机服务与真实Chrome、桌面／移动仅准备资源，移动构建入口及设备另验。边界：The current task retains up to 256 diagnostic rows in order, including duplicates. A separate comparison can show read-only locations from one preceding plan. Search and navigation use the current rows.；纯规则严格捕获任务标量与来源信息，按严重度、文件、字段、代码、原消息及当前翻译进行字面筛选；原始详情为最多8192码元摘录。；独立视图只取得快照、可用状态、来源令牌与受守护导航接口；筛选／详情／语言变化不读取文件、保存或执行引擎。；同一任务等价轮询保留查询、输入选区和详情节点；新任务／后端／窗口会话清理旧状态。结果变化或当前条目不可用时撤销旧导航。；主编辑宿主在原文读取和摘要计算之后核对任务归属，再沿既有源码修订、精确范围与草稿保护规则定位；关闭窗口后的焦点由正文身份接管。；无来源问题仍显示；无任务、无诊断、筛选无匹配及畸形快照分别说明，不伪造定位。修改／撤销不会认定问题解决，须显式重新检查。；真实Chrome只执行静态计划诊断与来源编辑链路；不提升现有后端执行、LSP或安装设备成熟度。。

下一步：继续独立设计跨任务问题归档、工程诊断汇总与标准文档／LSP端口，不由只读列表隐式运行检查。

<a id="scene.composition_materialize"></a>
### 保存态配方生成独立运行场景

`scene.composition_materialize` · 场景与交互 · 源码交付

入口：已保存配方→完整依赖预览→独立场景审阅与创建→行为→构建运行→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **保存配方的独立场景规划与修订核对**；保存配方的独立场景规划与修订核对，不取得其他作者区或执行后端的职责。 | 4 / 4 / 3 / 3 | [docs/test-results/two-dimensional-workflow/summary\.json](../docs/test-results/two-dimensional-workflow/summary.json)、[docs/test-results/two-dimensional-workflow/full\.log](../docs/test-results/two-dimensional-workflow/full.log)、[docs/test-results/two-dimensional-workflow/resources\.json](../docs/test-results/two-dimensional-workflow/resources.json) |
| 交互与渲染 | **独立场景生成审阅与保存结果核对**；独立场景生成审阅与保存结果核对，不取得其他作者区或执行后端的职责。 | 4 / 4 / 3 / 3 | [docs/test-results/two-dimensional-workflow/summary\.json](../docs/test-results/two-dimensional-workflow/summary.json)、[docs/test-results/two-dimensional-workflow/full\.log](../docs/test-results/two-dimensional-workflow/full.log)、[docs/test-results/two-dimensional-workflow/resources\.json](../docs/test-results/two-dimensional-workflow/resources.json) |
| 交互与渲染 | **配方入口与新场景构建目录交接**；配方入口与新场景构建目录交接，不取得其他作者区或执行后端的职责。 | 4 / 4 / 3 / 3 | [docs/test-results/two-dimensional-workflow/summary\.json](../docs/test-results/two-dimensional-workflow/summary.json)、[docs/test-results/two-dimensional-workflow/full\.log](../docs/test-results/two-dimensional-workflow/full.log)、[docs/test-results/two-dimensional-workflow/resources\.json](../docs/test-results/two-dimensional-workflow/resources.json) |
| 可移植 JS 语义 | **world-scene-create\.mjs / world-scene-update\.mjs 等**；展开后的独立Scene2D复用scene\.create校验、角色／图片依赖派生和正文／登记创建规划；不依赖旧v1界面。 | 4 / 4 / 3 / 3 | [docs/test-results/two-dimensional-workflow/summary\.json](../docs/test-results/two-dimensional-workflow/summary.json)、[docs/test-results/native-installed-0\.1\.1/summary\.json](../docs/test-results/native-installed-0.1.1/summary.json)、[docs/test-results/release-0\.1\.2/preflight\.json](../docs/test-results/release-0.1.2/preflight.json) |

平台：Linux本机服务、真实Chrome与Godot、桌面／移动仅准备资源；安装及设备另验。边界：输入仅限已登记保存态配方；读取前后核对World修订，完整配方预览包含未使用片段的依赖。；共享Rust展开保留实例／分组身份和投影继承声明；可移植规划不从渲染模型反推作者JSON，不读取文件或执行引擎。；新文档UUID、类型和路径经明确审阅；现有scene.create事务仅创建正文与依赖登记，原配方、定义和素材不改写。；生成场景独立维护，无自动同步、覆盖已有场景或反向回写；修改目的地撤销旧审阅，保存不明先只读核对。；构建父窗口只交接归属与新场景选择，旧计划失效；行为、快照、后端运行与工程交付继续沿独立接口。；浏览器实测从已准备的注册配方到新场景、脚本、行为、真实Godot逻辑执行和工程ZIP异地导入；不宣称上游创建全程UI、图形游戏验收或独立游戏安装包。。

下一步：丰富配方初始结构并扩展连续创作到交付验收；配方直接构建、自动同步和独立游戏发行分别设计。

<a id="scene.composition_create"></a>
### 直接新建配方的内置助手

`scene.composition_create` · 场景与构建 · 源码交付

入口：主编辑器 → 新建场景配方 → 多演员／可选起始排布 → 完整JSON审阅 → 普通草稿与保存 → 场景预览／生成

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **新配方草稿与起始排布的可移植规划**；准备普通JSON草稿并核对目录／来源；不取得文件、渲染或运行权限。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-composition-create/summary\.json](../docs/test-results/scene-composition-create/summary.json)、[docs/test-results/scene-composition-create/browser-acceptance\.json](../docs/test-results/scene-composition-create/browser-acceptance.json)、[docs/test-results/scene-composition-multi-create/summary\.json](../docs/test-results/scene-composition-multi-create/summary.json) |
| 本机服务与适配 | **新配方只读对象目录与HTTP适配**；读取已有保存态对象目录并提供无缓存只读HTTP响应。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-composition-create/summary\.json](../docs/test-results/scene-composition-create/summary.json)、[docs/test-results/scene-composition-create/browser-acceptance\.json](../docs/test-results/scene-composition-create/browser-acceptance.json)、[docs/test-results/scene-composition-multi-create/summary\.json](../docs/test-results/scene-composition-multi-create/summary.json) |
| 交互与渲染 | **新配方独立表单、审阅与模块装配**；独立表单和审阅，有限宿主端口；模块仅依赖文档能力。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-composition-create/summary\.json](../docs/test-results/scene-composition-create/summary.json)、[docs/test-results/scene-composition-create/browser-acceptance\.json](../docs/test-results/scene-composition-create/browser-acceptance.json)、[docs/test-results/scene-composition-multi-create/summary\.json](../docs/test-results/scene-composition-multi-create/summary.json) |
| 交互与渲染 | **app-runtime\.js / app-editor-draft\.js / app-source-history\.js**；通过配方专属提案校验后复用普通创建草稿及保存。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-composition-create/summary\.json](../docs/test-results/scene-composition-create/summary.json)、[docs/test-results/scene-composition-create/browser-acceptance\.json](../docs/test-results/scene-composition-create/browser-acceptance.json)、[docs/test-results/scene-composition-multi-create/summary\.json](../docs/test-results/scene-composition-multi-create/summary.json) |
| 共享 Rust 核心 | **scene\_composition\.rs：无状态文件内片段组合**；复用已有无状态Rust配方展开验证；本轮不改变Rust算法或格式。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-composition-create/summary\.json](../docs/test-results/scene-composition-create/summary.json)、[docs/test-results/scene-composition-create/browser-acceptance\.json](../docs/test-results/scene-composition-create/browser-acceptance.json)、[docs/test-results/scene-composition-multi-create/summary\.json](../docs/test-results/scene-composition-multi-create/summary.json) |

平台：本机HTTP编辑服务、真实Chrome与Godot无头验证、桌面／移动准备资源；新助手尚未安装，Android不开放创作入口。边界：只读目录列出已登记有效对象和兼容二维游戏投影；配方本身及无效投影不作为起始演员。；起始一个片段、一次放置及1–64演员；每项独立对象／投影、继承、局部键与位置，同对象可重复引用。增删不重新分配存留实例UUID，未完成输入可切换保留。；起始排布为横排／竖排／网格的独立纯坐标规划；显式预览全部旧新位置后应用，一次撤销恢复原数字输入。手动修改或增删使旧提案／回退失效，越界整体拒绝。间距按中心计算，不读取外观或碰撞。；投影继承保留useProjectionDefaults，不复制当前解析值；普通对象使用明确起始值。共享Rust展开验证配方规则，不新增后端格式。；可移植规划、只读Node目录、独立三语界面和普通文档宿主分离；取消无写，应用前重读目录并复核来源归属。；审阅结果进入普通未保存JSON草稿，保存与登记沿现有接口；外部路径占用拒绝覆盖并保留草稿。；真实Chrome从空工程GUI创建OC／投影／三演员配方，生成独立Scene2D并由Godot无头运行；两个同源投影实例各移动45px、普通对象40px，仍是共享方向键输入。本轮不含新增安装、行为脚本、ZIP交付或图形游戏验收。。

下一步：更丰富的起始片段组合、按需局部排布，以及完整上游创作到工程交付的同轮连续验收。

<a id="behavior.bevy_rust"></a>
### Bevy 作者 Rust 行为接入

`behavior.bevy_rust` · 运行后端与演进 · 源码交付

入口：已登记无图Scene2D与Rust TXT→显式Bevy/Rust行为清单→固定Cargo工具链→冻结源工程／离线编译→ready参数与信号→中立事件→源码交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **Bevy Rust 独立适配器：固定工具链、离线编译、诊断与临时回收**；独立Rust适配器固定工具与能力，执行锁定离线编译、诊断和临时回收；旧Bevy数据工具不取得作者编译权。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/README\.md](../docs/test-results/bevy-rust-behaviors/README.md)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 执行后端 | **Bevy Rust Cargo 源工程生成器与稳定来源映射**；无图行为plan3生成锁定Cargo源工程、按UUID原字节源码与来源映射。 | 4 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/generator-tests\.log](../docs/test-results/bevy-rust-behaviors/generator-tests.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 执行后端 | **Bevy Rust 就绪／固定步行为模板、类型化上下文与 ECS 运行**；独立Rust模板用每绑定就绪回调与类型化上下文发出既有事件，不承担GUI或作者保存。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/runtime-template-tests\.log](../docs/test-results/bevy-rust-behaviors/runtime-template-tests.log)、[docs/test-results/bevy-rust-behaviors/generator-tests\.log](../docs/test-results/bevy-rust-behaviors/generator-tests.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json) |
| 可移植 JS 语义 | **中立行为 plan／runtime3 事件与来源准入**；中立行为事件准入核对冻结绑定与来源，拒身份、事件、数值或生命周期伪造。 | 4 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/neutral-events\.log](../docs/test-results/bevy-rust-behaviors/neutral-events.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；通用宿主按可信registry调用新适配器，保留冻结、产物和进程生命周期，不内嵌Cargo文件约定。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/README\.md](../docs/test-results/bevy-rust-behaviors/README.md)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 本机服务与适配 | **node-execution-tool\.mjs / project-build\.mjs：可信host和CLI后端选择**；本机host／CLI明确选择独立Rust后端及具体Cargo配置；不新增HTTP工具路径。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json) |
| 可移植 JS 语义 | **已知脚本起始内容与纯草稿提案**；Rust空ready与参数／信号起始内容复用普通TXT品牌草稿；不安装工具、关联或执行。 | 4 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/ui\.log](../docs/test-results/bevy-rust-behaviors/ui.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 交互与渲染 | **独立三语脚本创建与完整原文预览**；新脚本窗口预览明确Rust全文并交接普通草稿；保存仍归文档宿主。 | 4 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/ui\.log](../docs/test-results/bevy-rust-behaviors/ui.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 交互与渲染 | **三语首次创建控制器、构建入口与原文导航宿主**；首次行为显式backend/language profile进入审阅签名；切换保留多绑定身份且拒晚响应。 | 4 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/ui\.log](../docs/test-results/bevy-rust-behaviors/ui.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |
| 交互与渲染 | **三语后端工程详情与历史选择**；三语后端详情区分Cargo源工程与旧数据工程，显示需要工具链及不含缓存／二进制。 | 4 / 3 / 3 / 2 | [docs/test-results/bevy-rust-behaviors/ui\.log](../docs/test-results/bevy-rust-behaviors/ui.log)、[docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser\.json](../docs/test-results/bevy-rust-behaviors/browser-1791891439479/browser.json)、[docs/test-results/bevy-rust-behaviors/app-check\.log](../docs/test-results/bevy-rust-behaviors/app-check.log) |

平台：Linux本机CLI／编辑服务；Cargo与rustc1.95.0、Bevy0.19.1预缓存依赖、0.1.3源码交付；新安装包、Android执行、Windows/macOS设备未验收。边界：独立org.viento.bevy-rust适配器与模板当前0.2.0（首轮ready证据保留0.1.0条件）只接Scene2D行为plan／runtime3及无图build／headlessLogic；旧org.viento.bevy0.3.0数据通道、plan1／2及有限输入回放保持独立，不隐式升级或混用。；复用行为schema1、32bindings／8sources及标量参数／信号预算；TXT原字节按UUID复制为Rust模块，每份绑定一次ready，类型化string／number／boolean读取与emit映射既有protocol3事件。；明确选择Godot／GDScript或Bevy／Rust创建声明；切换撤销旧审阅但保留全部文档和绑定身份，不转换源码或切换宿主。空行为、参数／信号和固定步移动三个Rust起始内容仍只创建普通TXT草稿。已有引用管理、独立绑定编辑与普通保存各守原边界。；可信宿主通过VIENTO_EXECUTION_BACKEND与VIENTO_BEVY_RUST_CARGO固定通道及具体Cargo路径，拒rustup代理；Cargo／rustc1.95.0身份共同冻结，不允许作者文档或HTTP指定工具。；生成完整Cargo源码和锁文件；编译与运行使用--locked --offline，只复用预缓存registry，缺失依赖不联网安装。每次运行从冻结源码进入临时target，成功／失败／取消／超时回收派生缓存；工具、生成文件和适配器仍须重新核验。；新中立行为事件reader核对绑定／实例／定义、映射名、标量、预算、ready／finished与冻结诊断来源；GUI不解析执行Rust，编译定位沿现有来源和修订守护回到TXT。；bevy-rust-project源工程清单公开Cargo.toml入口、作者源码副本、工具和库存；ZIP不含target、编译缓存、二进制或作者快照，接收方需匹配工具链和锁定依赖，不是独立游戏发行。；没有图片、窗口、截图、GPU、有限输入回放、连续游戏循环、热更新、LSP或3D行为；Rust按本机用户权限执行，不是沙箱。系统保持20模块／37项声明能力、原作者格式和运行协议；本轮未安装。；0.2.0新增的显式固定步、自身位置与单次提交另列behavior.bevy_fixed_step；本功能旧ready评分及证据不自动扩展到新生命周期。适配器身份变化后旧生成工程需重建，旧ready源码继续兼容。。

下一步：ready参数／信号、冻结编译与源码交付保持；有限固定步自身位置另见behavior.bevy_fixed_step。控制回放、连续运行、资源与更丰富诊断、已有声明迁移、热更新、图形及目标平台仍需分别实现和验收。

<a id="behavior.multi_creation"></a>
### 首次行为清单的多实例与多脚本创建

`behavior.multi_creation` · 场景与构建 · 源码交付

入口：构建与运行→添加场景行为→增删绑定并选择实例／脚本→完整审阅→一次保存→独立参数／信号编辑→Godot→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **中立首次行为清单的纯声明规划**；从受限数据清单生成完整行为声明和排序去重脚本ID；不分配身份或执行副作用。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-multi-create/summary\.json](../docs/test-results/scene-behavior-multi-create/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/scene-behavior-create-plan\.test\.mjs](../scripts/tests/scene-behavior-create-plan.test.mjs) |
| 可移植 JS 语义 | **中立首次行为创建、三文件规划及冻结依赖校验**；复用既有中立behavior\.create语义、完整依赖与原有三目标创建规划；多绑定不新增写协议。 | 3 / 4 / 3 / 2 | [docs/test-results/scene-behavior-multi-create/summary\.json](../docs/test-results/scene-behavior-multi-create/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/world-behavior-create-pure\.test\.mjs](../scripts/tests/world-behavior-create-pure.test.mjs) |
| 本机服务与适配 | **World命令适配、混合创建事务与v9恢复**；复用现有受锁和修订守护的可恢复三文件事务；第二脚本变化及路径占用完整拒绝。 | 3 / 4 / 3 / 2 | [docs/test-results/scene-behavior-multi-create/summary\.json](../docs/test-results/scene-behavior-multi-create/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/world-behavior-create-service\.test\.mjs](../scripts/tests/world-behavior-create-service.test.mjs) |
| 交互与渲染 | **三语首次创建控制器、构建入口与原文导航宿主**；多绑定视图保留独立身份、选择与完整审阅，额外脚本回执严格核对；后续参数编辑沿原独立模块。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-multi-create/summary\.json](../docs/test-results/scene-behavior-multi-create/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/scene-behavior-create-ui\.test\.mjs](../scripts/tests/scene-behavior-create-ui.test.mjs) |

平台：Linux本机编辑服务、真实Chrome、Godot无头及工程ZIP异地导入、桌面／移动准备资源；本轮未更新安装或验收Android设备。边界：扩展既有首次创建入口，保持20模块／37项声明能力；只接受尚无behavior关联的已保存Scene2D v2／v3。；清单1–32绑定、最多8份去重TXT脚本；每条保持独立bindingId，允许同实例多个行为和复用同脚本，新增优先未分配实例。；选择其他绑定只切视图，增删或修改撤销旧审阅；移除至少保留一条，现存身份不重分配。；独立纯规划接受已分配身份与中立后端声明，不读取文件、DOM或工具；既有行为格式检查仍为准入依据，界面当前仅声明Godot/GDScript。；完整JSON与全部去重依赖显式审阅后，现有behavior.create一次创建正文／登记并追加场景关系；脚本变化或路径占用完整拒绝，不扩展事务协议。；初始参数／信号为空，保存后沿已有独立行为编辑、草稿应用和普通保存配置。创建不会执行脚本或修改原场景正文、已有脚本。；真实Chrome从两个现有实例出发，内置新建第二份脚本并创建3绑定；独立配置三个事件后Godot运行和工程ZIP异地导入通过。不是空工程到交付的同轮全流程或独立游戏发行。；已有绑定清单新增脚本依赖仍需显式登记关系；本清单不自动覆盖既有声明或提供LSP。新增Bevy／Rust profile与执行能力另映射behavior.bevy_rust，旧Godot清单证据保持其范围。。

下一步：已有声明新增脚本与编辑交接由behavior.script_links独立切片接通；后续继续验收更多创作到交付路线，解绑与迁移另行设计。

<a id="behavior.script_links"></a>
### 已有行为的脚本引用与独立编辑交接

`behavior.script_links` · 场景与构建 · 源码交付

入口：构建与运行→管理已有行为→审阅并保存脚本引用→打开行为原文→独立绑定编辑→普通保存→Godot与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **行为目录快照与脚本引用纯契约**；严格捕获独立目录并构造既有relation\.add；检查完整回执，拒绝额外副作用。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-links/summary\.json](../docs/test-results/scene-behavior-links/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/scene-behavior-directory\.test\.mjs](../scripts/tests/scene-behavior-directory.test.mjs) |
| 本机服务与适配 | **保存态单快照行为目录与作者HTTP服务**；一次World读取和静态依赖核对；作者HTTP鉴权与浏览拒绝，无写入和引擎执行。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-links/summary\.json](../docs/test-results/scene-behavior-links/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/scene-behavior-directory-service\.test\.mjs](../scripts/tests/scene-behavior-directory-service.test.mjs) |
| 交互与渲染 | **独立行为关联界面与源编辑宿主交接**；关联、索引刷新与来源导航端口分离；独立行为编辑继续只取得草稿权限。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-links/summary\.json](../docs/test-results/scene-behavior-links/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/scene-behavior-links-ui\.test\.mjs](../scripts/tests/scene-behavior-links-ui.test.mjs) |
| 可移植 JS 语义 | **world-relations\.mjs / world-record-edit\.mjs**；复用现有元数据关系规划，不新增行为正文写入或关系协议。 | 3 / 4 / 3 / 2 | [docs/test-results/scene-behavior-links/summary\.json](../docs/test-results/scene-behavior-links/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/scene-behavior-directory\.test\.mjs](../scripts/tests/scene-behavior-directory.test.mjs) |
| 存储与事务 | **node-world-commands\.mjs**；复用已有修订守护与可恢复relation\.add事务；只修改明确登记文件。 | 3 / 4 / 3 / 2 | [docs/test-results/scene-behavior-links/summary\.json](../docs/test-results/scene-behavior-links/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/scene-behavior-directory-service\.test\.mjs](../scripts/tests/scene-behavior-directory-service.test.mjs) |
| 桌面宿主 | **desktop\_host\.rs / close\_state\.rs**；已有退出状态机识别新窗口dirty/busy，不添加原生业务写入。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-behavior-links/summary\.json](../docs/test-results/scene-behavior-links/summary.json)、[docs/test-results/release-0\.1\.3/preflight\.json](../docs/test-results/release-0.1.3/preflight.json)、[scripts/tests/desktop-close\.test\.mjs](../scripts/tests/desktop-close.test.mjs) |

平台：Linux本机编辑服务、真实Chrome、Godot无头和工程ZIP异地导入、桌面关闭保护测试与桌面／移动准备资源；未更新安装或验收Android设备。边界：单次保存态World快照确认Scene2D v2／v3与唯一行为声明；无关联时明确为空，缺失、歧义、错误声明或依赖拒绝。；目录最多256个已登记且适合引用的UTF-8 TXT候选，每份64KiB；绑定保持1–32条与实际使用最多8份脚本。未使用候选不占8份预算。；纯契约只捕获目录、生成固定references/空slot的relation.add，并核对完整preview或真实committed回执；无IO和新写入协议。；关联窗口只更新行为登记，取消不写入，不修改行为、场景或脚本正文。未知提交保持防重，只有只读核对相同声明已具备目标引用才收敛。；打开原文前重新读取并守护场景／会话／源版本；宿主刷新、原文导航与行为编辑不共享写入权。普通保存才持久化编辑后的绑定、参数和信号。；本关联专题已用中英日窄屏及已有双绑定场景新建第二脚本、增加第三绑定，Godot事件与工程ZIP异地导入单独验收；其证据不覆盖空工程全程、图形游戏、LSP或Rust运行。当前独立Rust通道见behavior.bevy_rust，不修改本专题原评分。。

下一步：继续打通后续玩法编辑与验证；解绑和跨场景迁移仍需各自契约。Rust作者执行由独立behavior.bevy_rust接入，已有引用管理继续保持中立登记边界。

<a id="behavior.bevy_fixed_step"></a>
### Bevy Rust 固定步自身实例位置与事件驱动

`behavior.bevy_fixed_step` · 运行后端与演进 · 源码交付

入口：固定步Rust TXT→已有脚本引用／独立绑定参数信号→冻结Cargo源工程→ready注册→固定两步自身位置与映射事件→源工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **Bevy Rust 就绪／固定步行为模板、类型化上下文与 ECS 运行**；具体Rust运行实现负责ready注册、两步调度、位置／事件单次提交、manifest顺序和全程事件预算。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-fixed-step/native-workflow-summary\.json](../docs/test-results/bevy-rust-fixed-step/native-workflow-summary.json)、[docs/test-results/bevy-rust-fixed-step/rust-test\.log](../docs/test-results/bevy-rust-fixed-step/rust-test.log)、[docs/test-results/bevy-rust-fixed-step/rust-clippy\.log](../docs/test-results/bevy-rust-fixed-step/rust-clippy.log) |
| 执行后端 | **Bevy Rust Cargo 源工程生成器与稳定来源映射**；原生成器带入0\.2\.0固定步模板，作者TXT仍原字节按UUID复制并保留可信来源，不把运行缓存加入源码库存。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-fixed-step/native-workflow-summary\.json](../docs/test-results/bevy-rust-fixed-step/native-workflow-summary.json)、[docs/test-results/bevy-rust-fixed-step/legacy-generator\.log](../docs/test-results/bevy-rust-fixed-step/legacy-generator.log)、[docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser\.json](../docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser.json) |
| 执行后端 | **Bevy Rust 独立适配器：固定工具链、离线编译、诊断与临时回收**；原适配器锁定更新的具体模板身份，按既有阶段临时编译和运行，错误定位及回收不内嵌到作者编辑器。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-fixed-step/native-workflow-summary\.json](../docs/test-results/bevy-rust-fixed-step/native-workflow-summary.json)、[docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser\.json](../docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser.json)、[docs/test-results/bevy-rust-fixed-step/app-check\.log](../docs/test-results/bevy-rust-fixed-step/app-check.log) |
| 可移植 JS 语义 | **已知脚本起始内容与纯草稿提案**；新增固定步移动起始内容复用纯TXT提案，不自动生成参数、事件、关系或执行任务。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-fixed-step/authoring-summary\.json](../docs/test-results/bevy-rust-fixed-step/authoring-summary.json)、[docs/test-results/bevy-rust-fixed-step/authoring\.log](../docs/test-results/bevy-rust-fixed-step/authoring.log)、[docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser\.json](../docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser.json) |
| 交互与渲染 | **独立三语脚本创建与完整原文预览**；既有独立三语脚本窗口展示新模板，切换语言保留选择及原文并交接普通草稿保存。 | 3 / 3 / 3 / 2 | [docs/test-results/bevy-rust-fixed-step/authoring-summary\.json](../docs/test-results/bevy-rust-fixed-step/authoring-summary.json)、[docs/test-results/bevy-rust-fixed-step/authoring\.log](../docs/test-results/bevy-rust-fixed-step/authoring.log)、[docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser\.json](../docs/test-results/bevy-rust-fixed-step/browser-1791892801455/browser.json) |

平台：Linux本机编辑服务／CLI及固定离线Rust工具链；局部、真实后端、浏览器和资源准备分别记证据、0.1.3源码交付；安装包、Android、Windows与macOS设备未验收。边界：0.1.2之后未发布工作树；org.viento.bevy-rust适配器与模板0.2.0、Cargo／rustc1.95.0和Bevy0.19.1，仍仅Linux无图Scene2D行为plan／runtime3。旧org.viento.bevy0.3.0数据通道不变。；ready每binding一次，可通过on_fixed_update登记一个固定回调；仅ready允许登记，重复或固定回调内登记均为sticky生命周期错误。旧ready-only脚本保持兼容，旧适配器生成工程须重建。；当前smoke严格两步，每步delta_seconds0.25、tick从0开始；每步先执行既有默认方向移动，再按manifest绑定顺序执行固定回调。没有新增作者时钟、可配置步数或控制回放协议。；position／set_position／translate只操作当前绑定实例，坐标与计算结果必须有限；同实例多绑定可见前一个成功回调的结果，不能借接口修改其他实例或作者文件。；候选位置、待发事件与回调登记仅在当前调用成功后提交；Err、panic或被忽略的参数／位置／事件／生命周期接口错误均不提交本次。此前成功调用保留；任意作者Rust副作用不属于该事务，也不承诺沙箱。；每binding整次运行累计64事件，ready和固定回调共用预算；事件身份和信号映射沿冻结plan及既有中立reader。最终state按当前步前后净位移判断，不把事件帧当作连续位置采样。；bevy-rust-motion starter仅填TXT草稿，velocity_x／velocity_y数字及moved映射须在行为文档显式配置；普通保存、引用关联和绑定编辑继续各守原边界。；源码ZIP仍含Cargo锁文件与冻结作者源码，不含target／缓存／二进制；安装、图片、窗口、GPU、有限输入回放、连续实时循环、热更新、LSP及3D行为均未接入本切片。系统保持20模块／37声明能力、原作者格式与运行协议。。

下一步：先沿本轮有界固定步和来源错误验证细化运行接口；连续时钟、输入回放、交互窗口、跨实例操作、资源和更丰富状态应在各自所有权及预算明确后独立接入。

<a id="scene.audio_timeline"></a>
### 独立场景音轨与有限时间提示

`scene.audio_timeline` · 场景与构建 · 源码交付

入口：已登记Scene2D→唯一audio关系→声音JSON／资源依赖→Rust校验／显式时刻采样→可选声音计划与来源

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Rust独立音轨与时间提示规则**；无状态音轨与提示严格校验、稳定时序和显式采样，不解码资源或控制播放。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/core-summary\.json](../docs/test-results/scene-audio/core-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 可移植 JS 语义 | **场景声音可选WASM能力桥**；只桥接可选Rust能力和分离冻结回执；核心不可用时明确失败而不以JS替补。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/core-summary\.json](../docs/test-results/scene-audio/core-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 可移植 JS 语义 | **场景声音登记依赖、计划与稳定来源**；沿明确audio关联和登记依赖附加可选声音计划，按稳定身份保留原JSON来源并显式申请能力。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/planning-tests\.log](../docs/test-results/scene-audio/planning-tests.log)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 可移植 JS 语义 | **中立声音事件顺序、生命周期与来源准入**；独立准入音轨身份、原提示顺序、生命周期与诊断来源，组合原演员／行为读取器。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/planning-tests\.log](../docs/test-results/scene-audio/planning-tests.log)、[docs/test-results/scene-audio/godot-summary\.json](../docs/test-results/scene-audio/godot-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json) |

平台：Rust原生／实际WASM共享规则；本机保存态计划与来源验证、0.1.3源码交付；安装及Android声音链路未验收。边界：viento-scene-audio schema1独立于场景正文和行为；1–16音轨、0–64提示、0–60秒、0–1音量，稳定场景／轨道／资源／提示UUID。；共享Rust严格检查完整声明并按时刻稳定排序；同刻沿作者顺序，play重新启动当前轨道、stop幂等停止。显式采样只返回命令与声明状态，不读取素材、推断自然结束或控制设备。；场景仅沿唯一audio登记关系启用，声音声明须反向引用场景并绑定其使用资源；未关联声明保持普通数据，旧无声音计划不添加能力或字段。；可选audio-plan1保留原Scene2D计划／运行版本，要求audio.nonspatial与audio.timeline；稳定身份把排序后的运行提示映射回作者原JSON Pointer及修订。；WASM可选能力缺失或错误时明确失败，没有JavaScript规则替代；旧几何／粒子能力维持。music／effect只表示用途，不代表混音总线或空间音频。；本声明不提供自然结束反馈、总线、空间音频或控制回放组合；首次声音创建与项目行为声音控制由各自独立功能承接，声音后端支持必须单独声明。。

下一步：独立设计自然结束反馈及更多声音领域语义；保持时间、资源与播放所有权分开。

<a id="scene.audio_authoring"></a>
### 已有场景声音的素材选择、轨道管理与时间提示编排

`scene.audio_authoring` · 创作与编辑 · 源码交付

入口：按需World绑定WAV→已有声音JSON→显式读取已绑定素材→选择资源／轨道管理／提示编排→完整原文审阅→应用草稿→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **声音保真提案与已绑定素材目录捕获**；旧四提案契约保持；独立resources模式按品牌化目录授权resourceId及同批轨道／提示编辑，保真叶／数组补丁，完整候选委托Rust，应用按完整目录和两份来源摘要重算。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/editor-summary\.json](../docs/test-results/scene-audio/editor-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 交互与渲染 | **声音来源／素材目录复核、普通草稿与试听准备宿主**；来源令牌与修订在异步后重查，素材模式复用既有创建目录只读inspect并核对World／对象／完整候选目录；最后同步写普通草稿，不取得登记写入或普通Save权威。 本轮另接独立getUsage只读助手，当前表单cue与保存态行为文字匹配分别展示，可选查询能力不改变编辑／试听权限。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/editor-summary\.json](../docs/test-results/scene-audio/editor-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 交互与渲染 | **独立三语声音编辑表单与素材试听控制入口**；三语表单显式读取已绑定WAV后可选素材，失败保留输入与旧轨道／提示编辑；继续支持1–16轨复制／移除和0–64提示编排，完整审阅后仅应用草稿，绑定通过既有World入口独立完成。 本轮另接独立getUsage只读助手，当前表单cue与保存态行为文字匹配分别展示，可选查询能力不改变编辑／试听权限。 当前会话内按稳定提示身份定位，保存行为参数原文就地只读选中；草稿／审批／试听保持，刷新和切轨使旧入口失效。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/editor-summary\.json](../docs/test-results/scene-audio/editor-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 可移植 JS 语义 | **studio-modules\.mjs：系统注册与增量需求规划**；独立声明scene\.authoring\.audio，仅依赖document；能力注册不授予文件或执行权。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/editor-summary\.json](../docs/test-results/scene-audio/editor-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 交互与渲染 | **Studio view assembly and host diagnostics**；组合根只向声音视图注入独立来源、只读素材目录与草稿端口，World绑定、普通Save和build音频验证各自持权；关闭模块不关闭行为或媒体。 本轮另接独立getUsage只读助手，当前表单cue与保存态行为文字匹配分别展示，可选查询能力不改变编辑／试听权限。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/editor-summary\.json](../docs/test-results/scene-audio/editor-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 可移植 JS 语义 | **音轨使用位置的保存态契约与来源品牌**；纯数据捕获与保存态普通UUID文本匹配；不解析脚本、不授予保存／移除权，来源品牌保护选轨展示。 私有保存行为原文与语法索引，目录自身匹配可取冻结的精确来源；不增加读取或写入权限。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-audio-usage/README\.md](../docs/test-results/scene-audio-usage/README.md)、[docs/test-results/scene-audio-usage/summary\.json](../docs/test-results/scene-audio-usage/summary.json)、[docs/test-results/scene-audio-usage-navigation/README\.md](../docs/test-results/scene-audio-usage-navigation/README.md) |
| 本机服务与适配 | **场景明确关联声音与行为的只读使用位置服务**；独立鉴权只读端口，从一次World观察取明确关联保存文档；坏范围不可降格为空匹配，不取得音频或执行权限。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-audio-usage/README\.md](../docs/test-results/scene-audio-usage/README.md)、[docs/test-results/scene-audio-usage/summary\.json](../docs/test-results/scene-audio-usage/summary.json)、[docs/RELEASE\_0\.1\.6\.md](../docs/RELEASE_0.1.6.md) |

平台：Linux本机HTTP编辑服务、Rust实际WASM校验；素材选择需要宿主提供既有声音目录读取，实际范围见独立素材选择专题、基础字段编辑已收录0.1.3；提示、轨道及已绑定素材选择收录于0.1.5源码，不等于新版安装或Android设备支持。边界：独立org.viento.scene-audio模块仅依赖文档，继续提供scene.authoring.audio@1；当前21模块／40项声明能力保持。行为和构建控制器不共享给该模块；显式素材试听通过独立scene.audio_audition端口接入。；旧createSceneAudioProposal保持定长、定身份的role／volume／loop及atSeconds／action叶编辑；createSceneAudioCueProposal仅允许提示移除和末尾追加，固定旧cue的trackId与相对顺序；createSceneAudioTimelineProposal允许当前已声明轨道间换轨、任意合法作者顺序及同批增删。这三种API继续固定轨道数量、身份、资源与顺序。原createSceneAudioTrackProposal独立接受含resourceId的完整tracks行：保留轨道id／resourceId及相对顺序，只在末尾追加复用原文资源的新轨道，最终1–16轨；同批cue必须引用最终轨道。 新createSceneAudioResourceProposal(source, edit, catalog)单独允许从已绑定目录选择resourceId，可同批轨道与提示结构编辑；旧四API仍不能替换保留轨道的素材。；parseJsonSource拒重复键，原文及完整候选都由同一Rust语义校验。轨道和提示分别按净变化生成叶补丁或局部数组补丁；结构变化按UUID复用保留项原文片段，仅改明确授权字段；resourceId叶值只在独立素材提案中授权。BOM、换行、转义键、未改数值及数组外原字节保留，空提示数组与删至空单独处理。运行先按时间排序，同刻按作者顺序；编辑不以运行排序重写作者数组。；私有品牌提案绑定原文／修订／来源token，并区分leaf、cue-only、timeline、tracks与resources；应用时按原模式重算。素材目录以私有数据捕获完整来源五字段和创建目录DTO，应用须重新读取生成新目录实例，核对World／对象／完整候选目录，并验证当前草稿与savedContent两份摘要。宿主每个异步边界及最后同步写入前复核，只更新普通未保存草稿；普通Save继续拥有持久化，不增加World写命令、Rust ABI或后端权限。；三语表单可复制当前轨道设置为独立UUID、同资源的末尾新行，不复制cue；未完成数字随复制保留。保持1–16轨，删除前需先移除或改接当前表单全部引用cue，handler复核静默输入变化。0–64提示默认0秒play追加，当前轨道选择及上下移动保留身份、焦点与半成品，语言切换不重置，修改撤销旧审阅。显式“读取已绑定素材”才启用WAV选择，不自动换值；失败保留输入并禁用素材选择，原轨道／提示编辑继续。目录丢失当前资源时保留ID与不可用提示。编辑不自动播放；显式素材试听走独立受限端口，不取得文件、World写入、后端或普通Save接口。；最初叶编辑专题证据保留：局部201项回归含25新增、零跳过；真实Chrome中英日390px的取消、完整审阅、普通保存和后续Godot／58450字节ZIP异地运行。该记录起点为复制示例已有声音JSON，不改标为本轮结构编辑重跑。；此前0.1.4后提示增删切片的核心／来源、界面及真实Chrome到Godot／异地ZIP分别保留在scene-audio-cue-authoring专题；其固定旧绑定／相对顺序和末尾追加API不变，不将该证据改标为本轮换轨／重排验收。；此前换轨与显式上下移动的核心／来源、三语界面、真实浏览器及运行范围由scene-audio-cue-arrangement专题独立记录；本图谱不预填测试数字。全部2136评分对象保持，不将局部证据外推安装、Android或物理扬声器。；轨道复制／移除和素材选择只改变声音正文，metadata绑定可保留最终所需资源的超集，资产与登记不删除。新素材必须先通过World既有resource.bind独立保存到声音文档；该绑定按assetId识别，不限定原role。之后显式目录选择再普通保存正文，取消正文不会撤销已保存绑定，不提供跨文件原子性、解绑或资源导入。解析与冻结只选择最终轨道实际使用资源并去重。；无cue引用不代表无行为引用：参数或脚本中动态轨道ID不会被静态解析或自动更新，作者移除轨道时需手动检查。实际调用未知轨道沿既有运行接口失败；保存并重建后才进入新快照，旧构建及运行保持原声明。；此前轨道复制／移除的核心／来源、三语界面、真实浏览器与运行范围由scene-audio-track-authoring专题独立记录；不预填测试数字，也不将旧提示专题改标为本轮重跑。全部2136评分对象保持。；声音宿主复用现有scene-audio-creation只读inspect；scene-audio-resources.mjs仅提供已绑定且登记／可用性符合目录条件的WAV选择，仍标为unverified。读取目录、保存绑定或应用正文都不验证真实PCM／SHA-256；构建所需的实际WAV检查与冻结由build完成；独立试听只验证自己的本次字节副本，不改变目录状态。没有新素材管理窗口或metadata写入端口。；本轮已绑定素材选择的纯层、来源宿主、中英日界面、World绑定到普通正文保存及浏览器／Godot／异地ZIP范围，由scene-audio-resource-selection专题独立记录。旧全部专题和2136评分对象保持，不外推安装、Android或物理扬声器验收。；0.1.5收录本功能的0.1.4后工作树增量；发布检查见release-0.1.5，历史专题及评分按原范围保留，不把源码交付推导为安装、设备或新增后端执行验收。；0.1.5后工作树增加局部音轨使用位置：当前表单cue实时显示；明确关联的已保存行为中按完整小写UUID匹配任意文本参数，列出文档／绑定／实例／字段位置。无匹配不证明可安全移除，不扫描脚本、其他场景或未保存行为草稿；旧删除规则保持，查询独立能力失败不阻止普通编辑或试听。实际结果见scene-audio-usage专题。；音轨使用位置支持就地提示定位与保存行为参数原文查看；稳定身份、同目录匹配和当前会话保护导航，不切换主编辑器或增加读取。最后读取快照显式标注，刷新／切轨／关闭清除；三语切换保留选区和滚动。证据见scene-audio-usage-navigation专题。。

下一步：继续设计受草稿保护的跨文档编辑跳转、显式声明引用与影响检查、声音资源导入登记和解绑清理；保存态文字匹配与只读定位不替代持久强引用。

<a id="runtime.godot_audio"></a>
### Godot非空间声音播放与资源工程交付

`runtime.godot_audio` · 运行后端与演进 · 源码交付

入口：显式声音计划→WAV哈希与容器冻结→Godot0.6.0生成→轨道播放／停止与声音帧→带WAV工程库存／ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **PCM WAV容器校验与真实资源冻结**；可信宿主冻结登记哈希对应的PCM WAV并检查容器，不转码、改写或把其他音频格式默认为可执行。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/planning-tests\.log](../docs/test-results/scene-audio/planning-tests.log)、[docs/test-results/scene-audio/godot-summary\.json](../docs/test-results/scene-audio/godot-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json) |
| 执行后端 | **Godot声音工程生成与来源诊断适配**；Godot0\.6\.0生成独立声音脚本／清单／资源路径，适配能力与冻结来源诊断。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/godot-summary\.json](../docs/test-results/scene-audio/godot-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 执行后端 | **Godot每轨播放器与场景时间驱动**；Godot各轨独立流与播放器实现时间提示、音量与循环；有限smoke和实际时间由运行器维护。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/godot-summary\.json](../docs/test-results/scene-audio/godot-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json)、[docs/test-results/scene-audio/prepared\.json](../docs/test-results/scene-audio/prepared.json) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；通用生成资源映射承载WAV冻结副本及库存校验，执行编排不内嵌音轨语义。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio/planning-tests\.log](../docs/test-results/scene-audio/planning-tests.log)、[docs/test-results/scene-audio/godot-summary\.json](../docs/test-results/scene-audio/godot-summary.json)、[docs/test-results/scene-audio/browser-summary\.json](../docs/test-results/scene-audio/browser-summary.json) |

平台：Linux本机Godot4.7.2实际引擎PCM缓冲验证与异地工程交付、0.1.3源码交付；未验收物理扬声器或安装设备。边界：Godot适配器0.6.0显式声明audio.nonspatial／audio.timeline，旧无声音生成保持各自模块；Bevy数据与Rust行为通道明确拒绝，不静默丢弃声音。；宿主冻结实际PCM16 WAV，单／双声道、8–96kHz、每份最多32MiB；登记hash、完整RIFF容器、数据对齐及冻结库存均须核验，不转码或改写作者素材。；Godot独立生成器输出声音清单、运行脚本和audio/资源路径；每轨独立AudioStreamPlayer及流副本，处理音量、循环、play重新启动及stop。music／effect不变成混音总线。；有限smoke处理0、0.25、0.5秒，窗口生成工程由实际delta推进；独立VIENTO_AUDIO协议1核对就绪、提示顺序、结束及冻结诊断来源，与原演员／行为事件组合。 有限运行的声音结束时刻与演员步数交叉核对；高精度提示保留IEEE-754值及0.5秒相邻double边界，不以四舍五入扩大触发范围。；真实Godot4.7.2隔离AudioEffectCapture验证非零PCM、零音量、停止和独立循环，未验证物理扬声器；缺WAV给出轨道来源错误，不虚报finished。；工程ZIP仅带核对后的生成文件与WAV原字节，已验证异地工程库存和声音资源；不等于无开发引擎环境的独立游戏发行。；音频与有限控制回放目前明确拒绝；行为信号触发声音、空间声音、总线、Bevy音频、新安装和目标设备验收不在本范围。；2026-10-26工具链修订：官方Godot4.7.2的WAV/PlaybackWAV立即退出残留仍属已知缺口；本机独立回移上游五行清理后，42个探针和33个项目用例通过，31次原生运行无残留并切换默认工具。旧官方保留，旧冻结构建需重建；不代表Studio安装更新、物理设备或全部音频分配验收。。

下一步：先独立接通行为事件到声音命令及受控时钟的组合验证；其他后端、空间音频、总线与独立发行各自准入。

<a id="scene.audio_creation"></a>
### 保存场景首次创建声音与完整登记

`scene.audio_creation` · 场景与构建 · 源码交付

入口：构建与运行→场景声音设置→逐轨选择定时／行为触发及登记WAV→审阅→三文件保存→普通编辑或项目行为控制→Godot→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **首次声音轨道草稿与Rust权威委托**；纯输入注入稳定身份与逐轨触发方式；省略方式兼容默认定时play，行为方式不生成cue。混合／空时间线仍由既有Rust语义校验并稳定排序，不读取素材或分配身份。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio-creation/pure-summary\.json](../docs/test-results/scene-audio-creation/pure-summary.json)、[docs/test-results/scene-audio-creation/pure-test\.log](../docs/test-results/scene-audio-creation/pure-test.log)、[docs/test-results/scene-audio-creation/browser-1792056336902/browser\.json](../docs/test-results/scene-audio-creation/browser-1792056336902/browser.json) |
| 可移植 JS 语义 | **声音首次创建三文件计划与冻结依赖证据**；audio\.create严格请求检查保存态World／场景修订，复用普通创建约束并产生三文件计划；保留已有行为关系和原场景字节，用有界依赖快照证明恢复身份。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio-creation/pure-summary\.json](../docs/test-results/scene-audio-creation/pure-summary.json)、[docs/test-results/scene-audio-creation/pure-test\.log](../docs/test-results/scene-audio-creation/pure-test.log)、[docs/test-results/scene-audio-creation/browser-1792056336902/browser\.json](../docs/test-results/scene-audio-creation/browser-1792056336902/browser.json) |
| 可移植 JS 语义 | **声音创建目录、请求与完整回执合同**；在无IO边界捕获empty／ready目录并绑定源版本，严格检查新建回执；未知提交只凭同UUID、原文、修订与精确依赖闭包收敛。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio-creation/pure-summary\.json](../docs/test-results/scene-audio-creation/pure-summary.json)、[docs/test-results/scene-audio-creation/pure-test\.log](../docs/test-results/scene-audio-creation/pure-test.log)、[docs/test-results/scene-audio-creation/browser-1792056336902/browser\.json](../docs/test-results/scene-audio-creation/browser-1792056336902/browser.json) |
| 本机服务与适配 | **保存态声音目录与选中PCM实字节验证**；一次只读快照给出保存场景和已登记候选，HTTP须作者鉴权；预览、提交与最后写入前核验实际PCM、字节哈希和资源仓位置，不转码或复制作者素材。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio-creation/pure-summary\.json](../docs/test-results/scene-audio-creation/pure-summary.json)、[docs/test-results/scene-audio-creation/pure-test\.log](../docs/test-results/scene-audio-creation/pure-test.log)、[docs/test-results/scene-audio-creation/browser-1792056336902/browser\.json](../docs/test-results/scene-audio-creation/browser-1792056336902/browser.json) |
| 存储与事务 | **声音创建v10三文件事务与离线恢复**；独立v10只拥有声音正文、声音登记和场景登记三个写入目标；加载冻结依赖核对恢复，支持回滚／提交完成并保留外部冲突，恢复不读取今日WAV。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio-creation/pure-summary\.json](../docs/test-results/scene-audio-creation/pure-summary.json)、[docs/test-results/scene-audio-creation/pure-test\.log](../docs/test-results/scene-audio-creation/pure-test.log)、[docs/test-results/scene-audio-creation/browser-1792056336902/browser\.json](../docs/test-results/scene-audio-creation/browser-1792056336902/browser.json) |
| 交互与渲染 | **独立三语首次声音创建与保存导航**；构建视图交接保存态场景与命令端口；独立三语表单配置逐轨定时／行为模式，审阅三文件写入并导航已有正文。切换撤销审阅、保留身份和输入；不自动绑定脚本或播放。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio-creation/pure-summary\.json](../docs/test-results/scene-audio-creation/pure-summary.json)、[docs/test-results/scene-audio-creation/pure-test\.log](../docs/test-results/scene-audio-creation/pure-test.log)、[docs/test-results/scene-audio-creation/browser-1792056336902/browser\.json](../docs/test-results/scene-audio-creation/browser-1792056336902/browser.json) |
| 可移植 JS 语义 | **studio-modules\.mjs：系统注册与增量需求规划**；独立声明构建模块的scene\.authoring\.audio-creation，不把已有声音字段编辑模块扩大为World或文件写入宿主。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-audio-creation/pure-summary\.json](../docs/test-results/scene-audio-creation/pure-summary.json)、[docs/test-results/scene-audio-creation/browser-1792056336902/browser\.json](../docs/test-results/scene-audio-creation/browser-1792056336902/browser.json)、[docs/test-results/scene-audio-creation/prepared\.json](../docs/test-results/scene-audio-creation/prepared.json) |

平台：Linux本机HTTP服务、真实Chrome、Godot无头与工程ZIP异地导入分别记录证据、0.1.4源码交付；桌面／移动准备资源不等于安装；当前Android宿主未声明audio.create。边界：从已保存且登记完整的Scene2D schema2／3出发；需要已有有效演员定义，原有行为可共存。不是空工程全程GUI、资源导入或场景正文重写。；每轨显式选择已登记PCM16 WAV、用途、音量、循环及定时／行为触发；默认定时播放且初始一条play，行为方式不生成cue。混合与全部行为触发均可，1–16轨道保持；该选择仅属于创作草稿，不向声音schema1增字段，实际规则继续委托Rust。；目录最多256候选且明确unverified；实际预览／提交／写前检查PCM16、单／双声道、8–96kHz、单份32MiB、去重合计128MiB、SHA-256与资源仓位置。素材留在原存储，不转码或复制到程序。；audio.create绑定World、场景对象与源修订，只创建新正文／新登记并lossless追加原场景audio关系；声音反向引用场景并去重绑定资源，既有行为与其他关系保留。已有、坏或歧义声音关联拒绝首次创建。；独立v10事务严格三份作者文件；冻结场景／定义及资源登记形成有界恢复证据，不含WAV字节。恢复不读取今日素材，不覆盖外部冲突，不把三文件协议扩为通用编辑。；既有声明的ready目录兼容reference／slot及合法有界附注；新创建回执及未知提交只凭同UUID／原文／修订和精确新依赖闭包确认。超时只读核对，不盲目重试创建。；创建表单、已有字段编辑、普通保存、行为绑定与后端播放保持独立接口。选择不同轨道／语言保留模式与未完成输入，切换模式撤销旧审阅并保留稳定身份；不自动创建或执行脚本。0.1.4后已有提示的增删、目标换轨及上下移动由独立scene.audio_authoring面板完成；同资源轨道复制与移除也由该独立面板处理，复用普通保存且保留原登记绑定；已有轨道还可先在World显式保存素材绑定，再从此面板读取目录并选择素材；复用创建目录只读inspect，不调用audio.create或三文件保存，新资源导入登记保持独立。；真实Godot与工程ZIP链复用已有音频能力；Bevy不新增音频支持。首次创建无需Godot，移动命令未接入；不声称物理扬声器、独立游戏发行或新安装设备验收。；最初定时创建验收记录：最终同轮真实Chrome六组／十二图／41份源码指纹稳定、零浏览器错误；58542字节工程ZIP含八生成文件／一去重WAV，异地Godot导入运行及两条提示一致。桌面／移动准备38比对与10项实际调用另记，不外推Android创建能力。；本轮触发方式分支复核：逐轨定时／行为触发创建：旧输入字节保持，零提示仍校验并登记WAV；107项相关检查、实际项目创建后八条行为声音命令及零定时提示、Chrome六组12图与异地ZIP、准备副本18次对照/3组核心调用通过。应用5307项中5150通过、157条件跳过。。

下一步：继续推进声音内资源导入登记、解绑／清理与行为绑定导航；首次三文件创建、已有声音普通保存、时间线和运行播放器的所有权保持独立。

<a id="build.project_assembly"></a>
### 项目级多场景组装、启动入口与统一工程交付

`build.project_assembly` · 场景与构建 · 源码交付

入口：构建与运行→项目组装→选择1–32个已保存场景及启动入口→审阅保存→检查／构建／运行→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **项目组装声明、成员准入与嵌套中立计划**；正文成员与启动入口为权威，原样复用单场景计划并检查项目联合资源及身份。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/core-results\.json](../docs/test-results/project-assembly/core-results.json)、[docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log) |
| 本机服务与适配 | **多场景一次观察冻结与显式后端能力准入**；所有成员和资源来自同一World观察及fence；能力检查逐成员保留具体来源。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/core-results\.json](../docs/test-results/project-assembly/core-results.json)、[docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log) |
| 本机服务与适配 | **项目组装作者文档与构建任务接线**；作者服务按World／正文修订创建或保存声明；通用构建以target和entry分派，旧单场景接口兼容。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log)、[docs/test-results/project-assembly/prepared-resources\.json](../docs/test-results/project-assembly/prepared-resources.json) |
| 交互与渲染 | **独立项目组装表单与三语审阅**；独立表单编辑成员顺序与入口，保存前审阅完整作者JSON，保存后交给已有构建目标。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log)、[docs/test-results/project-assembly/prepared-resources\.json](../docs/test-results/project-assembly/prepared-resources.json) |
| 执行后端 | **Godot统一项目与逐成员生成**；具体节点、资源路径、脚本检查和入口配置只在Godot适配层；复用已有行为／声音执行。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/godot-backend-tests\.log](../docs/test-results/project-assembly/godot-backend-tests.log)、[docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log) |
| 本机服务与适配 | **项目来源manifest v2与持久工程目录**；manifest v2保留组装与全部成员来源；持久恢复显式targetKind／targetId，交付只消费已核对文件。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/godot-backend-tests\.log](../docs/test-results/project-assembly/godot-backend-tests.log)、[docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log) |
| 存储与事务 | **组装声明派生资源包成员闭包**；从正文sceneIds派生依赖，核对可读登记源并复用既有递归选择与导入fence，不复制成员权威到metadata。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/core-results\.json](../docs/test-results/project-assembly/core-results.json)、[docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log) |
| 可移植 JS 语义 | **studio-modules\.mjs：系统注册与增量需求规划**；既有构建模块声明项目组装作者能力，不增加模块或动态执行权限。 | 4 / 3 / 3 / 2 | [docs/test-results/project-assembly/core-results\.json](../docs/test-results/project-assembly/core-results.json)、[docs/test-results/project-assembly/browser-1792059497612/browser\.json](../docs/test-results/project-assembly/browser-1792059497612/browser.json)、[docs/test-results/project-assembly/application\.log](../docs/test-results/project-assembly/application.log) |
| 交互与渲染 | **当前场景到显式组装的作者入口与保存目标衔接**；从当前已保存场景发起显式新组装，独立作者窗口预填并维护归属，经审阅/保存后回到原项目构建路径；不生成虚拟运行计划。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-assembly-entry/README\.md](../docs/test-results/scene-assembly-entry/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |

平台：Linux本机HTTP编辑器、真实Chrome与原生Godot无头／窗口分别实测、0.1.4源码交付；桌面／移动资源副本已比对和调用；安装版Tauri、Android及其他桌面系统未验收。边界：独立viento-project-assembly v1作者JSON保存title、entrySceneId和有序sceneIds；只使用已登记稳定场景UUID，成员由正文派生，不增加同义metadata关系权威。；kind=project／schemaVersion1计划嵌套原样Scene2D plan1／2／3；assembly来源与entry scene分开，组装不伪造scene／actors字段，不把Godot路径带入纯核心。；每成员各自通过既有模型／行为／声音准入；统一一次World观察和事务fence，联合去重资源，后端显式project.scenes及逐成员能力／语言检查。；当前最多32个Scene2D，128项联合资源及128MiB实字节；场景局部actor／instance身份可跨成员重用，资源UUID共享时只冻结及交付一份。；Godot生成单个project.godot和多个UUID命名场景目录，该组装切片的运行证据只观察启动成员；后续项目内运行时切换由runtime.project_scene_switching独立记录。；项目工程使用manifest v2明确assembly、entry及成员来源；旧单场景manifest v1、冻结重放和生成器边界保持。资源包沿组装→成员→已登记行为／素材依赖闭包，并在导入核对成员源。；组装作者服务与独立三语界面不执行引擎；构建目录、已有工程恢复选择和交付仍走可信宿主编排。物理／动画、Scene3D／Composition直接组装、LSP和独立游戏发行未包含。；最终业务验证从准备好的双场景工程出发，不声称空工程上游全部GUI创作；真实Chrome四组／八图、三语390px及Godot入口对象／窗口取消、工程ZIP异地启动均通过，81份来源不变。全应用5067项中4948通过／119条件跳过；后端专项117项另列，准备62比对／4组调用不等于安装。；0.2.7源码新增Bevy数据后端组装：接项目计划schema1，逐一校验并保留全部受支持场景，指定入口无头运行，项目来源映射和离线ZIP保留成员身份。项目输入映射schema2、场景切换与窗口尚未支持；Bevy Rust作者后端尚未接入。旧Godot验证和上述历史统计保持原时点。；0.2.7源码另以project.control-replay接入Bevy冻结入口有限方向回放；全局与逐实例按入口计划准入，不包含项目验收用例／批次、物理或键盘输入。；0.2.8源码的Bevy项目计划1入口plan2可按冻结build/snapshot执行验收，显式保存／载入场景绑定用例；本轮工作树增加同入口有序验收组，窗口与实体键盘不支持。；Current post-0.3.3 working-tree GUI continuation retains the assembly title, location/type, ordered members, entry, selected row, original map choice and loaded raw source/baseline while explicitly opening the existing input-map form in forced new-document mode. Input-map Check/Apply prepares only an ordinary editor draft; its normal Save and the later explicit assembly Review/Save are two independent writes. Cancel permits explicit return without navigating to an old main-editor source; return never auto-selects or binds a new map.；Explicit return rereads the saved catalog, pins World/root/type context plus every selected scene and old map source version, and rejects a loaded-assembly documentType change even when its source hash is unchanged. Opaque in-memory tickets, observed ABA/visibility guards, owned busy handling, retained failure/retry and the existing close warning preserve draft ownership; old review is revoked. The unchanged 27 saved-World and 3 task Lese operations can observe saved UUID/revision/actions and reuse menu pure fill, but input-map/assembly publishing remains a control gap. Exact current source/browser/VM/Godot evidence belongs to docs/test-results/assembly-input-map-return/README.md; no full from-blank game, persisted recovery, new runtime/native capability or installed-release gate is advanced.；For exact health and transition starters, inspect the destination character limits before admitting declared retry and restart values. Unspecified keys preserve current state.；Compare saved scene sources and resolved inputs in consecutive successful plans of the same assembly. An assembly path change is distinct from a byte change. Entry, shared input map and relative order are reported separately. No durable baseline, visual equivalence or carried approval.。

下一步：Expand Bevy input and switching, 3D membership and composition builds independently of the Godot Linux player profile.

<a id="runtime.project_scene_switching"></a>
### 项目内运行时场景切换与逐访问观察

`runtime.project_scene_switching` · 运行后端与演进 · 源码交付

入口：已保存项目组装→Godot场景切换脚本→冻结统一工程→绑定访问端口请求成员→离场清理／进入→当前与历史观察→工程ZIP交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **项目运行事件封装与逐访问准入**；独立项目封装只使用冻结身份并逐访问复用旧child事件准入。 | 4 / 3 / 3 / 2 | [docs/test-results/project-scene-switching/core-tests\.log](../docs/test-results/project-scene-switching/core-tests.log)、[docs/test-results/project-scene-switching/ui-results\.json](../docs/test-results/project-scene-switching/ui-results.json)、[docs/test-results/project-scene-switching/core-results\.json](../docs/test-results/project-scene-switching/core-results.json) |
| 可移植 JS 语义 | **当前场景及访问记录的纯观察与查询**；当前观察与有界访问历史为纯数据，切换立即撤销旧场景坐标。 | 4 / 3 / 3 / 2 | [docs/test-results/project-scene-switching/core-tests\.log](../docs/test-results/project-scene-switching/core-tests.log)、[docs/test-results/project-scene-switching/ui-results\.json](../docs/test-results/project-scene-switching/ui-results.json)、[docs/test-results/project-scene-switching/core-results\.json](../docs/test-results/project-scene-switching/core-results.json) |
| 执行后端 | **Godot项目协调器与访问绑定场景桥**；协调器拥有切换、退出清理、局部时钟及每绑定访问端口，旧单场景运行时保持。 | 4 / 3 / 3 / 2 | [docs/test-results/project-scene-switching/core-tests\.log](../docs/test-results/project-scene-switching/core-tests.log)、[docs/test-results/project-scene-switching/ui-results\.json](../docs/test-results/project-scene-switching/ui-results.json)、[docs/test-results/project-scene-switching/core-results\.json](../docs/test-results/project-scene-switching/core-results.json) |
| 本机服务与适配 | **项目运行观察分流与冻结成员白名单**；宿主按计划种类观察，冻结成员白名单与assembly任务身份独立。 | 4 / 3 / 3 / 2 | [docs/test-results/project-scene-switching/core-tests\.log](../docs/test-results/project-scene-switching/core-tests.log)、[docs/test-results/project-scene-switching/ui-results\.json](../docs/test-results/project-scene-switching/ui-results.json)、[docs/test-results/project-scene-switching/core-results\.json](../docs/test-results/project-scene-switching/core-results.json) |
| 交互与渲染 | **三语当前场景与访问历史及来源失效守护**；界面显示当前／历史，来源导航按visit与冻结成员版本撤销。 | 4 / 3 / 3 / 2 | [docs/test-results/project-scene-switching/core-tests\.log](../docs/test-results/project-scene-switching/core-tests.log)、[docs/test-results/project-scene-switching/ui-results\.json](../docs/test-results/project-scene-switching/ui-results.json)、[docs/test-results/project-scene-switching/core-results\.json](../docs/test-results/project-scene-switching/core-results.json) |
| 可移植 JS 语义 | **已知脚本起始内容与纯草稿提案**；复用既有纯脚本草稿提案，新增Godot场景切换起始内容。 | 4 / 3 / 3 / 2 | [docs/test-results/project-scene-switching/core-tests\.log](../docs/test-results/project-scene-switching/core-tests.log)、[docs/test-results/project-scene-switching/ui-results\.json](../docs/test-results/project-scene-switching/ui-results.json)、[docs/test-results/project-scene-switching/core-results\.json](../docs/test-results/project-scene-switching/core-results.json) |

平台：Linux本机服务／CLI、Godot 4项目工程与浏览器编辑界面；实际验证按本轮新证据分别记录、0.1.4源码交付；不更新安装；Android、Windows与macOS设备及独立游戏发行未验收。边界：复用viento-project-assembly schema1、1–32成员和启动场景；中立project plan1及各成员scene plan／runtime1、2、3均保持。系统仍21模块／40项声明能力，项目执行任务始终归属于组装身份。；独立VIENTO_PROJECT protocol1包裹旧runtime／audio帧；ready→scene-enter→scene-event→scene-exit→finished严格准入，每visit从1单调增加，最多64次，4096帧、128诊断及128KiB单行预算。原单场景事件格式及读取器不改。；每visit新建旧child reader，成员／访问／绑定／实例身份均从冻结计划验证；原始child输出、迟到旧访问、非成员、伪造actor finished及同场景切换拒绝。离场采样独立校验，声音停止完成与本visit局部时钟相符，不复用旧两步声音完成语义。；Godot根协调器持有成员、时钟和pending请求；作者Node通过get_meta("viento_project").request_scene(sceneId)取得绑定／visit窄端口。当前场景／重复pending／失效旧端口返回false；非法成员及64次限制通过原binding诊断回源并失败结束。；离场先撤销端口并禁用旧子树处理，再同步声音停止与最终状态、释放旧树后进入目标；无头运行整个项目固定两步0.25秒，ready链和每步后消费请求。窗口作者_process由Godot自然调度，不在宿主重放。；纯观察保存当前child DTO与project.visits；退出到下一enter间立即换成目标waiting观察并清空旧坐标。A→B→A以新visit身份区分，三语UI来源所有权同时绑定访问、当前成员和冻结修订，延迟旧跳转失效。；latestBuild.scenes只公开冻结sceneId、title、sourcePath、sourceRevision、planSchemaVersion与runtimeProtocolVersion；readRuntime沿当前成员过滤对象，任务和工程来源继续绑定assembly。普通保存与脚本起始内容不自动执行或变更成员。；不新增跨场景全局状态、事件总线、动态加载未冻结成员、3D／配方直接组装、Bevy项目运行、物理动画、LSP或目标平台独立发行；生成工程ZIP仍需相应Godot工具。；最终真实Chrome五组／九图及98份来源指纹保持，A→B→A、三语390px、Godot窗口取消与92367字节ZIP／23文件／2资源异地同序列通过。核心70、UI67与Godot专项42通过／2条件跳过分别记录；74准备比对／4组实际调用不代表安装。最终完整应用5107项中4980通过、127条件跳过、0失败，864份JS及API／版本预检通过；各专项存在重叠，不叠加为总测试数。；无头smoke由可信宿主向项目reader设置expectedTotalSeconds=0.5；逐访问时间相加后按1e-6绝对误差核对，提前0／0.25秒完成拒绝为runtime_protocol_incomplete。可选预期仅接受0–60秒有限数，不进入作者声明；普通窗口省略预期，可在首步前正常关闭。；最终第5组浏览器真实点击当前实例返回匹配作者文档并核对全文；夹具缺sourceRange，不能据此宣称精确选区。读取期间isLoadingSource由宿主自己置位，持续回源所有权只检查身份／修订／visit而不再把自身busy视为取消；精确来源读取由新增UI生命周期回归覆盖。。

下一步：在当前有界切换与访问来源规则之上，分别定义更广生命周期、跨场景状态和事件所有权及目标平台交付；不得把当前切换端口扩展为任意运行反射。

<a id="runtime.project_shared_state"></a>
### 项目会话共享标量状态与历史写入来源

`runtime.project_shared_state` · 运行后端与演进 · 源码交付

入口：项目组装与共享状态脚本→冻结协议2工程→绑定访问端口读写／移除→跨场景保持及运行观察→来源导航→工程ZIP交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **有界共享标量状态、修订与原子提交**；纯状态模型持有预算与修订，候选整体校验后提交，无引擎／文件／UI权限。 | 4 / 3 / 3 / 2 | [docs/test-results/project-shared-state/core-results\.json](../docs/test-results/project-shared-state/core-results.json)、[docs/test-results/project-shared-state/ui-results\.json](../docs/test-results/project-shared-state/ui-results.json)、[docs/test-results/project-shared-state/godot-tests\.log](../docs/test-results/project-shared-state/godot-tests.log) |
| 可移植 JS 语义 | **项目协议2状态帧与冻结绑定准入**；线协议只接受当前冻结绑定的成功状态变更，来源不从wire读取。 | 4 / 3 / 3 / 2 | [docs/test-results/project-shared-state/core-results\.json](../docs/test-results/project-shared-state/core-results.json)、[docs/test-results/project-shared-state/ui-results\.json](../docs/test-results/project-shared-state/ui-results.json)、[docs/test-results/project-shared-state/godot-tests\.log](../docs/test-results/project-shared-state/godot-tests.log) |
| 可移植 JS 语义 | **共享状态及历史写入来源的纯观察查询**；query保留当前演员与跨访问状态，按历史visit核对写入来源。 | 4 / 3 / 3 / 2 | [docs/test-results/project-shared-state/core-results\.json](../docs/test-results/project-shared-state/core-results.json)、[docs/test-results/project-shared-state/ui-results\.json](../docs/test-results/project-shared-state/ui-results.json)、[docs/test-results/project-shared-state/godot-tests\.log](../docs/test-results/project-shared-state/godot-tests.log) |
| 执行后端 | **Godot会话状态端口与显式项目协议交付**；Godot协调器会话实例持有状态，访问端口与项目协议2由后端明确实现。 | 4 / 3 / 3 / 2 | [docs/test-results/project-shared-state/core-results\.json](../docs/test-results/project-shared-state/core-results.json)、[docs/test-results/project-shared-state/ui-results\.json](../docs/test-results/project-shared-state/ui-results.json)、[docs/test-results/project-shared-state/godot-tests\.log](../docs/test-results/project-shared-state/godot-tests.log) |
| 本机服务与适配 | **冻结项目协议选择与宿主共享状态读取**；宿主按冻结后端协议分流，任务仍为assembly；指纹变化要求旧缓存重建。 | 4 / 3 / 3 / 2 | [docs/test-results/project-shared-state/core-results\.json](../docs/test-results/project-shared-state/core-results.json)、[docs/test-results/project-shared-state/ui-results\.json](../docs/test-results/project-shared-state/ui-results.json)、[docs/test-results/project-shared-state/godot-tests\.log](../docs/test-results/project-shared-state/godot-tests.log) |
| 交互与渲染 | **独立三语共享状态观察与历史来源导航**；独立只读面板消费准入DTO，来源沿原写入记录且受会话／visit／revision守护。 | 4 / 3 / 3 / 2 | [docs/test-results/project-shared-state/core-results\.json](../docs/test-results/project-shared-state/core-results.json)、[docs/test-results/project-shared-state/ui-results\.json](../docs/test-results/project-shared-state/ui-results.json)、[docs/test-results/project-shared-state/godot-tests\.log](../docs/test-results/project-shared-state/godot-tests.log) |
| 可移植 JS 语义 | **已知脚本起始内容与纯草稿提案**；复用脚本起始草稿机制增加共享状态示例，不取得保存／绑定／执行权。 | 4 / 3 / 3 / 2 | [docs/test-results/project-shared-state/core-results\.json](../docs/test-results/project-shared-state/core-results.json)、[docs/test-results/project-shared-state/ui-results\.json](../docs/test-results/project-shared-state/ui-results.json)、[docs/test-results/project-shared-state/godot-tests\.log](../docs/test-results/project-shared-state/godot-tests.log) |

平台：Linux本机HTTP编辑器、真实Chrome与Godot 4无头／窗口；桌面／移动资源副本一致性分别记录、0.1.4源码交付；未更新安装；Android及其他桌面目标设备、独立游戏发行未验收。边界：作者组装schema1、project plan1与旧scene1／2／3事件保持；仅新项目runtime protocol2增加状态帧，纯reader／observer显式protocolVersion选择且默认1。旧protocol1观察DTO与导出工程保留，不按stdout猜版本。当前Godot适配器0.9.0输出自己的viento-godot-project生成清单3，后端派生格式不进入纯作者计划。；会话状态从空映射／revision0开始，只在同一运行的场景访问间保持；Godot协调器实例持有数据，不写作者、构建声明、持久存档或跨任务全局对象。；窄绑定端口提供read_state(key)、write_state(key,value)、erase_state(key)。缺失读取null；值只bool、有限且绝对值≤1e9的number、有效Unicode字符串。null不存储；-0归一为0，数值1与1.0同值。；键为ASCII字母起始、后续字母／数字／下划线／点／连字符且最多64字符，保留constructor／prototype／__proto__；最多64个键、1024次成功变更、16384 UTF-8载荷字节，单字符串最多4096字节。布尔计1、数值计8、键计ASCII字节；候选全量检查后才提交。；同类型同值write成功但不发事件、不增revision；缺失erase返回false。失效旧visit端口静默拒绝；当前绑定非法输入通过原绑定诊断回源并失败结束，状态值／revision／lastChange保持原子性。；protocol2 ready必须stateRevision0；state事件只在当前已ready且未离场visit内准入，冻结scene／binding／instance／object身份及全局revision严格+1，operation set需value而delete禁止value。线协议禁止来源路径；finished核对最终stateRevision及宿主可选smoke时长。；纯DTO增加project.protocolVersion2和sharedState；entries按ASCII键排序，逐键记录最后revision与origin。origin的visit／scene／绑定／实例／演员和冻结binding.declaration来源保持，已离场写入来源不能换成当前场景；移除后保留lastChange，即使状态已空。；独立只读三语状态面板消费已准入query结果，过滤不改状态；来源票据绑定会话、visit和状态／条目revision，状态变化撤销迟到导航。当前binding来源只有文档／字段，不补造sourceRange或承诺精确选区。；可信宿主按已验证冻结backend.protocolVersion选择reader／observer，适配器身份和生成指纹继续严格核对。旧本机缓存遇适配器变更要求重建，不放宽hash或把reader兼容解释为旧缓存可直接重跑。；不增加系统模块或声明能力（仍21／40），不新增跨场景事件总线、对象／数组状态、存档、任意运行反射、动态成员、Bevy项目执行、网络同步或独立发行。；最终真实Chrome六组／九图、112份源码摘要保持：三语390px、A→B→A状态及删除来源、新运行清空、实际Godot窗口和98170字节ZIP／23文件／2资源异地同状态序列通过；回源fixture无sourceRange，仅证明匹配文档。核心95／UI82／host6通过，Godot69项67通过／2旧条件跳过，准备82比对／4调用分别记载；最终全应用5158项为5021通过／137条件跳过／0失败，875份JS及API／版本预检通过，starter40通过；各专项重叠不相加。。

下一步：在有界会话标量和冻结来源之上分别设计存档、复合领域数据及事件语义；不把本轮临时状态升级为隐式全局模型。

<a id="runtime.project_events"></a>
### 项目会话事件发布订阅与有界投递观察

`runtime.project_events` · 运行后端与演进 · 源码交付

入口：项目组装与事件脚本→冻结协议3工程→绑定访问订阅／发布→延迟FIFO回执与跨访问历史→发布／订阅来源→工程ZIP交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **有界事件账本、收件预留与FIFO回执**；纯事件账本复用标量词汇，独立校验完整预算／token归属／回执顺序；不持有引擎回调。 | 4 / 3 / 3 / 2 | [docs/test-results/project-events/core-results\.json](../docs/test-results/project-events/core-results.json)、[docs/test-results/project-events/ui-results\.json](../docs/test-results/project-events/ui-results.json)、[docs/test-results/project-events/script-starters\.log](../docs/test-results/project-events/script-starters.log) |
| 可移植 JS 语义 | **项目协议3事件准入与冻结双方来源**；项目封装接受明确协议3与当前ready绑定，将发送／订阅来源分别从冻结声明解析。 | 4 / 3 / 3 / 2 | [docs/test-results/project-events/core-results\.json](../docs/test-results/project-events/core-results.json)、[docs/test-results/project-events/ui-results\.json](../docs/test-results/project-events/ui-results.json)、[docs/test-results/project-events/script-starters\.log](../docs/test-results/project-events/script-starters.log) |
| 可移植 JS 语义 | **完整事件历史及当前访问的纯观察查询**；严格DTO保留128条完整历史，pending只属于最后ready访问，旧协议保持且不执行getter。 | 4 / 3 / 3 / 2 | [docs/test-results/project-events/core-results\.json](../docs/test-results/project-events/core-results.json)、[docs/test-results/project-events/ui-results\.json](../docs/test-results/project-events/ui-results.json)、[docs/test-results/project-events/script-starters\.log](../docs/test-results/project-events/script-starters.log) |
| 执行后端 | **Godot独立订阅队列与同步回调失败隔离**；后端独立事件模块持有订阅与回调，根协调器只驱动访问及先排空再切换／关闭。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 3 / 3 / 2 | [docs/test-results/project-events/core-results\.json](../docs/test-results/project-events/core-results.json)、[docs/test-results/project-events/ui-results\.json](../docs/test-results/project-events/ui-results.json)、[docs/test-results/project-events/script-starters\.log](../docs/test-results/project-events/script-starters.log) |
| 交互与渲染 | **独立三语事件历史、回执与双方来源导航**；事件面板只消费准入结果，保留作者名称／载荷、收件结果及原始双方声明来源。 | 4 / 3 / 3 / 2 | [docs/test-results/project-events/core-results\.json](../docs/test-results/project-events/core-results.json)、[docs/test-results/project-events/ui-results\.json](../docs/test-results/project-events/ui-results.json)、[docs/test-results/project-events/script-starters\.log](../docs/test-results/project-events/script-starters.log) |
| 本机服务与适配 | **冻结项目协议选择与宿主共享状态读取**；复用宿主冻结协议选择和project inspect；以真实服务集成验证协议3，不新造状态权威。 | 4 / 3 / 3 / 2 | [docs/test-results/project-events/core-results\.json](../docs/test-results/project-events/core-results.json)、[docs/test-results/project-events/ui-results\.json](../docs/test-results/project-events/ui-results.json)、[docs/test-results/project-events/script-starters\.log](../docs/test-results/project-events/script-starters.log) |
| 可移植 JS 语义 | **已知脚本起始内容与纯草稿提案**；复用脚本起始草稿机制添加项目事件示例，不取得保存／绑定／执行权限。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 3 / 3 / 2 | [docs/test-results/project-events/core-results\.json](../docs/test-results/project-events/core-results.json)、[docs/test-results/project-events/ui-results\.json](../docs/test-results/project-events/ui-results.json)、[docs/test-results/project-events/script-starters\.log](../docs/test-results/project-events/script-starters.log) |

平台：Linux本机HTTP编辑器、真实Chrome与Godot 4无头／窗口；桌面／移动资源副本一致性分别记录、0.1.4源码交付；未更新安装；Android及其他桌面目标设备、独立游戏发行未验收。边界：作者组装schema1、project plan1与旧scene1／2／3事件保持；新项目runtime protocol3显式增加发布／投递帧和eventSequence，纯reader／observer仍默认1且显式支持旧1／2，不从stdout猜协议。Godot适配器0.10.0与生成清单4属于后端格式。；会话事件接口仅subscribe_event(name,callback)、unsubscribe_event(id)、publish_event(name,value)。订阅属于当前visit及行为绑定，编号1至1024全会话稳定；离场撤销、不向后续订阅或新场景重放，新的运行从空会话开始。；事件名与载荷复用有界共享状态键／标量规则；最多64活跃订阅、1024累计登记、128发布、1024预留投递、64待处理消息、16384待处理字节、524288累计载荷字节。发布候选先全量验证并预留，拒绝不消耗序号或token归属；无收件发布即时完成且不占待处理队列。；发布捕获按订阅编号升序的收件快照；延迟FIFO逐消息逐收件分发，回调中发布排队尾，不递归调用。撤销后尚未开始的投递标skipped；已开始回调自行撤销仍按返回结果判定。排空队列后才执行切场景或普通窗口关闭，宿主取消可保留pending。；回调必须属于同一行为实例、仅接受一个载荷并同步返回严格true；void、false、运行错误、失效Callable或async均诊断失败。Godot独立同步调用层隔离直接调用中断，不制造handled；失败前共享状态及作者副作用不回滚。 订阅去重显式比较绑定参数的类型和值及解绑参数数，避免Godot原生Callable相等比较合并不同部分绑定。；event-publish由全局sequence、name、value、冻结sender tuple及ordered recipients组成；event-delivery只引用当前visit／scene、sequence、subscriptionId与handled／skipped。纯reader按冻结绑定解析各自来源，禁止wire路径；校验FIFO与每个token的name／origin稳定性，但不独立证明后端实际执行作者回调。；skipped回执证明订阅已撤销，纯reader禁止之后的新发布再次捕获该token或伪造handled；先前已排队记录仍可skipped。DTO不含发布与回执交错时间，只验证能证明的状态顺序，不补造历史时序。；完整有界DTO project.events保留最多128消息的发送origin和收件origin／status，过滤演员不删历史；只有最后ready访问能保留pending。source仍为原始binding声明，真实声明是/bindings/N且无sourceRange，不补造精确选区。；独立DTO完整来源契约也接受受限sourceRange；trace专用16 MiB、protocol3观察专用24 MiB只复制有界数据，以data descriptor选协议且不执行getter。覆盖128消息／1024收件、三个来源字段各4096字符及大合法child；旧帧和protocol1／2复制上限不变。；独立三语事件面板消费准入DTO，显示作者原文、发布／收件身份及pending／handled／skipped；来源导航受当前会话／visit和目标记录身份保护，回执状态或记录变化不能复活过期票据。共享状态面板独立保留。；复用已冻结backend.protocolVersion的宿主选择与既有构建／读取／ZIP路径，不放宽生成字节或适配器指纹；旧本机缓存需重建，旧独立工程与纯协议读取边界分别保留。21模块／40声明能力保持，无持久事件日志、异步回调、网络总线、存档、动态成员或Bevy项目执行。；最终核心126／UI99／starter40／真实host7通过；Godot85项83通过／2旧条件跳过。Chrome六组／十图／125执行源码保持，A→B→A六发布／五handled／两skipped及state8，三语390px、真实窗口、双方来源文档与107048字节ZIP／25文件／2媒体异地通过；准备89比对／4调用，7310历史文件及安装保持。最终常规全应用5228项5069通过／159工具条件跳过／0失败，886份JS及API／版本预检通过；带Godot完整检查点的1项旧取消竞态原样保留，按ready取消修正后真实定向7／7，不冒充启用工具全套重跑，各专项重叠不相加。；0.1.6后事件动画starter使用已有事件接口：就绪只订阅，不自行发布；发布只捕获已有订阅，启动发布需延迟。bool／有限数字／字符串载荷被本starter忽略，回调同步返回select/play受理结果；handled不等于动画已执行，实际回执另查。动画项目依既有protocol6排空事件→声音→动画后离场，本轮没有协议升级。。

下一步：先在明确会话范围内维护兼容和失败边界；持久事件日志、异步处理、跨启动存档和其他后端分别设计，不扩展为隐式全局总线。

<a id="runtime.project_audio_controls"></a>
### 行为驱动项目音轨播放停止与实际命令观察

`runtime.project_audio_controls` · 运行后端与演进 · 源码交付

入口：已登记声音与行为→可空提示／事件声音起始脚本→冻结协议4项目→有界播放停止请求→实际执行回执及双方来源→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **有界实际音轨命令账本与双来源**；纯账本保存已执行回执，验证序号／轨道归属／局部时间／双来源，不调用设备或预测播放。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 可移植 JS 语义 | **项目协议4声音回执与提示前缀准入**；冻结当前行为和音轨，验证旧cue前缀、失败与结束屏障；旧线格式保持。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 可移植 JS 语义 | **声音命令历史与完整最大DTO查询**；只读query按访问历史校验命令时间，保留双方来源与原事件／状态；仅新观察有新预算。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 执行后端 | **Godot项目声音请求队列与播放器桥接**；后端队列在audio ready和事件排空后调用现有播放器，实际调用后才发中立回执。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 交互与渲染 | **独立三语声音命令与两类来源观察**；面板只消费准入回执，行为／音轨来源分别守护；不暴露运行控制权限。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 共享 Rust 核心 | **Rust独立音轨与时间提示规则**；复用共享Rust声音规则允许空提示，作者非空声明语义与ABI保持。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 可移植 JS 语义 | **场景声音可选WASM能力桥**；已有可选WASM桥严格承接空提示回执，不增加JS声音规则替代。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 本机服务与适配 | **冻结项目协议选择与宿主共享状态读取**；复用宿主冻结协议分派及读取，项目4接线不新建另一份运行模型。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |
| 可移植 JS 语义 | **已知脚本起始内容与纯草稿提案**；复用原脚本草稿机制补事件声音起始内容，不取得播放／保存／绑定权限。 | 4 / 4 / 3 / 2 | [docs/test-results/project-audio-controls/core-results\.json](../docs/test-results/project-audio-controls/core-results.json)、[docs/test-results/project-audio-controls/ui-results\.json](../docs/test-results/project-audio-controls/ui-results.json)、[docs/test-results/project-audio-controls/rust-full\.log](../docs/test-results/project-audio-controls/rust-full.log) |

平台：Linux本机HTTP编辑器与真实Chrome／Godot 4；桌面及移动准备副本按98项字节对照和4组实际调用验证、0.1.4源码交付；未更新安装，Android及其他系统目标设备、物理扬声器与独立发行未验收。边界：仅项目行为端口新增play_audio(trackId)／stop_audio(trackId)，轨道必须属于当前访问冻结声音声明；无播放器、Godot Node、资源路径或设备句柄穿过纯核心与UI。旧访问静默拒绝，同次请求返回true只表示队列受理，不等于已播放。；新project protocol4增加audio-command与ready／finished.audioCommandSequence，作者组装及project plan1、旧scene1／2／3与AUDIO1提示流保持。纯调用默认protocol1，显式保留旧1／2／3；Godot0.11.0生成清单5与project.audio-control属于后端能力，不增系统模块／声明能力。；每运行最多256次受理请求、64条待执行；合法候选先完整核验并预留。每次play重启、stop幂等但都记实际调用回执，拒绝不消耗序号或预算。未知轨道／非法输入在调用行为处诊断失败；不向后来访问或新运行转移请求。；行为_ready可能早于音轨初始化；独立声音队列在完整初始化、audio ready及t0提示后执行。安全点先排空事件队列再顺序执行声音请求，两队列完成后才切场景或正常结束；取消／失败不伪造未执行回执。离场统一停止播放器，历史命令不表明音轨仍在播放。；中立线帧严格核对全局commandSequence、当前visit／scene／binding／instance／object、track／resource、play／stop及有限局部timeSeconds。来源仅由冻结行为与音轨各自声明解析，wire禁止路径／范围注入；失败或音频finished后拒新回执。；同访问命令时间非减，旧提示已准入数量必须等于冻结atSeconds<=命令时间的数量，scene-exit核对最后命令不晚于实际声音与访问结束。进行中不独立证明物理调用瞬间／设备播放；仍由宿主判定取消及失败，不把一次命令当自然结束或音量状态。；DTO project.audioCommands保留最多256条完整回执，分别含原始行为origin和track的轨道／资源／来源；查询演员不删历史，原访问身份不会替换为当前同轨对象。音轨真实sourceRange原样保留，行为无范围时只承诺文档／字段回源。；声音账本沿既有8 MiB数据复制边界；最大完整双来源、事件／状态／场景观察叠加由protocol4专用32 MiB约束覆盖，旧protocol1／2／3预算保持。所有选择按data descriptor，不调用getter。；Rust声声明提示范围从1–64扩展为0–64，仍1–16轨道且原非空语义不变，schema1与ABI保持；WASM桥严格回执同步接受空提示，没有JS声音规则替代。纯行为音轨可原文设cues:[]，首次创建也可逐轨选择行为触发；0.1.4后可在独立声音面板移除全部提示后普通保存。定时新建默认生成播放提示；旧安装可能仍拒空提示。；独立三语只读面板只显示实际执行的播放／停止命令、局部时间与两种冻结来源，保留历史筛选，来源票据随任务／访问／目标变化失效。事件与状态观察保持独立；脚本起始内容仍走普通草稿审阅、保存与绑定。；旧单场景生成字节保留；宿主继续按已验证冻结后端协议选择reader／observer，不放宽生成指纹。既有本机构建遇指纹变化需重建；旧独立ZIP保留自身代码。无空间声音、混音总线、暂停／跳转、实时音量、自然结束观察、Bevy声音或独立发行。；本轮核心149／UI133、共享Rust335及native声音9通过；真实Godot新声音13、相邻回归65、宿主8通过；Chrome六组11图核对A→B→A的8条实际命令、6次事件发布和状态修订8，双轨真实范围回源及异地工程再运行。完整常规应用5284项中5128通过、156条件跳过；897 JS与API／版本预检通过。各组合重叠不相加，准备副本与混音缓冲不推导安装或物理设备验收。；2026-10-26工具链修订：官方Godot4.7.2的WAV/PlaybackWAV立即退出残留仍属已知缺口；本机独立回移上游五行清理后，42个探针和33个项目用例通过，31次原生运行无残留并切换默认工具。旧官方保留，旧冻结构建需重建；不代表Studio安装更新、物理设备或全部音频分配验收。。

下一步：按明确声音语义分别设计自然结束观察、暂停／跳转、空间音频与其他后端；不把实际命令回执扩展为隐式设备状态。

<a id="scene.audio_audition"></a>
### 已绑定声音素材的显式就地试听

`scene.audio_audition` · 创作与编辑 · 源码交付

入口：已有声音JSON→读取已绑定WAV→显式试听→新目录与本次字节核验→单轨WebAudio进度／暂停／继续／定位／停止

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **品牌化素材试听快照与共享PCM容器校验**；独立准备只验证fresh目录和本次有界size／hash／PCM字节副本；私有品牌和独立decoder副本不授予播放或保存权。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-audio-audition/README\.md](../docs/test-results/scene-audio-audition/README.md)、[docs/RELEASE\_0\.1\.5\.md](../docs/RELEASE_0.1.5.md)、[docs/test-results/release-0\.1\.5/preflight\.json](../docs/test-results/release-0.1.5/preflight.json) |
| 交互与渲染 | **独立WebAudio单轨试听进度、暂停、定位与取消生命周期**；WebAudio单独管理显式激活、重采样预算、单轨gain／loop与进度／暂停／继续／定位；沿用验证缓冲，以owner及操作序号隔离迟到结果，不执行场景时间线。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-audio-audition/README\.md](../docs/test-results/scene-audio-audition/README.md)、[docs/test-results/scene-audio-audition-transport/README\.md](../docs/test-results/scene-audio-audition-transport/README.md)、[docs/RELEASE\_0\.1\.5\.md](../docs/RELEASE_0.1.5.md) |
| 交互与渲染 | **稳定资源身份的受限HTTP字节读取**；受限读取只将选中稳定UUID映射到既有同源素材地址，有界完整响应、超时及取消由适配器负责。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-audio-audition/README\.md](../docs/test-results/scene-audio-audition/README.md)、[docs/RELEASE\_0\.1\.5\.md](../docs/RELEASE_0.1.5.md)、[docs/test-results/release-0\.1\.5/preflight\.json](../docs/test-results/release-0.1.5/preflight.json) |
| 交互与渲染 | **声音来源／素材目录复核、普通草稿与试听准备宿主**；复用来源owner／token／修订与已绑定目录复核，独立试听准备端口不走草稿写入或普通Save。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-audio-audition/README\.md](../docs/test-results/scene-audio-audition/README.md)、[docs/RELEASE\_0\.1\.5\.md](../docs/RELEASE_0.1.5.md)、[docs/test-results/release-0\.1\.5/preflight\.json](../docs/test-results/release-0.1.5/preflight.json) |
| 交互与渲染 | **独立三语声音编辑表单与素材试听控制入口**；三语表单提供显式试听／暂停／继续／定位／停止，轻量进度不改表单或审阅；编辑、检查、应用、刷新、关闭及hidden释放包括暂停中的快照，语言切换保留。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-audio-audition/README\.md](../docs/test-results/scene-audio-audition/README.md)、[docs/test-results/scene-audio-audition-transport/README\.md](../docs/test-results/scene-audio-audition-transport/README.md)、[docs/RELEASE\_0\.1\.5\.md](../docs/RELEASE_0.1.5.md) |

平台：Linux本机HTTP编辑器与真实Chrome／WebAudio；实际输出及异步边界见独立试听专题、未更新安装；Android尚无目录／素材读取接口，不推导物理扬声器、其他浏览器或设备支持。边界：只从当前有效品牌目录选择已绑定WAV，沿既有Scene2D schema2／3唯一audio关联、完整已保存依赖检查及全工程256份符合条件候选上限；不导入、登记、绑定、删除或改写资源。；prepareSceneAudioAudition同步捕获source五字段；getResources重新读取不同实例的fresh品牌目录并比较完整创建DTO，包含World／对象／来源、未绑定候选及metadata附注。随后只读所选稳定资源ID，逐await检查owner与abort。；本次Uint8Array副本必须与登记大小和SHA-256一致且至多32MiB，再用原样迁移的共享PCM16单／双声道8–96kHz容器规则验证；私有WeakMap保存字节，公开冻结描述只含身份／名称／声道／采样率／帧数／时长，decoder每次获得新ArrayBuffer。目录继续unverified，不声称持续核对磁盘。；受限HTTP适配器只生成现有/asset-files/<UUID>地址，不接受任意URL／路径；限制完整响应、流式字节数、超时和取消，无新服务路由。浏览器播放与来源宿主分开，字节摘要端口不复用文本编码摘要。；独立WebAudio适配器仅在显式点击时resume，验证后decodeAudioData，经GainNode使用当前0–1音量，AudioBufferSourceNode使用当前整素材loop；一次一轨，零音量保持静音。解码前按输出重采样率估算float32内存至多128MiB，实际decode串行；不使用Blob URL或放宽CSP。；进度、pause／resume／seek属于同一次临时试听，AudioContext时钟派生位置；暂停保留已校验缓冲，继续和定位不重读或重复解码。非循环seek末尾统一paused、显式resume从头；循环末尾归零；resuming期间pause／seek拒绝、stop可用。旧节点结束与迟到resume按owner／操作序号丢弃，停止释放快照。；编辑、重新读取目录、检查、应用、关闭及页面hidden停止并释放暂停中的快照；迟到resume／读取／解码及旧节点结束不得影响新状态，语言切换保留表单与试听。未提供接口或WebAudio不可用时试听不可用，旧编辑继续。；本功能不执行cues、行为、场景时钟或Godot／Bevy，不写草稿、正文、metadata或素材；五种已有声音提案及普通Save契约不变。复用既有模块和i314来源宿主、i315三语表单；21模块／40声明能力、Rust语义／ABI、Godot0.11.0和项目协议4保持。；本机Chrome／WebAudio输出和接口集成按独立专题记录，不把浏览器输出当物理扬声器或引擎设备验收。本轮只扩展播放器和表单控制，证据见scene-audio-audition-transport；不改PCM／Godot。此前共享校验器指纹调整与真实Godot回归仍属于scene-audio-audition专题，旧结果不改标本轮重跑。；0.1.5收录本功能的0.1.4后工作树增量；发布检查见release-0.1.5，历史专题及评分按原范围保留，不把源码交付推导为安装、设备或新增后端执行验收。。

下一步：按独立需求继续设计场景时间提示预览或更多设备适配；保持单素材试听与场景／后端执行、文件保存及持续资源监测分离。

<a id="scene.animation2d"></a>
### 2D视觉关键帧编辑、保存态场景预览与Godot工程执行

`scene.animation2d` · 场景与构建 · 源码交付

入口：场景首次创建或已有动画JSON→保存态实例选择／字段编辑→普通保存→场景画面播放／Godot运行→工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Rust有界视觉关键帧规则与显式采样**；独立无状态核心检查四通道、时间和预算，按显式时刻返回纯值；原生与WASM共享实现，不持有时钟、DOM、文件或引擎对象。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation/core-js\.log](../docs/test-results/scene-animation/core-js.log)、[docs/test-results/scene-animation/README\.md](../docs/test-results/scene-animation/README.md)、[docs/test-results/scene-animation/summary\.json](../docs/test-results/scene-animation/summary.json) |
| 可移植 JS 语义 | **动画桥接回执、保存关联与冻结计划**；严格捕获共享核心回执，解析保存态双向关系、稳定实例与精确来源，产生可选冻结动画计划；不从元数据猜轨道、不读图形或执行脚本。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation/plan-final\.log](../docs/test-results/scene-animation/plan-final.log)、[docs/test-results/scene-animation/README\.md](../docs/test-results/scene-animation/README.md)、[docs/test-results/scene-animation/summary\.json](../docs/test-results/scene-animation/summary.json) |
| 可移植 JS 语义 | **动画原文提案与独立source5草稿宿主**；来源品牌、保真区间补丁和完整候选复核分离；宿主每次等待后撤销过期源／会话，仅同步更新普通草稿，普通Save继续拥有持久化权限。 本轮追加独立usage端口与只读原文子组件，查询不改提案、普通草稿或播放状态；旧评分保留。 本轮复核整段比例缩放后既有编辑/片段/保存或Godot取样职责，保留旧评分；普通保存与运行协议不变。 复制轨道轮次复核当前完整form→普通结构提案→保存构建及双实例采样；旧评分保持，不增加运行协议。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation/ui-final\.log](../docs/test-results/scene-animation/ui-final.log)、[docs/test-results/scene-animation/browser-1792289564799/browser\.json](../docs/test-results/scene-animation/browser-1792289564799/browser.json)、[docs/test-results/scene-animation/README\.md](../docs/test-results/scene-animation/README.md) |
| 交互与渲染 | **动画字段表、可撤销时钟与采样示意视图**；三语字段表负责作者输入与审阅，播放器只调度Rust样本，渲染器只画基本形状；显式暂停／拖动／停止、旧帧隔离与独立来源端口，未加载真实场景。 本轮复核整段比例缩放后既有编辑/片段/保存或Godot取样职责，保留旧评分；普通保存与运行协议不变。 复制轨道轮次复核当前完整form→普通结构提案→保存构建及双实例采样；旧评分保持，不增加运行协议。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation/browser-1792289564799/browser\.json](../docs/test-results/scene-animation/browser-1792289564799/browser.json)、[docs/test-results/scene-animation/visual-review\.json](../docs/test-results/scene-animation/visual-review.json)、[docs/test-results/scene-animation/README\.md](../docs/test-results/scene-animation/README.md) |
| 执行后端 | **Godot独立动画视觉容器与场景访问生命周期**；后端脚本在视觉容器执行冻结四通道，保持逻辑／行为／绘制顺序并按场景访问重置时间；不改旧无动画生成器或制造动画事件协议。 本轮复核整段比例缩放后既有编辑/片段/保存或Godot取样职责，保留旧评分；普通保存与运行协议不变。 复制轨道轮次复核当前完整form→普通结构提案→保存构建及双实例采样；旧评分保持，不增加运行协议。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation/backend-summary\.json](../docs/test-results/scene-animation/backend-summary.json)、[docs/test-results/scene-animation/README\.md](../docs/test-results/scene-animation/README.md)、[docs/test-results/scene-animation/summary\.json](../docs/test-results/scene-animation/summary.json) |
| 本机服务与适配 | **动画工程准入、回放拒绝与冻结交付**；工程准入按实际动画清单复核所需后端能力，显式拒绝Bevy及有限控制／用例；宿主冻结并交付声明和脚本，ZIP在移除原作者／构建目录后独立验证。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation/backend-summary\.json](../docs/test-results/scene-animation/backend-summary.json)、[docs/test-results/scene-animation/README\.md](../docs/test-results/scene-animation/README.md)、[docs/test-results/scene-animation/summary\.json](../docs/test-results/scene-animation/summary.json) |
| 可移植 JS 语义 | **动画保存态目标目录与来源绑定纯契约**；动画保存态目标目录与来源绑定纯契约；不进行构建、资源播放、跨文件创建或持久化保存。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-targets/README\.md](../docs/test-results/scene-animation-targets/README.md)、[docs/test-results/scene-animation-targets/summary\.json](../docs/test-results/scene-animation-targets/summary.json)、[docs/test-results/scene-animation-targets/design-review\.json](../docs/test-results/scene-animation-targets/design-review.json) |
| 本机服务与适配 | **独立动画实例只读服务与会话传输**；独立动画实例只读服务与会话传输；不进行构建、资源播放、跨文件创建或持久化保存。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-targets/README\.md](../docs/test-results/scene-animation-targets/README.md)、[docs/test-results/scene-animation-targets/summary\.json](../docs/test-results/scene-animation-targets/summary.json)、[docs/test-results/scene-animation-targets/design-review\.json](../docs/test-results/scene-animation-targets/design-review.json) |
| 可移植 JS 语义 | **同快照动画封套与严格捕获**；独立解析关系与Rust动画语义，精确绑定冻结场景、清单和实例；错误只进入可选封套。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-scene-preview/summary\.json](../docs/test-results/scene-animation-scene-preview/summary.json)、[docs/test-results/scene-animation-scene-preview/README\.md](../docs/test-results/scene-animation-scene-preview/README.md)、[docs/test-results/scene-animation-scene-preview/review\.json](../docs/test-results/scene-animation-scene-preview/review.json) |
| 本机服务与适配 | **保存态预览可选动画与原图片租约**；显式includeAnimation并复用现有一次capture；旧静态/草稿/配方响应、取消和内存预算保持。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-scene-preview/summary\.json](../docs/test-results/scene-animation-scene-preview/summary.json)、[docs/test-results/scene-animation-scene-preview/README\.md](../docs/test-results/scene-animation-scene-preview/README.md)、[docs/test-results/scene-animation-scene-preview/review\.json](../docs/test-results/scene-animation-scene-preview/review.json) |
| 交互与渲染 | **只读视觉帧与实际场景Canvas叠加**；消费Rust样本及原图片缓存；坐标/颜色/变换一致，标签布局和作者写入独立，停止不重置视图。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-scene-preview/summary\.json](../docs/test-results/scene-animation-scene-preview/summary.json)、[docs/test-results/scene-animation-scene-preview/README\.md](../docs/test-results/scene-animation-scene-preview/README.md)、[docs/test-results/scene-animation-scene-preview/review\.json](../docs/test-results/scene-animation-scene-preview/review.json) |
| 交互与渲染 | **独立场景动画控件与能力生命周期**；显式播放/暂停/定位/静态恢复，三语与来源切换清理；宿主与两模块共同启用，不改变保存权限。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-scene-preview/summary\.json](../docs/test-results/scene-animation-scene-preview/summary.json)、[docs/test-results/scene-animation-scene-preview/README\.md](../docs/test-results/scene-animation-scene-preview/README.md)、[docs/test-results/scene-animation-scene-preview/review\.json](../docs/test-results/scene-animation-scene-preview/review.json) |
| 共享 Rust 核心 | **Rust整段动画比例时间变换与严格桥接**；无状态sceneAnimation\.retime统一变换总时长、关键帧和片段边界，精确处理端点与相同目标，检查跨轨道全局时间顺序和输出预算；可选marker不影响旧编辑能力。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-retime/README\.md](../docs/test-results/scene-animation-retime/README.md)、[docs/test-results/scene-animation-retime/summary\.json](../docs/test-results/scene-animation-retime/summary.json)、[docs/test-results/scene-animation-retime/preservation\.json](../docs/test-results/scene-animation-retime/preservation.json) |
| 交互与渲染 | **独立动画目标时长控件**；独立目标输入与异步归属校验，只请求当前完整表单的时间变换；父编辑器保留渲染、审阅、普通草稿/保存及预览职责。失败和同值保持原状态，三语切换保留焦点。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-retime/README\.md](../docs/test-results/scene-animation-retime/README.md)、[docs/test-results/scene-animation-retime/summary\.json](../docs/test-results/scene-animation-retime/summary.json)、[docs/test-results/scene-animation-retime/preservation\.json](../docs/test-results/scene-animation-retime/preservation.json) |
| 共享 Rust 核心 | **Rust动画轨道复制与严格桥接**；独立sceneAnimation\.copyTrack只复制明确源轨道，更换显式新ID/目标实例并追加，当前文档与最终预算重验；同实例同属性冲突整次拒绝，可选marker不改变旧能力。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-track-copy/README\.md](../docs/test-results/scene-animation-track-copy/README.md)、[docs/test-results/scene-animation-track-copy/summary\.json](../docs/test-results/scene-animation-track-copy/summary.json)、[docs/test-results/scene-animation-track-copy/preservation\.json](../docs/test-results/scene-animation-track-copy/preservation.json) |
| 交互与渲染 | **独立动画轨道复制选择面板**；显式选择源轨道和已读取目录内的目标实例；独立异步代次守卫，失败/迟到结果不改字段或审阅；父编辑器保留完整form、生成ID、普通检查和Save。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-track-copy/README\.md](../docs/test-results/scene-animation-track-copy/README.md)、[docs/test-results/scene-animation-track-copy/summary\.json](../docs/test-results/scene-animation-track-copy/summary.json)、[docs/test-results/scene-animation-track-copy/preservation\.json](../docs/test-results/scene-animation-track-copy/preservation.json) |

平台：Linux本机编辑服务、真实Chrome三语窄屏和Godot 4无头变换观察；Rust原生／WASM与准备副本分别记录、0.1.6源码；未更新安装，未验收Android或其他桌面目标设备、Godot窗口渲染或独立游戏发行。边界：viento-scene-animation schema1独立于Scene2D正文。场景以唯一animation关系选择清单，清单非ownership回链所属场景；按稳定instanceId选择目标，不用定义ID、数组行号或动态Node路径。构建核验保存态关系与目标；表单可选只读保存态身份目录；保存后的场景画面通过独立预览入口读取。；作者源码最多128KiB UTF-8，核心紧凑JSON另限64KiB。时长大于0且最多60秒；1–32轨，每轨1–64关键帧，合计最多512；首帧0、时间严格递增且不超过时长。轨道ID唯一，同实例同属性唯一。；四类视觉通道为offset2d、rotation2d、scale2d和opacity，使用linear或step。Rust负责严格声明和显式时刻采样；旋转按角度直接插值，循环在周期边界返回0，非循环保持末值。JS桥严格核验回执，没有缺失核心时的JS语义回退。；带私有品牌的原文提案保留BOM、换行及未改区间；结构编辑可重建对应数组。source5宿主逐异步复核来源，仅更新普通草稿。可选目录使用独立能力代次，核对保存基线hash；目录参与检查的提案应用前必须重读完整目录。普通持久化保存仍独立，无新增跨文件事务。；独立字段表编辑轨道、目标、属性、插值和关键帧。Rust采样由独立时钟驱动，基本形状仅为示意，偏移按12%呈现并另列实际值；不加载场景、图片、碰撞或后端。修改撤销预览和审批，迟到帧／来源变化／关闭失效，后台暂停；三语切换保留表单、审批和播放状态。；Godot0.12.0通过独立视觉容器及脚本叠加动画，逻辑位置、输入移动、行为父节点、标签与原绘制顺序保留；每次场景访问独立计时，离开停止，重入从0开始。真实无头引擎核对变换与Rust样本，不将该结果扩大为窗口／GPU画面验收。；项目组装冻结每场景动画、生成脚本和声明，普通场景／多场景运行与异地工程ZIP已分别测试。旧无动画生成器／协议保持；Bevy两条通路、有限控制重放及用例运行显式拒绝动画，不能通过删除能力声明静默忽略。；新增独立org.viento.scene-animation模块及scene.authoring.animation／scene.preview.animation两能力，初次接入时22模块／42项声明能力，现首次创建模块贡献增至43项。本轮已补保存态场景内动画预览；尚无序列帧／图集、骨骼、混合状态机、关键帧事件、行为播放控制或3D动画。；本轮新证据独立保存在docs/test-results/scene-animation；初始失败检查点与最终通过结果分开，分组重叠不相加。旧历史作者样例、报告、评分与证据保持；源码版本0.1.5和当前安装内容未改，不据准备副本提升交付评分。；新增只读实例目录：名称和完整实例ID区分同定义多实例；缺失目标保留并可修复，目录ready时检查全部目标。目录读取独立于audio/behavior/资源字节/构建；失败或无可选能力时保留手动字段。目录变化撤销旧检查，语言与迟到回复不覆盖表单。本轮证据scene-animation-targets，不将旧原生/准备副本成绩算作重跑。；首次场景动画创建现独立归属scene.animation_creation；已有文档编辑仍只写普通草稿，不扩大为跨文件编辑。；保存态场景预览以显式includeAnimation请求，从现有同次冻结source和plan生成独立none/ready/invalid封套，绑定snapshotId、来源修订与稳定实例。坏动画不影响静态场景；旧请求、草稿、配方契约保持，图片租约／容量／释放沿旧通路。独立控件复用Rust采样，以纯视觉帧叠加实际坐标、颜色、图片；标签和属性保留逻辑位置，活动动画暂禁布局，停止恢复静态且不重置视图。需要宿主sceneAnimationPreview及构建/动画模块同时启用；22模块43声明能力不变。新证据scene-animation-scene-preview只覆盖源码Node/HTTP/Chrome，不借用旧Godot或安装结果。；0.1.6收录此工作树能力；旧专题保留原源码/浏览器/后端时点，发布检查见release-0.1.6。所有旧评分及理由保持，不据版本变更推导新安装或设备覆盖。；0.1.6后提供独立目标时长操作：基于当前合法完整表单，经Rust同比缩放总时长、所有关键帧和片段边界；保持数值/身份/顺序/loop，相同目标完全不动。不同时间因精度重合、越界或预算非法则整次拒绝。只改本地字段，重新检查审阅后沿普通草稿/Save；旧core缺marker仅禁用此操作。；0.1.6后可将当前合法表单的一条轨道复制到另一个已读取场景实例，显式源与目标无默认；新UUID由调用者生成，Rust只换id/instanceId后追加。值、时间、网格、格式、clips与既有轨道语义保持；同通道或预算冲突拒绝。sprite仍使用目标图片，目录变化撤销迟到结果；成功仍需检查/审阅/普通保存。tracks结构补丁不承诺旧数组数字拼写和空白。。

下一步：命名片段编辑、双预览和项目选择已在scene.animation_clips独立接入；本场景保存态参数使用位置已另轮接入；继续完善声明式触发、受保护引用与跨工程影响、状态切换与混合，骨骼、3D和其他后端分别验收。

<a id="scene.animation_creation"></a>
### 保存场景首次创建动画与双向登记

`scene.animation_creation` · 场景与构建 · 源码交付

入口：World or Build → Scene animation, or Lese animation-create → review tracks and links → save → source editor → runtime

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **动画首次创建纯计划、目录与回执契约**；产生受版本约束的严格三文件计划与恢复证据；复用Rust动画规则，不读写磁盘或调用构建。 Plan 1–32 ordered linear tracks while preserving the single-track input and using the existing Rust checks\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-creation/README\.md](../docs/test-results/scene-animation-creation/README.md)、[docs/test-results/scene-animation-creation/summary\.json](../docs/test-results/scene-animation-creation/summary.json)、[docs/test-results/scene-animation-creation/design-review\.json](../docs/test-results/scene-animation-creation/design-review.json) |
| 本机服务与适配 | **动画创建只读目录、命令服务与传输**；保存态目录与command分开；检查权限/Origin、修订及真实路径，已有动画只读导航。 Use the same saved-scene and reciprocal-registration plans through the separate animation-create catalog\. Four paged or scoped reads and one reviewed proposal\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-creation/README\.md](../docs/test-results/scene-animation-creation/README.md)、[docs/test-results/scene-animation-creation/summary\.json](../docs/test-results/scene-animation-creation/summary.json)、[docs/test-results/scene-animation-creation/design-review\.json](../docs/test-results/scene-animation-creation/design-review.json) |
| 存储与事务 | **动画v11三文件提交及冻结依赖恢复**；严格三文件日志、全部候选校验和逆序回滚；恢复不回写依赖正文，兼容单个登记BOM且保持冲突。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-creation/README\.md](../docs/test-results/scene-animation-creation/README.md)、[docs/test-results/scene-animation-creation/summary\.json](../docs/test-results/scene-animation-creation/summary.json)、[docs/test-results/scene-animation-creation/design-review\.json](../docs/test-results/scene-animation-creation/design-review.json) |
| 交互与渲染 | **独立场景动画创建、审阅与未知保存核对**；四属性起止帧、三语输入和取消；未知保存精确只读核对，已有源导航交给独立字段编辑器。 Copy, reorder and remove unsaved tracks, keep incomplete inputs, and let the author copy local settings after a conflicting creation\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-creation/README\.md](../docs/test-results/scene-animation-creation/README.md)、[docs/test-results/scene-animation-creation/summary\.json](../docs/test-results/scene-animation-creation/summary.json)、[docs/test-results/scene-animation-creation/design-review\.json](../docs/test-results/scene-animation-creation/design-review.json) |

平台：Linux本机HTTP编辑服务、Chrome154三语390px、Godot4.7.2无头分别验收、0.1.6源码；未更新安装或Android宿主。边界：从已保存Scene2D v2/v3及已登记演员定义开始；名称和完整实例ID区分同定义多个实例，默认类型取工程现有定义，不改类型或模板。；First save accepts 1–32 unique instance/property pairs. Every track has a linear key at zero and at duration. The released flow accepted one. Later keys and clips belong to the saved editor. Existing document and Rust budgets still apply.；animation.create精确绑定world/scene修订，一次三文件提交正文、新登记、scene的唯一animation关系；新动画仅references回链场景，assetBindings为空。场景正文、素材及其他登记字节保持。；准入仅核验稳定演员身份、依赖定义、注册模型和动画规则；不依赖完整build/audio/behavior/render检查，构建执行另外验收。；v11 journal严格三个条目与文件白名单，冻结scene+去重definitions的有界源证据及其余registry摘要；先验证后恢复，不读取今日素材或回写依赖正文，外部冲突保留。；已有关联动画只导航；旧目标缺失仍可打开修复，新创建/恢复要求全部目标有效。未知提交先只读核对精确identity/source/revision/关系闭包，未确认不重发。；目录读、写命令均受会话和Origin边界；UI独立会话/来源/字段/审阅守护，取消、迟到、忙态、三语输入保留及关闭重开分别回归。；readRegistry兼容单个前导UTF-8 BOM；v10/v11已实际验证BOM/CRLF/大整数/权限和中断恢复。v9保持旧发布前拒绝边界。；真实Chrome五组十图，实际Godot首次创建后运行与Rust采样一致；测试从临时场景副本出发，不宣称空工程全GUI、窗口渲染、新ZIP交付、安装设备或Bevy动画。；0.1.6收录此工作树能力；旧专题保留原源码/浏览器/后端时点，发布检查见release-0.1.6。所有旧评分及理由保持，不据版本变更推导新安装或设备覆盖。；In the working tree, the Lese settings string has an additional 4096-byte limit. Two from-blank editor paths ran original and relocated Godot projects. The installed candidate and Bevy animation remain separate.。

下一步：保存态预览、图集序列帧、命名片段、行为播放与本场景使用线索已另轮接入；继续设计状态转换、混合／骨骼和其他后端。

<a id="scene.sprite_animation"></a>
### 等分图集序列帧创作与场景交付

`scene.sprite_animation` · 场景与构建 · 源码交付

入口：实例已有图片→动画字段轨道／网格／帧索引→审阅与普通保存→保存态画面预览→Godot构建与工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **序列帧Rust规则与回执边界**；schema2整数网格／step采样与独立可选能力，保持schema1和ABI。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-sprites/README\.md](../docs/test-results/scene-animation-sprites/README.md)、[docs/test-results/scene-animation-sprites/summary\.json](../docs/test-results/scene-animation-sprites/summary.json)、[docs/test-results/scene-animation-sprites/app-check-final\.log](../docs/test-results/scene-animation-sprites/app-check-final.log) |
| 交互与渲染 | **序列帧字段编辑与显式格式升级**；网格和帧索引经审阅应用普通草稿；示意只显示数值，不读取素材。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-animation-sprites/README\.md](../docs/test-results/scene-animation-sprites/README.md)、[docs/test-results/scene-animation-sprites/summary\.json](../docs/test-results/scene-animation-sprites/summary.json)、[docs/test-results/scene-animation-sprites/app-check-final\.log](../docs/test-results/scene-animation-sprites/app-check-final.log) |
| 交互与渲染 | **图集快照与有界画面裁切**；冻结资源成员、独立解码需求、样本裁切和有界缓存，保持逻辑布局与静态恢复。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-animation-sprites/README\.md](../docs/test-results/scene-animation-sprites/README.md)、[docs/test-results/scene-animation-sprites/summary\.json](../docs/test-results/scene-animation-sprites/summary.json)、[docs/test-results/scene-animation-sprites/app-check-final\.log](../docs/test-results/scene-animation-sprites/app-check-final.log) |
| 执行后端 | **Godot独立序列帧运行与工程交付**；额外sprite准入与Sprite2D网格帧；旧生成器文件保持，组装和ZIP复用冻结图片。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-animation-sprites/README\.md](../docs/test-results/scene-animation-sprites/README.md)、[docs/test-results/scene-animation-sprites/summary\.json](../docs/test-results/scene-animation-sprites/summary.json)、[docs/test-results/scene-animation-sprites/app-check-final\.log](../docs/test-results/scene-animation-sprites/app-check-final.log) |

平台：Linux源码HTTP、Chrome三语390px、Rust原生CLI／WASM、Godot4.7.2无头及异地ZIP分别验收。边界：动画schema2新增spriteFrame2d/grid；schema1四属性与首次创建保持，编辑审阅显式升级，不自动降级。；Rust校验与采样、宿主冻结图片、表单提案、解码布局、Canvas和Godot运行各自维护；主ABI及22模块43声明能力保持。；使用稳定实例现有imageResourceId；不另存资源路径，不新增资源解析和写入权限。每轴1–64，帧索引从0开始，step切换；可与四属性组合。；保存态预览沿同一快照；静态与停止显示原整图。解码16M像素／单轴16384，失败释放预算；染色按格缓存，单项16MiB／总32MiB。；Godot0.13.0要求animation.sprite2d；原四属性生成文件和0.12.0指纹保持。实际无头帧、尺寸、独立实例、行为声音、重入和异地ZIP已验，不宣称运行窗口截图。；Chrome实际字段审阅、取消、普通保存、像素与裁切、停止恢复和三语小屏验证。迟到响应使用实际回复字节的显式延迟重放；不外推真实网络abort时序。；不包含任意矩形裁边／旋转图集、图片切换、骨骼、事件、混合、主动播放、3D或Bevy视觉；未升版、准备或安装。；上述0.1.6后增量已纳入0.1.7源码提交。旧开发证据及评分理由保留当时范围，未增加安装或设备验收。。

下一步：命名片段编辑、双预览和项目选择已在scene.animation_clips独立接入；继续完善声明式触发、引用影响、状态切换与混合，骨骼、3D和其他后端分别验收。

<a id="runtime.project_animation_controls"></a>
### 行为驱动项目动画播放、暂停、停止与跳转

`runtime.project_animation_controls` · 运行后端与演进 · 源码交付

入口：新建项目动画控制脚本→普通TXT保存→场景行为绑定→组装构建／运行→独立实际命令记录与双来源→Godot工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **显式时钟Rust动画transport与严格ABI回执**；纯状态转换、单调时间和明确播放语义；相同Rust入口由CLI与WASM复用，旧动画接口保持。 | 4 / 4 / 4 / 2 | [docs/test-results/project-animation-controls/README\.md](../docs/test-results/project-animation-controls/README.md)、[docs/test-results/project-animation-controls/summary\.json](../docs/test-results/project-animation-controls/summary.json)、[docs/test-results/project-animation-controls/app-check-final\.log](../docs/test-results/project-animation-controls/app-check-final.log) |
| 可移植 JS 语义 | **中立项目动画账本、协议读取与观察查询**；只保存实际执行回执；冻结双来源、Rust重算、访问生命周期和协议5预算独立于画面及Godot对象。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-controls/README\.md](../docs/test-results/project-animation-controls/README.md)、[docs/test-results/project-animation-controls/summary\.json](../docs/test-results/project-animation-controls/summary.json)、[docs/test-results/project-animation-controls/app-check-final\.log](../docs/test-results/project-animation-controls/app-check-final.log) |
| 执行后端 | **Godot项目动画队列、安全点桥与宿主协议选择**；访问绑定队列和上一命令时钟起点、事件／声音顺序、失败撤销、协议4／5生成与ZIP脚本清单各自核验。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-controls/README\.md](../docs/test-results/project-animation-controls/README.md)、[docs/test-results/project-animation-controls/summary\.json](../docs/test-results/project-animation-controls/summary.json)、[docs/test-results/project-animation-controls/app-check-final\.log](../docs/test-results/project-animation-controls/app-check-final.log) |
| 可移植 JS 语义 | **通用项目动画脚本起始内容与普通创建交接**；起始内容只准备普通TXT草稿，复用既有类型与正文路径；保存登记、首次绑定和实际执行分别拥有权限。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-controls/README\.md](../docs/test-results/project-animation-controls/README.md)、[docs/test-results/project-animation-controls/summary\.json](../docs/test-results/project-animation-controls/summary.json)、[docs/test-results/project-animation-controls/app-check-final\.log](../docs/test-results/project-animation-controls/app-check-final.log) |
| 交互与渲染 | **独立项目动画执行记录与双来源导航视图**；独立只读回执列表、场景／播放头时间、三语筛选与来源票据；不取得播放器、网络命令或作者写权限。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-controls/README\.md](../docs/test-results/project-animation-controls/README.md)、[docs/test-results/project-animation-controls/summary\.json](../docs/test-results/project-animation-controls/summary.json)、[docs/test-results/project-animation-controls/app-check-final\.log](../docs/test-results/project-animation-controls/app-check-final.log) |

平台：Linux本机HTTP与Chrome中英日390px；Rust CLI／实际WASM及Godot4.7.2无头分别验证、未发布或更新安装；Android、Windows/macOS、Bevy及独立游戏发行未验收。边界：当前访问的整份场景动画由play_animation／pause_animation／stop_animation／seek_animation控制；不选择单轨、命名片段或其他场景。行为端口不暴露视觉节点、资源路径或时钟权限，返回true仅表示排队受理。；Rust新增可选sceneAnimation.transport及独立marker，作者schema1／2、四通道／等分图集与旧采样ABI保持。纯状态绑定sceneObjectId，显式单调场景时间允许0至MAX_SAFE_INTEGER；null状态从场景t0自动播放，先推进再按同刻顺序执行命令。；play从当前位置继续，位于非循环末尾时从零重播；pause保持播放头，stop回零并停止，seek限定在声明时长内且暂停，循环末端归零。非循环自然完成独立于场景关闭；仅改变动画，不冻结逻辑演员、声音、行为或项目时间。；Godot0.14.0仅在含动画的项目组装启用project.animation-control、协议5与生成清单6；无动画组装仍生成协议4，旧单场景文件／协议保持。宿主按冻结build后端协议选择reader，旧独立ZIP保留自身代码，当前指纹变化后的缓存须按既有核验规则处理。；行为_ready期间请求先入队，等动画和项目完成初始化后在安全点执行；事件、声音、动画依次排空，随后才离场或结束。每运行256次受理、64条待执行，非法请求、失败、旧访问或无动画场景明确拒绝，不转移到后来访问。；后端每帧从上一命令保存的时钟与播放头重新计算，避免逐帧浮点累计与Rust回执验证漂移；末端舍入、长场景时钟和同刻命令已覆盖。执行失败不发成功回执；离场结束视觉生命周期，重入重新自动播放。；中立协议5动画命令由Rust对冻结声明重算，核对序号、访问／场景／行为身份及完整状态，失败不污染账本。保存Rust状态而不是累计后端舍入；行为与动画来源分别来自冻结计划，wire不能注入路径或范围。；独立project.animationCommands保存最多256条已执行命令，场景时间与播放头分开；只读面板支持筛选、三语、任务清空和双方来源导航，不声称实时画面、GPU或播放器状态。协议5观察DTO单列40MiB预算，旧1–4形状与预算保持。；通用godot-project-animation起始内容只创建普通TXT草稿，可使用现有任意文档类型和自定义正文目录；取消／审阅不写入，普通保存登记后才进入已有首次行为流程，不新增脚本专用类型或自动绑定事务。；Chrome四组15图验证起始内容审阅、普通保存、真实组装运行四回执、双方来源及三语390px；独立HTTP两种正文目录验证保存到首次绑定，真实Godot分别验证控制、重入、失败／预算、声音事件顺序与ZIP异地运行。各证据是分段工作流，不拼接为单一空工程全GUI交付或安装验收。；不包含动画混合、状态机、骨骼、播放速率、逐轨控制、关键帧事件、3D、Bevy视觉或控制重放；版本0.1.6和22模块43项声明能力保持，当前只属于工作树。；0.1.6后新增事件动画starter复用普通TXT与行为参数：收到匹配事件先select再play、每次归零，空clip选整份；就绪不改默认自动播放。未知片段拒绝且不继续play；无项目或旧端口缺select则不订阅，退出清理。每次触发占两条已有动画请求，不增加预算／去抖／无限缓冲；仍为共享场景播放头，非状态机或混合。；上述0.1.6后增量已纳入0.1.7源码提交。旧开发证据及评分理由保留当时范围，未增加安装或设备验收。；0.1.7后自然完成通知另登记runtime.project_animation_completion：新生成含动画项目p7／清单8／Godot0.16.0，旧协议和专题证据保留；不改本功能旧评分为新设备验收。。

下一步：自然完成到下一片段已以独立功能接入；继续推进声明式状态转换、混合、受保护引用及其他引擎动画。

<a id="scene.animation_clips"></a>
### 命名动画片段编辑、采样与行为选择

`scene.animation_clips` · 运行后端与演进 · 源码交付

入口：动画片段字段→可选查看保存态行为参数使用位置／只读原文→完整审阅与普通保存→示意／场景双预览→行为文本参数按片段名称选入UUID→脚本选择→项目执行回执与三来源→Godot工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **共享Rust片段声明、局部采样与显式选择transport**；Rust纯规则与独立marker，CLI和WASM一致，未引入DOM、后端或资源读取。 本轮复核整段比例缩放后既有编辑/片段/保存或Godot取样职责，保留旧评分；普通保存与运行协议不变。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-clips/README\.md](../docs/test-results/scene-animation-clips/README.md)、[docs/test-results/scene-animation-clips/summary\.json](../docs/test-results/scene-animation-clips/summary.json)、[docs/test-results/scene-animation-clips/preservation\.json](../docs/test-results/scene-animation-clips/preservation.json) |
| 可移植 JS 语义 | **片段原文保真提案与冻结来源计划**；纯提案和计划不写盘，不借UI时钟实现片段；宿主来源与普通保存复用。 本轮复核整段比例缩放后既有编辑/片段/保存或Godot取样职责，保留旧评分；普通保存与运行协议不变。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-clips/README\.md](../docs/test-results/scene-animation-clips/README.md)、[docs/test-results/scene-animation-clips/summary\.json](../docs/test-results/scene-animation-clips/summary.json)、[docs/test-results/scene-animation-clips/preservation\.json](../docs/test-results/scene-animation-clips/preservation.json) |
| 交互与渲染 | **独立片段字段与双预览选择**；片段表单、播放器与两处渲染分别负责字段、时间和样本；UI仍依赖现有编辑器宿主，未做第二GUI实现。 本轮追加独立usage端口与只读原文子组件，查询不改提案、普通草稿或播放状态；旧评分保留。 本轮复核整段比例缩放后既有编辑/片段/保存或Godot取样职责，保留旧评分；普通保存与运行协议不变。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-clips/README\.md](../docs/test-results/scene-animation-clips/README.md)、[docs/test-results/scene-animation-clips/summary\.json](../docs/test-results/scene-animation-clips/summary.json)、[docs/test-results/scene-animation-clips/preservation\.json](../docs/test-results/scene-animation-clips/preservation.json) |
| 可移植 JS 语义 | **版本化片段回执、观察与脚本起始内容**；协议桥接独立于线帧宿主；来源从冻结计划导出，只读观察不获得执行权，普通脚本草稿不自动绑定。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-clips/README\.md](../docs/test-results/scene-animation-clips/README.md)、[docs/test-results/scene-animation-clips/summary\.json](../docs/test-results/scene-animation-clips/summary.json)、[docs/test-results/scene-animation-clips/preservation\.json](../docs/test-results/scene-animation-clips/preservation.json) |
| 执行后端 | **Godot片段队列、访问时钟与显式交付库存**；Godot包装层和独立队列消费中立计划，旧输出保留；尚无第二动画后端来验证相同中间层。 本轮通过可编辑事件动画starter组合既有订阅及select/play端口；复核原职责，保持旧评分，不新增协议或后端实现。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-clips/README\.md](../docs/test-results/scene-animation-clips/README.md)、[docs/test-results/scene-animation-clips/summary\.json](../docs/test-results/scene-animation-clips/summary.json)、[docs/test-results/scene-animation-clips/preservation\.json](../docs/test-results/scene-animation-clips/preservation.json) |
| 可移植 JS 语义 | **动画片段使用位置与参数原文品牌**；当前保存态动画和关联行为严格捕获；完整UUID文本匹配保持作者参数顺序，精确原文只接受本目录自己的匹配对象，不推断删除许可。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-usage/README\.md](../docs/test-results/scene-animation-usage/README.md)、[docs/test-results/scene-animation-usage/summary\.json](../docs/test-results/scene-animation-usage/summary.json)、[docs/test-results/scene-animation-usage/preservation\.json](../docs/test-results/scene-animation-usage/preservation.json) |
| 本机服务与适配 | **动画片段使用位置的World观察与认证端口**；一致World快照解析唯一双向animation/behavior关系，分离128KiB动画和32KiB行为预算；作者认证no-store读取不执行脚本、读素材或要求完整构建。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-usage/README\.md](../docs/test-results/scene-animation-usage/README.md)、[docs/test-results/scene-animation-usage/summary\.json](../docs/test-results/scene-animation-usage/summary.json)、[docs/test-results/scene-animation-usage/preservation\.json](../docs/test-results/scene-animation-usage/preservation.json) |
| 交互与渲染 | **独立动画片段使用面板与原文定位**；片段字段发出查看请求，独立面板拥有查询、匹配和已保存只读原文；父编辑器保留字段/审阅/播放/普通保存职责，来源/能力/片段变化撤销旧结果。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-usage/README\.md](../docs/test-results/scene-animation-usage/README.md)、[docs/test-results/scene-animation-usage/summary\.json](../docs/test-results/scene-animation-usage/summary.json)、[docs/test-results/scene-animation-usage/preservation\.json](../docs/test-results/scene-animation-usage/preservation.json) |

平台：Linux本机HTTP／Chrome中英日390px；共享Rust CLI／WASM及Godot4.7.2无头分段验证、未发布安装；Android、Windows/macOS、Bevy动画与独立游戏发行未验收。边界：作者schema3内嵌0–32个有稳定UUID的命名时间窗口，名称、起止及loop独立；原轨道与素材共享，可重叠，删除最后片段不降级。旧作者schema1／2保持。；Rust独立clips marker、sampleClip与clipTransport管理选择和局部时钟；只对选定窗口循环一次，原曲线绝对位置采样，避免整份loop把非循环片段终点绕回零。旧sample／四字段transport精确形状保留。；原文提案保留BOM／换行和未修改字段；新增根clips与同ID叶编辑，不把旧轨道全量重排。子组件只持有字段，父表单审阅后仅应用普通草稿，普通保存仍拥有持久写权限。；编辑示意和已保存场景各自提供完整动画／片段选择，切换暂停至局部0秒，滑条使用片段时长；共享player调Rust而不裁剪关键帧或代替Canvas。；select_animation_clip(id|null)归零并暂停，既有play/pause/stop/seek作用当前范围；访问重入默认整份自动播放。同帧选择后seek在排空时检查新范围，命令数量和生命周期沿项目控制边界。；作者schema3使用animation-plan2和animation.clips2d；含schema3项目为Godot适配器0.15／protocol6／清单7，混合旧动画只接受null选择；旧动画项目protocol5、无动画protocol4及生成文件保留。；线帧只含命令和五字段状态，片段名称／范围／源位置由冻结计划派生。中立账本显式按版本检查选择连续性、固定来源和局部范围；只读观察增加片段回源，不能控制播放或写文档。；内置片段starter使用普通TXT保存与行为绑定；UUID是普通字符串，没有静态引用保护或自动删除迁移。旧控制starter补has_method保护，缺端口不会调用未知方法。；Chrome作者与双预览、Godot原生队列／窗口范围取样、服务重启和ZIP迁移分别留证，不拼成空工程全GUI或安装验收；不包含混合、状态机、播放速率、骨骼、3D或Bevy动画。；本轮行为表单可主动读取已保存动画片段并显式填入任意string参数，选项暂选不修改原文；普通审阅和Save之后由已有脚本读取编号。Chrome保存与实际Godot播放分段验收，旧schema和空clips给出空目录且不升级。；本轮可按当前表单片段编号查同场景已关联保存行为中的完整UUID字符串，精确定位该次保存快照；查询/刷新/语言切换不改字段、审阅或播放器。来源、能力、片段移除及会话变化撤销旧结果。脚本正文、其他场景和未保存行为不在查询范围；无匹配不证明可删除，移除不自动更新参数或迁移引用。；0.1.6后新增事件动画starter复用普通TXT与行为参数：收到匹配事件先select再play、每次归零，空clip选整份；就绪不改默认自动播放。未知片段拒绝且不继续play；无项目或旧端口缺select则不订阅，退出清理。每次触发占两条已有动画请求，不增加预算／去抖／无限缓冲；仍为共享场景播放头，非状态机或混合。；0.1.6后提供独立目标时长操作：基于当前合法完整表单，经Rust同比缩放总时长、所有关键帧和片段边界；保持数值/身份/顺序/loop，相同目标完全不动。不同时间因精度重合、越界或预算非法则整次拒绝。只改本地字段，重新检查审阅后沿普通草稿/Save；旧core缺marker仅禁用此操作。；上述0.1.6后增量已纳入0.1.7源码提交。旧开发证据及评分理由保留当时范围，未增加安装或设备验收。；0.1.7后自然完成通知另登记runtime.project_animation_completion：新生成含动画项目p7／清单8／Godot0.16.0，旧协议和专题证据保留；不改本功能旧评分为新设备验收。。

下一步：自然完成到下一片段已以独立功能接入；继续推进声明式状态转换、混合、受保护引用及其他引擎动画。

<a id="runtime.project_animation_completion"></a>
### 动画自然完成订阅、片段衔接与独立观察

`runtime.project_animation_completion` · 运行后端与演进 · 源码交付

入口：普通衔接脚本保存→两个片段UUID参数→项目运行→自然完成／安全点投递→下一片段→完成来源定位→工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **独立动画完成账本、自然结束准入与查询**；独立完成／投递DTO与Rust复核，不从命令UI猜自然结束。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-completion/README\.md](../docs/test-results/project-animation-completion/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 执行后端 | **Godot自然完成订阅、锁存与安全点调度**；冻结来源和访问内有界回调，捕捉与投递分开，后续意图取消旧通知。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-completion/README\.md](../docs/test-results/project-animation-completion/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立完成记录及冻结三来源观察**；只读完成列表、三语筛选及三来源，保留独立命令观察。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-completion/README\.md](../docs/test-results/project-animation-completion/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **通用项目动画脚本起始内容与普通创建交接**；新增普通衔接starter，旧12份内容保持；沿普通草稿／Save及现片段参数目录。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-completion/README\.md](../docs/test-results/project-animation-completion/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 本机服务与适配 | **node-execution-backends\.mjs / node-project-build\.mjs：可信注册、输出与冻结编排**；新动画p7严格准入，无动画p4与旧冻结库存分别验证，生成文件显式交付。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-completion/README\.md](../docs/test-results/project-animation-completion/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 共享 Rust 核心 | **共享Rust片段声明、局部采样与显式选择transport**；复用未改变的Rust显式时钟transport核验自然完成；本轮没有重跑原生Rust全量或改变ABI。 | 4 / 3 / 3 / 2 | [docs/test-results/project-animation-completion/README\.md](../docs/test-results/project-animation-completion/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |

平台：Linux本机HTTP与真实Chrome三语390px；Godot4.7.2无头、0.1.7之后工作树，未更新安装；不推断Android、Windows/macOS或图形设备验收。边界：作者schema1/2/3、Rust ABI和现有命令契约保持；新增protocol7自然完成和独立delivery，来源来自冻结动画／片段，接收者才有行为origin，不伪造event-publish发布者。；Rust现有command:null推进验证playing→finished；非loop到末尾一次，seek末尾、pause、stop、select与loop不发完成，replay可再完成。完成记录使用实际观察时刻。；完成序号320、64pending、1024deliveries、64活动订阅／1024累计token；有界、顺序、访问身份、稳定来源与失败原子检查。新动画命令或待离场/结束使旧回调skipped，订阅仍可用于后续轮次。；新含动画Godot项目为适配器0.16.0、protocol7、清单8；无动画p4生成和旧p1-6观察／旧库存准入保持。独立Scene2D生成范围保持，Bevy拒绝动画。；普通starter finished_clip_id/next_clip_id为String，空表示完整动画。复用通用片段picker、普通审阅与Save；只订阅不自动启动，匹配完成后select/play，仍共享场景播放头和原命令预算。；独立完成UI只读展示pending/handled/skipped与三类来源，原命令面板不变成实时状态；语言/筛选/来源会话与宿主权限分别守护。；本轮分段验证：HTTP保存到实际Godot；Chrome普通脚本创建与预置运行样例观察；后端自然结束/取消/重入/失败/预算及ZIP。各段不拼成单次空工程全GUI，也不等于安装验收。；上述0.1.7后增量已收录0.1.8源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：状态表脚本生成及再次编辑见authoring.animation_state_script，事件载荷条件见authoring.animation_state_conditions；混合、逐实例播放头、骨骼及其他后端分别推进。

<a id="authoring.animation_state_script"></a>
### 动画状态表与普通控制脚本生成

`authoring.animation_state_script` · 内容与作者工具 · 源码交付

入口：新建状态表脚本→普通TXT保存→重新打开声明→转换/参数差异/完整源码审阅→应用草稿与保存→项目运行与交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **中立动画状态表Rust检查和可选桥**；状态及转换规则、缺失/重复引用、预算与稳定索引。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-table/README\.md](../docs/test-results/animation-state-table/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **中立动画状态表Rust检查和可选桥**；严格请求和可选marker，核对原生回包并冻结，不用JS规则降级替代。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-table/README\.md](../docs/test-results/animation-state-table/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **状态表到普通Godot源码发射器**；GDScript发射器只消费中立索引结果，不耦合UI/文件/运行任务。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-table/README\.md](../docs/test-results/animation-state-table/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立状态转换表格与精确脚本草稿交接**；表格拥有局部输入，父窗口拥有审阅与受守护的普通草稿交接。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-table/README\.md](../docs/test-results/animation-state-table/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **通用项目动画脚本起始内容与普通创建交接**；脚本作者品牌新增固定生成器路径，旧13个static starter字节保持。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-table/README\.md](../docs/test-results/animation-state-table/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 工程定义与格式 | **状态表版本声明与完整生成源码比对**；声明与源码同TXT迁移，不建立旁置权威。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-reedit/README\.md](../docs/test-results/animation-state-reedit/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **状态表版本声明与完整生成源码比对**；只检查版本化声明与固定生成结果，不解析执行任意GDS。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-reedit/README\.md](../docs/test-results/animation-state-reedit/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **既有脚本来源约束与再生成提案**；创建绑定来源的只读提案；应用时再核对摘要/表/源码。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-reedit/README\.md](../docs/test-results/animation-state-reedit/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立状态表原文宿主与普通草稿交接**；来源宿主隔离新建权限，仅改当前草稿。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-reedit/README\.md](../docs/test-results/animation-state-reedit/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **状态表重开与前后源码审阅视图**；独立局部表格与审阅；普通Save和行为绑定各自负责。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-reedit/README\.md](../docs/test-results/animation-state-reedit/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |

平台：Linux HTTP编辑器与Chrome中英日390px、Godot4.7.2无头与工程ZIP；未更新安装。边界：Rust只规范化最多16状态/64边/32事件，不持有场景、素材或运行权限；可选marker不改变旧ABI。；状态key生成固定clip_前缀的普通字符串参数，现有片段picker负责显式选入；生成窗口不验证场景片段归属。；UI局部稳定行身份保持改名引用；删已引用状态留下缺失，重建同名不自动接回。完整预览和普通草稿品牌核对当前表单及编辑会话。；独立Godot发射器复用p7事件/自然完成和select/play，两请求都受理后更新逻辑状态；不冒充已执行快照，无匹配忽略，显式self边重播。；初始状态会播放；每场景共享一根播放头，未做多控制器仲裁、每实例动画、条件/层次/混合。；新生成TXT在短标题后的第二行携带版本声明；固定Godot v1发射器整文重建检查，手改/未知版本/无声明旧脚本不自动表格重写。BOM与统一LF/CRLF保持。；独立品牌提案绑定当前原文/基线/会话；源宿主仅改内存草稿，普通Save保存同文件。参数增删明确审阅，不自动迁移已有行为。；源码工作树，Chrome从已绑定夹具的脚本重编辑/保存到同来源实际运行，HTTP双布局和独立Godot/ZIP另验；不外推空工程全GUI或安装。；上述0.1.7后增量已收录0.1.8源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：当前静态状态图和字段定位见authoring.animation_state_graph，参数修复与登记使用位置继续独立；事件载荷条件已接通，运行中转换观察、实例播放头/混合/其他后端分别推进。

<a id="authoring.script_parameter_interface"></a>
### 保存态脚本参数接口与当前绑定显式修复

`authoring.script_parameter_interface` · 内容与作者工具 · 源码交付

入口：保存状态表变化→打开行为绑定→接口提示/补齐/旧参数更名保值→检查与普通草稿/保存→运行和工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **通用脚本标量接口捕获与表单差异**；脚本参数接口是保存态源码的派生注解，没有第二份持久权威。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-parameter-bindings/README\.md](../docs/test-results/animation-parameter-bindings/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **通用脚本标量接口捕获与表单差异**；严格标量契约与表单差异，不依赖UI或具体源语言。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-parameter-bindings/README\.md](../docs/test-results/animation-parameter-bindings/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **版本化源码provider参数发现**；固定源码provider只委托已验证codec，不执行任意GDS。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-parameter-bindings/README\.md](../docs/test-results/animation-parameter-bindings/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 本机服务与适配 | **只读行为选项、登记依赖与摘要核对**；同一作者快照输出可选注解，原依赖摘要负责失效。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-parameter-bindings/README\.md](../docs/test-results/animation-parameter-bindings/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立参数提示、缺失补齐与显式更名视图**；暂选与显式行修改，普通审阅保存分别负责。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-parameter-bindings/README\.md](../docs/test-results/animation-parameter-bindings/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立文档来源与内存草稿应用宿主**；草稿应用在外部guard后重新验证来源。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-parameter-bindings/README\.md](../docs/test-results/animation-parameter-bindings/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |

平台：Linux HTTP与Chrome中英日390px、Godot4.7.2无头/异地ZIP；安装及Android未验收。边界：通用有界标量契约与表单差异检查、源码provider和UI分别维护；仅完整匹配声明的Godot状态表TXT提供接口。；只读同World快照来源，现有脚本摘要纳入普通依赖复核；可选注解缺省或不可用不影响普通参数编辑。；补齐只添缺失默认值；作者显式选择同类型缺失名称再更名保值，拒绝覆盖和重复。不自动删旧值或跨绑定迁移。；空clip参数播放完整动画；UUID格式提示不验证目标存在，不提供静态删除保护或任意脚本推断。；沿已有提案、来源宿主、普通草稿与Save；取消检查后新捕获来源，防同步切文档误写；22模块/43能力、运行协议和安装保持。；实际Chrome从已准备改名脚本的旧绑定出发修复与普通保存；源码双目录保存、Godot/ZIP分别验证，不外推空工程全GUI。；上述0.1.7后增量已收录0.1.8源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：已登记跨绑定使用位置见script.usage；明确批量修复计划、更多声明provider、运行中状态观察分别推进，保持作者显式应用。

<a id="script.usage"></a>
### 保存态脚本跨绑定使用位置与精确原文导航

`script.usage` · 内容与作者工具 · 源码交付

入口：已保存TXT→查看脚本使用位置→跨场景登记引用与绑定→只读原文快照→主编辑器定位→显式修复与普通保存→刷新查询

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **脚本使用目录、绑定枚举与精确来源品牌**；使用位置来自保存态已登记关系与正文，没有额外持久权威或全局未使用承诺。 | 4 / 4 / 3 / 2 | [docs/test-results/script-usage/README\.md](../docs/test-results/script-usage/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **脚本使用目录、绑定枚举与精确来源品牌**；纯严格目录、绑定枚举与精确来源品牌，不依赖脚本语言、运行核心或UI。 | 4 / 4 / 3 / 2 | [docs/test-results/script-usage/README\.md](../docs/test-results/script-usage/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 本机服务与适配 | **同World快照的脚本已登记引用查询**；只读同World快照并按整个响应预算交付，不扫描未登记文件或执行脚本。 | 4 / 4 / 3 / 2 | [docs/test-results/script-usage/README\.md](../docs/test-results/script-usage/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **脚本使用位置来源守护与普通导航交接**；可选读取能力绑定当前来源，目标复核后沿普通导航和未保存保护交接。 | 4 / 4 / 3 / 2 | [docs/test-results/script-usage/README\.md](../docs/test-results/script-usage/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立脚本使用位置窗口与脚本模块组合**；窗口独立查询、选择、展示和关闭；明确修复继续由既有行为表单及普通保存负责。 | 4 / 4 / 3 / 2 | [docs/test-results/script-usage/README\.md](../docs/test-results/script-usage/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |

平台：Linux HTTP与Chrome中英日390px、源码双目录工作流；本轮无新Godot、安装或Android验收。边界：范围是当前工程已登记、以非part-of关系指向脚本UUID的文档；普通GDScript、Rust和状态表脚本均可查询，不解释动态源码或补找未登记依赖。；同一次World快照提供有界正文目录；有效行为按implementation.sourceObjectId精确枚举每个绑定，保留类型化参数和/bindings/N来源范围。；实际绑定、仅引用未绑定、普通文档、无效行为、损坏JSON和缺失来源分别显示；无结果不构成未使用或可安全删除证明。；私有目录、精确原文快照和导航品牌分离；五字段来源、保存基线、能力代数及目标身份/版本/内容复核防止过期导航。；未保存TXT可按保存基线查询；原文导航沿普通未保存确认，取消保留草稿。窗口交接与目标文档加载分开守护，普通Save仍独占保存。；独立纯域、只读服务、来源宿主和三语窗口；可选服务缺失不影响旧脚本功能。128文档/每份128KiB/响应2MiB超限整次拒绝，不截断当完整。；Chrome跨场景定位、刷新和取消及双目录显式参数修复/保存已验收；本轮不改作者格式、Rust ABI、生成代码、运行协议或安装，22模块/43能力保持。；上述0.1.7后增量已收录0.1.8源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：明确的批量修复计划、更多声明provider和运行中状态观察分别推进；保持作者逐项审阅，不自动跨文档迁移。

<a id="authoring.animation_state_graph"></a>
### 当前动画状态表的静态转换图与字段定位

`authoring.animation_state_graph` · 内容与作者工具 · 源码交付

入口：新建或重编辑状态表→展开当前声明图→选择状态/转换→定位字段→原有源码审阅/草稿/普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Rust已验证状态表的只读图投影与有限布局**；消费既有Rust索引得到图及有限布局，没有另一份语义权威。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-graph/README\.md](../docs/test-results/animation-state-graph/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立状态图选择与表单字段定位视图**；选择、展开与文字定位只属于视图，不获得编辑或保存权限。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-graph/README\.md](../docs/test-results/animation-state-graph/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立状态转换表格与精确脚本草稿交接**；共享表单的稳定行定位和生命周期，不改变创建/重编辑审阅边界。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-graph/README\.md](../docs/test-results/animation-state-graph/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |

平台：Linux HTTP与Chrome中英日390px、本轮未新增原生引擎、安装或Android验收。边界：复用已有Rust准入与稳定索引；图投影和有限布局只读，不复制语义规则、不保存布局、不发射脚本。；保留初始非首项、孤立节点、自循环、反向边和全部转换下标；同端点连线合并不合并触发语义。；共享表单内独立视图覆盖创建与重编辑，选择/折叠/字段定位不调用作者onChange，不撤已有源码审阅。；无效表格清除旧合法图，核心不可用不作前端规则回退；渲染、表格及行身份守护旧定位按钮。；SVG和可键盘操作文字列表并行，三语窄屏保留状态/转换精确文字；静态声明不等于运行中状态、片段可用性或可达性证明。；来源宿主、作者格式、生成器版本、Rust/WASM、后端协议和安装保持；22模块/43项声明能力不变。；上述0.1.7后增量已收录0.1.8源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：事件载荷条件已接通，运行中的转换观察、图上编辑与布局保存分别设计；每实例播放头及混合保持独立。

<a id="authoring.animation_state_conditions"></a>
### 动画事件转换的有类型载荷条件

`authoring.animation_state_conditions` · 内容与作者工具 · 源码交付

入口：事件转换→条件类型/运算符/值→Rust检查→v2源码审阅→普通保存→Godot运行与工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **事件载荷条件Rust检查与求值、严格可选桥**；中立条件及有条件表规则、精确标量求值。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-conditions/README\.md](../docs/test-results/animation-state-conditions/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **事件载荷条件Rust检查与求值、严格可选桥**；请求及回执对应检查、可选能力和新旧准入选择。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-conditions/README\.md](../docs/test-results/animation-state-conditions/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 可移植 JS 语义 | **保留v1的条件状态表Godot v2发射器**；已验证IR到固定Godot文本，无作者代码执行或改写。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-conditions/README\.md](../docs/test-results/animation-state-conditions/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 工程定义与格式 | **状态表版本声明与完整生成源码比对**；v1/v2声明与完整字节绑定，移除最后条件显式恢复v1。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-conditions/README\.md](../docs/test-results/animation-state-conditions/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **每条事件转换的独立条件输入控件**；原始输入、三语说明与类型明确的局部控件。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-conditions/README\.md](../docs/test-results/animation-state-conditions/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |
| 交互与渲染 | **独立状态转换表格与精确脚本草稿交接**；共用表格、条件能力撤销和源码审阅生命周期。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-conditions/README\.md](../docs/test-results/animation-state-conditions/README.md)、[docs/RELEASE\_0\.1\.8\.md](../docs/RELEASE_0.1.8.md)、[docs/test-results/release-0\.1\.8/preflight\.json](../docs/test-results/release-0.1.8/preflight.json) |

平台：Linux Rust/WASM/HTTP与Chrome中英日390px、Linux Godot4.7.2无头与独立ZIP、本轮未新增安装、Android或Bevy动画验收。边界：condition属于event trigger；有限boolean/number/string，严格类型，精确f64，不匹配忽略事件。；旧v1表操作与发射器保持，新独立可选Rustmarker和统一准入facade；无JS语义求值降级。；带条件固定源码使用v2，完整源码64KiB；BOM/CRLF保留，手改或未知版本仍不能按表重写。；独立条件输入控件保留原始未完成值；无效表清图、条件编辑撤销审阅，草稿和普通Save保持分离。；条件不产生行为绑定参数，不增加运行端口；单场景播放头、唯一from/event规则保持，无分支优先级或任意表达式。；Godot数值阈值用8LE字节，字符串按UTF8/base64比较；原生NUL表示限制另记，不声称全字符端到端往返。；上述0.1.7后增量已收录0.1.8源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：平面组合已由authoring.animation_condition_groups独立接入；求值证据、每实例播放头和混合分别设计。

<a id="authoring.animation_state_branches"></a>
### 动画事件有序条件分支与兜底

`authoring.animation_state_branches` · 内容与作者工具 · 源码交付

入口：显式分支模式→顺序与条件→Rust准入→v3完整源码审阅→普通保存→Godot与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **显式有序事件组Rust规则与独立可选桥**；中立有序组准入、条件复用与索引。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-branches/README\.md](../docs/test-results/animation-state-branches/README.md)、[docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |
| 可移植 JS 语义 | **显式有序事件组Rust规则与独立可选桥**；完整模式/顺序/条件回执与可选能力检查。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-branches/README\.md](../docs/test-results/animation-state-branches/README.md)、[docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |
| 可移植 JS 语义 | **保持旧字节的有序分支Godot v3发射器**；固定源码按首个匹配执行，匹配后失败不继续兜底。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-branches/README\.md](../docs/test-results/animation-state-branches/README.md)、[docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |
| 工程定义与格式 | **状态表版本声明与完整生成源码比对**；v3声明与整文再生绑定、旧版本字节保护。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-branches/README\.md](../docs/test-results/animation-state-branches/README.md)、[docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |
| 交互与渲染 | **独立状态转换表格与精确脚本草稿交接**；模式与稳定行重排、父审阅守护及普通保存。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-branches/README\.md](../docs/test-results/animation-state-branches/README.md)、[docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |

平台：Linux Rust/WASM/HTTP与Chrome中英日390px、Linux Godot4.7.2无头与独立ZIP、本轮未更新安装或验收Android/Bevy动画。边界：顶层eventSelection:firstMatch显式选择，按同起点/同事件列表顺序执行首个匹配，条件失败继续；可选无条件兜底必须在组末。；默认旧唯一事件规则保持；关闭模式不自动删边；completed仍唯一，状态/事件/转换数量及预算保持。；独立Rust可选能力与严格回执，固定v3发射器及整文codec分离，旧v1/v2源码字节保持。；重排保留行身份与条件缓冲，作者变更撤销审阅；图只读定位，应用仍只修改草稿，普通保存拥有持久化。；只组合现有Godot项目端口，不改变protocol7/适配器0.16.0/清单8；共享播放头、NUL限制及运行预算沿用。；上述0.1.8后增量已收录0.1.9源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：平面组合已由authoring.animation_condition_groups独立接入；求值证据、每实例播放头和混合分别设计。

<a id="runtime.project_animation_state_snapshots"></a>
### 动画状态控制器退出快照与冻结来源

`runtime.project_animation_state_snapshots` · 执行与验证 · 源码交付

入口：冻结源码与绑定→退出前实例采样→严格协议→只读观察→绑定或脚本来源

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **冻结控制器目录与动画状态快照契约**；按冻结计划解释实际状态，不信任进程来源或自由文本。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/project-animation-state-entries/README\.md](../docs/test-results/project-animation-state-entries/README.md)、[docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md) |
| 执行后端 | **Godot控制器实例采样与独立工程库存**；退出前实例字段采样、版本选择与完整工程交付。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/project-animation-state-entries/README\.md](../docs/test-results/project-animation-state-entries/README.md)、[docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md) |
| 交互与渲染 | **只读动画状态快照面板与双来源导航**；状态与执行回执分别呈现，隔离筛选和来源导航。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-state-snapshot/README\.md](../docs/test-results/project-animation-state-snapshot/README.md)、[docs/test-results/project-animation-state-entries/README\.md](../docs/test-results/project-animation-state-entries/README.md)、[docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md) |

平台：Linux HTTP/Chrome中英日390px、Linux Godot4.7.2无头及独立ZIP、未更新安装或验证Android/Bevy动画。边界：仅完整源码验证的v1/v2/v3控制器，新构建采用protocol8/适配器0.17.0/清单9；普通动画p7和无动画p4保持。；离场、结束与报错中止清理前读取实际字段；同脚本多绑定、同片段不同状态分别保存，不从执行命令猜测。；脚本已接受状态与已执行命令分开；每访问至多一批，64批/2048控制器，强制结束允许未采集。；进程只提供冻结身份、索引和片段；reader核对来源与退出边界，UI仅显示和导航，不改作者文件。；旧协议1–7读取、作者生成器和Rust/WASM保持；无实时转换图、断点、独立播放头或混合。；上述0.1.8后增量已收录0.1.9源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：逐次成功进入已由runtime.project_animation_state_entries接入；触发原因、失败分支、共享状态条件及每实例播放头另行定义。

<a id="runtime.project_animation_state_entries"></a>
### 动画状态逐次进入记录与冻结来源

`runtime.project_animation_state_entries` · 执行与验证 · 源码交付

入口：冻结作者脚本→独立实例包装→成功进入上报→严格记录→来源导航

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **动画状态进入契约与冻结来源交叉验证**；独立记录成功进入，严格验证身份和来源，不猜测触发原因。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-state-entries/README\.md](../docs/test-results/project-animation-state-entries/README.md)、[docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |
| 执行后端 | **Godot成功进入包装与完整工程交付**；可审计包装读取实际字段，保留作者源码与完整工程交付。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-state-entries/README\.md](../docs/test-results/project-animation-state-entries/README.md)、[docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |
| 交互与渲染 | **逐条进入记录面板与双来源导航**；逐条进入与执行回执分开，独立筛选并复用来源宿主。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-state-entries/README\.md](../docs/test-results/project-animation-state-entries/README.md)、[docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md)、[docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md) |

平台：Linux HTTP/Chrome中英日390px、Linux Godot4.7.2无头及独立ZIP、未更新安装或验证Android/Bevy动画。边界：仅完整识别v1/v2/v3控制器的新项目采用protocol9/适配器0.18.0/清单10，旧协议1–8继续读取。；作者源码字节不变，独立子类读取实际字段；初始/切换/同状态重启逐次保留，不从片段反推状态。；已接受请求与已执行命令分开，128次进入受原256请求预算限制，错误或强制结束不补造。；严格核验当前访问、绑定、实例、状态、片段与来源；包装层内部诊断不伪造作者行号。；p9生成文件1024、资源128、清单1152和ZIP1154条目预算一致；其他项目保留旧限制。；不推断触发原因、失败分支、条件求值或实时状态图；22模块/43能力、Rust/WASM保持。；上述0.1.8后增量已收录0.1.9源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：真实触发入口由runtime.project_animation_state_entry_triggers独立接入；条件逐项求值、未进入分支、实时图和每实例播放头仍分别推进。

<a id="runtime.project_animation_state_review"></a>
### 按控制器与场景访问回看状态记录

`runtime.project_animation_state_review` · 执行与验证 · 源码交付

入口：完整p9观察→严格只读投影→选择一次进入→前后记录/后续命令/离场采样→来源

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **严格动画历史回看模型与访问分组**；品牌模型集中分组和证据查询，不增加因果推断或执行权。 | 4 / 4 / 4 / 2 | [docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md)、[docs/test-results/release-0\.1\.9/preflight\.json](../docs/test-results/release-0.1.9/preflight.json) |
| 交互与渲染 | **控制器历史回看与既有来源宿主**；逐条选择与证据对照，复用来源和会话端口，独立于平铺搜索。 | 4 / 4 / 4 / 2 | [docs/test-results/project-animation-state-review/README\.md](../docs/test-results/project-animation-state-review/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md)、[docs/test-results/release-0\.1\.9/preflight\.json](../docs/test-results/release-0.1.9/preflight.json) |

平台：Linux HTTP/Chrome中英日390px、Linux Godot4.7.2无头产生真实观察、未更新安装或验证Android/Bevy动画。边界：只读复用完整p9 DTO，按visitIndex/sceneId/bindingId分组，不混用多绑定或访问重入。；保留同帧与同状态重复；后续命令按同组及截止序号筛出，不归因为该次进入执行成功。；离场快照属于本次访问最后采样，不冒充历史所选时刻或实时状态。；追加与三语保留选择和焦点；替换所选记录或新会话撤销，来源仍有独立票据。；平铺搜索不裁剪控制器完整顺序；没有读取当前作者表格去推断运行图。；protocol9/适配器0.18.0/库存10及作者/Rust/WASM/后端源码保持；无因果、断点、视觉重播或混合。；上述0.1.8后增量已收录0.1.9源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：真实触发入口由runtime.project_animation_state_entry_triggers独立接入；条件逐项求值、未进入分支、实时图和每实例播放头仍分别推进。

<a id="authoring.animation_shared_state_conditions"></a>
### 动画事件转换读取项目共享状态

`authoring.animation_shared_state_conditions` · 内容与作者工具 · 源码交付

入口：选择共享状态来源/键→Rust准入→v4整文审阅→普通保存→事件时读取→运行观察/ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **动画条件来源Rust规则与独立桥**；中立来源声明、条件复用和完整预算。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md)、[docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md) |
| 可移植 JS 语义 | **动画条件来源Rust规则与独立桥**；新旧入口隔离、完整回执来源与可选能力验真。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md)、[docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md) |
| 可移植 JS 语义 | **共享状态读取Godot v4源码发射器**；从准入IR生成事件时读取，匹配后失败不继续尝试。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md)、[docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md) |
| 工程定义与格式 | **状态表版本声明与完整生成源码比对**；v4特征与源码再生绑定，旧版本字节兼容。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md)、[docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md) |
| 交互与渲染 | **动画条件来源输入与新旧能力审阅**；选择来源与键，保留缓冲，图/审阅/普通保存各自守护。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-shared-state-conditions/README\.md](../docs/test-results/animation-shared-state-conditions/README.md)、[docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md) |

平台：Linux Rust/WASM与HTTP/Chrome中英日390px、Linux Godot4.7.2无头及独立工程ZIP、未更新安装或验证Android/Bevy动画。边界：可选condition.selector={kind:projectState,key}；无selector仍读取事件载荷，有序分支可混用。；独立Rust可选能力验证原表与索引IR，非法selector不回退；旧直接入口拒绝新字段。；键与共享状态存储约束一致，缺键和跨类型连ne也不匹配，false/0/空串不是缺失。；在事件回调交付时读取当前值；发布只冻结载荷，写值本身不触发转换。；v4完整再生验真；v1-v3文件/输出兼容，移除新来源可显式恢复旧版本。；原始输入、三语、审阅/草稿/普通保存分离；静态图不读取运行状态。；protocol9/Godot0.18.0/库存10保持；没有求值轨迹、表达式、自动转换或每实例播放头。；上述0.1.8后增量已收录0.1.9源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：平面组合已由authoring.animation_condition_groups独立接入；求值证据、每实例播放头和混合分别设计。

<a id="authoring.animation_condition_groups"></a>
### 动画事件转换组合条件

`authoring.animation_condition_groups` · 内容与作者工具 · 源码交付

入口：全部/任一满足→1–8项→Rust准入→v5审阅保存→Godot短路读取→观察/交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **动画条件组合Rust规则与独立桥**；平面组合与旧规则复用，保留完整结构和逐叶预算。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md)、[docs/test-results/release-0\.1\.9/preflight\.json](../docs/test-results/release-0.1.9/preflight.json) |
| 可移植 JS 语义 | **动画条件组合Rust规则与独立桥**；新旧入口隔离和逐项回执绑定，不执行条件。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md)、[docs/test-results/release-0\.1\.9/preflight\.json](../docs/test-results/release-0.1.9/preflight.json) |
| 可移植 JS 语义 | **动画组合条件Godot v5发射器**；按序短路，事件交付时读取达到的叶子。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md)、[docs/test-results/release-0\.1\.9/preflight\.json](../docs/test-results/release-0.1.9/preflight.json) |
| 工程定义与格式 | **状态表版本声明与完整生成源码比对**；源码封套绑定真实组合特征，旧版本字节兼容。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md)、[docs/test-results/release-0\.1\.9/preflight\.json](../docs/test-results/release-0.1.9/preflight.json) |
| 交互与渲染 | **动画组合列表与审阅界面**；稳定条件列表、独立缓冲、三语与明确审阅保存。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-condition-groups/README\.md](../docs/test-results/animation-condition-groups/README.md)、[docs/RELEASE\_0\.1\.9\.md](../docs/RELEASE_0.1.9.md)、[docs/test-results/release-0\.1\.9/preflight\.json](../docs/test-results/release-0.1.9/preflight.json) |

平台：Linux Rust/WASM与HTTP/Chrome中英日390px、Linux Godot4.7.2无头及独立工程ZIP、未更新安装或验证Android/Bevy动画。边界：condition={combine:all|any,conditions:[scalar,...]}；1–8项，不支持嵌套，单项组保留v5。；叶子复用严格载荷或共享状态比较；缺键和跨类型连ne也不匹配。；按作者顺序短路，仅在实际执行到叶子时读取共享状态；写状态本身不触发转换。；可混用标量、有序分支和末尾无条件兜底；匹配转换失败不再尝试。；独立Rust marker与完整回执，32KiB预算逐叶计数字；旧入口/封套拒绝组。；单条件与组缓冲独立、叶子节点稳定，编辑撤销审阅，普通保存才写作者文件。；完整源码64KiB及BOM/CRLF保持，v1-v4生成器和protocol9/Godot0.18.0/库存10保持。；上述0.1.8后增量已收录0.1.9源码。旧开发证据、评分与当时理由保留，不增加安装或设备验收。。

下一步：逐项求值证据、每实例独立播放头和Bevy动画分别接入。

<a id="runtime.project_animation_state_entry_triggers"></a>
### 动画成功进入的真实回调来源

`runtime.project_animation_state_entry_triggers` · 执行与验证 · 源码交付

入口：实际派发作用域→成功进入→严格消息关联→列表/控制器回看→来源与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **动画进入来源严格关联与只读证据**；独立域复用p9校验，集中身份、顺序与回调结果约束，界面不推导因果。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-entry-triggers/README\.md](../docs/test-results/animation-entry-triggers/README.md)、[docs/test-results/animation-entry-triggers/summary\.json](../docs/test-results/animation-entry-triggers/summary.json)、[docs/test-results/animation-entry-triggers/review\.json](../docs/test-results/animation-entry-triggers/review.json) |
| 执行后端 | **Godot实际回调作用域与版本化工程**；实际派发负责来源，包装负责采集，适配器负责指纹、清单与完整交付；保留作者字节。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-entry-triggers/README\.md](../docs/test-results/animation-entry-triggers/README.md)、[docs/test-results/animation-entry-triggers/summary\.json](../docs/test-results/animation-entry-triggers/summary.json)、[docs/test-results/animation-entry-triggers/review\.json](../docs/test-results/animation-entry-triggers/review.json) |
| 交互与渲染 | **状态来源三语投影与历史回看**；仅消费已验证记录，按访问／绑定选择和导航，不触发运行或修改作者文件。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-entry-triggers/README\.md](../docs/test-results/animation-entry-triggers/README.md)、[docs/test-results/animation-entry-triggers/summary\.json](../docs/test-results/animation-entry-triggers/summary.json)、[docs/test-results/animation-entry-triggers/review\.json](../docs/test-results/animation-entry-triggers/review.json) |

平台：Linux Node/HTTP与Chrome中英日390px、Linux Godot4.7.2无头与独立ZIP、未发布安装或验证Android/Bevy动画。边界：四种真实入口：首次初始化回调、事件、自然完成与直接进入；消息／完成序号和订阅身份来自实际派发。；固定wrapper继承严格识别的v1–v5作者源码，原五发射器与旧p9采集文件原字节保持。；事件／完成仅关联已验证对应recipient；pending必须队头、事件撤销永久生效，完成skipped不误解释为撤销。；成功进入仍是请求已接受，队列执行、完成回执、末态与所选记录分别保存；失败或取消不补造处理结果。；独立p10／Godot0.19.0／清单11；普通动画p7、无动画p4、旧协议1–9和旧清单读取保持。；旧p9显示来源未记录，完整query不以当前作者源码推断历史；来源与三语界面独立。；不记录具体转换边、条件逐项结果、未匹配分支或实时图；22模块／43系统能力与Rust/WASM保持。；上述0.1.9后增量已纳入0.2.0源码版本。旧开发证据、评分与理由保留；本轮未提交推送或更新安装。。

下一步：条件求值与未进入分支、每实例播放头和混合、Bevy动画各自定义契约。

<a id="runtime.project_event_review"></a>
### 事件投递与动画进入回看

`runtime.project_event_review` · 执行与验证 · 源码交付

入口：项目事件→逐订阅结果→确证动画进入→控制器历史→冻结来源

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **事件投递与动画进入只读关联**；纯关联模型复用严格完整运行准入，序号身份关联与UI渲染独立。 | 4 / 4 / 4 / 2 | [docs/test-results/project-event-review/README\.md](../docs/test-results/project-event-review/README.md)、[docs/test-results/project-event-review/summary\.json](../docs/test-results/project-event-review/summary.json)、[docs/test-results/project-event-review/preservation\.json](../docs/test-results/project-event-review/preservation.json) |
| 交互与渲染 | **事件回看与控制器宿主端口**；独立组件负责选择和交互；宿主协调来源与控制器历史，不持有运行权或写入作者数据。 | 4 / 4 / 4 / 2 | [docs/test-results/project-event-review/README\.md](../docs/test-results/project-event-review/README.md)、[docs/test-results/project-event-review/summary\.json](../docs/test-results/project-event-review/summary.json)、[docs/test-results/project-event-review/preservation\.json](../docs/test-results/project-event-review/preservation.json) |

平台：Linux Node/HTTP与Chrome中英日390px、Linux Godot4.7.2实际运行记录、未发布安装或验证Android/Bevy动画。边界：完整项目运行准入后构造独立冻结品牌模型，p3–p10事件可回看。；p10仅按eventSequence和subscriptionId关联实际event来源进入；旧协议明确不可关联。；投递状态和动画进入分别显示；pending可已有进入，handled无进入不推断条件失败。；初始化、直接进入、自然完成不与事件混配；同名、共享脚本、跨访问仍按完整身份。；事件/控制器组件通过构建宿主端口连接，筛选、语言、追加记录保留各自选择与焦点。；来源导航守护运行、访问、选择、身份和编辑器草稿变化；不改变运行或文件。；协议、Godot适配器、作者格式、Rust/WASM及22模块／43系统能力保持。；上述0.1.9后增量已纳入0.2.0源码版本。旧开发证据、评分与理由保留；本轮未提交推送或更新安装。。

下一步：逐项条件求值、未进入原因、每实例播放头和混合仍需各自运行契约。

<a id="authoring.animation_state_event_preview"></a>
### 动画状态表手动事件试算

`authoring.animation_state_event_preview` · 内容与作者工具 · 源码交付

入口：当前有效表→手动状态/事件/共享样本→Rust逐叶比较→有序短路→定位转换字段

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **手动事件候选与短路试算**；纯编排复用Rust整表准入和叶比较，只有固定手动样本，无宿主或后端权限。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-event-preview/README\.md](../docs/test-results/animation-state-event-preview/README.md)、[docs/test-results/animation-state-event-preview/summary\.json](../docs/test-results/animation-state-event-preview/summary.json)、[docs/test-results/animation-state-event-preview/preservation\.json](../docs/test-results/animation-state-event-preview/preservation.json) |
| 交互与渲染 | **事件试算面板与作者宿主**；独立视图持有样本和结果，宿主只提供当前表及定位端口；不更改审阅或保存。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-event-preview/README\.md](../docs/test-results/animation-state-event-preview/README.md)、[docs/test-results/animation-state-event-preview/summary\.json](../docs/test-results/animation-state-event-preview/summary.json)、[docs/test-results/animation-state-event-preview/preservation\.json](../docs/test-results/animation-state-event-preview/preservation.json) |

平台：Linux Node/HTTP与Chrome中英日390px、Linux Godot4.7.2原始v1–v5脚本实际输入对照、未发布安装或验证Android/Bevy动画。边界：完整当前表准入后生成冻结品牌模型；手动输入全部校验，含未读取共享键。；标量比较复用既有Rust能力；JS只编排有序候选、all/any短路及结果。；缺键与类型不匹配连ne也不匹配；未求值叶不产生实际值或匹配结果。；共享样本同键固定值；试算假定所选控制器状态，不模拟失活、进入失败或脚本副作用。；独立视图与表格宿主端口对接新建/重编辑；样本不入作者表、审阅签名、onChange或保存。；表/样本/会话/能力变更撤销结果与定位，折叠不读表，语言保留输入焦点。；Godot NUL构造会替换或截断，原始手动值与实际引擎值分别验证；不声称所有字符串完整往返。；作者生成器、Rust/WASM、后端/协议10及22模块43能力保持；不读取或伪造运行求值轨迹。；上述0.1.9后增量已纳入0.2.0源码版本。旧开发证据、评分与理由保留；本轮未提交推送或更新安装。。

下一步：真实运行逐项条件值、未进入原因、每实例播放头、混合与Bevy动画分别接入。

<a id="authoring.animation_state_trial_sequence"></a>
### 动画事件与完成转换连续手动试算

`authoring.animation_state_trial_sequence` · 内容与作者工具 · 源码交付

入口：当前有效表→预览样本→显式采用→事件/假定完成→步骤详情/撤回

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **不可变手动试算序列**；复用原单事件规则，序列/待采用身份与纯完成投影独立于UI和运行。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-trial-sequence/README\.md](../docs/test-results/animation-state-trial-sequence/README.md)、[docs/test-results/animation-state-trial-sequence/summary\.json](../docs/test-results/animation-state-trial-sequence/summary.json)、[docs/test-results/animation-state-trial-sequence/preservation\.json](../docs/test-results/animation-state-trial-sequence/preservation.json) |
| 交互与渲染 | **连续试算交互与步骤回看**；局部输入、显式采用、原始缓冲撤回和按需详情，无作者写入权限。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-trial-sequence/README\.md](../docs/test-results/animation-state-trial-sequence/README.md)、[docs/test-results/animation-state-trial-sequence/summary\.json](../docs/test-results/animation-state-trial-sequence/summary.json)、[docs/test-results/animation-state-trial-sequence/preservation\.json](../docs/test-results/animation-state-trial-sequence/preservation.json) |

平台：Linux Node/HTTP与Chrome中英日390px、Linux Godot4.7.2原始v1–v5脚本和实际工程运行、未发布安装或验证Android/Bevy动画。边界：独立冻结品牌序列复用原事件试算和Rust比较；一次仅求值新步骤。；完成样本只投影当前状态完成边，明确假设控制器有效且所选片段通知已送达，不模拟播放器。；试算不推进，显式记录才采用预测目标；无匹配保持状态，自环保留独立一步。；待采用结果绑定精确前序身份，撤回/截取前缀生成新身份，旧结果不能附到新分支。；32步与64KiB规范化样本预算仅限制记录，满后仍能单次试算，拒绝不会损失旧路径。；UI保留原始输入缓冲、只读历史和详情；手动跳状态/真实表变化清路径，样本修改不改历史。；采用/撤回/清空不入作者表、onChange或源码审阅签名，历史无采用旧结果权限。；作者生成器、Rust/WASM、后端/协议10及22模块43能力保持；不提供真实条件轨迹或进入成功证明。；上述0.1.9后增量已纳入0.2.0源码版本。旧开发证据、评分与理由保留；本轮未提交推送或更新安装。。

下一步：真实运行逐项求值、失败转换原因、每实例播放头、混合及Bevy动画仍分别定义。

<a id="authoring.animation_state_trial_case"></a>
### 可复用动画手动试算用例

`authoring.animation_state_trial_case` · 内容与作者工具 · 源码交付

入口：已记录路径→JSON下载→独立导入→当前表重跑→手动预期对照

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **有界手动试算用例契约与重跑**；完整文件准入、冻结品牌、手动预期和旧序列求值复用。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-trial-case/README\.md](../docs/test-results/animation-state-trial-case/README.md)、[docs/test-results/animation-state-trial-case/summary\.json](../docs/test-results/animation-state-trial-case/summary.json)、[docs/test-results/animation-state-trial-case/preservation\.json](../docs/test-results/animation-state-trial-case/preservation.json) |
| 交互与渲染 | **独立用例文件与回放面板**；文件与报告持有独立会话，父表格/源码/手动路径只读。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-trial-case/README\.md](../docs/test-results/animation-state-trial-case/README.md)、[docs/test-results/animation-state-trial-case/summary\.json](../docs/test-results/animation-state-trial-case/summary.json)、[docs/test-results/animation-state-trial-case/preservation\.json](../docs/test-results/animation-state-trial-case/preservation.json) |

平台：Linux Node/HTTP与Chrome中英日390px、Linux Godot4.7.2原保存态工程运行、未发布安装或验证Android/Bevy动画。边界：独立格式只保存初始状态、规范化输入和手动预期，1–32步/64KiB输入/128KiB文本。；create/parse产生冻结品牌；完整文件先准入，拒绝重复键、额外字段、伪造对象和矛盾无转换期望。；期望只比较目标状态与选中转换有无，自环与未命中分开，同目标分支不承诺相同。；当前表重跑复用原序列与Rust比较，首个不符停止，剩余步骤actual/result为空。；缺少初始状态独立报错，已删除预期目标保留并报告不符；每步共享样本独立。；文件导入只载入，显式Run才重跑，不改手动路径、pending、源码审阅或作者onChange。；表变化清旧报告但保留用例，关闭/reset清会话；文件错误原子保留旧值，迟到读取不能跨折叠/会话生效。；无工程自动登记、运行断言、后端/Rust/WASM/协议变更，预测用例不证明引擎运行成功。；上述0.1.9后增量已纳入0.2.0源码版本。旧开发证据、评分与理由保留；本轮未提交推送或更新安装。。

下一步：工程用例资产登记、真实逐项条件轨迹、运行断言、每实例播放头及其他后端分别定义。

<a id="authoring.animation_state_trial_case_editor"></a>
### 内置手动试算用例JSON编辑

`authoring.animation_state_trial_case_editor` · 内容与作者工具 · 源码交付

入口：当前路径或载入用例→JSON草稿→检查→应用/取消→重跑→载入用例导出

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **独立用例JSON编辑与父宿主接收**；编辑缓冲/检查票据与载入对象分开，父层同步应用，复用既有核心准入。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-trial-case-editor/README\.md](../docs/test-results/animation-state-trial-case-editor/README.md)、[docs/test-results/animation-state-trial-case-editor/summary\.json](../docs/test-results/animation-state-trial-case-editor/summary.json)、[docs/test-results/animation-state-trial-case-editor/preservation\.json](../docs/test-results/animation-state-trial-case-editor/preservation.json) |

平台：Linux Node/HTTP与Chrome中英日390px、Linux Godot4.7.2原保存态工程运行、未发布安装或验证Android/Bevy动画。边界：独立编辑组件只持有JSON缓冲和检查品牌，复用原用例parse/serialize，不增加核心格式或运行协议。；从当前路径创建先进入草稿，应用前不替换载入用例；取消保留原用例和仍有效报告。；检查与应用分开；输入revision/文本/会话失效撤销旧候选，非法或超限输入原样保留。；应用同步原子替换loaded并清报告，仍需显式重跑；不自动修改预期来适配结果。；编辑期间暂停冲突文件和运行操作，先前文件读取撤销；loaded与manual path两种导出各自读取品牌。；不依赖作者formGeneration，普通表编辑保留JSON草稿；fold保留文本但撤销检查，reset/close清会话。；三语保留textarea身份/选区，Escape只取消子编辑且尊重IME；无字符maxlength截断。；不更改作者source/onChange/当前手动路径，未接入工程资产登记或真实运行断言。；上述0.1.9后增量已纳入0.2.0源码版本。旧开发证据、评分与理由保留；本轮未提交推送或更新安装。。

下一步：结构化用例字段、工程登记、实际求值跟踪与运行断言分别推进。

<a id="authoring.animation_state_bindings"></a>
### 当前行为绑定的状态与动画片段配置

`authoring.animation_state_bindings` · 内容与作者工具 · 源码交付

入口：已保存严格状态脚本→当前行为绑定→读取本场景片段→按状态选择→应用参数表→全文审阅/普通保存→既有Godot运行

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **严格状态片段描述与当前参数合并审阅**；严格已保存声明映射与纯参数行合并，目录品牌先验，不读文件或执行脚本。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-state-bindings/browser-authoring-1792813246200/browser\.json](../docs/test-results/animation-state-bindings/browser-authoring-1792813246200/browser.json)、[docs/test-results/animation-state-bindings/README\.md](../docs/test-results/animation-state-bindings/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md) |
| 本机服务与适配 | **只读行为选项、登记依赖与摘要核对**；复用既有只读行为目录与来源修订，新增可选映射元数据，不取得普通保存权。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-bindings/browser-authoring-1792813246200/browser\.json](../docs/test-results/animation-state-bindings/browser-authoring-1792813246200/browser.json)、[docs/test-results/animation-state-bindings/README\.md](../docs/test-results/animation-state-bindings/README.md)、[scripts/tests/animation-state-bindings\.test\.mjs](../scripts/tests/animation-state-bindings.test.mjs) |
| 交互与渲染 | **独立状态片段选择与普通行为草稿宿主**；辅助选择只以同步应用回交当前表单，继续原检查/审阅/草稿/Save链。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-state-bindings/browser-authoring-1792813246200/browser\.json](../docs/test-results/animation-state-bindings/browser-authoring-1792813246200/browser.json)、[docs/test-results/animation-state-bindings/README\.md](../docs/test-results/animation-state-bindings/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md) |

平台：Linux本机服务、Node领域/HTTP与Chrome中英日390px、真实Godot4.7.2无头读取GUI保存的绑定；本轮未更新安装或验收Android/Bevy动画。边界：0.2.0之后工作树增量，仅针对当前单个行为绑定；新纯模型、可选目录元数据与独立选择视图，不增加系统模块、Rust/WASM、作者格式、后端或运行协议。；仅从完整匹配内置v1–v5生成文本的已保存GDScript发现状态、clip参数名和完成边；复用原严格声明读取，手改/未知版本/可选核心不可用时不猜测脚本，普通参数编辑仍保持。；状态映射描述最多16状态，绑定参数仍限32行；源目录仅增加可选animationStateBindings，现有parameterContract与依赖修订语义保持，无脚本执行或源码泄露。；纯review只消费严格描述、已准入动画目录和当前参数行；按稳定clip UUID选择本场景命名片段，空值表示完整动画。未知参数值与顺序保留，缺失状态行显式应用时补齐。；重复目标参数、错误参数类型、非法或缺失片段、无动画及行预算阻止应用；明确重新选择可修正坏字符串。完成边使用循环命名片段只提示警告；完整动画循环设置无目录依据时不猜。；下拉选择和局部重置只改变辅助视图；点击应用才修改当前参数表，随后仍需普通检查、完整原文审阅、应用草稿及Save。取消选择或取消本地参数变更均不改作者文件。；绑定、脚本、实例、参数、会话与忙态持有独立票据；观察到失效后永久撤销，迟到读取不得复活。应用前再次读取完整动画目录，变化或失败不写参数表；语言刷新保留选项节点、焦点与选择。；真实Chrome在临时工程执行选择、重置、两层取消、三语390px和普通保存；保存只修改目标行为清单。随后既有p10 Godot得到idle→attack→idle、事件来源和自然完成回执，作者其他字节保持。；此验证不构成新运行能力、实体游戏窗口、安装包或设备验收；没有跨绑定批量迁移、受保护引用、自动脚本改写或跨文件事务。；上述开发增量已纳入0.2.1源码交付。原开发证据、评分与理由保留；本机安装仍为0.2.0，本次不制作安装包、标签或GitHub Release。。

下一步：继续设计片段删除/更名的引用影响与明确修复、多绑定配置工作流及运行条件诊断；其他后端与安装端分别验收。

<a id="scene.animation_instance_preview"></a>
### 已保存场景的独立实例动画预览

`scene.animation_instance_preview` · 场景与构建 · 源码交付

入口：已保存场景快照→按实例预览→选择实例/片段→独立播放/暂停/跳转→局部停止或全部恢复静态

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **保存态独立实例播放会话与原子视觉层**；封装独立目标时钟/原子会话，消费既有Rust结果；视觉层完整核验后才交给渲染。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-instance-preview/browser-1792814726419/browser\.json](../docs/test-results/scene-animation-instance-preview/browser-1792814726419/browser.json)、[docs/test-results/scene-animation-instance-preview/README\.md](../docs/test-results/scene-animation-instance-preview/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md) |
| 交互与渲染 | **独立实例动画控件与场景预览范围接线**；只持有保存态预览会话、单RAF和选择控件；父面板持有范围、Canvas与布局入口。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-animation-instance-preview/browser-1792814726419/browser\.json](../docs/test-results/scene-animation-instance-preview/browser-1792814726419/browser.json)、[docs/test-results/scene-animation-instance-preview/README\.md](../docs/test-results/scene-animation-instance-preview/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md) |
| 共享 Rust 核心 | **共享Rust片段声明、局部采样与显式选择transport**；复用现有目标无关的Rust transport和命名片段采样，JS只提供按实例分组的冻结轨道。 | 4 / 4 / 4 / 2 | [docs/test-results/scene-animation-instance-preview/browser-1792814726419/browser\.json](../docs/test-results/scene-animation-instance-preview/browser-1792814726419/browser.json)、[docs/test-results/scene-animation-instance-preview/README\.md](../docs/test-results/scene-animation-instance-preview/README.md)、[scripts/tests/scene-animation-instance-playback\.test\.mjs](../scripts/tests/scene-animation-instance-playback.test.mjs) |

平台：Linux本机服务、Node共享领域与真实Chrome中英日390px、保存态Canvas图形预览；未更新安装、Android或原生Godot/Bevy实例播放。边界：0.2.0之后工作树增量，沿现有场景预览能力增加独立实例会话、独立控件及视觉层；22模块/43能力、作者动画v1–v3、状态脚本v1–v5、Rust/WASM及项目运行协议保持。；只接收既有品牌且ready的保存态动画目录；完整场景/动画来源修订与snapshotId固定在会话中。草稿、配方、伪造目录或跨来源身份不能变成此保存态能力。；以轨道instanceId分组，每场景最多32个动画实例；即使共享同一对象定义、图片或片段UUID，仍分别持有clip/phase/position和active。时钟由宿主显式推进，0–86400秒单调。；初始全部静态；选择、播放、暂停和跳转只改变目标实例控制，已播放兄弟按同一宿主时刻自然推进。暂停保持画面，停止恢复该实例静态，全部停止保留片段选择；自然到尾和重播独立。；每实例过滤原有轨道后复用既有Rust inspect/sample/transport；命名片段和整段null兼容保持。没有JS插值、曲线复制、作者参数改写、后台自动播放或运行事件推断。；每次操作先完成全部目标推进和采样才提交；非法目标/命令/时间、第二目标采样失败或核心不可用都不提交部分会话。快照冻结且逐实例保留原Rust局部时间、finished和sprite grid。；独立视图以owner/generation取消迟到RAF；范围切换、隐藏、来源刷新和关闭撤销旧会话；浏览器后台在最后绘制帧暂停。三语切换保实例/片段/位置与焦点；全部恢复静态后解除布局锁。；Canvas对整层各实例sample原子准入后替换视觉变换，标签、对象列表和作者逻辑位置不变。整场景旧预览继续默认可用，两种范围互斥，不把多个局部时间合并为虚构场景时间。；真实Chrome用临时工程核对同定义两实例的独立片段/像素、单实例停止、自然完成与另一实例循环、三语390px、后台暂停、迟到回调和作者字节保持；未构建或启动行为/声音/物理。；本切片不是运行时独立playhead、动画状态机实际驱动或新后端能力。旧Godot场景共享播放头、完成投递与回执语义保持，正式实例运行需另行设计target所有权与协议。；上述开发增量已纳入0.2.1源码交付。原开发证据、评分与理由保留；本机安装仍为0.2.0，本次不制作安装包、标签或GitHub Release。。

下一步：将独立目标所有权、轨道归属和完成投递接入正式运行中间层，保留旧共享场景播放语义；先验证同片段多实例，再分别接入状态控制器和后端。

<a id="runtime.project_animation_instances"></a>
### 逐实例动画创作、正式运行与目标回执

`runtime.project_animation_instances` · 场景与构建 · 源码交付

入口：动画播放范围→审阅与普通保存→项目组装构建→绑定端口独立播放→目标完成/进入观察→生成工程ZIP迁移

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **动画运行范围声明、Rust准入与WASM回执**；声明范围属于作者schema4与冻结动画子计划3，不由UI或origin暗中决定。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-instance-runtime/README\.md](../docs/test-results/animation-instance-runtime/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 共享 Rust 核心 | **动画运行范围声明、Rust准入与WASM回执**；Rust负责schema4准入和原采样/transport规则；WASM桥只门禁能力并验完整回执。 | 4 / 4 / 4 / 2 | [docs/test-results/animation-instance-runtime/README\.md](../docs/test-results/animation-instance-runtime/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 交互与渲染 | **播放范围保真提案与显式作者编辑**；视图仅编辑运行范围并发起完整提案；作者持久化继续既有普通保存。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-instance-runtime/README\.md](../docs/test-results/animation-instance-runtime/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 执行后端 | **Godot逐目标播放、完成队列与登记端口**；Godot将冻结绑定端口映射到明确目标，各目标独立transport和完成投递。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-instance-runtime/README\.md](../docs/test-results/animation-instance-runtime/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 可移植 JS 语义 | **协议11目标、锚点与来源读取契约**；完整验证目标帧和冻结来源，按目标复核完成锚点，保持旧协议读取语义。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-instance-runtime/README\.md](../docs/test-results/animation-instance-runtime/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 交互与渲染 | **逐目标回执展示与既有只读回看接线**；观察层显式展示目标及双序号并复用只读回看/来源票据，不把来源当目标。 | 4 / 3 / 3 / 2 | [docs/test-results/animation-instance-runtime/README\.md](../docs/test-results/animation-instance-runtime/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 构建与分发 | **实例能力准入、清单12与完整生成工程交付**；条件选择协议与清单，完整校验生成依赖、目标归属并复用现有ZIP交付。 | 4 / 4 / 3 / 2 | [docs/test-results/animation-instance-runtime/README\.md](../docs/test-results/animation-instance-runtime/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |

平台：Linux本机服务、Node/Rust/WASM与真实Chrome创作、真实Godot 4.7.2项目组装与ZIP异地运行；未更新已安装0.2.0、Android、Bevy或独立游戏发行。边界：用户明确批准后的0.2.0工作树增量。新增作者动画schema4与playbackScope scene/instance、动画子计划3及独立可选核心marker；旧作者v1–v3保持，打开或检查旧文档不会自动升级。；范围选择经完整Rust准入、原文提案、来源复核、显式应用草稿和普通Save；schema4保留命名片段，返回scene不降回旧格式。缺少新marker只阻止schema4操作，旧作者编辑保持。；Godot适配器0.20.0只为包含instance范围的项目生成协议11与清单12；无instance项目仍按原条件生成p4/p7/p10。单独场景的instance构建明确拒绝，已保存场景预览可独立使用。；命令与完成显式携带scene或instance目标；目标由冻结场景范围、轨道归属及已登记实际端口决定，读取器不把origin猜成target。多个绑定指向同一instance共享播放头，按队列执行顺序生效。；实例初始stopped，旧scene目标保留自动播放。选择、播放、暂停、停止和跳转仅作用于对应目标；每目标独立片段/时钟/自然完成，同帧多个目标完成合法。正式stop回到所选范围起点并采样首帧，不等同保存态预览移除覆盖后恢复静态。；命令仍使用有界全局连续序号；完成同时保留全局cutoff与目标最后已执行commandSequence。A目标的后续命令不撤销B目标完成；同目标命令撤销旧完成投递，不引入额外epoch或由队列位置推断因果。；Godot端口按实际对象ID与WeakRef登记冻结visit/binding/behavior；公开兼容字段被整份替换或局部篡改时拒绝动画调用并归原来源诊断，换场景撤销旧端口。该登记不把GDScript执行环境宣称为安全沙箱。；严格生成状态脚本v1–v5原字节保留，运行包装器复用目标端口；状态进入仍是绑定接受记录，与实际执行命令分开。p11完成回调可晚于捕获时刻，但必须保留同目标锚点；没有自身轨道的instance状态控制器在构建时给出诊断。；中立读取层完整验证冻结计划、目标、时间、来源、访问边界、全局预算和终止状态，非法帧原子拒绝。观察UI只显示已验证目标和完成锚点，事件/控制器回看保持只读，旧p1–p10读取不改成新语义。；清单12声明每场景范围、目标集合与控制器归属，完整包装器与运行继承链一并交付。三个新GD独立成文件，第四个目标场景模板注入生成场景；JS目标helper是宿主验证/指纹依赖，不是需随Godot工程分发的运行文件。；真实Godot覆盖同定义多实例、目标取消隔离、同帧完成、状态脚本和来源篡改；ZIP经验证后解压到独立目录，原作者与构建路径移走仍可导入/检查/运行，作者字节保持。浏览器创作、领域/接口、原生运行与迁移证据各按自身环境记录，不把这些组合成从空工程全GUI验收。；范围限2D项目组装与现有Godot适配器；不增加作者脚本格式、3D骨骼/混合/根运动、Bevy动画执行、安装升级或独立可执行游戏产物。已有0.2.0安装成绩不用于本切片交付评分。；上述开发增量已纳入0.2.1源码交付。原开发证据、评分与理由保留；本机安装仍为0.2.0，本次不制作安装包、标签或GitHub Release。。

下一步：继续按明确目标契约补齐动画创作与运行工作流；独立场景instance构建、其他引擎和设备安装需要各自能力声明及验收，不复用本次Godot成绩。

<a id="runtime.project_animation_target_review"></a>
### 按播放目标回看动画运行记录

`runtime.project_animation_target_review` · 执行与验证 · 源码交付

入口：完整p11观察→播放目标与场景访问→分别查看命令/自然完成→目标锚点命令→冻结来源

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **动画目标回看品牌模型与双序号索引**；纯领域模型复用完整p11准入，按显式目标及访问关联既有证据，不增加执行权、状态采样或因果推断。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-target-review/README\.md](../docs/test-results/project-animation-target-review/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 交互与渲染 | **动画目标回看独立视图与构建宿主端口**；独立组件持有选择、两类记录及来源票据；构建宿主连接平铺入口和冻结来源，不持有播放或作者写入端口。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-target-review/README\.md](../docs/test-results/project-animation-target-review/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |

平台：Linux Node领域、独立UI与构建宿主定向验证；实际Chrome/Godot验收见本轮报告、未更新安装或验收Android、Bevy及其他目标设备。边界：0.2.0之后工作树只读增量；仅消费完整准入的项目protocol11观察，不升级作者格式、项目协议、Godot适配器、清单或Rust/WASM。；create/query/find三个纯接口生成品牌冻结模型，按visitIndex、sceneId与显式target分组；只列已有命令或完成证据的目标，不声称完整实例清单。；同一目标的多个行为绑定共享回看组；不同实例即使共享对象定义、动画或片段也隔离，同场景重入按访问编号重新分组。命令来源实例不代替显式播放目标。；命令与完成分别保留各自全局序号，不按两个序号域合并成时间线；完成的targetCommandSequence只关联完整准入已验证的目标最后命令，commandSequence保留全部命令截止含义。；同时间、同全局截止的多个目标完成分别保留；整场景自动播放可以只有完成记录且目标锚点为0，对应anchorCommand为null，不补造命令。；独立目标回看经构建宿主从命令或完成列表打开，支持目标切换、完成锚点定位和关闭返回；平铺列表筛选不裁剪回看组，重复轮询、记录追加及语言切换保留有效选择与焦点。；命令来源、动画及片段声明、完成订阅来源保留精确身份；会话、访问、目标、记录身份、隐藏与编辑器草稿变化撤销异步来源票据，自身加载与无关追加不误撤销。；完成投递pending/handled/skipped与目标命令锚点分别显示；同步回调成功不保证后续命令已执行，历史播放位置不代表当前画面或实时播放头。；旧协议继续使用既有平铺观察，不伪造目标信息；不新增播放控制、单场景实例运行、视觉重播、条件因果推断或作者写入。验证与安装范围分别列在本轮报告。；上述开发增量已纳入0.2.1源码交付。原开发证据、评分与理由保留；本机安装仍为0.2.0，本次不制作安装包、标签或GitHub Release。。

下一步：真实目标当前状态采样、运行条件求值、视觉重播与其他引擎适配分别建立独立契约和验收。

<a id="build.animation_state_preflight"></a>
### 动画状态绑定构建前检查与原文修复

`build.animation_state_preflight` · 场景与构建 · 源码交付

入口：已保存项目组装→检查全部生成状态绑定→精确诊断→普通保存→重新计划/构建/运行

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **动画状态绑定纯预检与有界诊断**；纯数据接口持有生成声明/绑定与片段归属规则，领域输入安全脱离、诊断深冻结；不持有I/O或运行权。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-preflight/README\.md](../docs/test-results/project-animation-preflight/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 本机服务与适配 | **新构建快照预检与精确作者范围**；只在新作者快照路径调用并按观察内容定位，资源读取/工具/输出在其后；不修改冻结恢复或运行目录。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-preflight/README\.md](../docs/test-results/project-animation-preflight/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 交互与渲染 | **预检问题三语说明与原文跳转**；复用现有问题与来源端口，仅新增可理解的中英日原因和修复提示；普通编辑保存继续独立。 | 4 / 4 / 3 / 2 | [docs/test-results/project-animation-preflight/README\.md](../docs/test-results/project-animation-preflight/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |

平台：Linux Node领域、HTTP/CLI、真实Chrome中英日390px与Godot4.7.2、未更新安装、Android、Bevy或其他目标设备。边界：仅新建已保存项目组装快照；完整匹配已支持v1–v5生成状态源码才有静态判定权限，普通/手改/未知版本脚本保持运行时检查。；检查所有绑定和状态的参数类型/UUID、当前场景片段成员、场景动画存在及逐实例轨道目标；空参数选完整动画，循环片段合法。最多256条，超限明确计数，不引入警告阻断语义。；纯领域规则复用既有核心/源码契约；Node层从同次观察的身份/路径/修订生成精确JSON token范围，GUI/CLI和直接构建共用，先于资源、后端识别及输出。；诊断返回原文沿原草稿保护与普通Save，不修改作者源、不补造源范围、不提供持续引用保护、自动迁移或批量修复。；旧冻结计划复现和运行目录保持原语义；动态无效请求仍由引擎拒绝。作者格式、Rust ABI、协议、适配器和清单保持；工作树验收不代表安装发布。；上述开发增量已纳入0.2.1源码交付。原开发证据、评分与理由保留；本机安装仍为0.2.0，本次不制作安装包、标签或GitHub Release。。

下一步：持续引用影响、批量修复和运行条件轨迹分别定义；普通脚本静态分析与其他引擎需要独立provider和验收。

<a id="scene.physics2d"></a>
### 独立二维物理声明、原生碰撞与传感器事件

`scene.physics2d` · 场景与构建 · 源码交付

入口：普通JSON保存→双向引用登记→项目组装检查→原生角色/障碍/触发区→行为事件驱动动画→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Rust独立物理声明规则与可选桥接**；领域只认物理声明与有界参数，经独立可选核心入口供宿主复用；不依赖渲染、Godot节点或项目事件。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d/README\.md](../docs/test-results/scene-physics2d/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 可移植 JS 语义 | **保存态物理子计划、能力清单与执行准入**；把同次保存态来源解析为可冻结的物理子计划，能力与宿主准入保持显式；不运行引擎或改写作者数据。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d/README\.md](../docs/test-results/scene-physics2d/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 执行后端 | **Godot独立物理工程包装与原生身体运行**；仅在含物理的项目执行中包裹旧Godot生成器，原生身体接管逻辑根，保留视觉层与既有协议。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d/README\.md](../docs/test-results/scene-physics2d/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |
| 工程定义与格式 | **普通传感器行为起始源码与模板入口**；通过既有脚本模板、普通保存与行为绑定提供可审阅传感器源码；项目事件来源仍为行为，不新增物理协议来源。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d/README\.md](../docs/test-results/scene-physics2d/README.md)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md)、[docs/test-results/release-0\.2\.1/preflight\.json](../docs/test-results/release-0.2.1/preflight.json) |

平台：Linux Node/Rust/WASM中间层与Godot项目组装；实际Chrome、引擎与迁移范围见本轮报告、未更新安装、Android、Bevy、3D或其他目标设备。边界：0.2.0之后工作树增量，独立作者viento-scene-physics2d v1与物理子计划v1；Scene2D v2/v3、主核心ABI、作者动画格式和项目运行线协议保持。；通过普通object.create与两次relation.add登记：场景references用途physics2d选择唯一物理文档，物理文档references回场景。每步先审阅再保存，不宣称首次创建为单个原子事务；未选择的声明不改变旧场景计划。；Rust严格验证64KiB、1–128物理体、稳定且唯一的body/instance UUID、完整字段、box/circle形状、偏移和16位layer/mask；中立层继续检查保存态场景、实例成员、回链与来源修订。；static与sensor要求无输入且速度0；character复用现有实例controls/speed。碰撞尺寸由声明明确给出，不从图片、动画或设定类型推断，视觉层变换不改物理根与形状。；中立子计划按种类要求physics.bodies2d、physics.character2d、physics.sensors2d的实际子集；执行提供者和生成回执必须具备完整三项。能力、冻结清单与来源检查失败均先于工具和输出。；Godot独立包装器复用旧生成器，仅含物理的项目加入原生StaticBody2D、CharacterBody2D、Area2D和清单补充。角色以现有输入做move_and_collide，未声明物理的实例仍用旧移动路径；没有新增物理线协议。；碰撞根拥有内置角色移动，视觉动画保持独立子层。moving/idle表示输入运动意图，角色受阻时可仍为moving；普通用户脚本仍能操作引擎节点，不被宣称为隔离沙箱或任意脚本运动的自动仲裁器。；传感器起始脚本是普通可编辑GDScript行为，连接父Area2D的身体进入/离开，再通过自己的既有项目端口发布事件；来源属于真实行为绑定，载荷为接触实例UUID，离场断开信号，不伪造新物理发布来源。；错误保留物理文档身份、JSON属性路径和可验证的原文范围，沿普通编辑/保存修复后重新构建；静态预览与普通作者编辑不因物理构建失败被禁用。；旧无物理生成路径与冻结计划读取保持；执行适配器指纹变更后，已有托管工程再次执行或现行校验交付需重建，不能忽略旧执行凭据。独立已导出的Godot工程不依赖Studio宿主指纹。；首轮限2D项目组装与Godot，单场景构建和旧直接位置控制回放明确拒绝含物理工程。未提供动态刚体/重力/关节/材质、区域间触发、物理画布求解、专用碰撞编辑器或其他引擎；真实运行及迁移证据按报告单独列明。；上述开发增量已纳入0.2.1源码交付。原开发证据、评分与理由保留；本机安装仍为0.2.0，本次不制作安装包、标签或GitHub Release。。

下一步：继续建立运动意图与物理步的独立中间层、碰撞形状创作和传感器配置；Bevy、3D、动态刚体、跨引擎一致性及安装分别准入验收。

<a id="authoring.physics2d"></a>
### 已有二维物理声明的独立编辑与草稿交接

`authoring.physics2d` · 作者与编辑 · 源码交付

入口：打开已有物理JSON→编辑碰撞体与局部形状→检查完整原文→显式应用草稿→普通保存→项目检查

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **二维物理声明保真原文补丁与品牌审阅**；只将已验证声明变化投影为当前作者原文的有界补丁，Rust语义复用且不读取场景或宿主。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-editor/README\.md](../docs/test-results/scene-physics2d-editor/README.md)、[docs/test-results/scene-physics2d-editor/browser-1792828666896/browser\.json](../docs/test-results/scene-physics2d-editor/browser-1792828666896/browser.json)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md) |
| 可移植 JS 语义 | **物理原文来源守护与普通草稿交接**；source5和generation独立维护来源权威，最终重验后同步写普通草稿；主编辑器继续拥有保存。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-editor/README\.md](../docs/test-results/scene-physics2d-editor/README.md)、[docs/test-results/scene-physics2d-editor/browser-1792828666896/browser\.json](../docs/test-results/scene-physics2d-editor/browser-1792828666896/browser.json)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md) |
| 交互与渲染 | **独立物理表单、局部形状示意与系统装配**；独立表单和局部形状示意只消费声明及源端口；通过可选作者模块装配，不共享其他功能控制器。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-editor/README\.md](../docs/test-results/scene-physics2d-editor/README.md)、[docs/test-results/scene-physics2d-editor/browser-1792828666896/browser\.json](../docs/test-results/scene-physics2d-editor/browser-1792828666896/browser.json)、[docs/RELEASE\_0\.2\.1\.md](../docs/RELEASE_0.2.1.md) |

平台：Linux共享Rust/WASM、浏览器来源宿主与独立DOM界面；真实Chrome范围见本轮报告、未更新安装、Android或其他目标设备；后端沿既有物理运行路径。边界：0.2.0之后工作树新增org.viento.scene-physics2d模块和scene.authoring.physics2d能力，系统23模块44能力；只依赖文档模块，缺端口或关闭时旧装配保持。；只编辑已存在JSON的当前原文草稿，不创建文件/登记/关系，不新增HTTP服务。物理格式识别不是保存态对象登记证明，也不要求已有动画或声音。；当前草稿与保存基线分别绑定source5、摘要和会话；读取或应用中导航、文本/基线/版本改变、取消或核心不可用均撤销旧审阅，最后核对后同步写草稿，普通Save独立持有落盘权限。；Rust沿既有scenePhysics2D.inspect验证完整声明、64KiB预算、稳定唯一身份、1–128碰撞体和参数范围。JS只捕获数据与定位原文补丁，不提供物理规则或核心缺失时的语义替代。；既有场景和body身份保持，允许手填instanceUUID、调整种类/形状/偏移/16位层掩码、移除与追加碰撞体；已有碰撞体保留相对顺序，新碰撞体由crypto.randomUUID分配且不复用已保留身份，不能删除最后一体。；标量原位替换，形状切换限制于shape对象，结构修改限制于bodies数组；保留BOM、行尾、外层与未变字段字节，规范等价数字不制造修改。；表单临时字符串、所选碰撞体、检查结果和原文审阅彼此分离；任何实质表单变化使审批失效。三语切换保留字段与焦点，关闭/返回/Escape按表单脏状态确认，不覆盖之前已有草稿。；局部矩形/圆形示意只显示已准入声明的形状、偏移和原点，并统一缩放；不读取场景世界坐标、不执行碰撞求解、不影响渲染根或作者数值。；手填实例是否属于场景、场景是否选择该声明、双向关联及投影继承后的controls/speed继续由保存态build preflight判断；局部检查和示意不证明这些关系成立。；本切片不改变作者schema、Rust/WASM、Godot/Bevy适配器、运行协议或生成清单；没有实例名称目录、关系创建、场景碰撞拖拽、物理步回放、跨文件修改或安装交付。真实浏览器/回归与历史原生运行证据分别记录。；上述开发增量已纳入0.2.1源码交付。原开发证据、评分与理由保留；本机安装仍为0.2.0，本次不制作安装包、标签或GitHub Release。。

下一步：以独立只读目录补充场景实例名称选择及来源重验，再分别设计关系创建、场景空间编辑与物理步验收；保留普通源码修复和保存权威。

<a id="authoring.physics2d_targets"></a>
### 按已保存场景实例选择与修复物理目标

`authoring.physics2d_targets` · 内容与作者工具 · 源码交付

入口：已有物理草稿→保存态实例目录→名称与UUID选择/修复→检查审阅→目录重读→普通草稿/保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **物理保存态实例目录品牌与成员准入**；只捕获和比较目录身份/来源，复用Rust参数规则核对当前body成员；不拥有IO或保存。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-physics2d-targets/README\.md](../docs/test-results/scene-physics2d-targets/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[scripts/tests/scene-physics2d-targets\.test\.mjs](../scripts/tests/scene-physics2d-targets.test.mjs) |
| 本机服务与适配 | **只读物理实例目录服务与HTTP能力**；从单次已保存快照读取稳定实例与物理关联，经受限只读HTTP暴露，不创建作者数据或调用执行后端。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-targets/README\.md](../docs/test-results/scene-physics2d-targets/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[scripts/tests/scene-physics2d-targets-service\.test\.mjs](../scripts/tests/scene-physics2d-targets-service.test.mjs) |
| 可移植 JS 语义 | **物理原文来源守护与普通草稿交接**；在既有source5宿主扩展独立目录能力代际，Apply重新读取并比较后才交还同步草稿写入权。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-targets/README\.md](../docs/test-results/scene-physics2d-targets/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[docs/test-results/editor-scene/README\.md](../docs/test-results/editor-scene/README.md) |
| 交互与渲染 | **独立物理表单、局部形状示意与系统装配**；在既有独立物理面板增加名称/UUID选择和明确手填降级；表单、目录、审阅与局部形状示意分别持有状态。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-targets/README\.md](../docs/test-results/scene-physics2d-targets/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[scripts/tests/scene-physics2d-ui\.test\.mjs](../scripts/tests/scene-physics2d-ui.test.mjs) |

平台：Linux Node/HTTP与真实Chrome中英日390px、真实Godot4.7.2运行GUI保存后的原物理链路；未更新安装或验收Android/Bevy物理。边界：0.2.1之后未发布工作树增量；在既有物理作者模块增加可选只读目录，不增加23模块/44项声明能力，不改变Rust/WASM、作者格式、后端版本或运行协议。；独立目录域捕获严格有界的source5、场景/物理清单修订和稳定实例身份，以品牌冻结对象维护来源；不复用动画目录或复制Rust物理规则。；Node目录从单次已保存World快照核对Scene2D v2/v3、实例与定义登记、场景physics2d选择及物理回链。已删除的旧body目标仍允许读取目录修复，名称相同的实例用完整UUID区分。；服务不求解运动默认值、不读取素材字节、不运行脚本或后端；独立POST接口要求编辑会话与来源检查，禁止缓存，不接受额外查询。；选择只更新当前表单的instanceId，手填框、碰撞体身份和其余未完成输入保持；名称不写入作者文档。已读目录时检查全部body成员，缺失目标和重复目标均阻止通过。；目录加载不锁原始字段；检查等待读取结束。缺少能力或读取失败仍可手填并检查参数，明确标注目标尚未验证，不把降级结果当成员检查。；刷新及目录能力代际变化撤销审阅；目录已检查的Apply先重新读取并比较完整目录，然后重验源所有权再同步写普通草稿。普通Save单独持有文件权限。；目录不是跨文件事务或锁，运动属性与完整构建条件始终由保存态预检核对；Apply重读不保证后续场景永远不变。；会话与请求代际拒绝迟到响应；旧native close事件不关闭重新打开的面板。中英日切换保留字段节点、焦点、选择与审阅；取消不改原草稿或作者文件。；真实Chrome从缺失实例修复、失败手填降级及过期Apply拒绝到普通Save，再用既有Godot碰撞/触发/动画链路验证；环境、失败首跑与精确次数见本轮报告，未借旧安装成绩。；没有首次物理声明/关系创建、场景碰撞体拖拽、动态刚体、物理步回放、3D或Bevy物理；形状示意仍为局部声明图。；上述开发增量纳入0.2.2源码交付；保留开发阶段原评分与证据。当前本机安装仍为0.2.0，本次不重标安装成熟度。。

下一步：在独立身份目录之上继续设计物理声明与关联创建、场景空间编辑、物理步/运动验收及其他后端能力，保留普通原文修复与保存边界。

<a id="authoring.physics2d_creation"></a>
### 保存场景首次创建二维物理与双向登记

`authoring.physics2d_creation` · 内容与作者工具 · 源码交付

入口：Build and run → Scene physics → configure bodies and motion per instance → review the full declaration → save physics and relations → reopen from the scene

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **二维物理首次创建纯计划、上下文与回执契约**；复用Rust参数规则，独立核验源修订、目标成员和双向登记，产生三文件计划；不拥有IO、渲染或运动求解。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-physics2d-creation/README\.md](../docs/test-results/scene-physics2d-creation/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[docs/test-results/scene-physics2d-multibody-creation/README\.md](../docs/test-results/scene-physics2d-multibody-creation/README.md) |
| 本机服务与适配 | **二维物理创建只读上下文、命令服务与传输**；保存态目录读取与写命令分离，经会话/来源及真实路径约束接入；已有声明只导航，创建不要求执行后端。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-physics2d-creation/README\.md](../docs/test-results/scene-physics2d-creation/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[docs/test-results/scene-physics2d-multibody-creation/README\.md](../docs/test-results/scene-physics2d-multibody-creation/README.md) |
| 存储与事务 | **二维物理v12三文件提交与冻结依赖恢复**；精确三文件日志、候选校验和逆序回滚；冻结成员证据不恢复作者依赖源，保留冲突和旧日志读取。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-creation/README\.md](../docs/test-results/scene-physics2d-creation/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[docs/test-results/scene-physics2d-multibody-creation/README\.md](../docs/test-results/scene-physics2d-multibody-creation/README.md) |
| 交互与渲染 | **独立二维物理创建、审阅与未知保存核对**；独立实例/形状表单、审阅和可取消会话通过窄作者端口接线；未知保存先核对，原文导航交给已有字段编辑器。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-physics2d-creation/README\.md](../docs/test-results/scene-physics2d-creation/README.md)、[docs/test-results/release-0\.2\.2/README\.md](../docs/test-results/release-0.2.2/README.md)、[docs/test-results/scene-physics2d-multibody-creation/README\.md](../docs/test-results/scene-physics2d-multibody-creation/README.md) |

平台：Linux Node/HTTP与浏览器作者工作流，实际执行范围见scene-physics2d-creation专题、0.2.1之后工作树；未更新安装或验收Android/Bevy物理。边界：从已保存Scene2D v2/v3与可读取的登记定义开始；复用工程现有类型，不自动修改类型、模板、场景正文或素材。23模块增加至45项声明能力，创建入口是可选作者端口。；The first collection accepts 1–128 distinct scene instances. Rust checks the complete box or circle declaration, offsets, layer, mask and active motion fields. The host reserves stable body identities. A basic collection still uses schema 1.；只读上下文从一个保存态World快照给出scene/manifest修订、类型和按名称/完整instanceId区分的目标；empty可创建，ready只导航。旧body目标已删除仍可打开修复。；physics2d.create绑定World与场景修订，原子提交新物理正文、新登记、场景登记三个文件。场景只增加references/physics2d选择；新物理登记只references回链该场景，assetBindings为空。；新建正文上限64KiB UTF-8；成员身份和完整参数检查独立于渲染、其他声明、资源字节和执行后端。static/sensor的有效controls=none及speed=0由后续构建预检核对，此处不改运动配置。；事务日志v12严格三个条目及文件白名单；有界冻结场景/去重定义证据与其余登记摘要全部验证后再恢复，外改或篡改保留冲突，不回写今日依赖正文。日志版本不是游戏运行协议。；纯计划/契约、只读IO、原子写入和DOM控制器分别持有权限；创建不安装或探测引擎。作者入口仅在独立目录能力与physics2d.create命令均可用时开启。；检查只产生审阅；保存前重验来源/会话/草稿与字段签名。未知保存先只读核对精确身份、正文摘要和关系闭包，未确认不重发；取消、迟到响应、三语和关闭重开分别回归。；已有声明通过受守护的原文导航交给独立二维物理编辑器及普通Save，后续物理体增删/修改不由首次创建控制器接管。；本轮纯规则、HTTP、真实进程中断/恢复、浏览器与后续构建执行分别留证；精确执行次数、失败及平台限制以新专题报告为准，不沿用旧报告成绩。；运行协议、Rust ABI、物理声明格式和执行适配器保持；没有场景碰撞体拖拽、动态刚体、3D/Bevy物理、新安装或独立游戏发行验收。；上述开发增量纳入0.2.2源码交付；保留开发阶段原评分与证据。当前本机安装仍为0.2.0，本次不重标安装成熟度。；After 0.3.8 the first save can combine sliding characters, gravity and jumping, one-way boxes, and horizontal or vertical travel. Changing settings or losing a required capability invalidates approval. The form selects the minimum existing schema from 1 through 6. A later source edit never lowers the saved schema.。

下一步：Use the same saved scene to author fall recovery and a checkpoint. Keep scene controls, physics settings and gameplay bindings independently editable.

<a id="authoring.physics2d_space"></a>
### 已保存场景空间中的物理形状回看与字段选择

`authoring.physics2d_space` · 内容与作者工具 · 源码交付

入口：已有二维物理编辑器→读取保存态空间→回看当前已检查形状→按碰撞体选择字段→检查/普通草稿/Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **二维物理空间观察契约与形状几何**；独立纯几何域严格捕获保存态观察与完整源码身份，复用既有Rust物理检查后投影，不拥有IO或渲染。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space/browser-1792835175573/browser\.json](../docs/test-results/scene-physics2d-space/browser-1792835175573/browser.json)、[docs/test-results/scene-physics2d-space/README\.md](../docs/test-results/scene-physics2d-space/README.md)、[docs/test-results/scene-physics2d-space/full-check\.log](../docs/test-results/scene-physics2d-space/full-check.log) |
| 本机服务与适配 | **二维物理保存态空间只读服务与HTTP**；复用保存态场景模型和投影继承，通过独立只读HTTP提供几何；不依赖生成工程、素材字节或执行后端。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space/browser-1792835175573/browser\.json](../docs/test-results/scene-physics2d-space/browser-1792835175573/browser.json)、[docs/test-results/scene-physics2d-space/README\.md](../docs/test-results/scene-physics2d-space/README.md)、[docs/test-results/scene-physics2d-space/full-check\.log](../docs/test-results/scene-physics2d-space/full-check.log) |
| 交互与渲染 | **二维物理空间读取的来源宿主**；空间读端口单独维护能力代际，当前源摘要与来源复核独立于目录成员检查和普通草稿写入。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space/browser-1792835175573/browser\.json](../docs/test-results/scene-physics2d-space/browser-1792835175573/browser.json)、[docs/test-results/scene-physics2d-space/README\.md](../docs/test-results/scene-physics2d-space/README.md)、[docs/test-results/scene-physics2d-space/full-check\.log](../docs/test-results/scene-physics2d-space/full-check.log) |
| 交互与渲染 | **独立物理空间图与已有字段选择**；渲染器只消费品牌几何并返回bodyId，编辑控制器拥有请求和字段会话；选择、刷新及错误不改普通Save边界。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space/browser-1792835175573/browser\.json](../docs/test-results/scene-physics2d-space/browser-1792835175573/browser.json)、[docs/test-results/scene-physics2d-space/README\.md](../docs/test-results/scene-physics2d-space/README.md)、[docs/test-results/scene-physics2d-space/full-check\.log](../docs/test-results/scene-physics2d-space/full-check.log) |

平台：Linux Node/HTTP与浏览器作者端口；各层验证独立记录、0.2.1之后工作树；未更新安装或验收Android/Bevy物理。边界：独立只读观察从保存态Scene2D v2/v3给出视口、背景、实例中心、有效尺寸和颜色；复用场景解析及投影继承，不读取素材字节、不启动引擎、不依赖物理/动画/声音声明可用。；便携域严格捕获有界记录和完整source5，以冻结品牌对象绑定物理草稿；根据实例中心加声明offset生成box/circle视图，缺失目标单列，绝不借同定义另一实例或虚构原点。；宿主空间能力与目标目录能力分别维护代际；源码哈希、文档、路径、基线、版本及能力变化拒绝迟到响应。空间读取无写权限，也不授予目录成员检查或Apply权限。；SVG渲染器只消费已检查几何并回传现有bodyId；提供按种类图例、完整实例/碰撞体UUID及键盘按钮，按全场景与形状边界等比显示，不下载图片、不运行模拟。；空间图只显示当前通过检查的物理内容；未完成字段输入隐藏形状，成功检查再恢复。图上选择只切换已有字段，不改作者草稿、审阅和普通Save状态。；显式刷新可观察新的保存态位置，并保留字段节点、焦点、选择与已检查审阅；能力缺失、读取失败和迟到响应不会禁用原有字段编辑、局部示意或普通草稿应用。；保存态空间与当前物理草稿组合只是只读视图，不是跨文件锁、实时场景预览或运动验收。碰撞层/遮罩与有效controls/speed仍由既有声明及构建流程负责。；新增HTTP只读能力经会话、来源、请求体和无缓存约束接入；23模块45项声明能力、作者格式、Rust ABI、运行协议和执行后端保持。；本条只登记现有领域、服务、宿主、HTTP及UI回归文件；真实浏览器报告另行追加，不复用旧报告作为本轮空间视图成绩。；没有碰撞体拖拽、缩放手柄、动态刚体、接触点或物理步回放，也没有3D/Bevy物理或新安装交付。；上述开发增量纳入0.2.2源码交付；保留开发阶段原评分与证据。当前本机安装仍为0.2.0，本次不重标安装成熟度。。

下一步：沿独立几何视图补充明确审阅的空间编辑、运动检查反馈和实际物理观察，保留普通源文件修复与保存权威。

<a id="authoring.physics2d_space_edit"></a>
### 场景空间中的碰撞偏移调整与已有表单交接

`authoring.physics2d_space_edit` · 内容与作者工具 · 源码交付

入口：已有物理编辑器→保存态空间图→显式调整偏移→拖动临时形状或键盘/按钮微调→检查审阅→应用普通草稿→Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **品牌场景视图的纯碰撞偏移提案**；纯领域基于品牌view和原偏移提出有界调整；Rust仍拥有声明数值规则，源编辑权限由后续作者链路独立持有。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space-edit/README\.md](../docs/test-results/scene-physics2d-space-edit/README.md)、[docs/test-results/scene-physics2d-space-edit/browser-1792911596807/browser\.json](../docs/test-results/scene-physics2d-space-edit/browser-1792911596807/browser.json)、[docs/test-results/scene-physics2d-space-edit/focused\.log](../docs/test-results/scene-physics2d-space-edit/focused.log) |
| 交互与渲染 | **独立SVG碰撞偏移手势与键盘导航**；SVG手势与键盘/按钮只维护临时视图并回传品牌偏移提案，不读取或保存源码；过期视图与取消不提交。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space-edit/README\.md](../docs/test-results/scene-physics2d-space-edit/README.md)、[docs/test-results/scene-physics2d-space-edit/browser-1792911596807/browser\.json](../docs/test-results/scene-physics2d-space-edit/browser-1792911596807/browser.json)、[docs/test-results/scene-physics2d-space-edit/focused\.log](../docs/test-results/scene-physics2d-space-edit/focused.log) |
| 交互与渲染 | **碰撞偏移提案到已有检查审阅表单的交接**；控制器拥有源会话与表单；接收提案后仅写变化偏移字段，原检查、审阅、草稿应用与普通Save边界保持。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space-edit/README\.md](../docs/test-results/scene-physics2d-space-edit/README.md)、[docs/test-results/scene-physics2d-space-edit/browser-1792911596807/browser\.json](../docs/test-results/scene-physics2d-space-edit/browser-1792911596807/browser.json)、[docs/test-results/scene-physics2d-space-edit/focused\.log](../docs/test-results/scene-physics2d-space-edit/focused.log) |

平台：Linux共享Rust/WASM领域与浏览器控制器/渲染器；本轮真实Chrome HTTP编辑和Godot无头保存后运行验证、0.2.3源码收录，开发实测在升版前工作树完成；未验收Tauri安装、Android实机触控或Bevy物理。边界：在原23模块45项声明能力内增加可选空间手势，不改物理schema1、Rust/WASM、来源读取接口、后端、运行协议或生成工程。；纯域只接受品牌空间view及其中已解析的bodyId，基于原offset与有限delta返回冻结品牌提案；绑定原view、实例和偏移，通过既有Rust scenePhysics2D.inspect判断范围，不复制数值规则、不隐式clamp或量化。；只有显式开启调整模式后才可拖动选中碰撞体；pointer期间仅显示临时形状，松手把提案交还控制器。坐标变换使用当前SVG矩阵逆变换，触摸/指针取消、视图变化和失效坐标不提交偏移。；方向按钮和键盘微调走相同品牌提案路径，键盘修饰键可扩大步长。渲染器只拥有视图、手势与导航状态，不读取源码、不写草稿、不保存文件、不运行物理求解。；控制器复核当前源会话、独立空间能力代际、已检查模型与表单签名、选中body、view身份及原offset；仅变化轴更新原X/Y字符串，再撤销旧审阅等待检查。等价零位移保留输入拼写和审阅，不生成虚假修改。；未完成输入、缺失目标、旧view、其它body提案、关闭重开、空间能力撤回/恢复、来源变化或检查/应用等待均拒绝过期手势，不产生部分字段写入。字段编辑和普通原文修复始终沿原链路负责。；检查、完整原文审阅、显式Apply和普通Save仍是独立步骤；空间位置来自已保存场景，并非跨文件锁。实例根位置、逻辑尺寸、碰撞体尺寸、层和掩码不会由偏移手势修改。；中英日切换保留表单、选中项与焦点。本轮领域/控制器/手势回归与真实Chrome/Godot结果独立留证，完整检查区分条件跳过；未借用历史安装或设备成绩。；本切片没有形状缩放手柄、动态刚体/重力/关节、接触点或物理步回放，也没有3D/Bevy物理或新安装交付。。

下一步：继续补充明确审阅的形状尺寸编辑与运动检查反馈，并分别验收物理步观察和其它后端；保持纯几何、渲染手势、字段会话与普通保存分层。

<a id="authoring.physics2d_space_resize"></a>
### 场景空间中的碰撞尺寸手柄与已有表单交接

`authoring.physics2d_space_resize` · 内容与作者工具 · 源码交付

入口：已检查空间图→显式尺寸模式→矩形宽高/圆形半径手柄或按钮键盘→检查审阅→普通草稿与Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **品牌场景视图的纯碰撞尺寸提案**；严格纯提案保持kind/center/offset，绑定品牌view及原shape；完整宽高和半径继续交Rust既有声明规则验证。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space-resize/README\.md](../docs/test-results/scene-physics2d-space-resize/README.md)、[docs/test-results/scene-physics2d-space-resize/browser-1792913553567/browser\.json](../docs/test-results/scene-physics2d-space-resize/browser-1792913553567/browser.json)、[docs/test-results/scene-physics2d-space-resize/focused\.log](../docs/test-results/scene-physics2d-space-resize/focused.log) |
| 交互与渲染 | **中心固定的矩形与圆形尺寸手柄及微调**；手柄与按钮/键盘只维护临时形状及提出尺寸变化；共享查看/偏移导航与取消机制，不持有源码或Save权限。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space-resize/README\.md](../docs/test-results/scene-physics2d-space-resize/README.md)、[docs/test-results/scene-physics2d-space-resize/browser-1792913553567/browser\.json](../docs/test-results/scene-physics2d-space-resize/browser-1792913553567/browser.json)、[docs/test-results/scene-physics2d-space-resize/focused\.log](../docs/test-results/scene-physics2d-space-resize/focused.log) |
| 交互与渲染 | **互斥尺寸模式到既有字段检查审阅的交接**；互斥尺寸模式验证原来源与已检查字段后只改变化维度；原审阅、草稿应用、普通Save和偏移能力保持分层。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-space-resize/README\.md](../docs/test-results/scene-physics2d-space-resize/README.md)、[docs/test-results/scene-physics2d-space-resize/browser-1792913553567/browser\.json](../docs/test-results/scene-physics2d-space-resize/browser-1792913553567/browser.json)、[docs/test-results/scene-physics2d-space-resize/focused\.log](../docs/test-results/scene-physics2d-space-resize/focused.log) |

平台：Linux共享Rust/WASM领域与浏览器UI；本轮实际Chrome HTTP手柄/字段/Save与Godot保存后无头运行验证、0.2.3源码收录，开发实测在升版前工作树完成，未验收安装Tauri、Android实机触控或Bevy物理。边界：沿现有23模块45项声明能力接入尺寸模式，与查看和偏移模式互斥；不改作者物理schema1、Rust/WASM、来源只读端口、后端适配器、运行协议或生成工程。；独立纯领域只接受品牌空间view及已解析bodyId。box delta为完整宽高变化的两元素数组，circle delta为半径变化的一元素数组；冻结提案绑定原view、实例和fromShape，不切换shape kind。；既有Rust scenePhysics2D.inspect决定尺寸合法范围；结果尺寸为零、负值或越界，以及非有限或不完整输入拒绝；零增量保持原尺寸，无clamp或量化。原碰撞中心与offset、实例中心及逻辑尺寸保持。；矩形右/下/右下手柄相对原碰撞中心调整完整宽高，使用场景空间手势位移的两倍；圆形右手柄按水平位移调整半径。抓取点保持，变换使用当前SVG矩阵，指针过程中只有临时轮廓，松手才返回品牌提案。；独立宽度/高度/半径按钮及空间图方向键走相同提案路径，每次完整尺寸变化1，Shift为10；键盘不劫持文本输入或组合输入。旧偏移控件和导航由互斥模式继续提供。；渲染器不读取源码或保存；取消、多指、失焦、捕获丢失、视图/选择/模式变化、无效坐标和旧手柄均不提交。缺失目标不能产生空间尺寸提案，仍保留普通字段修复。；控制器复核源会话、空间能力代际、已检查模型、完整表单签名、选中体、同一view和原shape；只改变化的Width/Height或Radius字符串，焦点交给首个变化字段，再撤销旧审阅。零尺寸变化保持拼写、焦点和review。；显式检查、完整原文审阅、Apply和普通Save仍分别负责；尺寸提案不授予源写权限，不修改offset/层/掩码/种类或其它物理体。保存态空间不是跨文件锁，运动与实际构建条件继续由原物理链路核对。；本轮新增43项测试、163项专项和7915项完整检查独立留证；真实Chrome9流程/来源指纹与Godot运行单独记录。中英日保持字段节点、选择、焦点和审阅；不重标旧偏移报告。；没有碰撞体旋转、多体批量缩放、多边形、动态刚体/重力/关节、接触点或物理步回放；未提供3D/Bevy物理或新安装交付。。

下一步：继续完善运动与碰撞检查反馈、物理观察及其它后端；复杂形状和批量编辑分别设计，保持尺寸领域、手柄交互、字段审阅和普通保存的权限边界。

<a id="scene.physics2d_response"></a>
### 二维角色碰撞停止／滑动的显式作者配置与原生执行

`scene.physics2d_response` · 场景与执行 · 源码交付

入口：物理首次创建／字段编辑→角色响应选择→完整审阅与保存→项目组装→Godot运行→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **响应独立Rust规则与WASM准入**；原生与WASM共享严格格式规则，响应独立marker与operation；旧inspect和主协议保持。 | 4 / 3 / 4 / 2 | [docs/test-results/scene-physics2d-response/core-native-full\.log](../docs/test-results/scene-physics2d-response/core-native-full.log)、[docs/test-results/scene-physics2d-response/domain-core\.log](../docs/test-results/scene-physics2d-response/domain-core.log)、[docs/test-results/scene-physics2d-response/provenance\.json](../docs/test-results/scene-physics2d-response/provenance.json) |
| 可移植 JS 语义 | **响应保真原文提案与首次创建保存链**；纯提案不写文件；schema升级与可选字段插删保留无关原字节，既有事务v12拥有发布及恢复。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-physics2d-response/domain-core\.log](../docs/test-results/scene-physics2d-response/domain-core.log)、[docs/test-results/scene-physics2d-response/creation\.log](../docs/test-results/scene-physics2d-response/creation.log)、[docs/test-results/scene-physics2d-response/provenance\.json](../docs/test-results/scene-physics2d-response/provenance.json) |
| 交互与渲染 | **三语角色响应选择与已有审阅保存交接**；选择只进入原字段或创建请求，经来源/能力/raw表单守护后审阅；普通Save和求解仍归各自宿主。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-response/ui\.log](../docs/test-results/scene-physics2d-response/ui.log)、[docs/test-results/scene-physics2d-response/browser-1792916900275/browser\.json](../docs/test-results/scene-physics2d-response/browser-1792916900275/browser.json)、[docs/test-results/scene-physics2d-response/provenance\.json](../docs/test-results/scene-physics2d-response/provenance.json) |
| 可移植 JS 语义 | **滑动中立能力与冻结计划/生成回执验证**；仅实际slide增加能力，场景/父项目/provider/receipt不能隐去要求；Bevy缺失能力明确拒绝。 | 4 / 3 / 3 / 2 | [docs/test-results/scene-physics2d-response/backend\.log](../docs/test-results/scene-physics2d-response/backend.log)、[docs/test-results/scene-physics2d-response/provenance\.json](../docs/test-results/scene-physics2d-response/provenance.json)、[docs/test-results/scene-physics2d-response/README\.md](../docs/test-results/scene-physics2d-response/README.md) |
| 执行后端 | **Godot独立有界滑动与响应工程交付**；响应包装保留旧停止和无物理生成器；显式步长的最多4次碰撞切面运动，严格脚本inventory与异地ZIP交付。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-response/backend\.log](../docs/test-results/scene-physics2d-response/backend.log)、[docs/test-results/scene-physics2d-response/backend\.json](../docs/test-results/scene-physics2d-response/backend.json)、[docs/test-results/scene-physics2d-response/provenance\.json](../docs/test-results/scene-physics2d-response/provenance.json) |

平台：Linux共享Rust/WASM；实际Chrome HTTP作者保存、Godot无头及异地生成工程运行、0.2.3源码收录，开发实测在升版前工作树完成；两个Bevy通道明确拒绝，无新安装或移动设备验收。边界：作者schema 1保持旧七字段与停止语义；schema 2只允许character的可选collisionResponse=stop|slide，缺省停止。显式选择slide才升级；返回stop不自动降级，static/sensor不接受响应字段。；共享Rust使用独立scenePhysics2D.inspectResponse与可选响应marker，原inspect与主ABI保持。WASM回执核对完整输入语义，旧核心不冒充响应支持；没有JS规则回退。；原文提案只修改schema叶、响应字段及显式编辑的其他字段，保留BOM、CRLF、转义键与未改数值拼写；品牌空间偏移/尺寸DTO仍只描述几何，不删除源文响应。；已有编辑走Check/完整Review/Apply/普通Save，首次创建复用v12三文件事务与恢复。三语选择保留焦点与审阅，静默DOM变化、来源和能力撤回阻止旧提案应用。；中立物理计划仍为v1，仅实际slide角色要求physics.character-slide2d；冻结场景、父项目、提供者与生成回执分别核验，两个Bevy通道不伪装支持。；Godot执行适配器0.22.0；schema2独立响应生成器0.22.0只添加包装，旧schema1物理0.21.0及无物理生成字节保持。执行指纹变化需重建旧冻结工程；项目协议与组装清单按原内容选择，不新增物理线协议。；滑动使用显式物理步motion及碰撞剩余量沿切面继续，最多4次sweep；停止仍一次move_and_collide。角色物理根与视觉动画分离；无隐式重力、地板策略、摩擦或动态刚体。；真实Godot比较矩形/圆形旧停止、显式/缺省停止和滑动，另验拐角、无墙、mask、偏移与撤离；独立ZIP在原作者/构建路径不可用后验证碰撞、触发和动画链。真实Chrome与单元/恢复测试单独留证，不相加为覆盖率。。

下一步：继续按实际二维玩法补重力／跳跃或动态刚体等独立模型及后端能力，并完善物理步和接触观察；安装与Bevy物理分别验收。

<a id="runtime.physics2d_observation"></a>
### 二维角色物理步与移动碰撞的有界只读观察

`runtime.physics2d_observation` · 场景与执行 · 源码交付

入口：已保存项目→重新构建→半秒无头/截图测试→按实例与访问步骤查看→双方物理声明回源

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **中立物理观察流、冻结来源和样本快照**；独立纯模块核验访问/角色顺序与有限数值、预算和完整性，从冻结计划映射来源；不含DOM、Node或碰撞求解。 | 4 / 4 / 3 / 2 | [docs/SCENE\_PHYSICS2D\.md](../docs/SCENE_PHYSICS2D.md)、[docs/test-results/scene-physics2d-observation/README\.md](../docs/test-results/scene-physics2d-observation/README.md)、[docs/test-results/scene-physics2d-observation/full-check\.log](../docs/test-results/scene-physics2d-observation/full-check.log) |
| 本机服务与适配 | **物理运行会话持久化与任务归属**；独立physics快照进入会话与当前run任务，取消/异常保留已准入样本，旧任务回调无法修改后来任务。 | 4 / 4 / 3 / 2 | [docs/SCENE\_PHYSICS2D\.md](../docs/SCENE_PHYSICS2D.md)、[docs/test-results/scene-physics2d-observation/README\.md](../docs/test-results/scene-physics2d-observation/README.md)、[docs/test-results/scene-physics2d-observation/full-check\.log](../docs/test-results/scene-physics2d-observation/full-check.log) |
| 执行后端 | **Godot移动碰撞捕获与观察工程交付**；独立包装维持stop/slide移动结果；样本上限不停止运行；入口/脚本库存与指纹核对，异地ZIP实际执行。 | 4 / 4 / 3 / 2 | [docs/SCENE\_PHYSICS2D\.md](../docs/SCENE_PHYSICS2D.md)、[docs/test-results/scene-physics2d-observation/README\.md](../docs/test-results/scene-physics2d-observation/README.md)、[docs/test-results/scene-physics2d-observation/full-check\.log](../docs/test-results/scene-physics2d-observation/full-check.log) |
| 交互与渲染 | **只读物理样本筛选、接触详情与双来源导航**；视图只持有选择和筛选；job/build/snapshot与冻结来源限制导航，三语及窄屏不影响采样或作者文件。 | 4 / 4 / 3 / 2 | [docs/SCENE\_PHYSICS2D\.md](../docs/SCENE_PHYSICS2D.md)、[docs/test-results/scene-physics2d-observation/README\.md](../docs/test-results/scene-physics2d-observation/README.md)、[docs/test-results/scene-physics2d-observation/full-check\.log](../docs/test-results/scene-physics2d-observation/full-check.log) |

平台：Linux本地HTTP/Chrome与Godot4.7.2实际运行、工程ZIP交付、0.2.4源码收录，实测完成于升版前工作树；本机仍0.2.0，未验新安装、Android、Bevy或持续窗口采样。边界：独立VIENTO_PHYSICS2D协议1和observation快照1，不升级物理作者schema1/2或项目协议4/7/10/11。Rust作者规则不变，JS只校验观测身份和顺序，不模拟求解。；每个角色内建移动后记录请求/实际位移及最多4条碰撞结果，冻结计划派生实例/物理体配对与双方来源。未登记的真实碰撞体显示未映射，禁止进程提供作者路径。；仅现有半秒smoke，最多256条角色样本；显式limited仍让游戏完成，中断/无效数据为incomplete，静态/传感器场景可零样本完成。不是持续接触、传感器重叠、着地或任意作者脚本位移日志。；通用宿主把physics与旧runtime观察分开保存；任务/build/snapshot/assembly和场景归属守护，旧任务迟到回调不能覆盖新任务，导航遵守脏稿保护。；Godot执行适配器/观察生成器0.23.0，独立physics.observe2d能力；原physics/response生成器与runtime字节保持，非物理产物保持。新观察库存与指纹验证后随生成工程交付。；中英日独立只读面板保留筛选和焦点，位置仅解释本次移动；不回写作者文件、不更改旧runtime.actor位置样本、不发布玩法事件。；0.2.7源码另提供单场景无行为/音画 Godot 物理项目 30 步输入回放：完整观察验证每角色身份、步序和时钟，完成不代表玩法验收；此增量单独留证，不沿用旧回放评分。；0.2.7源码的五轨时间轴可逐步及按范围编辑临时回放草稿；JSON 无效时保留原文，末步必须释放；不扩展后端或自动保存作品。；0.2.7源码可将物理回放输入显式保存为绑定场景的独立作者文档；版本冲突受保护，资源包追踪场景依赖，已保存输入不包含验收断言或运行结果。；0.2.7源码另提供独立物理验收：完整观察后按实例与步骤检查位置容差和移动扫掠碰撞，区分通过、失败和不完整；输入及断言可保存并迁移，执行结果不写入作者文档。。

下一步：基于真实物理步证据独立设计重力/跳跃或动态刚体；持续观察、碰撞事件、接触生命周期和Bevy物理分别定义。

<a id="scene.physics2d_character_motion"></a>
### 二维角色重力与着地跳跃

`scene.physics2d_character_motion` · 场景与执行 · 源码交付

入口：物理角色字段→显式选择重力与跳跃→检查/审阅/普通保存→项目构建/运行→碰撞观察→生成工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **独立角色运动声明规则与同源WASM回执**；独立可选域校验schema3，旧操作只接受原版本；核心不持有运行速度、引擎或IO。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-character-motion/README\.md](../docs/test-results/scene-physics2d-character-motion/README.md)、[docs/test-results/scene-physics2d-character-motion/full-check\.log](../docs/test-results/scene-physics2d-character-motion/full-check.log)、[docs/test-results/scene-physics2d-character-motion/rust-full\.log](../docs/test-results/scene-physics2d-character-motion/rust-full.log) |
| 可移植 JS 语义 | **保真运动字段补丁与中立计划能力**；来源安全叶补丁与可选成员批量修改；冻结计划、能力和来源继续独立。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-character-motion/README\.md](../docs/test-results/scene-physics2d-character-motion/README.md)、[docs/test-results/scene-physics2d-character-motion/full-check\.log](../docs/test-results/scene-physics2d-character-motion/full-check.log)、[docs/test-results/scene-physics2d-character-motion/plan\.log](../docs/test-results/scene-physics2d-character-motion/plan.log) |
| 执行后端 | **Godot角色运动包装、统一时钟与可搬迁工程**；新生成层转换旧输入再恢复运动组件，交互与smoke共用一次运动，旧生成器不改。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-character-motion/README\.md](../docs/test-results/scene-physics2d-character-motion/README.md)、[docs/test-results/scene-physics2d-character-motion/full-check\.log](../docs/test-results/scene-physics2d-character-motion/full-check.log)、[docs/test-results/scene-physics2d-character-motion/backend-native\.json](../docs/test-results/scene-physics2d-character-motion/backend-native.json) |
| 交互与渲染 | **角色运动字段、三语与审阅保存流程**；按目标schema选择可选核心能力；字段签名与迟到请求守护，空间几何和普通保存保持独立。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-character-motion/README\.md](../docs/test-results/scene-physics2d-character-motion/README.md)、[docs/test-results/scene-physics2d-character-motion/full-check\.log](../docs/test-results/scene-physics2d-character-motion/full-check.log)、[docs/test-results/scene-physics2d-character-motion/browser-1792921421837/browser\.json](../docs/test-results/scene-physics2d-character-motion/browser-1792921421837/browser.json) |

平台：Linux本地HTTP/Chrome、Rust原生/WASM、Godot4.7.2与异地工程ZIP、0.2.4源码收录，实测完成于升版前工作树，安装仍0.2.0；未验新安装、Android或Bevy物理。边界：physics schema3可选characterMotion仅允许character且显式slide；gravity/jumpSpeed/maxFallSpeed由独立Rust inspectMotion校验，旧schema1/2操作与主ABI保持。；原文叶补丁保留转义、BOM、换行及未改数字；新增/删除两个可选成员共同处理。关闭模式不降级schema，首次创建仍用既有流程。；纯计划从实际声明派生physics.character-motion2d；后端/provider/生成回执分别核验，Bevy明确拒绝。Godot独立0.24.0包装仅为实际启用运动增加脚本和参数，旧生成层字节保持。；显式delta积分重力与下落速度上限，左右输入沿用scene speed，ui_accept上升沿且前一步着地才能起跳；零起跳速度禁跳，长按和空中按键不连跳。；交互与smoke共用一次有界碰撞移动；前一步法线Y≤−0.7作为起跳依据，场景重入重建速度/着地/按键状态。观察协议1与项目4/7/10/11保持。；未提供动态刚体、平台策略、跳跃缓冲、土狼时间、正式着地事件、持续接触或3D物理；作者数据只在明确普通保存时变化。。

下一步：按玩法需求独立定义接触事件、平台策略或动态刚体，保持作者控制与后端求解分离。

<a id="runtime.physics2d_character_events"></a>
### 角色起跳与落地驱动作者事件、动画和声音

`runtime.physics2d_character_events` · 场景与执行 · 源码交付

入口：普通起始脚本→保存与角色绑定→显式事件/音轨参数→构建→真实角色运动→作者项目事件→动画/声音→来源回看与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **普通角色事件与声音起始草稿**；原有草稿/保存契约生成普通作者源码，不授予物理或文件写权限。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-character-events/README\.md](../docs/test-results/scene-physics2d-character-events/README.md)、[docs/test-results/scene-physics2d-character-events/full-check\.log](../docs/test-results/scene-physics2d-character-events/full-check.log)、[docs/test-results/scene-physics2d-character-events/author-starters-tests\.log](../docs/test-results/scene-physics2d-character-events/author-starters-tests.log) |
| 执行后端 | **实际运动事实端口、步末派发与工程交付**；旧求解只执行一次，新层传递物理事实，作者绑定决定事件与媒体。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-character-events/README\.md](../docs/test-results/scene-physics2d-character-events/README.md)、[docs/test-results/scene-physics2d-character-events/full-check\.log](../docs/test-results/scene-physics2d-character-events/full-check.log)、[docs/test-results/scene-physics2d-character-events/backend-native\.json](../docs/test-results/scene-physics2d-character-events/backend-native.json) |
| 交互与渲染 | **既有脚本/行为入口的三语角色事件工作流**；动态模板目录复用普通TXT/绑定/显式参数/保存，既有观察面板独立回看。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-character-events/README\.md](../docs/test-results/scene-physics2d-character-events/README.md)、[docs/test-results/scene-physics2d-character-events/full-check\.log](../docs/test-results/scene-physics2d-character-events/full-check.log)、[docs/test-results/scene-physics2d-character-events/ui-regression\.log](../docs/test-results/scene-physics2d-character-events/ui-regression.log) |

平台：Linux本地HTTP/Chrome三语、Godot4.7.2实际运行与异地工程ZIP、0.2.4源码收录，实测完成于升版前工作树，安装仍0.2.0；未验证新安装、Android、Bevy物理或扬声器。边界：Godot可选physics.character-events2d端口提供版本1与无参jumped/landed信号；每个作者行为独立、限当前场景访问，_ready前注入。；起跳来自实际被接受的运动分支，着地来自原生接触false→true并包含首次接地；长按/空中重按/持续站立不重复。步末发送，关闭撤销；不消费256样本smoke trace。；新0.25生成层只在产物唯一匹配插入事实钩子，单次旧运动调用保持；原0.24及更早物理源码字节不变。独立库存、能力与指纹随工程交付。；普通TXT起始脚本以自身绑定和实例UUID发布已有项目事件；新声音模板只订阅，可按UUID过滤；动画复用已有状态/片段契约。旧15模板文本保持。；不扩展作者格式、Rust ABI、项目wire或观察协议；不扫描任意脚本推断计划需求。普通参数需显式填写，默认事件动画不自动切为逐实例目标。；编辑仍走检查/审阅/应用/普通保存；事件、声音和动画分别观察来源/执行结果，旧报告保留。没有离地、持续接触、动态刚体、平台策略或3D/Bevy物理。。

下一步：继续独立定义平台策略或更完整接触生命周期，并用实际玩法验证中间层。

<a id="scene.physics2d_one_way"></a>
### 静态单向平台创作、运行与交付

`scene.physics2d_one_way` · 场景与执行 · 源码交付

入口：已有物理文档→静态矩形→单向平台/容差→检查审阅→应用草稿/保存→计划与构建→原生上穿/承重→事件媒体→工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **独立单向平台格式检查与WASM回执**；核心验证文档与有限参数，不承担后端物理求解。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-one-way/README\.md](../docs/test-results/scene-physics2d-one-way/README.md)、[docs/test-results/scene-physics2d-one-way/full-check\.log](../docs/test-results/scene-physics2d-one-way/full-check.log)、[docs/test-results/scene-physics2d-one-way/rust-full\.log](../docs/test-results/scene-physics2d-one-way/rust-full.log) |
| 可移植 JS 语义 | **单向平台保真编辑与能力计划**；源身份、草稿补丁、中立能力与生成回执分离，后端必须真实支持。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-one-way/README\.md](../docs/test-results/scene-physics2d-one-way/README.md)、[docs/test-results/scene-physics2d-one-way/full-check\.log](../docs/test-results/scene-physics2d-one-way/full-check.log)、[docs/test-results/scene-physics2d-one-way/core-edit-js\.log](../docs/test-results/scene-physics2d-one-way/core-edit-js.log) |
| 执行后端 | **原生单向属性与完整工程库存**；Godot独立包装配置原生形状，旧求解、事件与媒体端口组合。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-one-way/README\.md](../docs/test-results/scene-physics2d-one-way/README.md)、[docs/test-results/scene-physics2d-one-way/full-check\.log](../docs/test-results/scene-physics2d-one-way/full-check.log)、[docs/test-results/scene-physics2d-one-way/backend-native\.log](../docs/test-results/scene-physics2d-one-way/backend-native.log) |
| 交互与渲染 | **三语单向平台参数与原文审阅**；沿现有物理编辑和普通Save；空间编辑只改几何，运行观察保持只读。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-one-way/README\.md](../docs/test-results/scene-physics2d-one-way/README.md)、[docs/test-results/scene-physics2d-one-way/full-check\.log](../docs/test-results/scene-physics2d-one-way/full-check.log)、[docs/test-results/scene-physics2d-one-way/ui-regression\.log](../docs/test-results/scene-physics2d-one-way/ui-regression.log) |

平台：Linux本地HTTP/Chrome三语、Godot4.7.2真实运行与工程ZIP、0.2.4源码收录，实测完成于升版前工作树，安装仍0.2.0；未验证Android、Bevy物理或新安装。边界：作者schema4静态box可声明oneWay:{margin}，范围1..64默认1；独立Rust/WASM inspectOneWay与marker，保留严格schema1/2/3检查。；现有创建入口保持；显式编辑保存才升级4，关闭不降级；保真叶补丁与geometry独立，取消和观察不改作者文件。；中立physics.one-way-platform2d按实际字段要求；schema4无oneWay不要求后端能力，仍要求schema4解析；两条Bevy通道明确拒绝。；Godot0.26独立生成包装只安装原生CollisionShape2D属性，固定顶部阻挡；不改旧13份物理实现，不新增运动求解。；库存、指纹与生成工程ZIP包含独立helper/sidecar/原runtime；项目wire和物理观察协议不变，原生落地仍驱动普通作者事件与媒体。；不含运动平台、斜坡、旋转方向、主动下穿或任意速度单步防穿透；margin不是平台厚度，较大值可影响初始重叠恢复。。

下一步：独立完善接触生命周期或运动平台策略，并继续实际二维玩法验证。

<a id="runtime.physics2d_character_contacts"></a>
### 角色移动碰撞集合边沿驱动作者事件与媒体

`runtime.physics2d_character_contacts` · 场景与执行 · 源码交付

入口：新建普通接触事件脚本→保存登记→绑定运动角色/筛选对方→构建→原生碰撞集合边沿→项目事件/动画/声音→来源与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **普通移动碰撞作者事件脚本**；端口校验与作者事件发布独立于物理求解、文件保存和媒体选择。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-contact-events/README\.md](../docs/test-results/scene-physics2d-contact-events/README.md)、[docs/test-results/scene-physics2d-contact-events/full-check\.log](../docs/test-results/scene-physics2d-contact-events/full-check.log)、[docs/test-results/scene-physics2d-contact-events/author-starters-tests\.log](../docs/test-results/scene-physics2d-contact-events/author-starters-tests.log) |
| 执行后端 | **原生移动碰撞差集、独立端口与工程库存**；只消费已有原生移动返回值，访问局部端口在步末分发，旧生成与原runtime保持。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-contact-events/README\.md](../docs/test-results/scene-physics2d-contact-events/README.md)、[docs/test-results/scene-physics2d-contact-events/full-check\.log](../docs/test-results/scene-physics2d-contact-events/full-check.log)、[docs/test-results/scene-physics2d-contact-events/backend-adapter-tests\.log](../docs/test-results/scene-physics2d-contact-events/backend-adapter-tests.log) |
| 交互与渲染 | **既有脚本与行为入口的三语碰撞事件工作流**；复用普通创建、参数和保存；事件、物理及媒体观察分别核对身份来源。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-contact-events/README\.md](../docs/test-results/scene-physics2d-contact-events/README.md)、[docs/test-results/scene-physics2d-contact-events/full-check\.log](../docs/test-results/scene-physics2d-contact-events/full-check.log)、[docs/test-results/scene-physics2d-contact-events/ui-regression\.log](../docs/test-results/scene-physics2d-contact-events/ui-regression.log) |

平台：Linux本地HTTP/Chrome三语、Godot4.7.2实际运行及工程ZIP、0.2.4源码收录，实测完成于升版前工作树；安装仍0.2.0，未验证Android或Bevy物理。边界：仅characterMotion角色，每行为独立viento_character_contacts协议1；started/ended传递body_id与instance_id两个字符串，不暴露引擎对象。；本步实际移动碰撞集合相对上一步做差集，同一对去重、ended先于started；无本步碰撞即结束，不等于几何分离、传感器进出或着地。；Godot0.27包装保留旧15份源码与每个runtime.gd字节，super移动一次后读取已有contacts；未知原生碰撞体不认领作者身份。；旧运动回调后步末派发；端口限制本次访问，关闭清集合和连接，不合成ended；正式玩法不依赖256条smoke trace预算。；普通TXT模板按other_instance_id筛选，项目事件载荷是对方实例UUID，自身身份由原有发布来源提供；17项旧模板保持。；不改Rust、作者schema、项目wire或观察协议；可选后端脚本能力不通过扫描作者源码推断需求。无运动角色工程继续旧生成分支。。

下一步：进一步独立接入自由平面角色、持续接触或移动平台，按真实玩法检验语义。

<a id="runtime.physics2d_planar_contacts"></a>
### 自由平面角色移动碰撞事件与统一采集

`runtime.physics2d_planar_contacts` · 场景与执行 · 源码交付

入口：普通角色碰撞体stop/slide→普通接触脚本与参数→保存构建→碰墙/停步/再碰墙→作者事件与媒体→来源和工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **跨运动策略的碰撞集合采集与平面运行桥**；复用既有运动返回值，采集/访问端口与作者事件分离，工程库存严格校验。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-planar-contacts/README\.md](../docs/test-results/scene-physics2d-planar-contacts/README.md)、[docs/test-results/scene-physics2d-planar-contacts/native-full\.json](../docs/test-results/scene-physics2d-planar-contacts/native-full.json)、[docs/test-results/scene-physics2d-planar-contacts/native-final/validation\.json](../docs/test-results/scene-physics2d-planar-contacts/native-final/validation.json) |
| 交互与渲染 | **自由平面碰撞脚本的既有创作工作流**；复用普通脚本、三参数、审阅保存、事件/媒体与来源观察；扩展适用说明。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-planar-contacts/README\.md](../docs/test-results/scene-physics2d-planar-contacts/README.md)、[docs/test-results/scene-physics2d-planar-contacts/native-full\.json](../docs/test-results/scene-physics2d-planar-contacts/native-full.json)、[docs/test-results/scene-physics2d-planar-contacts/native-final/validation\.json](../docs/test-results/scene-physics2d-planar-contacts/native-final/validation.json) |

平台：Linux本地HTTP/Chrome中英日390px、Godot4.7.2真实无头及窗口、独立工程ZIP、0.2.5源码收录，实测完成于升版前工作树；安装仍0.2.0，Android/Bevy物理未接入，未验扬声器输出。边界：Godot0.28将原physics.character-contacts2d协议1扩至自由平面stop/slide，静态体与传感器无端口；无需启用characterMotion。；从冻结0.26及更早生成层组合唯一采集器；纯平面live薄层与原smoke路径调用同一既有移动方法，mixed保留原motor和jumped/landed顺序，不叠加0.27采集器。；读取本步已有原生碰撞集合；零motion时即使仍贴墙也可ended，不是几何分离或持续接触查询。同一设定多实例按稳定实例编号区分，不认领未知碰撞体metadata。；复用现有普通TXT起始脚本、三个参数、项目事件标量载荷及媒体订阅；旧TXT无需改写，新构建才接入；编辑与观察沿原权限链。；访问端口在_ready前注入；步末先结束后开始，回调重入受守护，关闭清集合和连接不合成ended。交互不读取有界trace。；新manifest/helper/原文库存随工程交付；保存的平面原脚本按冻结模板精确校验，篡改/链接/遗漏/孤儿和混合旧新采集器拒绝。旧生成器、作者schema、Rust/WASM及项目wire不变。。

下一步：继续独立定义持续接触、运动平台或动态刚体，并按真实玩法补完二维工作流。

<a id="runtime.physics2d_drop_through"></a>
### 逐角色单向平台下穿与作者输入脚本

`runtime.physics2d_drop_through` · 场景与执行 · 源码交付

入口：普通下穿脚本→绑定重力角色→按键请求→原生落下→原有落地/接触事件和媒体→来源与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **下穿作者脚本与输入边沿约定**；普通作者源只发出自己实例的请求，输入边沿与后端物理求解分开。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-drop-through/README\.md](../docs/test-results/scene-physics2d-drop-through/README.md)、[docs/test-results/scene-physics2d-drop-through/native-final\.json](../docs/test-results/scene-physics2d-drop-through/native-final.json)、[docs/test-results/scene-physics2d-drop-through/browser-first/browser\.json](../docs/test-results/scene-physics2d-drop-through/browser-first/browser.json) |
| 执行后端 | **逐角色下穿控制器、访问端口与交付库存**；复用既有移动钩子，只管理自身例外与访问生命周期，冻结旧层并验证新库存。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-drop-through/README\.md](../docs/test-results/scene-physics2d-drop-through/README.md)、[docs/test-results/scene-physics2d-drop-through/native-final\.json](../docs/test-results/scene-physics2d-drop-through/native-final.json)、[docs/test-results/scene-physics2d-drop-through/browser-first/browser\.json](../docs/test-results/scene-physics2d-drop-through/browser-first/browser.json) |
| 交互与渲染 | **下穿脚本普通创建与行为参数工作流**；复用现有创建、关联、参数审阅保存和来源导航，新增三语入口。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-drop-through/README\.md](../docs/test-results/scene-physics2d-drop-through/README.md)、[docs/test-results/scene-physics2d-drop-through/native-final\.json](../docs/test-results/scene-physics2d-drop-through/native-final.json)、[docs/test-results/scene-physics2d-drop-through/browser-first/browser\.json](../docs/test-results/scene-physics2d-drop-through/browser-first/browser.json) |

平台：Linux本地HTTP/Chrome中英日390px、Godot4.7.2真实无头及窗口、独立工程ZIP、0.2.5源码收录，实测完成于升版前工作树；安装仍0.2.0，Android/Bevy物理未接入，未验扬声器输出。边界：Godot0.29可选physics.character-drop-through2d只在同场景有重力角色与静态单向平台时提供；行为局部viento_character_drop协议1，仅protocol_version与request_drop，无新信号。；request_drop返回true仅表示排队；下一原生步复核角色着地与本次实际返回的向上支撑，未知或普通返回支撑拒绝；不补做几何接触全集查询。；只为自己绑定实例与对应平台添加临时碰撞例外，并清除着地避免同一步跳跃抢先；不传送、设速度、增加求解或更改平台和其他角色。；实际碰撞形状的全局包围盒脱离平台及margin后恢复；低重力、厚平台或紧邻下层障碍可延后恢复，无强制计时；关闭清自己持有的例外，旧访问端口失效。；新增普通TXT模板，唯一drop_action默认ui_down；上升沿请求，启动时已按住或持续按住不会反复请求，false不是报错。原18项模板保持。；0.2.7源码项目组装计划对原样下穿模板的drop_action核对项目映射，缺失时提供非阻断来源提示；ui_*与修改过的脚本不作缺失推断。；薄桥委托冻结0.28统一采集层和独立下穿控制器；无适用场景沿旧生成结果，新增交付清单及原文库存严格验证，作者schema、Rust/WASM与项目wire保持。。

下一步：继续推进持续接触、移动平台或动态刚体，并以真实二维玩法验证接口边界。

<a id="runtime.physics2d_platform_motion"></a>
### 轴向往返平台与重力角色承载

`runtime.physics2d_platform_motion` · 场景与执行 · 源码交付

入口：静态矩形平台→水平／垂直往返参数→检查审阅/应用草稿/保存→构建运行→承载/脱离→观察来源与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Rust平台规则、保真编辑与中立能力计划**；Rust独立领域规则，JS只承接原文编辑和可移植计划，渲染不决定轨迹语义。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-motion/README\.md](../docs/test-results/scene-physics2d-platform-motion/README.md)、[docs/test-results/scene-physics2d-platform-motion/core-summary\.json](../docs/test-results/scene-physics2d-platform-motion/core-summary.json)、[docs/test-results/scene-physics2d-platform-motion/native-final\.json](../docs/test-results/scene-physics2d-platform-motion/native-final.json) |
| 执行后端 | **水平轨迹与承载控制器、旧层组合和严格交付库存**；薄接线复用唯一求解；控制器只提供本步携带位移，库存保留冻结旧验证链。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-motion/README\.md](../docs/test-results/scene-physics2d-platform-motion/README.md)、[docs/test-results/scene-physics2d-platform-motion/core-summary\.json](../docs/test-results/scene-physics2d-platform-motion/core-summary.json)、[docs/test-results/scene-physics2d-platform-motion/native-final\.json](../docs/test-results/scene-physics2d-platform-motion/native-final.json) |
| 交互与渲染 | **现有物理编辑器平台参数与三语审阅保存**；复用检查、完整原文审阅、应用草稿和普通保存；空间编辑保持运动字段。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-motion/README\.md](../docs/test-results/scene-physics2d-platform-motion/README.md)、[docs/test-results/scene-physics2d-platform-motion/core-summary\.json](../docs/test-results/scene-physics2d-platform-motion/core-summary.json)、[docs/test-results/scene-physics2d-platform-motion/native-final\.json](../docs/test-results/scene-physics2d-platform-motion/native-final.json) |
| 共享 Rust 核心 | **垂直平台独立Rust/WASM检查与中立能力**；垂直增量独立于旧水平层；规则、原文提案、宿主生成及运行分别持有职责。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-vertical/README\.md](../docs/test-results/scene-physics2d-platform-vertical/README.md)、[docs/test-results/release-0\.2\.8/README\.md](../docs/test-results/release-0.2.8/README.md)、[docs/RELEASE\_0\.2\.8\.md](../docs/RELEASE_0.2.8.md) |
| 执行后端 | **垂直支撑、升降承载与严格生成库存**；垂直增量独立于旧水平层；规则、原文提案、宿主生成及运行分别持有职责。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-vertical/README\.md](../docs/test-results/scene-physics2d-platform-vertical/README.md)、[docs/test-results/release-0\.2\.8/README\.md](../docs/test-results/release-0.2.8/README.md)、[docs/RELEASE\_0\.2\.8\.md](../docs/RELEASE_0.2.8.md) |
| 交互与渲染 | **垂直运动方向表单与保真原文草稿交接**；垂直增量独立于旧水平层；规则、原文提案、宿主生成及运行分别持有职责。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-vertical/README\.md](../docs/test-results/scene-physics2d-platform-vertical/README.md)、[docs/test-results/release-0\.2\.8/README\.md](../docs/test-results/release-0.2.8/README.md)、[docs/RELEASE\_0\.2\.8\.md](../docs/RELEASE_0.2.8.md) |

平台：Linux本地HTTP/Chrome中英日390px、Godot4.7.2真实无头及窗口、独立工程ZIP、0.2.5源码收录，实测完成于升版前工作树；安装仍0.2.0，Android/Bevy物理未验收。边界：schema5可选platformMotion仅静态矩形；水平有符号终点偏移与速度独立于角色输入，可与oneWay组合。显式开启升级，关闭不降级，旧作者文件不自动迁移。；Rust独立inspectPlatformMotion规则与WASM能力标记；JS保真编辑/规划声明physics.platform-motion2d，Bevy明确拒绝。无运动schema5仅投影计划副本为4供冻结旧生成器使用。；Godot0.30独立控制器沿本次访问起点做恒速水平往返；只承载上次真实向上碰撞支撑且仍着地的characterMotion角色。携带位移合入原有单次求解与观察requestedMotion，不增加碰撞查询。；实际起跳和下穿复核执行当步停止承载；角色仍受原有墙体阻挡。支撑来自返回碰撞事实而非完整接触查询；普通平面角色不承载。；旧0.30水平层的边界：平台自身按轨迹移动，不自动避障；无竖直、旋转、多路径、侧推、挤压或动态刚体惯性。关闭或退出访问停止控制，重入从保存起点重新计时。；新清单、参数、helper及旧运行原文进入严格库存，继续完整旧生成检查。运行及观察协议保持，19项既有脚本起始内容保持；空间图只显示起点几何。；0.2.8收录（2026-11-04升版前实测）：schema6可选vertical/offsetY/speed，Rust独立inspectPlatformVertical及WASM标记；旧schema5水平保持，关闭或切回水平不降低schema6，仅实际vertical追加physics.platform-vertical2d。；Godot0.39独立垂直层保留水平生成文件，以原生静态模式同步显式时钟的当步垂直变换；原生支撑探测与单次角色移动分开。轨迹扫过范围及已确认乘客净空受阻时整步暂停相位，不补赶，受阻不发端点。；垂直乘客在唯一扫掠期间临时排除自己平台；原生支撑探测回流ground/contact/drop端口，但trace.contacts仍只记录该次移动扫掠，不能把空contacts推断为未着地。角色起跳或执行下穿停止承载。；升降单向平台只对自己拥有的下穿例外采用完全到平台下方或横向脱离后恢复，避免下降平台先离开角色时过早恢复；旧静态/水平下穿规则及作者已有例外保持。；新声明/helper/入口与可选下穿派生层严格库存认证后才归一化旧入口，完整旧校验继续；输入映射可组合；垂直内层仍为0.39，后续平台启停外层为0.40。资源包保留作者字节/身份/关系，工程ZIP包含新运行文件，旧托管构建需重建。；垂直增量随0.2.8源码收录，本机安装未更新；无旋转、斜线、叠堆传力、侧推、挤压伤害、刚体惯性或Bevy物理。Linux Chrome三语、Godot及迁移/交付的实际执行范围见独立专题。。

下一步：继续分别定义持续接触、旋转运动、动态刚体与发行交付，并按真实二维玩法验证；垂直增量的安装和其他后端另行验收。

<a id="runtime.physics2d_platform_events"></a>
### 平台端点原生通知与作者事件媒体接线

`runtime.physics2d_platform_events` · 场景与执行 · 源码交付

入口：普通端点TXT→保存登记→绑定移动平台与配置事件名→端点通知→项目事件/动画/声音→来源与工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **普通平台端点起始脚本与实例身份发布**；原生事实与作者项目事件分开，普通脚本决定发布名与本平台标量身份。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-events/README\.md](../docs/test-results/scene-physics2d-platform-events/README.md)、[docs/test-results/scene-physics2d-platform-events/native-final\.json](../docs/test-results/scene-physics2d-platform-events/native-final.json)、[docs/test-results/scene-physics2d-platform-events/browser-verification\.json](../docs/test-results/scene-physics2d-platform-events/browser-verification.json) |
| 执行后端 | **轨迹端点采集、访问局部端口与严格交付库存**；复用原轨迹与求解，在步末合并派发；保留历史源码与完整库存校验。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-events/README\.md](../docs/test-results/scene-physics2d-platform-events/README.md)、[docs/test-results/scene-physics2d-platform-events/native-final\.json](../docs/test-results/scene-physics2d-platform-events/native-final.json)、[docs/test-results/scene-physics2d-platform-events/browser-verification\.json](../docs/test-results/scene-physics2d-platform-events/browser-verification.json) |
| 交互与渲染 | **平台端点脚本普通创建、绑定与三语来源流程**；沿现有脚本和行为编辑入口，不在界面模拟端点或隐式建立跨区关系。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-events/README\.md](../docs/test-results/scene-physics2d-platform-events/README.md)、[docs/test-results/scene-physics2d-platform-events/native-final\.json](../docs/test-results/scene-physics2d-platform-events/native-final.json)、[docs/test-results/scene-physics2d-platform-events/browser-verification\.json](../docs/test-results/scene-physics2d-platform-events/browser-verification.json) |

平台：Linux本地HTTP/Chrome中英日390px、Godot4.7.2实际无头及窗口、独立工程ZIP、0.2.5源码收录，实测完成于升版前工作树；本机安装仍0.2.0，Android/Bevy物理未验收。边界：Godot0.31可选physics.platform-events2d；仅移动平台实例的行为获得访问局部viento_platform_events协议1，origin_reached/destination_reached均零参数。；通知表示本项目步内曾抵达该端点，每端每步至多一次；初始origin与零时长不通知，区间为(before,after]，多圈合并且两端按首次抵达顺序。不是逐次穿越计数。；独立薄桥复用冻结0.30唯一轨迹推进；原碰撞、角色事实与媒体更新结束后派发。闭访、切换请求、失效行为停止后续回调，重入没有旧通知。；普通TXT以origin_event/destination_event选择项目事件名，空名各自禁用；载荷为本平台UUID，来源复用冻结行为绑定。旧19项起始内容保持。；原生通知不依赖有界trace和累计项目发布预算；转为项目事件后仍受128次等旧预算，超限明确失败。长期交互执行与观察留存解耦尚待单独实施。；新场景入口、wrapper/helper/port/清单严格库存；原.30源和生成原文保留并继续完整旧校验。作者schema、Rust/WASM、项目运行及观察协议保持。；0.2.8收录的Godot0.39垂直内层复用同一端点端口和普通作者脚本，只对获准实际推进的轨迹产生通知；旧水平.31生成和证据保持。。

下一步：优先独立设计持续交互模式的执行预算与观察留存，再补更丰富的二维物理玩法。

<a id="runtime.observation_retention"></a>
### 原始观察留存、独立生命周期与工作台截断说明

`runtime.observation_retention` · 场景与执行 · 源码交付

入口：运行→全部准入帧与语义观察→有界原始保留窗→累计/保留/移出提示→成功/失败/取消证据

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **原始帧窗口与独立生命周期**；准入、回调和完整语义账本与原始数组分离。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-observation-retention/README\.md](../docs/test-results/runtime-observation-retention/README.md)、[docs/test-results/runtime-observation-retention/summary\.json](../docs/test-results/runtime-observation-retention/summary.json)、[docs/test-results/runtime-observation-retention/browser/browser-verification\.json](../docs/test-results/runtime-observation-retention/browser/browser-verification.json) |
| 本机服务与适配 | **交互会话保留与任务留存统计**；宿主选择原始窗口并保存范围；失败/取消与suite计数保持真实。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-observation-retention/README\.md](../docs/test-results/runtime-observation-retention/README.md)、[docs/test-results/runtime-observation-retention/summary\.json](../docs/test-results/runtime-observation-retention/summary.json)、[docs/test-results/runtime-observation-retention/browser/browser-verification\.json](../docs/test-results/runtime-observation-retention/browser/browser-verification.json) |
| 交互与渲染 | **三语日志及原始摘要留存说明**；展示已校验留存数量，保留语言/焦点与任务状态，不模拟执行完整性。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-observation-retention/README\.md](../docs/test-results/runtime-observation-retention/README.md)、[docs/test-results/runtime-observation-retention/summary\.json](../docs/test-results/runtime-observation-retention/summary.json)、[docs/test-results/runtime-observation-retention/browser/browser-verification\.json](../docs/test-results/runtime-observation-retention/browser/browser-verification.json) |

平台：Linux本地HTTP/Chrome中英日390px；真实Godot4.7.2无头项目及取消/失败、0.2.5源码收录，实测完成于升版前工作树，本机安装仍0.2.0；浏览器使用合成任务，原生另行验收。边界：reader累计准入计数与原始数组分开；retainedEvents默认4096，可选1–4096，旧4096准入硬预算不变。每次push和onEvent收到全部新准入帧。；独立lifecycle记录合法ready/finished，不以已轮出的原始数组推断；交互项目session尾部128，有限smoke完整记录保持。；语义观察内部原始缓存为1；事件/媒体/状态/访问/因果完整账本仍独立，未裁剪其历史或改变来源。；工作台日志32768 UTF16单元且不从代理对中间截断；raw events128条。公开total/retained/dropped，suite清空与取消后排空继续计数。；三语显示原始摘要与业务项目事件账本的区别；旧宿主缺metadata不捏造完整性。；事件128、state1024、audio/animation256、visit64、输出及时间等执行上限仍有效。本切片不是持续运行协议，也未修改Godot生成器。；Process UTF-8 byte retention, task UTF-16 offsets and runtime events have separate owners. Rotating logs never renews gameplay budgets.。

下一步：按单次调度设计执行预算和当前队列容量，再设计带因果锚点的语义账本留存及新的持续运行合同。

<a id="runtime.execution_budget"></a>
### 共用有限执行预算与原子准入

`runtime.execution_budget` · 场景与执行 · 源码交付

入口：输入/当前容量校验→整组额度准入→独立身份递增→队列执行与观察

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **可移植七维准入与事件账本**；规则与序号和观察无关，事件语义验证在其他检查通过后原子预留。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-execution-budget/README\.md](../docs/test-results/runtime-execution-budget/README.md)、[docs/test-results/runtime-execution-budget/candidate-native-final\.log](../docs/test-results/runtime-execution-budget/candidate-native-final.log)、[docs/test-results/runtime-execution-budget/candidate-native-final-exit\.json](../docs/test-results/runtime-execution-budget/candidate-native-final-exit.json) |
| 执行后端 | **Godot有限预算生成层和严格库存**；生成阶段投影同一策略，宿主校验库存，Godot各服务独立管理身份和当前容量。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-execution-budget/README\.md](../docs/test-results/runtime-execution-budget/README.md)、[docs/test-results/runtime-execution-budget/candidate-native-final\.log](../docs/test-results/runtime-execution-budget/candidate-native-final.log)、[docs/test-results/runtime-execution-budget/candidate-native-final-exit\.json](../docs/test-results/runtime-execution-budget/candidate-native-final-exit.json) |

平台：可移植JavaScript策略与真实Godot4.7.2无头项目、0.2.5源码收录，实测完成于升版前工作树；新项目生成层和执行适配器0.32.0，安装仍0.2.0。边界：七维累计策略同源：事件注册/发布/接收者/字节、状态修改、音频请求、动画请求。多维一次准入，失败不部分消耗。；业务sequence/revision与动画reserved_count保持单调；当前队列/活跃订阅/存储容量独立，重复订阅和无变化状态不计费。；新生成project严格转换已知模板并登记helper和policy库存；旧源冻结，历史工程走原校验。；项目协议4/7/10/11、assembly schema和作者格式不变；未新增生产协议帧或作者预算API。；仍为会话累计预算；没有reset、持续运行profile、语义账本裁剪或解除时长/输出/4096准入上限。；Bevy、Rust/WASM和界面此次没有新预算适配。。

下一步：设计由宿主控制的调度周期及跨周期因果归属，先完成语义留存契约再开放连续运行。

<a id="runtime.execution_clock"></a>
### 宿主调度窗口与有限预算用量观察

`runtime.execution_clock` · 场景与执行 · 源码交付

入口：普通作者调用→真实引擎帧对→七维预算差值→独立观察流→32窗口留存→会话结果核对

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **独立调度观察流与七维窗口校验**；纯观察合同组合原reader，不能取得预算重置或业务执行权限。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-execution-clock/README\.md](../docs/test-results/runtime-execution-clock/README.md)、[scripts/tests/project-execution-clock\.test\.mjs](../scripts/tests/project-execution-clock.test.mjs)、[scripts/tests/project-execution-clock-backends\.test\.mjs](../scripts/tests/project-execution-clock-backends.test.mjs) |
| 执行后端 | **Godot时钟采集与冻结预算观察包装**；引擎读取真实调度时钟，旧准入委托原对象；严格库存登记独立autoload和facade。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-execution-clock/README\.md](../docs/test-results/runtime-execution-clock/README.md)、[scripts/tests/project-execution-clock\.test\.mjs](../scripts/tests/project-execution-clock.test.mjs)、[scripts/tests/project-execution-clock-backends\.test\.mjs](../scripts/tests/project-execution-clock-backends.test.mjs) |
| 本机服务与适配 | **调度摘要会话持久化与任务交接**；运行和取消均保存最后有效摘要，任务接口复制独立DTO，不改变项目语义账本。 | 4 / 4 / 4 / 2 | [docs/test-results/runtime-execution-clock/README\.md](../docs/test-results/runtime-execution-clock/README.md)、[scripts/tests/project-execution-clock\.test\.mjs](../scripts/tests/project-execution-clock.test.mjs)、[scripts/tests/project-execution-clock-backends\.test\.mjs](../scripts/tests/project-execution-clock-backends.test.mjs) |

平台：可移植JS读取合同，Linux本地宿主与Godot4.7.2真实无头、0.2.5之后开发工作树，Godot执行适配器0.33.0；安装仍0.2.0，未新增界面或Bevy接入。边界：真实Engine idle/physics计数对定位有预算活动的观察窗口，同一窗口合并成功调用；不是因果事务、宿主调度额度或作者可推进的周期。；七维窗口差值与累计预算独立核对；原有限累计上限不reset，flush、切场景和deferred不主动补充额度。；0.33独立autoload和预算facade组合冻结0.32生成结果；原GDScript、作者格式和项目协议4/7/10/11保持。新独立观察前缀协议1与原流组合。；reader校验时钟/序号/向量单调及差值一致，最近32窗口，8192帧和16KiB行边界；非法观察不覆盖已准入状态，旧协议有自己的准入和原始留存。；session及任务接口保留累计总量/窗口/移出数量；取消和异常标incomplete，只证明最后有效样本。无预算调用的正常会话记录零用量终态窗。；观察不裁剪完整事件/动画语义账本，也未增加新的界面控件、无限运行模式或引擎无关调度实现。。

下一步：动画请求身份及接受/应用观察已独立接入；继续音频/事件排队身份、跨尾部因果位置与未决引用保留，再设计实时准入。

<a id="runtime.causal_anchors"></a>
### 项目因果锚点与引用保留

`runtime.causal_anchors` · 场景与执行 · 源码交付

入口：完整准入观察→保留根→触发与命令引用闭包→冻结投影→会话与任务接口

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **纯因果锚点保留与引用闭包**；独立纯投影校验完整观察，不拥有执行、预算或作者写入权限。 | 4 / 4 / 3 / 2 | [docs/test-results/runtime-causal-anchors/README\.md](../docs/test-results/runtime-causal-anchors/README.md)、[docs/test-results/runtime-causal-anchors/native-final\.log](../docs/test-results/runtime-causal-anchors/native-final.log)、[scripts/tests/project-causal-anchors-godot\.test\.mjs](../scripts/tests/project-causal-anchors-godot.test.mjs) |
| 本机服务与适配 | **因果锚点会话保存与任务复制**；准入后捕获一致投影，持久化与任务消费者使用分离副本。 | 4 / 4 / 3 / 2 | [docs/test-results/runtime-causal-anchors/README\.md](../docs/test-results/runtime-causal-anchors/README.md)、[docs/test-results/runtime-causal-anchors/native-final\.log](../docs/test-results/runtime-causal-anchors/native-final.log)、[scripts/tests/project-causal-anchors-godot\.test\.mjs](../scripts/tests/project-causal-anchors-godot.test.mjs) |

平台：可移植JavaScript合同与Linux本地Node宿主，Godot4.7.2真实无头验证、0.2.5之后开发工作树；Godot适配器0.33.0保持，未新增界面或安装验收。边界：四类节点沿用完整账本身份与来源：事件、动画命令、动画完成、状态进入；默认每类最近16项，可设0–64。；未决事件/完成投递、当前访问目标基线、每控制器最近进入成为保留根；依赖闭包独立于最近尾部，不重编号。；trigger、global-watermark、playback-command分开；逐实例目标命令与全局截止可不同，跨访问自动播放不伪造来源。；从严格校验的完整观察产生冻结副本；成功、取消和通知异常保存最后合法投影，实时/最终任务接口复制数据。；现有时钟输出不能证明精确窗口归属；未增加排队请求ID，最近控制器进入不等于实时活跃状态。；完整语义账本、退休身份、FIFO、去重与有限预算保持；没有执行账本裁剪、连续运行或新协议升级。。

下一步：动画与音频请求观察、既有事件发布及逐接收者位置已分别接入；继续其他跨尾部因果引用保留，再依据FIFO和稳定身份设计完整账本退休与实时准入。

<a id="runtime.execution_frames"></a>
### 业务回执精确引擎帧与位置留存

`runtime.execution_frames` · 场景与执行 · 源码交付

入口：真实输出时钟→独立封套→原业务准入→128条位置尾部→会话与任务核对

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **精确业务位置纯封套读取与留存**；只负责位置合同，原reader继续准入业务；不推测预算归属。 | 4 / 4 / 3 / 2 | [docs/test-results/runtime-execution-frames/README\.md](../docs/test-results/runtime-execution-frames/README.md)、[scripts/tests/project-execution-frames-godot\.test\.mjs](../scripts/tests/project-execution-frames-godot.test.mjs)、[scripts/tests/project-execution-frames\.test\.mjs](../scripts/tests/project-execution-frames.test.mjs) |
| 执行后端 | **Godot真实帧采集与生成库存**；转换已知生成副本，helper独立采集真实Engine时钟并由严格库存核验。 | 4 / 4 / 3 / 2 | [docs/test-results/runtime-execution-frames/README\.md](../docs/test-results/runtime-execution-frames/README.md)、[scripts/tests/project-execution-frames-godot\.test\.mjs](../scripts/tests/project-execution-frames-godot.test.mjs)、[scripts/tests/project-execution-frames-backends\.test\.mjs](../scripts/tests/project-execution-frames-backends.test.mjs) |
| 本机服务与适配 | **位置会话持久化与任务交接**；重生成核对完整backend，保存最后有效观察并复制任务DTO，不承担渲染。 | 4 / 4 / 3 / 2 | [docs/test-results/runtime-execution-frames/README\.md](../docs/test-results/runtime-execution-frames/README.md)、[scripts/tests/project-execution-frames-godot\.test\.mjs](../scripts/tests/project-execution-frames-godot.test.mjs)、[scripts/tests/project-execution-frames-host\.test\.mjs](../scripts/tests/project-execution-frames-host.test.mjs) |

平台：可移植JavaScript合同与Linux本地Node宿主；Godot4.7.2音频修订工具真实无头验证、0.2.5之后工作树，Godot适配器0.34.0；未新增UI或更新Studio安装。边界：封套协议1仅增加连续index和真实idle/physics对，内部项目协议4/7/10/11 DTO保持；新构建不重复输出裸业务帧。；原业务准入成功才记录位置；默认最近128条，仅含业务身份，不复制负载；4096次尝试及原行预算继续生效。；位置与预算窗口独立，零成本回执不制造窗口；旧因果锚点不自动保留已移出的精确位置。；新helper/sidecar/原副本严格核对已知源码；宿主完整重生成backend描述后选择能力，篡改记录不能降级校验。；异常与取消保留已接受事实；业务通知异常不重放，独立clock通知可完成原有收尾。；旧GDScript保持，预算/clock库存JS接口变化改变指纹，旧冻结构建须显式重建；未增加请求ID、账本裁剪、连续运行或Bevy适配。。

下一步：动画与音频请求观察、既有事件发布及逐接收者位置已分别接入；继续其他跨尾部因果引用保留，再依据FIFO和稳定身份设计完整账本退休与实时准入。

<a id="runtime.animation_requests"></a>
### 动画排队请求身份与结果观察

`runtime.animation_requests` · 场景与执行 · 源码交付

入口：成功入队→独立请求ID/接受时钟→原业务回执→精确应用或中止→未决与终态留存→会话交接

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **动画请求纯观察与未决保留**；按冻结计划核对身份、FIFO、时刻及明确结果，原reader继续拥有业务准入。 | 3 / 3 / 3 / 2 | [docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-animation-requests\.test\.mjs](../scripts/tests/project-animation-requests.test.mjs) |
| 执行后端 | **Godot动画队列观察与严格库存**；仅转换已知队列副本的成功接受/应用/clear输出点；不重新调度或返还预算。 | 3 / 3 / 3 / 2 | [docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-animation-requests-backends\.test\.mjs](../scripts/tests/project-animation-requests-backends.test.mjs)、[scripts/tests/project-animation-requests-godot\.test\.mjs](../scripts/tests/project-animation-requests-godot.test.mjs) |
| 本机服务与适配 | **动画请求会话保存与任务交接**；保存分离快照并核对完整backend，异常后保留请求与独立业务证据。 | 3 / 3 / 3 / 2 | [docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-animation-requests-host\.test\.mjs](../scripts/tests/project-animation-requests-host.test.mjs) |

平台：可移植JavaScript合同与Linux本地Node宿主；Godot4真实无头范围由本轮专题另行验证、0.2.6 发布时适配器0.36.0；含音轨生成0.36、无音轨有动画0.35、两者均无0.34；该轮未更新安装。边界：accepted身份与执行commandSequence分开；仅成功预留入队分配连续1–256请求ID，待处理容量仍64。；冻结计划核对访问/绑定/实例/对象/目标及作者来源；seek接受时按整段duration，选片后的执行范围由原命令reader负责。；applied必须匹配FIFO队首、已准入原回执和当前executionFrameIndex/clock；discarded只在合法运行error后反映实际abort清队列。；pending只表示结果证据未齐，可能已有执行回执；取消和回调异常不得推定未执行或已丢弃，不重放原业务。；默认最近128条终态加全部未决；16KiB UTF-8行、512次尝试与128诊断有界，原项目协议4/7/10/11及所有累计预算保持。；生成helper/sidecar/原副本严格核对已知源码；完整backend与执行指纹继续守护会话和交付，未接入Bevy。；动画历史定向与真实Godot证据独立记录；本轮与音频复用共用队列观察，音频另有独立功能及验证范围，事件请求身份、跨尾部因果位置和continuous仍未覆盖。。

下一步：动画与音频请求观察、既有事件发布及逐接收者位置已分别接入；继续其他跨尾部因果引用保留，再依据FIFO和稳定身份设计完整账本退休与实时准入。

<a id="runtime.audio_requests"></a>
### 音频排队请求身份与结果观察

`runtime.audio_requests` · 场景与执行 · 源码交付

入口：音频成功入队→独立请求ID/接受时钟→原播放或停止回执→精确应用或中止→未决与终态留存→会话交接

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **共用队列观察与音频领域校验**；共用有界观察机制并分离音频领域准入，核对冻结音轨、FIFO、真实帧位置与明确结果。 | 3 / 3 / 3 / 2 | [docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-audio-requests\.test\.mjs](../scripts/tests/project-audio-requests.test.mjs)、[scripts/tests/project-animation-requests\.test\.mjs](../scripts/tests/project-animation-requests.test.mjs) |
| 执行后端 | **Godot音频队列观察与严格库存**；仅转换已知音频队列生成副本的接受/应用/clear点，严格验证库存与原字节；不调度或增加预算。 | 3 / 3 / 3 / 2 | [docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-audio-requests-backends\.test\.mjs](../scripts/tests/project-audio-requests-backends.test.mjs)、[scripts/tests/project-audio-requests-godot\.test\.mjs](../scripts/tests/project-audio-requests-godot.test.mjs) |
| 本机服务与适配 | **音频请求会话保存与任务交接**；按独立能力组合reader并保存分离快照，异常后保留已接受请求与原业务事实；不把回执当作设备出声。 | 3 / 3 / 3 / 2 | [docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-audio-requests-host\.test\.mjs](../scripts/tests/project-audio-requests-host.test.mjs) |

平台：可移植JavaScript合同与Linux本地Node宿主；Godot4真实无头范围由本轮专题单列、0.2.5之后工作树，Godot描述符0.36.0；含音轨生成0.36，无音轨有动画0.35，两者均无0.34；未新增界面或更新安装。边界：共用队列reader只负责分流、时钟/FIFO关联、留存与异常收尾；音频和动画领域模块分别核对冻结计划及原业务回执。；音频成功预留后分配连续requestId并入队，随后输出接受标记，独立于动画编号及执行commandSequence；两域各自保持256次会话预算和64条待处理容量。；origin五种身份与音轨来自冻结计划，作者来源和resourceId只从冻结绑定及轨道声明补齐；仅支持既有play/stop。；applied必须匹配队首、已准入audio-command和当前精确executionFrameIndex/clock；它证明后端调用及回执，不证明设备已经出声。；discarded只接受合法业务error后的FIFO清理标记，由abort循环于移除队首前同步输出；不推定播放发生或失败。缺完整applied保持pending，已有回执也不推定未执行或已丢弃。；默认最近128条终态加全部pending；16KiB UTF-8行、512次前缀尝试和128诊断有界。混合项目不合并计数，不改变原音频先于动画的drain顺序。；生成helper/sidecar/原副本与唯一变换逐字核对，固定音频Buffer组合旧库存仍须真实读取实际文件；原业务协议4/7/10/11与GDScript模板保持。；核心136项与宿主/库存定向已验证，新音频真实Godot7项、旧动画/迁移8项、原音频5项及库存真实导入回归通过且来源不变；最终app-only待报告确认，没有设备出声验收、事件请求身份、账本裁剪或continuous。。

下一步：动画与音频请求观察、既有事件发布及逐接收者位置已分别接入；继续其他跨尾部因果引用保留，再依据FIFO和稳定身份设计完整账本退休与实时准入。

<a id="runtime.event_positions"></a>
### 项目事件发布与逐接收者回执位置保留

`runtime.event_positions` · 场景与执行 · 源码交付

入口：原发布/投递准入→精确业务帧→发布及逐接收者位置→已结清尾部/全部未决→会话任务交接→只读面板

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **事件账本与精确帧的位置保留**；从唯一已准入事件事实及其精确帧保留发布/逐接收者位置，已结清尾部与全部未决分开保留；不管理业务队列或预算。 | 3 / 3 / 3 / 2 | [docs/test-results/runtime-event-positions/README\.md](../docs/test-results/runtime-event-positions/README.md)、[docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-event-positions\.test\.mjs](../scripts/tests/project-event-positions.test.mjs) |
| 执行后端 | **Godot事件位置reader选择与指纹**；仅按既有精确帧能力和协议选择观察reader并冻结实现指纹，保留旧reader入口；没有新增生成产物或backend能力。 | 3 / 3 / 3 / 2 | [docs/test-results/runtime-event-positions/README\.md](../docs/test-results/runtime-event-positions/README.md)、[docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-event-positions-host\.test\.mjs](../scripts/tests/project-event-positions-host.test.mjs) |
| 本机服务与适配 | **事件位置会话保存与任务交接**；保存分离的会话与任务快照，准入后回调异常及取消仍保留已确认位置，尾帧收尾不重放原业务。 | 3 / 3 / 3 / 2 | [docs/test-results/runtime-event-positions/README\.md](../docs/test-results/runtime-event-positions/README.md)、[docs/BACKEND\_MIDDLEWARE\.md](../docs/BACKEND_MIDDLEWARE.md)、[scripts/tests/project-event-positions-host\.test\.mjs](../scripts/tests/project-event-positions-host.test.mjs) |
| 可移植 JS 语义 | **事件位置快照语义校验与独立副本**；校验受限快照及已保留证据之间的次序和统计，返回不与宿主共享的结果；不推导缺失回执。 | 3 / 3 / 3 / 2 | [docs/test-results/runtime-event-positions-ui/README\.md](../docs/test-results/runtime-event-positions-ui/README.md)、[scripts/tests/project-event-positions-query\.test\.mjs](../scripts/tests/project-event-positions-query.test.mjs)、[scripts/tests/project-event-positions-build-ui\.test\.mjs](../scripts/tests/project-event-positions-build-ui.test.mjs) |
| 交互与渲染 | **事件位置只读面板与运行归属接线**；在构建工作台只读展示位置，按当前项目任务、后端、构建、快照和冻结成员筛选，不要求旧运行账本可用。 | 3 / 3 / 3 / 2 | [docs/test-results/runtime-event-positions-ui/README\.md](../docs/test-results/runtime-event-positions-ui/README.md)、[docs/test-results/project-architecture/README\.md](../docs/test-results/project-architecture/README.md)、[scripts/tests/project-event-positions-observation-ui\.test\.mjs](../scripts/tests/project-event-positions-observation-ui.test.mjs) |

平台：可移植JavaScript观察与Linux本地Node宿主；Godot真实引擎验收范围由本轮专题另记、0.2.5之后未发布工作树；新增只读Web面板；无安装或其他执行后端接入；Godot描述符与生成版本保持。边界：复用已有event-publish接受回执与event-delivery handled/skipped回执；沿用sequence/subscriptionId，不增加sideband、请求ID、GDScript/helper、清单或backend能力。；原事件总线继续核对冻结发送/接收绑定、标量载荷、令牌与FIFO；位置只取已准入execution-frame封套的真实idle/physics时钟及索引，拒绝帧不会新增证据。；eventPositions items保留旧ledger条目及published位置；handled/skipped接收者增加delivered，pending没有该字段；双方source只来自冻结声明。；默认按发布sequence保留最近32条已结清记录加全部未决；零接收者立即结清，可先于更早未决记录完成；部分完成条目保留全部接收者及已有位置。；counts分开published/settled/pending及预留deliveries/handled/skipped/pendingDeliveries；retention记录保留与移出，不裁剪原完整语义账本、退休令牌或返还预算。；位置证明对应回执已输出，不是回调开始时刻；回调可在缺回执前产生副作用，pending不证明未执行；失败或取消不制造discarded。；宿主处理准入后业务/位置回调抛错、空初始化失败和下游尾帧，保存唯一已接受事实并标incomplete；会话及任务getter副本互不回写。；Godot仅在project、protocol>=3且已有runtime.execution-frames时组合；无cap、旧协议/reader和其他后端保持原字段。backend descriptor0.36及生成字节不变，executionAdapter纳入新reader导致旧冻结构建须重建。；新事件core23项、宿主12项与既有链共171项定向通过，核心跨通道收尾回归57项通过；新事件6项及旧媒体14项真实Godot通过，定向1406份与原生1353份源码分别在各次执行期间不变，每个新原生案例58份来源不变。原生运行后仅调整两份非原生测试，生产与原生夹具保持；完整检查8667项、8105通过、562条件跳过，该轮无其他后端、设备、新UI或安装验收。；本轮独立只读面板消费严格校验后的快照，匹配项目运行与冻结成员；不依赖旧账本，历史协议、Bevy和缺失数据不显示；待处理不证明回调未执行。验证范围见事件位置UI专题。；下方已有reader、后端和宿主评分记录为前一轮历史审查；其中“无新界面”描述当时范围，新增验证器与界面评分另列。。

下一步：继续核验其他跨尾部因果引用与长期运行；跨后端项目事件、安装与设备体验分别验收。

<a id="runtime.physics2d_character_intent"></a>
### 逐实例角色运动意图与 Godot 行为端口

`runtime.physics2d_character_intent` · 场景与执行 · 源码交付

入口：重力角色 controls=none→普通 Godot 运动脚本→保存与绑定→构建→单步请求→原物理求解与观察

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **作者运动意图脚本与普通脚本创建**；普通 GDScript 起始内容从动作边沿构造单步意图；创建和保存仍走既有脚本流程。 | 3 / 2 / 3 / 2 | [docs/test-results/character-intent/README\.md](../docs/test-results/character-intent/README.md)、[scripts/tests/character-intent-starter\.test\.mjs](../scripts/tests/character-intent-starter.test.mjs) |
| 执行后端 | **Godot逐角色意图端口、单步消费和生成库存**；Godot角色与行为访问各自隔离；由原角色运动器消费意图，并经独立库存验证与旧分支组合。 | 3 / 2 / 3 / 2 | [docs/test-results/character-intent/README\.md](../docs/test-results/character-intent/README.md)、[scripts/tests/project-character-intent-godot\.test\.mjs](../scripts/tests/project-character-intent-godot.test.mjs)、[scripts/tests/scene-physics2d-character-intent-inventory\.test\.mjs](../scripts/tests/scene-physics2d-character-intent-inventory.test.mjs) |
| 交互与渲染 | **普通脚本入口的角色意图模板与本地化**；复用普通创建列表与中英日文案；不自动建立行为绑定或跨工作区写入。 | 3 / 2 / 2 / 2 | [docs/test-results/character-intent/README\.md](../docs/test-results/character-intent/README.md)、[scripts/tests/script-create-ui\.test\.mjs](../scripts/tests/script-create-ui.test.mjs)、[scripts/tests/character-intent-starter\.test\.mjs](../scripts/tests/character-intent-starter.test.mjs) |

平台：Godot 4 Linux 0.2.7源码；具体实测范围见本轮报告、Bevy、Android 原生及已安装程序尚未声明或验收。边界：只有同一实例同时启用角色重力运动并选择 controls=none 时，绑定行为在 _ready 前获得访问局部 viento_character_intent 端口；旧 arrows 路径保留。；protocol_version=1；submit(axis,jump) 的 axis 为有限 [-1,1] 数值，jump 为布尔值；true 仅表示入队，不表示实际位移或起跳。；每角色最多一个待消费请求，先到先受理；下一项目步一次性消费，未提交时水平意图归零；不缓存空中跳跃，不改变既有起跳和落地事实。；请求与行为绑定和场景访问关联，暂停时不接收新请求，暂停前请求待恢复；行为失效、退出或关闭不允许残留旧请求。；新合格场景通过 Godot0.37 可选能力组合原生求解、下穿与平台包装；保留旧模板及无合格角色时的原生成分支，不扫描脚本文本猜测能力。；意图合同是运行行为接口，当前只有 Godot 实现；不是中立独立 SDK、Bevy 物理、多平台设备验收或原生 Nuislang。作者 schema、项目 wire 继续不变。；最终完整应用检查8709项、8133通过、576条件跳过；新能力12项真实Godot通过，正式生成工程脚本检查及旧链回归见专题。；0.2.7源码的普通起始脚本可通过行为文本参数选择左、右、跳跃动作；每个绑定独立配置，原作者脚本不自动改写。独立输入映射可在 Studio 编辑、保存并由组装引用，Godot 构建注册受限物理键；与内置动作可能同时触发，实测见项目输入映射专题。；新项目动作检查对原样官方Godot角色运动意图脚本的三个动作参数及单向平台下穿脚本的drop_action给非阻断缺失提示；引用映射时核对动作，无映射时提示显式自定义动作。保守排除ui_*，不推断自定义脚本或运行时注册，也不改写作者内容。提示位置指向行为绑定，最多256条并提示结果省略。。

下一步：继续扩展输入设备、项目物理回放支持范围、自由平面输入和 Bevy 接入，并评估长期多控制器仲裁；设备及安装单独验收。

<a id="runtime.physics2d_platform_control"></a>
### 行为局部平台启停与事件驱动机关

`runtime.physics2d_platform_control` · 场景与执行 · 源码交付

入口：普通TXT平台控制模板→显式绑定移动平台→触发区项目事件→下一物理步启停→支撑与来源核对→作者迁移/工程交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **普通平台启停TXT模板与三语脚本作者入口**；普通作者脚本只处理参数、项目事件与启停意图；保存由既有作者工作流负责。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-control/README\.md](../docs/test-results/scene-physics2d-platform-control/README.md)、[docs/test-results/scene-physics2d-platform-control/author-evidence\.json](../docs/test-results/scene-physics2d-platform-control/author-evidence.json)、[docs/test-results/scene-physics2d-platform-control/paused-character\.json](../docs/test-results/scene-physics2d-platform-control/paused-character.json) |
| 执行后端 | **访问局部平台控制端口与独立物理步开关**；后端独立控制器验证访问/行为/平台身份，保持支撑求解和历史轨迹职责。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-control/README\.md](../docs/test-results/scene-physics2d-platform-control/README.md)、[docs/test-results/scene-physics2d-platform-control/author-evidence\.json](../docs/test-results/scene-physics2d-platform-control/author-evidence.json)、[docs/test-results/scene-physics2d-platform-control/paused-character\.json](../docs/test-results/scene-physics2d-platform-control/paused-character.json) |
| 本机服务与适配 | **可选控制层生成与历史库存认证组合**；宿主根据实际轨迹选择可选生成层，严格认证新旧运行文件并交付工程。 | 4 / 4 / 3 / 2 | [docs/test-results/scene-physics2d-platform-control/README\.md](../docs/test-results/scene-physics2d-platform-control/README.md)、[docs/test-results/scene-physics2d-platform-control/author-evidence\.json](../docs/test-results/scene-physics2d-platform-control/author-evidence.json)、[docs/test-results/scene-physics2d-platform-control/paused-character\.json](../docs/test-results/scene-physics2d-platform-control/paused-character.json) |

平台：Linux本地HTTP/Chrome中英日390px、Godot4.7.2真实无头与隔离窗口、独立工程ZIP、0.2.8源码收录，实测完成于升版前工作树；本机安装仍0.2.0，Android/Bevy物理未接入。边界：Godot0.40仅对项目实际移动平台叠加physics.platform-control2d；不扫描任意作者脚本推断能力，不改变作者格式、Rust/WASM、项目或物理观察协议。无移动平台的生成结果保持。；viento_platform_control协议1仅授予绑定平台的当次访问行为；request_running严格布尔、每平台每接收步首个有效请求、下一物理步应用；read_running为已应用作者开关，受阻不等同暂停开关。；准确端口对象、行为父子关系、平台与访问身份联合复核；伪造或移除行为不持有控制权，离场撤销、清队列，重入默认运行。；暂停冻结相位且不补赶，不虚报端点，支撑/碰撞/下穿照常执行；无反转、变速、seek、传力或刚体接口。；普通TXT模板四参数initial_running/resume_event/pause_event/instance_id；接收载荷过滤不路由目标，不自动聚合多对象占用。事件竞争保留最新作者期望并物理回调重试，仅受理清除；原生首请求契约不保证竞争公平。；压力板使用既有传感器进入/离开事件接线；脚本、引用、行为参数仍分别显式保存，取消与应用草稿不隐式写入其他文档。；控制层与历史垂直/端点库存先独立认证再归一化，原水平/垂直文件保持并继续完整检查；工程ZIP含运行源码，作者资源包保留字节/身份/关系。接收者仍需对应Godot工具。。

下一步：继续按真实玩法补持续接触与机关组合；多绑定仲裁、公平性、动态刚体和其他后端另行定义，安装验收独立进行。

<a id="runtime.physics2d_sensor_occupancy"></a>
### 多对象触发区占用与压力板首入末离事件

`runtime.physics2d_sensor_occupancy` · 场景与执行 · 源码交付

入口：新建占用TXT→普通保存/显式sensor绑定→空/非空汇总→项目事件/平台载荷过滤→首入末离与源观察→作者迁移/工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **触发区占用普通作者源码与品牌草稿入口**；起始内容与品牌草稿入口只生成普通源码；保存/绑定由已有作者端口持有。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-physics2d-sensor-occupancy/README\.md](../docs/test-results/scene-physics2d-sensor-occupancy/README.md)、[docs/test-results/scene-physics2d-sensor-occupancy/browser-authoring/browser\.json](../docs/test-results/scene-physics2d-sensor-occupancy/browser-authoring/browser.json)、[docs/test-results/scene-physics2d-sensor-occupancy/native-final/native\.json](../docs/test-results/scene-physics2d-sensor-occupancy/native-final/native.json) |
| 执行后端 | **触发区占用普通作者源码与品牌草稿入口**；生成后的普通GDScript通过公开Area2D与项目事件处理对象集合；控制平台与物理求解保持既有职责。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-physics2d-sensor-occupancy/README\.md](../docs/test-results/scene-physics2d-sensor-occupancy/README.md)、[docs/test-results/scene-physics2d-sensor-occupancy/browser-authoring/browser\.json](../docs/test-results/scene-physics2d-sensor-occupancy/browser-authoring/browser.json)、[docs/test-results/scene-physics2d-sensor-occupancy/native-final/native\.json](../docs/test-results/scene-physics2d-sensor-occupancy/native-final/native.json) |

平台：Linux本地HTTP/Chrome中英日390px；真实Godot4.7.2无头与工程ZIP，实测范围按专题、0.2.8后的工作树；未更新安装、Android、Windows/macOS或Bevy物理。边界：新增普通作者starter godot-physics-sensor-occupancy；创建、登记、引用、绑定与两个文本参数均沿既有审阅/草稿/普通保存，无隐式写入。旧逐对象sensor模板与载荷保持。；真实Area2D信号和初始化已知重叠为事实来源，只纳入带规范实例UUID的PhysicsBody2D，按实际对象ID去重、weakref与tree_exiting清理；不读取生成场景actors/物理私有目录，也不声称认证作者可伪造metadata的登记身份。；occupied_event默认physics.occupied、vacant_event默认physics.vacant；双非空不同名，空名各自禁用；载荷均为触发区自身UUID，可复用平台控制instance_id过滤器区分同名压力板。数量与逐对象UUID不作为本模板载荷。；初始空不发布vacant，初始已占用延迟至正常_ready后纳入；同派发批按最终空/非空变化发送，短脉冲或A离B进不制造假空板，不逐帧stay。；暂停/disabled期间保留最终对象集合，恢复后仅发最终边；退出清连接和dirty、不补空板。可用端口拒绝发布时明确报错并停发，不无限重试或绕过预算；迟订阅不重放过去边缘。；平台初始状态由原initial_running设置，请求仍由0.40访问局部端口下一物理步应用；多压力板AND/OR条件、计数广播、动态刚体和持续角色接触不在本切片。；不新增后端能力、作者schema、Rust/WASM规则、运行协议、生成器版本或通用GUI模块。普通可编辑GDScript按Godot执行，未给Bevy授予物理支持。；真实Chrome从模板预览/取消到TXT普通保存、引用与sensor绑定/参数保存重开，Godot验证多人/两板/旧模板共存、事件双方来源、场景往返、取消与离线交付；原文/UUID/参数/关系经资源包恢复。实测环境和全量条件跳过见本轮报告，不作安装验收。。

下一步：按真实玩法另行定义多触发区AND/OR聚合、计数变化或中立传感器事实端口；持续角色接触、动态刚体和其他后端分别准入，不把扫掠边缘当几何接触。

<a id="runtime.physics2d_case_inspection"></a>
### 物理验收条目到精确样本与声明来源的只读调试

`runtime.physics2d_case_inspection` · 场景与执行 · 源码交付

入口：受限物理验收→通过/失败条目→精确实例/访问/步骤/序号→独立物理声明来源→普通保存/重建

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **精确物理样本的临时身份解析**；纯样本身份解析独立于验收/视图/宿主，复用既有观察验证器。 | 4 / 4 / 4 / 3 | [docs/test-results/physics-case-inspection/README\.md](../docs/test-results/physics-case-inspection/README.md)、[docs/test-results/physics-case-inspection/browser-request-diagnostic-2026-11-04/browser\.json](../docs/test-results/physics-case-inspection/browser-request-diagnostic-2026-11-04/browser.json)、[docs/test-results/physics-case-inspection/unit-final\.log](../docs/test-results/physics-case-inspection/unit-final.log) |
| 交互与渲染 | **物理验收结果的只读选择端口及守护接线**；构建控制器复核验收，以显式选择端口交给独立观察视图；导航及作者保存仍由原端口持有。 | 4 / 4 / 3 / 3 | [docs/test-results/physics-case-inspection/README\.md](../docs/test-results/physics-case-inspection/README.md)、[docs/test-results/physics-case-inspection/browser-request-diagnostic-2026-11-04/browser\.json](../docs/test-results/physics-case-inspection/browser-request-diagnostic-2026-11-04/browser.json)、[docs/test-results/physics-case-inspection/unit-final\.log](../docs/test-results/physics-case-inspection/unit-final.log) |

平台：Linux本地HTTP/真实Chrome中英日390px及宽屏，真实Godot4.7.2有限物理回放、0.2.9源码收录；未更新安装、Android、Windows/macOS或Bevy物理。边界：仅消费当前构建、任务、冻结快照和验收/回放草稿均匹配的实际观察；通过或失败条目都定位真实样本，不以预期值代替位置或碰撞。；可移植纯helper严格捕获自有标量字段并复验既有观察，匹配后返回instanceId/stepKey/sequence；无I/O、验收评判、渲染或作者写入。视图另核对当前与载入快照捕获的完整owner。；结果行依据完整来源及实际样本缓存；相同轮询与切换语言保持DOM和焦点，原文字节、同字节input、文档操作、任务/构建/快照/来源变化及关闭重开撤销旧票据，ABA不能复活。；选择只更新观察筛选及样本控件的焦点/滚动；独立角色/碰撞体来源按钮才执行受草稿守护的精确原文导航。未完成、缺失、歧义或失配不回退选另一行。；真实窄屏复测发现并修复回放状态长SHA横向溢出、长详情滚动导致焦点控件离屏；时间轴保持独立局部横滚。首轮失败及修复证据分别保留。；仍限单入口、无行为/声音/动画、30步五动作Godot物理验收及既有256样本预算；不增作者schema、后端能力、适配器或运行协议，不授予Bevy物理支持。；Linux真实Chrome经保存态工程、检查/构建/回放/验收及再次运行，逐项核对通过/失败、位置/碰撞向量、三语390px、原文范围、旧按钮和未保存草稿；完整/定向检查范围按独立专题。。

下一步：沿真实二维玩法扩展回放支持范围、跨编辑区问题回源与独立发行；持续接触、动态刚体和其他后端分别设计。

<a id="runtime.physics2d_planar_intent"></a>
### 自由平面角色的行为局部二维运动意图

`runtime.physics2d_planar_intent` · 场景与执行 · 源码交付

入口：自由平面character/controls:none→普通TXT与四动作绑定→首请求二维意图→唯一stop/slide求解→物理来源观察→作者迁移/工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 执行后端 | **平面角色访问局部意图端口与单步消费**；局部端口和队列只表达意图，原物理运行继续承担唯一求解、事件与实际观察。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-physics2d-planar-intent/README\.md](../docs/test-results/scene-physics2d-planar-intent/README.md)、[docs/test-results/scene-physics2d-planar-intent/native-source-verified-2026-11-04/native\.json](../docs/test-results/scene-physics2d-planar-intent/native-source-verified-2026-11-04/native.json)、[docs/test-results/scene-physics2d-planar-intent/browser-initial-2026-11-04/browser\.json](../docs/test-results/scene-physics2d-planar-intent/browser-initial-2026-11-04/browser.json) |
| 本机服务与适配 | **平面意图可选派生层、严格库存及后端接线**；可选派生层、认证与适配器独立维护，原作者和旧脚本/线协议保持，交付消费明确库存。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-physics2d-planar-intent/README\.md](../docs/test-results/scene-physics2d-planar-intent/README.md)、[docs/test-results/scene-physics2d-planar-intent/native-source-verified-2026-11-04/native\.json](../docs/test-results/scene-physics2d-planar-intent/native-source-verified-2026-11-04/native.json)、[docs/test-results/scene-physics2d-planar-intent/browser-initial-2026-11-04/browser\.json](../docs/test-results/scene-physics2d-planar-intent/browser-initial-2026-11-04/browser.json) |
| 可移植 JS 语义 | **普通平面意图作者模板与四动作诊断**；模板是可移植普通作者数据，四动作提示只针对原样官方源；创建/保存/绑定/执行由各端口负责。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-physics2d-planar-intent/README\.md](../docs/test-results/scene-physics2d-planar-intent/README.md)、[docs/test-results/scene-physics2d-planar-intent/native-source-verified-2026-11-04/native\.json](../docs/test-results/scene-physics2d-planar-intent/native-source-verified-2026-11-04/native.json)、[docs/test-results/scene-physics2d-planar-intent/browser-initial-2026-11-04/browser\.json](../docs/test-results/scene-physics2d-planar-intent/browser-initial-2026-11-04/browser.json) |

平台：Linux本地HTTP/真实Chrome中英日390px；Godot4.7.2真实导入、检查、有限与live运行及工程ZIP、0.2.9源码收录；未更新安装、Android、Windows/macOS或Bevy物理。边界：独立physics.planar-intent2d与viento_planar_intent版本1 submit(x,y)->bool，只给无characterMotion且controls:none的物理角色绑定授予；旧gravity轴值/跳跃合同与arrows路径保持。；有限数值每分量[-1,1]；按实例保留首个有效请求，下一被接受项目步消费一次，缺请求归零；消费时超单位长度归一化，短向量保留强度。true只表示接受，false不覆盖已有请求。；实际端口对象/行为/角色/访问认证，dead pending可被有效绑定接管；暂停拒新并保留已受理请求待恢复复核，queued切场景拒新，关闭/离树撤销。ready阶段授予与当前请求可受理分开。；进入原停止/滑动唯一求解、原观察与移动碰撞端口；不改节点位置、不增加求解次数，不将提交成功视作碰撞或触发区进入。重入/零/非法delta拒绝步不吞下一步请求。；0.41可选外层只派生实际继承链，最多32脚本/1MiB/每文件64KiB；原脚本及精确旧main保留，新入口/控制器/副本严格认证后继续完整旧库存。无eligible时旧生成字节/指纹保持；旧哈希输入快照逐字保留。；从既有character-motion/platform-motion侧文件恢复资格，不把降级physics.json当完整声明；Godot导入的UID仅允许已认证GD的正常配对文件，未知GD/孤儿/链接仍拒绝。；普通godot-planar-intent TXT及四动作参数按既有创建/保存/引用/绑定；仅原样源码作非阻断输入动作诊断，不扫描任意源码猜能力。无作者JSON、Rust/WASM或运行/观察线协议升级。；真实Godot验证generated纯平面/混合重力与平台、live、重入/重访及库存；独立组件8组170断言不冒充完整工程。Chrome验证三语普通作者流程，57作者文件保持、19文档恢复、工程ZIP离线运行；实际计数/首次失败与修复见专题。。

下一步：以该局部运动入口继续设计逐角色回放和NPC编排；更完整物理模型、持续接触、其他后端与独立发行分别定义并验收。

<a id="runtime.physics2d_sample_diagram"></a>
### 精确物理样本的等比位移与接触示意

`runtime.physics2d_sample_diagram` · 场景与执行 · 源码交付

入口：已准入物理观察→选择精确样本→请求/实际端点、接触点及法线→独立来源导航

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **物理样本的完整准入及安全等比投影**；纯样本模型独立于视图与宿主，完整准入后仅产生冻结几何与原值。 | 4 / 4 / 3 / 3 | [docs/test-results/physics-sample-diagram/model-evidence\.json](../docs/test-results/physics-sample-diagram/model-evidence.json)、[docs/test-results/physics-sample-diagram/README\.md](../docs/test-results/physics-sample-diagram/README.md)、[docs/test-results/release-0\.2\.9/README\.md](../docs/test-results/release-0.2.9/README.md) |
| 交互与渲染 | **独立SVG示意端口与当前样本观察接线**；SVG只绘制DTO，观察控制器持有选择与当前归属，来源导航继续独立。 | 4 / 4 / 3 / 3 | [docs/test-results/physics-sample-diagram/model-evidence\.json](../docs/test-results/physics-sample-diagram/model-evidence.json)、[docs/test-results/physics-sample-diagram/README\.md](../docs/test-results/physics-sample-diagram/README.md)、[docs/test-results/release-0\.2\.9/README\.md](../docs/test-results/release-0.2.9/README.md) |

平台：Linux本地HTTP/真实Chrome中英日390px及宽屏；真实Godot4.7.2有限碰撞和自然零输入样本、0.2.9源码收录；不外推安装、Android、Windows/macOS或Bevy物理。边界：纯模型复用完整物理观察准入，精确序号无回退，返回独立深冻结的原始样本与等比相对投影；无DOM、I/O、求解或作者写入。；请求端点直接来自requestedMotion，实际端点来自已验证displacement；接触点相对before独立投影，不把travel/remainder拼成轨迹，不读取当前作者几何推测墙体或形状。；两轴统一二进制尺度，安全处理极大相减与subnormal；非零坐标因极端比例下溢时明确degraded且保留原始数值，不把图上重合称为精确零位移。；独立SVG端口只消费DTO，十字/方框/圆环及虚实线区分位置，最多4编号接触点与固定20绘图单位的法线方向箭头；无运动箭头夸大微量位移，原数值可读。；观察控制器负责样本、组装及会话归属；同一样本轮询与换语言保留DOM和焦点，换组装/任务/选择或关闭撤销旧图。来源按钮沿原有独立导航与草稿保护。；真实Chrome经保存态工程、检查/构建/有限回放/验收核对SVG几何和原始精度；三语窄屏、原文范围、重开/新任务及作者字节分别验收，首轮与最终范围见独立专题。；仅展示当前有限角色扫掠样本，不是持续接触、触发区、完整运动轨迹或实时模拟；后端能力、0.41描述符、作者格式及运行/观察协议保持。。

下一步：继续以真实玩法补足逐角色回放和问题回源，完整轨迹、持续接触和其他后端分别定义观察合同。

<a id="runtime.physics2d_instance_replay"></a>
### 按稳定角色实例独立物理输入回放、作者保存与验收

`runtime.physics2d_instance_replay` · 场景与执行 · 源码交付

入口：冻结物理角色目录→明确转换/目标时间轴→稀疏五动作与独立跳跃边沿→唯一原生求解→按实例验收/精确样本→作者资源包迁移重跑

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **逐实例物理输入纯合同、编辑和冻结目标资格**；同一严格纯合同与不可变编辑在Node宿主和浏览器复用，目标资格来自冻结plan；无DOM、I/O、求解或作者写入。 | 4 / 4 / 4 / 3 | [docs/test-results/physics-instance-replay/pure-host-evidence\.json](../docs/test-results/physics-instance-replay/pure-host-evidence.json)、[docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser\.json](../docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser.json)、[docs/test-results/physics-instance-replay/README\.md](../docs/test-results/physics-instance-replay/README.md) |
| 执行后端 | **Godot会话私有输入继承投影与逐实例跳跃驱动**；执行专用派生层只替换已识别输入表达式，旧库存、原生成器与唯一native solver各自认证；该投影仍有明确Godot/GDScript边界。 | 4 / 4 / 3 / 3 | [docs/test-results/physics-instance-replay/backend-native/summary\.json](../docs/test-results/physics-instance-replay/backend-native/summary.json)、[docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser\.json](../docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser.json)、[docs/test-results/physics-instance-replay/README\.md](../docs/test-results/physics-instance-replay/README.md) |
| 本机服务与适配 | **物理回放宿主前置准入、作者成员与资源依赖复核**；HTTP/Node先复核冻结物理资格，作者保存/迁移仅核对保存态成员，复用已有事务/包与完成记录；未将界面目录或可改作者文件当执行授权。 | 4 / 4 / 3 / 3 | [docs/test-results/physics-instance-replay/pure-host-evidence\.json](../docs/test-results/physics-instance-replay/pure-host-evidence.json)、[docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser\.json](../docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser.json)、[docs/test-results/physics-instance-replay/README\.md](../docs/test-results/physics-instance-replay/README.md) |
| 交互与渲染 | **独立角色目标视图与原时间轴显式转换接线**；目标组件只消费目录和已验证program并持有临时选择，通过getProgram/onConvert/onSelect端口协作；原时间轴、作者保存和运行owner独立，UI不读取或求解native场景。 | 4 / 4 / 3 / 3 | [docs/test-results/physics-instance-replay/ui-final\.log](../docs/test-results/physics-instance-replay/ui-final.log)、[docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser\.json](../docs/test-results/physics-instance-replay/browser-final-2026-11-11/browser.json)、[docs/test-results/physics-instance-replay/README\.md](../docs/test-results/physics-instance-replay/README.md) |

平台：Linux本地HTTP/真实Chrome中英日390px；Godot4.7.2实际回放、验收与离线迁移重建、0.2.10源码收录（开发实测为0.2.9工作树）；执行描述符0.42.0，未更新本机0.2.0安装或验证Android/Windows/macOS/Bevy物理。边界：输入v1全局五动作与旧驱动原字节保持；v2固定30步、1/60秒，每步稀疏实例行显式五布尔动作，跨步最多8个唯一UUID，末步释放，遗漏实例每步释放而不继承旧帧。；纯合同严格捕获自有数据、拒绝getter/隐藏字段/重复/预算越界，深拷贝冻结；范围编辑只改所选实例，明确转换才把完整v1动作复制到指定合格目录，已有v2仅克隆不重映射或丢弃其他目标。；角色资格来自已验证冻结plan的physical character且controls:arrows，按actor序返回instanceId/objectId/bodyId；同OC共用objectId仍有独立输入。未知、静态、传感器、无物理体和controls:none均在HTTP/Node任务与会话分配前拒绝，验收内嵌program同样复核。；0.42执行适配器显式声明physics.input-replay-instances2d；本次运行先认证旧永久生成库存，再在会话随机私有目录派生已识别继承链，32层/1MiB/单脚本64KiB限制，未知输入点和继承拒绝。新fingerprint要求明确重建，不自动改旧构建。；仅替换输入读取并由driver逐实例维护jump held与边沿，缺行清除held；停止/滑动、重力、着地和平台仍走唯一原native solver，不设置物理节点位置或增加求解。成功/失败/取消/回调异常后清除临时脚本及UID，作者与冻结产物不改。；独立目标组件只保存临时选择；同名目标显示稳定目录序号和完整UUID，切换目标/轮询/三语保留JSON、时间轴DOM和焦点。保存/运行/导航仍由原有owner和草稿守卫负责；非法目标本地阻止但不能替代宿主资格认证。；作者回放/验收沿原登记、内容双修订、资源依赖闭包与追加导入，仅按保存态Scene2D核对输入实例成员；运行物理资格另由冻结plan核对。包中字节、UUID、共享OC与素材保留，checksum正确也不能放过缺失目标；不自动保存运行结果。；真实浏览器与Godot验证v2/v1/离线迁移各120完整原始样本、错峰起跳和碰撞、通过/失败验收精确定位；39旧作者文件及52冻结文件摘要不变，32源码前后守卫一致。受控host、纯25/25、后端24/24及UI43/43按各自证据范围解释，完整应用以本专题最终记录为准，不合并这些检查计算覆盖率。；仍限单入口、无作者行为/声音/动画的Godot工程及原256观察预算；无新作者包络、运行/物理观察线协议或永久生成器升版。shell CLI尚无物理回放flag；真实设备键盘、持续输入、跨场景、媒体组合、其他后端和安装不在范围。。

下一步：以真实玩法设计多场景切换、作者行为调度与声音/动画组合的输入时钟和验收合同；其他后端物理、持续输入及目标安装分别声明能力并独立验收。

<a id="scene.world_workspace"></a>
### 作者世界工作平面、全部取景与逻辑选择聚焦

`scene.world_workspace` · 场景与执行 · 源码交付

入口：已保存/源码草稿场景→世界平面显示与框外选择→全部/选择取景→现有布局历史与审阅保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **世界边界取景、选择聚焦与预算网格纯模型**；有限几何DTO、冻结view/网格在Node与browser同源复用，无DOM/宿主/作者权限；仅是可替换的编辑视图数学，不新增Rust ABI或Provider平台。 | 4 / 4 / 4 / 3 | [docs/test-results/scene2d-world-workspace/pure-final\.log](../docs/test-results/scene2d-world-workspace/pure-final.log)、[docs/test-results/scene2d-world-workspace/browser-final-2026-11-11/browser\.json](../docs/test-results/scene2d-world-workspace/browser-final-2026-11-11/browser.json)、[docs/test-results/scene2d-world-workspace/summary\.json](../docs/test-results/scene2d-world-workspace/summary.json) |
| 交互与渲染 | **Canvas世界平面绘制、命中与局部取景模式**；纯几何负责取景/网格，Canvas负责物理表面绘制、命中和私有view状态；手势提交仍走既有移动端口与Rust历史，不由取景操作改写作者数据。 | 4 / 4 / 3 / 3 | [docs/test-results/scene2d-world-workspace/canvas-final\.log](../docs/test-results/scene2d-world-workspace/canvas-final.log)、[docs/test-results/scene2d-world-workspace/browser-final-2026-11-11/browser\.json](../docs/test-results/scene2d-world-workspace/browser-final-2026-11-11/browser.json)、[docs/test-results/scene2d-world-workspace/summary\.json](../docs/test-results/scene2d-world-workspace/summary.json) |
| 交互与渲染 | **预览和布局owner的只读取景入口与三语接线**；两个既有owner只调用fitAll/focusSelection，保留独立草稿、审批、选择及移动权限；取景与保存/网络/构建解耦，不扩全局状态框架。 | 4 / 4 / 3 / 3 | [docs/test-results/scene2d-world-workspace/ui-final\.log](../docs/test-results/scene2d-world-workspace/ui-final.log)、[docs/test-results/scene2d-world-workspace/browser-final-2026-11-11/browser\.json](../docs/test-results/scene2d-world-workspace/browser-final-2026-11-11/browser.json)、[docs/test-results/scene2d-world-workspace/summary\.json](../docs/test-results/scene2d-world-workspace/summary.json) |

平台：Node及浏览器同源纯几何；Canvas与预览/布局DOM定向集成回归、0.2.10源码收录（开发实测为0.2.9工作树）；Linux HTTP编辑器/真实Chrome画布、Godot无头和作者依赖包恢复通过，不外推安装、其他平台或运行相机。边界：作者世界工作平面与保存的viewport分开：viewport只作为初始运行取景参考框，不再裁切框外对象绘制或几何命中；运行viewport、相机、作者坐标与后端生成语义未改变。；独立纯几何模块仅收有限viewport、position/size几何与像素尺寸；严格自有数据捕获、拒绝getter/隐藏/稀疏字段，最多128对象、坐标±100000、尺寸1–2048，不读文件、不触发Rust ABI/事务或模拟。；全部取景并入viewport与全部对象几何；选择聚焦仅消费owner筛选后的逻辑对象，不把动画视觉偏移或未提交拖动当作者基线。24px留白、1e-6至16缩放支持跨合法极值世界的窄屏取景，返回冻结脱离view DTO。；自适应网格只覆盖可见world矩形，最细32世界单位，低缩放/预算时按2倍稀疏，每轴最多256线；负坐标锚定世界零点，稀疏显示不改变独立32吸附。逆投影溢出/无法表示像素跨度的极端offset明确拒绝。；Canvas持有私有可变取景状态，复制纯函数冻结回执；fitAll/focusSelection先取消手势再取逻辑几何，0/Home仍回原viewport，显式取景按窗口尺寸重算、轮询不自动重置用户视图。；绘制/命中保持反向绘制序和稳定实例身份；选择与取景不授予移动权限。原movable grants、Rust位移限幅/吸附、局部历史与保存审阅继续由既有owner负责，取景不提交拖动、不制造dirty/undo或作者写入。；预览与布局独立新增全部/当前选择取景入口、三语语义说明及小于1%的可读缩放；仅调用视图端口，不新增网络/保存/构建/资源权限或通用JS工作流框架。；纯12/12、Canvas48/48、预览/布局UI83/83分别留证；真实Chrome覆盖框外像素/命中、逻辑聚焦、多选拖动/撤销/重做/取消/普通保存和三语390px，4文档依赖包恢复、Godot宿主运行与独立ready坐标探针通过，25源码前后不变。全部取景截图仅作局部留证，完整范围由像素/变换检查证明；完整应用9118项8452通过666条件跳过，零失败/取消；独立观察脚本修正与生产/单测来源不变按专题分开说明，不将各组相加为覆盖率。；此模块是当前实验宿主的视图数学，实现可在未来native GUI替换；保留语言无关的取景/坐标/状态边界，不把JS或Tauri作为长期目标。未新增作者格式、运行协议、后端能力、运行相机或独立发行。。

下一步：在同一作者世界模型上另行定义运行相机与输出视口的显式声明；保持作者坐标、临时编辑取景与运行状态分离，再以真实创作/运行/交付流程验证。

<a id="scene.camera2d"></a>
### 二维运行主相机、固定中心与稳定实例跟随

`scene.camera2d` · 场景与执行 · 源码交付

入口：场景→独立camera文档/双向引用→表单审阅/显式保存→冻结准入→Godot原生取景→作者包与工程ZIP迁移

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **相机文档、冻结计划与执行能力严格准入**；相机文档、冻结计划与执行能力严格准入，通过独立DTO/宿主端口接入原作者/运行/交付流程。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser\.json](../docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels.json) |
| 存储与事务 | **相机三文件创建、来源保存与故障恢复**；相机三文件创建、来源保存与故障恢复，通过独立DTO/宿主端口接入原作者/运行/交付流程。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser\.json](../docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels.json) |
| 交互与渲染 | **相机表单、保真原文编辑及三语工作台接线**；相机表单、保真原文编辑及三语工作台接线，通过独立DTO/宿主端口接入原作者/运行/交付流程。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser\.json](../docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels.json) |
| 执行后端 | **Godot原生相机可选生成层、严格库存与生命周期**；Godot原生相机可选生成层、严格库存与生命周期，通过独立DTO/宿主端口接入原作者/运行/交付流程。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser\.json](../docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels.json) |
| 本机服务与适配 | **相机作者包依赖闭包与最终导入目标复核**；相机作者包依赖闭包与最终导入目标复核，通过独立DTO/宿主端口接入原作者/运行/交付流程。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser\.json](../docs/test-results/scene-camera2d/browser-final-source-2026-11-11/browser.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/summary.json)、[docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels\.json](../docs/test-results/scene-camera2d/native-frozen-final-2026-11-11/window-pixels.json) |

平台：Linux本地HTTP/真实Chrome中英日390px；Godot4.7.2真实窗口、无头与离线ZIP、0.2.10源码收录（开发实测为0.2.9工作树）；执行描述符0.43.0，不外推当前0.2.0安装、其他OS或Bevy相机。边界：独立16KiB作者文档v1，fixed中心或follow稳定instanceId+offset，统一zoom0.125–8、坐标±100000；只接受Scene2D2/3，最多一个明确camera2d slot，严格双向引用与成员准入，不从文档类型或编辑取景推导运行相机。；无相机时不增字段/cap并保持旧生成字节；可选scene.camera2d贯穿冻结子plan/assembly/后端和实际producer，漏cap、未知目标和不支持的后端在执行前拒绝。；创建经明确授权接入camera2d.create三文件事务和journal13；preview/并发/SIGKILL/恢复/伪造/外部替换分别验证，不迁移旧作品；更新复用原来源版本和发布前重读。；独立表单保留取消/返回/完整原文审阅，稳定UUID区分共用OC的实例；camera值替换保留周围BOM/CRLF和数字写法，无语义变化保留完整原文。确定业务拒绝重读保留表单但撤销票据，未知传输结果只读核对不自动重试。；Godot最后叠加独立相机入口与原生Camera2D，跟随最终逻辑根而非动画视觉子节点；不复制或改写物理solver，场景访问退出/重入释放并重建。原永久GD/.txt和运行观察线协议不变。；真实Chrome117断言含HTTP409→重审→200、未知目标、创建3文件/更新1文件、no-op无写、三语390px与20源码守卫；真实Godot5/5、33观察样本/5PNG、同OC第二实例、物理及真实作者动画轨道、4次访问和离线工程ZIP分别留证。；资源包catalog/reader/import最终目标均独立复核相机来源与跟随成员；checksum正确也不放过坏target或错误反向引用；稳定UUID、原文和完整依赖可迁移。；本轮仅Godot组装，输出viewport沿入口；无HUD/平滑/死区/limits/旋转/震屏/多相机/时间线，专用逻辑回放不验证镜头图像；当前JS/Tauri是实验承载，未来原生接替保留语义与测试向量。。

下一步：继续以实际2D玩法接通屏幕空间、场景交互与可交付体验；镜头高级能力、其他后端及原生实现分别依据实际需求定义和验收。

<a id="scene.camera2d_composer"></a>
### 二维相机逻辑构图、临时拖动候选与视口参照

`scene.camera2d_composer` · 场景与执行 · 源码交付

入口：已保存Scene2D→同快照逻辑几何/视口参照→临时取景手势→数字表单→重新审阅/显式保存→Godot实际窗口

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **相机构图纯几何与严格来源上下文**；相机构图纯几何与严格来源上下文；消费中立数据、独立于作者保存与具体引擎。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d-composer/README\.md](../docs/test-results/scene-camera2d-composer/README.md)、[docs/test-results/scene-camera2d-composer/targeted/final-source\.json](../docs/test-results/scene-camera2d-composer/targeted/final-source.json)、[docs/test-results/scene-camera2d-composer/browser-recovery-fixed-2026-11-11/browser\.json](../docs/test-results/scene-camera2d-composer/browser-recovery-fixed-2026-11-11/browser.json) |
| 本机服务与适配 | **同快照逻辑几何与组装入口视口只读目录**；同快照逻辑几何与组装入口视口只读目录；消费中立数据、独立于作者保存与具体引擎。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d-composer/README\.md](../docs/test-results/scene-camera2d-composer/README.md)、[docs/test-results/scene-camera2d-composer/targeted/final-source\.json](../docs/test-results/scene-camera2d-composer/targeted/final-source.json)、[docs/test-results/scene-camera2d-composer/browser-recovery-fixed-2026-11-11/browser\.json](../docs/test-results/scene-camera2d-composer/browser-recovery-fixed-2026-11-11/browser.json) |
| 交互与渲染 | **独立构图手势、三语界面与父表单审阅交接**；独立构图手势、三语界面与父表单审阅交接；消费中立数据、独立于作者保存与具体引擎。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d-composer/README\.md](../docs/test-results/scene-camera2d-composer/README.md)、[docs/test-results/scene-camera2d-composer/targeted/final-source\.json](../docs/test-results/scene-camera2d-composer/targeted/final-source.json)、[docs/test-results/scene-camera2d-composer/browser-recovery-fixed-2026-11-11/browser\.json](../docs/test-results/scene-camera2d-composer/browser-recovery-fixed-2026-11-11/browser.json) |

平台：Node纯模型/严格DTO/只读宿主、真实Canvas工厂及父表单回归、Linux HTTP编辑器/Chrome156中英日390px；Godot4.7.2 Xvfb/Mesa llvmpipe实际窗口；0.2.10源码收录（开发实测为0.2.9工作树）。边界：独立纯函数计算fixed中心或follow逻辑实例位置加offset，frame世界尺寸为所选viewport除以zoom；严格自有数据捕获、稳定UUID与有限几何，无文件/DOM/引擎/保存依赖。；只读上下文从原camera-inspect同一次World快照解析投影继承后的size/color/position；最多128实例、32组装参照及64局部诊断，不读取素材字节或触发构建任务。；当前场景设计viewport与组装入口viewport分别携带来源/修订；合法已保存JSON组装仅提供入口尺寸参考，不声称通过完整构建或运行检查。切换参考、fit/pan/示意zoom不改表单或作者数据。；Canvas持有临时手势，pointerup才给父表单候选center/offset；Esc、当前pointercancel、失效owner、resize与destroy取消未完成手势。最终up坐标、其他pointer干扰及迟到调用分别回归，绘制backing每轴最多4096像素。；父表单复核初始camera、当前owner与合法数值后回填，撤销旧票据，仍要求重新审阅/显式保存；silent字段变化或另一来源不能被迟到候选覆盖。无保存端口授予绘制组件。；无效参数/几何清除旧框，仅关闭示意；可选来源短暂失效后相同上下文能恢复。数字表单保持旧权限与保存校验，局部降级不放宽作者或运行准入。；新增55项定向回归全部通过；最终Chrome132断言/33来源前后不变，中英日390px及标准Godot构建实际进入第二场景的fixed/follow像素与纯模型一致。初轮失败和修复前实测保留原指纹，不外推安装、硬GPU、Bevy或实时模拟。；本轮不改变作者格式、事务日志、运行协议或执行适配器版本，旧永久后端脚本字节保持；当前JS/Canvas可由未来ns-nova原生GUI替换，不新增通用JS工作流框架。。

下一步：按实际玩法独立定义屏幕空间或相机运动约束，再分别接入语义与后端；维持逻辑构图、临时编辑视图、运行状态和保存权限的边界。

<a id="scene.camera2d_limits"></a>
### 二维相机世界边界与期望／实际取景

`scene.camera2d_limits` · 场景与执行 · 源码交付

入口：相机v2显式边界→逻辑构图／完整审阅保存→双能力冻结准入→Godot实际视口夹持→作者包／工程ZIP迁移

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **相机v2边界、实际取景与保真显式升降版**；相机v2边界、实际取景与保真显式升降版，保持作者意图、编辑状态、宿主副作用与具体引擎边界。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d-limits/README\.md](../docs/test-results/scene-camera2d-limits/README.md)、[docs/test-results/scene-camera2d-limits/targeted/final-source\.json](../docs/test-results/scene-camera2d-limits/targeted/final-source.json)、[docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser\.json](../docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser.json) |
| 本机服务与适配 | **边界能力推导、组装准入与真实producer校验**；边界能力推导、组装准入与真实producer校验，保持作者意图、编辑状态、宿主副作用与具体引擎边界。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d-limits/README\.md](../docs/test-results/scene-camera2d-limits/README.md)、[docs/test-results/scene-camera2d-limits/targeted/final-source\.json](../docs/test-results/scene-camera2d-limits/targeted/final-source.json)、[docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser\.json](../docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser.json) |
| 交互与渲染 | **四边表单、期望／实际构图与原审阅交接**；四边表单、期望／实际构图与原审阅交接，保持作者意图、编辑状态、宿主副作用与具体引擎边界。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d-limits/README\.md](../docs/test-results/scene-camera2d-limits/README.md)、[docs/test-results/scene-camera2d-limits/targeted/final-source\.json](../docs/test-results/scene-camera2d-limits/targeted/final-source.json)、[docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser\.json](../docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser.json) |
| 执行后端 | **Godot限界helper、派生声明配对与严格库存**；Godot限界helper、派生声明配对与严格库存，保持作者意图、编辑状态、宿主副作用与具体引擎边界。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-camera2d-limits/README\.md](../docs/test-results/scene-camera2d-limits/README.md)、[docs/test-results/scene-camera2d-limits/targeted/final-source\.json](../docs/test-results/scene-camera2d-limits/targeted/final-source.json)、[docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser\.json](../docs/test-results/scene-camera2d-limits/browser-final-2026-11-11/browser.json) |

平台：Node／浏览器纯语义，Linux HTTP编辑器Chrome156中英日390px、Godot4.7.2独立音频清理修订版，Xvfb/Mesa llvmpipe软件图形与离线ZIP；0.2.10源码收录（开发实测为0.2.9工作树）。边界：仅显式启用时保存相机作者v2，必须有limits:{left,top,right,bottom}；四边有限±100000且正跨度。原v1严格禁止limits，关闭并保存明确降v1，不静默迁移旧作品。；fixed中心或逻辑目标位置+offset先形成期望中心，按viewport/zoom可见半尺寸夹实际中心；某轴世界范围小于可见范围时居中，不裁剪像素或约束角色坐标/物理求解，不将运行夹持反写作者值。；纯frame保留旧v1精确输出；bounded附加desiredCenter和limits，center/bounds为实际框。fit all包括世界边界、实际框、对象和越界意图点；move只改声明中心/偏移并保留limits。；四边、开关与目标都由父表单持审阅权；绘制组件仅生成候选，silent编辑、源冲突、取消和失效会话不能越过保存。精确patch只更改camera与必要schemaVersion，周围BOM/CRLF保留。；单场景、组装并集、registered provider与actual producer分别从doc反推scene.camera2d及scene.camera2d.limits2d；删cap或只声称基础相机不能静默忽略边界。；Godot独立限界helper在原Camera2D层外使用逻辑目标、世界偏移与真实Viewport/zoom重算center，native offset清零，避免偏移逃逸；v2完整旁文件与derivedv1声明成对校验，孤儿/缺失/漂移/符号链接拒绝。；全局descriptor0.44.0，有边界工程生成0.44.0，纯v1仍0.43.0。v1基线30files/sourceMap/cap/version一致，源码fingerprint按真实身份改变；所有既有82GD/text及78tracked HEAD文件不变，Scene2D/运行协议和journal13保持。；新定向47项42通过5原生条件跳过，独立真实Godot5/5、33相机观察/3PNG/ZIP离线，Chrome107断言38源码与三语390px；作者包恢复与checksum正确伪造拒绝另验。记录保留首轮夹具错误，完整应用另有来源守卫；不外推安装、硬GPU、Bevy、HUD或持续模拟。。

下一步：按真实玩法独立定义屏幕空间HUD或相机运动时序；保持世界边界、临时编辑取景、运行中心和作者保存权限分离。

<a id="scene.hud2d"></a>
### 二维屏幕 HUD 文本与状态条

`scene.hud2d` · 场景与执行 · 源码交付

入口：保存场景→有序文本／状态条与九点锚→临时样本→审阅／保存→共享状态只读显示→作者包恢复／工程ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **HUD严格文档、依赖与纯屏幕显示**；HUD严格文档、依赖与纯屏幕显示；保持作者语义、界面、宿主副作用与引擎实现可替换。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-hud2d/README\.md](../docs/test-results/scene-hud2d/README.md)、[docs/test-results/scene-hud2d/targeted/final-source\.json](../docs/test-results/scene-hud2d/targeted/final-source.json)、[docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence\.json](../docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence.json) |
| 存储与事务 | **HUD三文件创建规划与v14中断恢复**；HUD三文件创建规划与v14中断恢复；保持作者语义、界面、宿主副作用与引擎实现可替换。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-hud2d/README\.md](../docs/test-results/scene-hud2d/README.md)、[docs/test-results/scene-hud2d/targeted/final-source\.json](../docs/test-results/scene-hud2d/targeted/final-source.json)、[docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence\.json](../docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence.json) |
| 本机服务与适配 | **HUD作者服务、冻结准入与包依赖复验**；HUD作者服务、冻结准入与包依赖复验；保持作者语义、界面、宿主副作用与引擎实现可替换。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-hud2d/README\.md](../docs/test-results/scene-hud2d/README.md)、[docs/test-results/scene-hud2d/targeted/final-source\.json](../docs/test-results/scene-hud2d/targeted/final-source.json)、[docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence\.json](../docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence.json) |
| 交互与渲染 | **HUD内置字段、有序列表、临时样本与审阅保存**；HUD内置字段、有序列表、临时样本与审阅保存；保持作者语义、界面、宿主副作用与引擎实现可替换。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-hud2d/README\.md](../docs/test-results/scene-hud2d/README.md)、[docs/test-results/scene-hud2d/targeted/final-source\.json](../docs/test-results/scene-hud2d/targeted/final-source.json)、[docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence\.json](../docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence.json) |
| 执行后端 | **Godot独立HUD屏幕层、只读状态与双层库存**；Godot独立HUD屏幕层、只读状态与双层库存；保持作者语义、界面、宿主副作用与引擎实现可替换。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-hud2d/README\.md](../docs/test-results/scene-hud2d/README.md)、[docs/test-results/scene-hud2d/targeted/final-source\.json](../docs/test-results/scene-hud2d/targeted/final-source.json)、[docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence\.json](../docs/test-results/scene-hud2d/pure-host/viento-hud2d-pure-host-evidence.json) |

平台：Node与浏览器纯语义，Linux HTTP编辑器Chrome156中英日390px、Godot4.7.2独立音频清理修订，Xvfb/Mesa llvmpipe软件OpenGL；0.2.10源码收录（开发实测为0.2.9工作树）。边界：独立64KiB作者v1，Scene2D1/2/3双向引用，0–32有序唯一UUID的label/bar、九点锚、整数像素几何与显式状态键；不自动升级场景或迁移旧作品。；纯view输入文档、viewport及最多64状态键值；缺失/0/false/空串分别处理，数值确定量化3位、最终256码点截断，数值条夹取显示；共享状态C0/DEL仅显示替换，不写状态或终止运行。；内置列表/字段及临时样本预览与作者持久化分离；完整候选审阅后显式保存，冲突保留草稿/重新读取重审，不确定结果只核对不重试创建。多行按CR/LF显示，字体/行距仅示意。；首次hud2d.create以日志v14发布HUD正文/登记/场景引用3份映像，冻结Scene与OC证据复核恢复；旧日志继续读取，Scene正文原字节不变；既有HUD只版本保护更新正文。；build从文档反推scene.hud2d，单场景/member/assembly并集、registered provider与actual producer分别校验，删flag不能降级忽略HUD；包从正文派生scene依赖，最终目标源和双向登记重新验证。；Godot项目专属CanvasLayer层与相机分离，每访问创建/离场释放，revision或viewport变化刷新，忽略鼠标/焦点；同步处理禁用process边界，保证旧smoke冻结同帧像素正确。无HUD文件/sourceMap/cap/version保持，源码fingerprint真实更新。；执行descriptor及HUD生成层0.45.0，运行协议不升级；相机v1/v2仍生成0.43/0.44内部层，HUD外层认证后才信任相机内层，拒绝篡改/孤儿/缺失/链接。；新增76项72通过4原生条件跳过，独立Godot4/4含15观察/4PNG/九锚/标准ZIP离线，Chrome105断言33源码/9三语截图；全app有2634来源守卫，旧5专题292文件/13020历史证据/83GD文本保留。未证明安装、硬GPU、Bevy、菜单输入/字体资源、持续运行、存档或独立发行。。

下一步：Check the HUD and licensed font at target display scales in both installed-candidate game exports. Verify each backend and host separately.

<a id="authoring.scene_navigation"></a>
### 按动作／事件导航场景的内置作者链

`authoring.scene_navigation` · 创作与工程 · 源码交付

入口：普通TXT模板→行为参数→组装成员预检→三场景HUD/键盘→事件结果→作者包迁移／离线工程

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **官方导航参数与组装成员的有界预检**；官方导航参数与组装成员的有界预检；复用已有端口与作者来源，UI/语义/运行实现分离。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-navigation/README\.md](../docs/test-results/scene-navigation/README.md)、[docs/test-results/scene-navigation/pure-host/evidence\.json](../docs/test-results/scene-navigation/pure-host/evidence.json)、[docs/test-results/scene-navigation/browser-action-final-2026-11-13/browser\.json](../docs/test-results/scene-navigation/browser-action-final-2026-11-13/browser.json) |
| 执行后端 | **普通作者动作／事件切换脚本与旧访问端口**；普通作者动作／事件切换脚本与旧访问端口；复用已有端口与作者来源，UI/语义/运行实现分离。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-navigation/README\.md](../docs/test-results/scene-navigation/README.md)、[docs/test-results/scene-navigation/pure-host/evidence\.json](../docs/test-results/scene-navigation/pure-host/evidence.json)、[docs/test-results/scene-navigation/browser-action-final-2026-11-13/browser\.json](../docs/test-results/scene-navigation/browser-action-final-2026-11-13/browser.json) |
| 交互与渲染 | **两模板的普通草稿、参数与三语诊断入口**；两模板的普通草稿、参数与三语诊断入口；复用已有端口与作者来源，UI/语义/运行实现分离。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-navigation/README\.md](../docs/test-results/scene-navigation/README.md)、[docs/test-results/scene-navigation/pure-host/evidence\.json](../docs/test-results/scene-navigation/pure-host/evidence.json)、[docs/test-results/scene-navigation/browser-action-final-2026-11-13/browser\.json](../docs/test-results/scene-navigation/browser-action-final-2026-11-13/browser.json) |

平台：Linux Node本地作者/构建服务与Chrome156中英日390px、Godot4.7.2音频清理修订，隔离Xvfb/Mesa软件GL与XTest合成窗口按键；0.2.10源码收录（开发实测为0.2.9工作树）。边界：两个普通可编辑GDScript起始内容，不修改HUD v1或建立新作者／事务／运行协议。实际场景请求仍来自已绑定行为的visit-bound端口，不把HUD元素伪装为行为。；动作模板进入时held不触发，_input只观察候选边沿，_unhandled_input才请求；GUI已处理/echo/失焦候选不生效，重聚焦需观察释放。受理后本访问不重复，false仅新按下明确重试，不轮询重放。；事件模板只订阅，默认game.complete，payload_filter为空接受全部，否则只匹配相同字符串；不匹配/竞争false/accepted后同批回调正常return true，退出取消订阅，旧端口由协调器撤销。；组装规划仅识别两份精确官方源码，目标必须其他真实成员小写UUID；参数/成员错误带manifest/绑定/修订/原文范围阻止构建，最多256诊断及准确省略数；已有场景/资源错误先返回，不在部分成员计划上制造导航误报。改写脚本和旧ready模板不推断、不改写。；action_name未映射复用非阻断输入建议，不根据参数名推断任意脚本，不生成输入映射；UI复用新脚本草稿与普通保存、行为参数补齐/审阅/普通保存，原文/登记仍权威。；资源包仍v1且闭包来自组装真实成员与脚本/HUD/input引用，不从字符串目标偷偷补外部成员；新根目录恢复后原工程离线重建，正文BOM/CRLF、UUID和素材字节保持。；Godot执行描述符0.45.0保持，源码fingerprint真实变化，新模板和诊断加入指纹；已有85GD/文本与旧6专题360文件/13020历史证据保持。真实窗口合成键盘、受控端口探针和浏览器作者操作分别记录。；仅提供开始/结果导航及事件条件入口，不证明鼠标按钮、全局暂停/重开、跨启动存档、30分钟持续游戏或无需引擎的独立发行。。

下一步：用俯视收集关卡补真正得分/通关、失败重开与暂停，再定义持久进度和持续运行；原生接替保留语义来源合同而非当前JS组织。

<a id="authoring.scene_retry"></a>
### 失败页重试关卡与显式状态初始化

`authoring.scene_retry` · 创作与工程 · 源码交付

入口：普通动作重试TXT→JSON初始值→行为保存→组装预检→失败页重进关卡→作者包与离线工程

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **严格初始值解析与组装目标预检**；严格初始值解析与组装目标预检；原文、运行候选与界面保存分别负责。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-retry/README\.md](../docs/test-results/scene-retry/README.md)、[docs/test-results/scene-retry/author-preflight-2026-11-13/final-result\.json](../docs/test-results/scene-retry/author-preflight-2026-11-13/final-result.json)、[docs/test-results/scene-retry/targeted/new-tests\.json](../docs/test-results/scene-retry/targeted/new-tests.json) |
| 执行后端 | **独立重试端口、原子覆盖与认证生成层**；独立重试端口、原子覆盖与认证生成层；原文、运行候选与界面保存分别负责。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-retry/README\.md](../docs/test-results/scene-retry/README.md)、[docs/test-results/scene-retry/author-preflight-2026-11-13/final-result\.json](../docs/test-results/scene-retry/author-preflight-2026-11-13/final-result.json)、[docs/test-results/scene-retry/targeted/new-tests\.json](../docs/test-results/scene-retry/targeted/new-tests.json) |
| 交互与渲染 | **普通动作草稿、三语诊断与现有参数审阅**；普通动作草稿、三语诊断与现有参数审阅；原文、运行候选与界面保存分别负责。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-retry/README\.md](../docs/test-results/scene-retry/README.md)、[docs/test-results/scene-retry/author-preflight-2026-11-13/final-result\.json](../docs/test-results/scene-retry/author-preflight-2026-11-13/final-result.json)、[docs/test-results/scene-retry/targeted/new-tests\.json](../docs/test-results/scene-retry/targeted/new-tests.json) |

平台：Linux Node作者/构建服务与Chrome156，中英日390px、Godot4.7.2音频清理修订，Xvfb/Mesa软件GL和XTest合成窗口输入。边界：仅另一个真实组装成员，普通TXT参数action_name/target_scene_id/state_values_json；不把当前场景切换伪装为重启，不改旧导航源码或语义。；严格JSON0–16个标量键、原文4096UTF8字节，解码重复键/BOM/尾逗号/无效Unicode/null/容器拒绝；JS预检与实际Godot17例逐项比较。；独立viento_project_retry访问端口与原项目/动画端口身份并存；复制声明初始值，目标/竞争/容量/预算检查后共用pending_scene槽，接受时不改状态。；按声明键预留最坏变更额度，原访问后续写入还须保证覆盖后的64键/容量；队列按旧规则排空后，离场前一次合并到最新状态。目标行为/HUD看到完整覆盖，未列键保持。；实际变化的键按请求者冻结来源发连续state事件；结束/中止不执行覆盖，已预留额度不退；同值预留仍计入预算，业务修订与累计额度分别维护。；原访问的输入/事件/状态/媒体/重试接口随离场失效；目标节点/行为/HUD重新建立。场景局部计时归零，累计时间/访问/修订/事件/预算继续，不是全新会话或存档。；所有新Godot组装使用0.46.0最终重试层与project.scene-retry能力；原入口/设置/时钟设置分别保留认证，旧业务协议4/7/10/11和原85GD/text字节保持，仅新增一份GD。；真实Chrome保存/三语17来源、原生3/3与6合同场景/2窗口8访问8PNG、作者包恢复和标准ZIP离线各有独立证据；原窗口键盘为XTest合成事件。；不包含同场景即时重启、完整伤害/胜负规则、暂停/鼠标菜单、跨启动存档、30分钟运行、无引擎工具独立发行、Bevy重试或新安装验收。。

下一步：Repeat checkpoint and retry flows from both installed author projects and verify the resumed state after relocation.

<a id="workflow.topdown_collect"></a>
### 俯视收集参考游戏初稿与真实玩法交付

`workflow.topdown_collect` · 创作与工程 · 源码交付

入口：复制普通作者工程→真实碰撞拾取／伤害→开门与胜负→不同成员重试→作者／资源／生成工程迁移

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **晶石庭院普通作者数据与独立Godot行为**；原设定／用途投影／场景／依赖声明作为可编辑作者工程交付。 | 3 / 3 / 3 / 3 | [docs/test-results/topdown-collect/README\.md](../docs/test-results/topdown-collect/README.md)、[docs/test-results/topdown-collect/final-verification\.json](../docs/test-results/topdown-collect/final-verification.json)、[docs/test-results/topdown-collect/native-final/keyboard/protocol\.json](../docs/test-results/topdown-collect/native-final/keyboard/protocol.json) |
| 执行后端 | **晶石庭院普通作者数据与独立Godot行为**；普通Godot行为消费既有项目端口与原生传感器，不扩展或修改生成器。 | 3 / 3 / 3 / 3 | [docs/test-results/topdown-collect/README\.md](../docs/test-results/topdown-collect/README.md)、[docs/test-results/topdown-collect/final-verification\.json](../docs/test-results/topdown-collect/final-verification.json)、[docs/test-results/topdown-collect/native-final/keyboard/protocol\.json](../docs/test-results/topdown-collect/native-final/keyboard/protocol.json) |
| 验证与维护 | **参考游戏原窗口、作者编辑、迁移与源码分发回归**；实际键盘驱动物理玩法，浏览器和三种包各以独立入口验收。 | 3 / 3 / 3 / 3 | [docs/test-results/topdown-collect/README\.md](../docs/test-results/topdown-collect/README.md)、[docs/test-results/topdown-collect/final-verification\.json](../docs/test-results/topdown-collect/final-verification.json)、[docs/test-results/topdown-collect/native-final/keyboard/protocol\.json](../docs/test-results/topdown-collect/native-final/keyboard/protocol.json) |

平台：Linux Node服务与Chrome156，中英日390px作者检查、Godot4.7.2音频清理修订；Xvfb/Mesa软件图形及XTest合成键盘。边界：一份独立合成作者工程，原设定与游戏投影分开；四个Scene2D与11个关卡实例，三个晶体复用定义并保留独立实例。；普通GDScript通过现有项目端口与原生触发区完成计分、伤害、门和胜负；不增加后端协议或运行时模板，不修补生成工程，不使用得分／通关测试键。；拾取隐藏并关闭触发监测，门隐藏并关闭碰撞，直到场景退出前保留实例；没有通用动态增删对象能力声明。；每次进入危险区扣一点生命，停留不重复；不同成员重试只复位score／health／door_open，局部去重状态随重建清空，其他会话与预算继续。；Published initial-gameplay and later composition reports retain their original execution dates and scopes. Source 0.3.3 includes the existing menu/pause/restart composition; it does not establish complete 0.3/0.5 milestone acceptance or a new installation.；两种作者包的独立库存／正常资源导入与换根重建保留原文、身份和素材；完整作者ZIP隔离解包验证不冒充所有宿主导入窗口。；本轮普通作者工程将开始／通关／失败页改为键鼠菜单，首项显式重试且保留原三个初始值，另可结束预览；关卡P暂停／恢复、暂停菜单继续／结束、R原地新尝试。关卡原11条玩法绑定保留，合计14条绑定／8份实际脚本，既有设定、素材和旧脚本原文保持。；本轮实际Chrome在临时作者副本完成菜单字段检查、取消、应用、普通保存与重开，24张截图和21组三语390px布局另行留证；真实Rust VM查询三个控制脚本并复用既有字段提案／明确单次应用修改暂停菜单标题，不代表新增Lese操作、所有玩法自动控制或WASM执行。；本轮Godot原窗口和标准生成工程ZIP离线各完成7次访问、15个阶段、137条项目事件、7条暂停帧和19张截图，实际键鼠覆盖开始、真实收集、P暂停／恢复、松键门禁、R原地重开、开门通关、失败重试与暂停结束；观察器只读，生成器与运行协议未改。；The later full-blank-topdown acceptance records a complete ordinary blank-template author task with fresh identities and imported assets, supported native Lese comparisons and real Godot gameplay from that exact saved closure. Its final report owns the precise author, engine and portability scope; earlier reference, one-collectible and preflight records retain their original boundaries. Finite sessions and English runtime text remain: pause-menu restart, cross-launch saves, thirty-minute play, font delivery, standalone games, Bevy gameplay parity and a current installed Studio candidate are separate unaccepted gates.；Later source-editor gates separately record the platformer, portable author archives, sustained play and two standalone Linux games. The earlier reference observation retains its limits. Installed Studio and Bevy gameplay require independent evidence.。

下一步：Repeat both game authoring and delivery tasks on the installed candidate. Check standalone save support independently of the hosted profile.

<a id="behavior.parameter_references"></a>
### 按名称连接成员、实例与输入动作参数

`behavior.parameter_references` · 创作与工程 · 源码交付

入口：打开已有行为→只读目录→显式组装与参考项→选择目标String→重核来源→填入→原文审阅→普通保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **参数参考中立目录、来源品牌与保存态组装读取**；精确有限目录与普通标量选择，来源品牌私有，不授予写入／执行。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-behavior-reference-picker/README\.md](../docs/test-results/scene-behavior-reference-picker/README.md)、[docs/test-results/scene-behavior-reference-picker/final-verification\.json](../docs/test-results/scene-behavior-reference-picker/final-verification.json)、[docs/test-results/scene-behavior-reference-picker/browser-final/browser\.json](../docs/test-results/scene-behavior-reference-picker/browser-final/browser.json) |
| 本机服务与适配 | **参数参考中立目录、来源品牌与保存态组装读取**；保存态World的一致读取、组装范围和显式所选依赖验证。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-behavior-reference-picker/README\.md](../docs/test-results/scene-behavior-reference-picker/README.md)、[docs/test-results/scene-behavior-reference-picker/final-verification\.json](../docs/test-results/scene-behavior-reference-picker/final-verification.json)、[docs/test-results/scene-behavior-reference-picker/browser-final/browser\.json](../docs/test-results/scene-behavior-reference-picker/browser-final/browser.json) |
| 交互与渲染 | **独立参数选择面板、原文宿主与传输／界面验证**；单面板选择、逐次来源重核与已有审阅保存交接；可选能力独立撤销。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-behavior-reference-picker/README\.md](../docs/test-results/scene-behavior-reference-picker/README.md)、[docs/test-results/scene-behavior-reference-picker/final-verification\.json](../docs/test-results/scene-behavior-reference-picker/final-verification.json)、[docs/test-results/scene-behavior-reference-picker/browser-final/browser\.json](../docs/test-results/scene-behavior-reference-picker/browser-final/browser.json) |

平台：Linux Node编辑服务和Chrome156，中英日390px、纯JavaScript数据合同与保存态服务；0.2.10源码交付，安装仍0.2.0。边界：独立严格v1目录、私有五字段来源品牌；只读一份保存态World，不读素材字节或执行工具，不扩展原行为审阅v1。；实例限当前行为场景；复用同定义的演员保留独立实例UUID，并展示实例／定义／来源。；始终显式选择组装；成员取其sceneIds，动作取其保存态inputMap。多个组装不代选、无输入映射不制造默认动作，ui_*可继续手输。；单面板选择参考类型、参考项与当前String参数；不按参数名推断用途，数字／布尔及未完成的手输保持。读取和选择不改值或原有审阅。；显式填入前重读相同组装目录并核对完整DTO／World修订、原文、会话、绑定／脚本／绑定实例、目标行及值；无await穿过最后核对与单值填入。；可选能力与声音／动画目录及普通行为审阅独立；迟到响应、pending往返、关闭、来源／行变动和目录失效不写值。保存后仍普通字符串，没有持续隐藏引用。；477项专项及相邻回归471通过6条件跳过；Chrome11PNG／9三语窄屏／0错误，临时副本两份正文经正常审阅保存重开，正式98文件保持。完整应用结果另见最终回执。；不代表从空白界面复建、批量接线、LSP、运行后端新增能力、原生迁移、Android或当前安装验收。；Selected assembly members may expose validated recovery rows for exact saved official Godot course or character health bindings. An unavailable optional hint leaves ordinary target selection available.。

下一步：继续用真实从空白复建任务验证交接效率；同场景即时重启、暂停菜单和更长会话按路线独立推进。

<a id="behavior.retry_parameter_defaults"></a>
### 官方重试参数默认项与空白两场景接线

`behavior.retry_parameter_defaults` · 创作与工程 · 源码交付

入口：零正文空白结构→界面创建场景/TXT/空参数绑定→补齐默认项→名称选动作与成员→普通保存→原生HUD初始化

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **官方固定重试源码的纯参数提供器和独立核心调度**；纯固定正文身份和有界默认String，不执行源码或解析任意语言。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-retry-parameters/README\.md](../docs/test-results/scene-retry-parameters/README.md)、[docs/test-results/scene-retry-parameters/final-verification\.json](../docs/test-results/scene-retry-parameters/final-verification.json)、[docs/test-results/scene-retry-parameters/focused\.log](../docs/test-results/scene-retry-parameters/focused.log) |
| 本机服务与适配 | **官方固定重试源码的纯参数提供器和独立核心调度**；保存态接口发现和动画核心调度分开，复用原作者目录及修订。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-retry-parameters/README\.md](../docs/test-results/scene-retry-parameters/README.md)、[docs/test-results/scene-retry-parameters/final-verification\.json](../docs/test-results/scene-retry-parameters/final-verification.json)、[docs/test-results/scene-retry-parameters/focused\.log](../docs/test-results/scene-retry-parameters/focused.log) |
| 交互与渲染 | **通用参数提示、可选辅助所有权和空白作者到原生验证**；显式补齐与可选合同刷新，原值/节点/普通审阅保留，真实空白两场景纵切另验。 | 3 / 3 / 3 / 3 | [docs/test-results/scene-retry-parameters/README\.md](../docs/test-results/scene-retry-parameters/README.md)、[docs/test-results/scene-retry-parameters/final-verification\.json](../docs/test-results/scene-retry-parameters/final-verification.json)、[docs/test-results/scene-retry-parameters/focused\.log](../docs/test-results/scene-retry-parameters/focused.log) |

平台：Linux Node编辑服务与Chrome156，中英日390px、Godot4.7.2音频清理修订；Xvfb/Mesa软件OpenGL和XTest键盘。边界：只匹配当前官方完整重试正文：LF／统一CRLF，各允许一个开头BOM；无标记／任意导出解析，其他或改写正文返回无接口，普通编辑保持。；既有v1参数合同，三项String原始默认值ui_accept／空目标／score0health100，referenceKind为空；不改模板源码、参数名或运行语义，不以示范health3代替默认。；明确点击补齐后只加缺少的行，同名项无论类型均保持，未知参数、不完整输入、其他绑定和普通Save继续；不推断参数用途或持久引用。；固定提供器不需要WASM；只有既有动画标记调度核心。动画原状态和完整源码核验保持，缺失核心不能阻断重试起始项。；检查得到可选合同变化时只替换改变的脚本辅助描述，撤销旧按钮；保留表单节点／文本／未改变脚本的辅助与普通审阅，实际来源修订仍按原依赖拒绝。；空白工程由测试初始化零正文/素材/登记，真实界面创建8文档/18文件；13PNG、9三语版式、0浏览器错误，明确补齐/取消/名称填入/JSON手调/普通保存重开通过。；标准生成项目实际Enter进入Level，HUD Score0/Health3、Escape结束；2访问/2PNG/10事件，38生成文件和18作者文件保持，观察器仅在idle回调转发一次后只读。；BOM/CRLF仅扩大辅助识别，原重试专用构建预检继续原始字节完全匹配；无后端、运行协议、持久格式或作者文件自动迁移。；不是桌面作品库/目录选择器创建验收、完整四场景游戏复建、暂停/同场景重启、存档、独立发行、Bevy或新安装；完整应用退出另见最终回执。。

下一步：继续整款参考游戏复建，单独评估复制一个绑定到明确实例及脚本保存后的场景返回；重启和暂停按生命周期另行推进。

<a id="behavior.binding_copy"></a>
### 将当前行为配置复制到明确实例

`behavior.binding_copy` · 创作与工程 · 源码交付

入口：已有行为JSON→明确复制目标实例→复制当前绑定→检查完整原文→应用草稿→普通保存→生成与离线游戏

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **当前行为草稿的可移植复制规则**；复制仅产出脱离副本，语义检查/保存/依赖准入继续由原规划与宿主负责；同一规则供Node专项和真实浏览器使用。 | 4 / 4 / 4 / 3 | [docs/test-results/scene-behavior-binding-copy/README\.md](../docs/test-results/scene-behavior-binding-copy/README.md)、[docs/test-results/scene-behavior-binding-copy/browser-final/browser\.json](../docs/test-results/scene-behavior-binding-copy/browser-final/browser.json)、[docs/test-results/scene-behavior-binding-copy/native-final/native\.log](../docs/test-results/scene-behavior-binding-copy/native-final/native.log) |
| 交互与渲染 | **明确复制目标与独立表单行所有权**；目标选择不改作者输入，复制只交接普通临时行；新行所有权、取消/冲突和审阅保持，真实作者操作及原生游戏分别留证。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-binding-copy/README\.md](../docs/test-results/scene-behavior-binding-copy/README.md)、[docs/test-results/scene-behavior-binding-copy/browser-final/browser\.json](../docs/test-results/scene-behavior-binding-copy/browser-final/browser.json)、[docs/test-results/scene-behavior-binding-copy/native-final/native\.log](../docs/test-results/scene-behavior-binding-copy/native-final/native.log) |

平台：Linux Node编辑服务与Chrome156，中英日390px；界面复制完成的作者副本进入实际Godot和离线生成工程验收、开发验收时为0.2.10后的工作树；现纳入0.3.0源码，安装验收仍0.2.0，未完成完整从空白游戏或阶段门槛。边界：纯临时表单复制接收当前原始参数/信号、稳定目录和宿主提供的新绑定UUID，无DOM、I/O、随机分配或持久化权限。显式选择目标，不合并共用定义的多个实例；只更换bindingId和instanceId，普通文本参数里的UUID不猜测改写。；当前未保存输入含空文本/false/0/-0/换行和未完成数字可保留为副本，随后沿既有语义检查和序列化；新条目不复制原JSON的词法表示。已存在条目按既有保真补丁保留，来源/类型/依赖仍须检查。；选择目标不改草稿或旧审阅；复制才生成独立行身份并撤销审阅。旧参数/信号控件及音轨/动画/参考/合同辅助不能写复制后的行，忙碌、旧来源、身份冲突和32条上限拒绝，取消不写作者文件。；在既有参考游戏副本只保留一条收集绑定，再从真实界面明确复制另外两枚晶体。原9条绑定及98份正式示范保留，实际原窗口和离线ZIP玩法分别验证；不是完整游戏从空白创建、安装/设备/Bevy对等、暂停/存档/长期运行验收。。

下一步：继续完整从空白关卡复建与跨编辑区交接；同场景重启、暂停/恢复、鼠标/键盘菜单分别定义时间、输入、状态和生命周期，不将复制辅助当作阶段出口。

<a id="authoring.scene_restart"></a>
### 原地重启当前场景与指定共享值复位

`authoring.scene_restart` · 创作与工程 · 源码交付

入口：普通重启TXT→显式两参数→行为/组装保存→当前访问重建→原窗口与离线工程

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **官方重启作者语义和能力推导**；纯作者预检、参数提供器与显式能力推导；不执行脚本或拥有保存权限。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-restart/README\.md](../docs/test-results/scene-restart/README.md)、[docs/test-results/scene-restart/browser/browser\.json](../docs/test-results/scene-restart/browser/browser.json)、[docs/test-results/scene-restart/final-verification\.json](../docs/test-results/scene-restart/final-verification.json) |
| 执行后端 | **Godot独立重启端口与保留层库存**；后端端口复用旧候选与离场/进入，认证完整新外层；旧GD/text、导航和retry自跳转拒绝保持。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-restart/README\.md](../docs/test-results/scene-restart/README.md)、[docs/test-results/scene-restart/browser/browser\.json](../docs/test-results/scene-restart/browser/browser.json)、[docs/test-results/scene-restart/final-verification\.json](../docs/test-results/scene-restart/final-verification.json) |
| 本机服务与适配 | **同场景访问的中立观察与宿主准入**；读取默认拒绝自身切换，认证生成能力显式开放；查询重新验证可选能力标记和旧样本失效。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-restart/README\.md](../docs/test-results/scene-restart/README.md)、[docs/test-results/scene-restart/browser/browser\.json](../docs/test-results/scene-restart/browser/browser.json)、[docs/test-results/scene-restart/final-verification\.json](../docs/test-results/scene-restart/final-verification.json) |
| 交互与渲染 | **普通脚本创建与重启参数作者闭环**；复用普通TXT创建、关联、绑定、显式补齐、审阅和保存；三语窄屏和取消留证，实际作者副本进入原生验证。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-restart/README\.md](../docs/test-results/scene-restart/README.md)、[docs/test-results/scene-restart/browser/browser\.json](../docs/test-results/scene-restart/browser/browser.json)、[docs/test-results/scene-restart/final-verification\.json](../docs/test-results/scene-restart/final-verification.json) |

平台：Linux Node作者/构建服务与Chrome156，中英日390px、Godot4.7.2音频清理修订；Xvfb/Mesa软件GL和XTest键盘。边界：独立viento_project_restart.request_restart(values)端口，不填目标；普通导航和失败页retry端口继续拒绝自身。单成员组装允许，单独scene生成明确拒绝。；普通官方TXT与两String参数，显式补齐默认ui_accept及score0/health100，作者另填游戏值；不创建输入映射。参数助手四种完整换行/BOM表示，专用预检和能力推导只匹配原始官方正文。；只推导有效稳定UUID、唯一且实际绑定的精确来源；成员、组装、descriptor及生成后能力分别检查，删标记不能降级。自定义源码不被解释为官方模板。；最多16标量键/4096UTF8字节严格JSON；受理后预留每键一次状态额度并复制覆盖，共用切换槽；离场边界合并最新共享状态，未列键保留。拒绝不改状态/额度，结束/中止取消覆盖但不退预约。；同一有限会话增加访问，旧对象及所有访问端口撤销，物理/行为/相机/HUD/音轨/动画重新实例化；场景局部计时归零，总时间/身份/修订/预算继续，64访问等旧累计上限保持。；可信生成能力显式启用同场景reader；默认旧reader仍拒绝，观察可选project.sceneRestart严格true后自洽查询，退出间隙清除旧样本，旧访问帧拒绝。业务线协议4/7/10/11与作者/事务格式保持。；Godot0.47.0独立最外层认证新文件和成对settings，包住保留的0.46.0retry；旧86后端GD/text不改，标准生成ZIP离线重跑。Bevy和原生ns-nova未接。；真实UI在参考游戏一次性副本创建TXT/引用/绑定/两参数；原11绑定原字节保留。测试准备仅是原有输入映射/menu进度/音轨loop；原生窗口使用该UI保存100文件，不是完整从空白游戏。；不代表暂停/鼠标菜单、跨启动存档、30分钟运行、独立无引擎发行、硬件GPU、Bevy对等或新安装验收；开发验收时应用0.2.10；现纳入0.3.0源码，安装验收仍0.2.0。；The course starter uses the existing restart transaction for fall death. A per-binding request survives into the next visit and is consumed once. Checkpoint activation selects the configured spawn. This never saves a player slot.。

下一步：Recheck restart from play and pause in the installed candidate. Verify which state survives each action.

<a id="authoring.project_pause"></a>
### 项目暂停与按键释放后恢复

`authoring.project_pause` · 创作与工程 · 源码交付

入口：普通暂停TXT→显式三参数→组装保存→原生冻结/恢复→离线交付

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **官方暂停作者语义与能力推导**；纯作者参数和独立能力准入；不执行作者脚本、不拥有持久写入。 | 4 / 4 / 3 / 3 | [docs/test-results/project-pause/README\.md](../docs/test-results/project-pause/README.md)、[docs/test-results/project-pause/browser/browser\.json](../docs/test-results/project-pause/browser/browser.json)、[docs/test-results/project-pause/browser/author-archive\.json](../docs/test-results/project-pause/browser/author-archive.json) |
| 执行后端 | **Godot暂停外层与专属输入子树**；原生SceneTree暂停；新外层认证及输入边缘/焦点/松键门禁，旧后端字节保留。 | 4 / 4 / 3 / 3 | [docs/test-results/project-pause/README\.md](../docs/test-results/project-pause/README.md)、[docs/test-results/project-pause/browser/browser\.json](../docs/test-results/project-pause/browser/browser.json)、[docs/test-results/project-pause/browser/author-archive\.json](../docs/test-results/project-pause/browser/author-archive.json) |
| 本机服务与适配 | **独立暂停观察与宿主记录**；中立旁路DTO严格验证，有限保留，失败/取消/超时保存未完成记录；不反向控制运行。 | 4 / 4 / 3 / 3 | [docs/test-results/project-pause/README\.md](../docs/test-results/project-pause/README.md)、[docs/test-results/project-pause/browser/browser\.json](../docs/test-results/project-pause/browser/browser.json)、[docs/test-results/project-pause/browser/author-archive\.json](../docs/test-results/project-pause/browser/author-archive.json) |
| 交互与渲染 | **普通暂停脚本作者与三语状态**；复用普通脚本创建、绑定、显式参数和审阅保存；构建页只显示当前冻结工程/访问状态。 | 4 / 4 / 3 / 3 | [docs/test-results/project-pause/README\.md](../docs/test-results/project-pause/README.md)、[docs/test-results/project-pause/browser/browser\.json](../docs/test-results/project-pause/browser/browser.json)、[docs/test-results/project-pause/browser/author-archive\.json](../docs/test-results/project-pause/browser/author-archive.json) |

平台：Linux Node作者与Chrome三语390px、Godot4.7.2音频修订/Xvfb/Mesa软件GL/XTest键盘。边界：只匹配实际绑定的原始官方TXT，成员/组装/descriptor/生成能力独立准入；project.pause可选，无暂停工程保留原0.47生成字节。；三String参数为动作名、暂停文案和恢复等待文案；参数助手支持完整LF/CRLF与单BOM，专用预检和能力推导仍只匹配原始正文。同场景一个控制器，不自动创建输入映射。；Godot0.48独立暂停外层包住原0.47重启，玩法宿主PAUSABLE，独立内置ALWAYS子树只处理按键/焦点/文案，普通作者回调不获ALWAYS权限。；只在非物理回调、无刷新/切换/retry/事件和音频动画待队列安全点受理；拒绝不改变游戏状态/序号/预算。；同步停住物理、普通回调、动画、原生音轨与游戏时钟；恢复先等待焦点和全部已注册动作松开，焦点丢失暂停且恢复焦点不恢复游戏。；恢复保持同一访问、节点、状态和累计额度；墙钟超时/输出上限不中止，Escape/关闭/取消仍能结束，关闭时不先恢复玩法。；独立VIENTO_PROJECT_PAUSE旁路仅观察，不成为执行权限；严格校验访问/序号/冻结时钟，默认32保留窗口/最大128，观察失败保留最后已接受状态并标未完成。；真实UI创建普通TXT/引用/绑定/三参数，原12绑定字节保持；参考副本102文件与标准作者ZIP真实Rust恢复，原生原工程/标准构建ZIP离线分别验证。；业务协议4/7/10/11、作者/事务格式保持；Bevy/ns-nova未实现。仍未覆盖鼠标菜单、从空白完整游戏、跨启动存档、30分钟运行和独立无引擎发行。。

下一步：Check pause and resume across keyboard and pointer input in both installed-candidate workflows. Preserve input release checks.

<a id="authoring.project_menu"></a>
### 独立运行菜单与键鼠释放后执行

`authoring.project_menu` · 创作与工程 · 源码交付

入口：普通菜单TXT→三String参数→审阅保存→场景/暂停菜单→原窗口与离线ZIP

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **菜单纯数据合同和独立能力推导**；有限声明、严格JSON和中立载荷预算；纯语义不拥有执行端口或持久写入。 | 4 / 4 / 3 / 3 | [docs/test-results/project-menu/README\.md](../docs/test-results/project-menu/README.md)、[docs/test-results/project-menu/browser/browser\.json](../docs/test-results/project-menu/browser/browser.json)、[docs/test-results/project-menu/browser/author-archive\.json](../docs/test-results/project-menu/browser/author-archive.json) |
| 执行后端 | **Godot菜单外层与专属GUI输入控制器**；配置端口、真实GUI和访问/焦点/松键门禁分别负责；动作复用既有受控事务，旧生成外层认证。 | 4 / 4 / 3 / 3 | [docs/test-results/project-menu/README\.md](../docs/test-results/project-menu/README.md)、[docs/test-results/project-menu/browser/browser\.json](../docs/test-results/project-menu/browser/browser.json)、[docs/test-results/project-menu/browser/author-archive\.json](../docs/test-results/project-menu/browser/author-archive.json) |
| 本机服务与适配 | **冻结计划与生成能力的本机准入**；菜单和暂停标记独立推导核验；冻结目标与实际输出重核，不添加HTTP任意执行入口。 | 4 / 4 / 3 / 3 | [docs/test-results/project-menu/README\.md](../docs/test-results/project-menu/README.md)、[docs/test-results/project-menu/browser/browser\.json](../docs/test-results/project-menu/browser/browser.json)、[docs/test-results/project-menu/browser/author-archive\.json](../docs/test-results/project-menu/browser/author-archive.json) |
| 交互与渲染 | **普通菜单作者与三语诊断**；复用普通创建/关联/绑定/参数/审阅/保存；作者数据与HUD显示、引擎运行GUI解耦。 | 4 / 4 / 3 / 3 | [docs/test-results/project-menu/README\.md](../docs/test-results/project-menu/README.md)、[docs/test-results/project-menu/browser/browser\.json](../docs/test-results/project-menu/browser/browser.json)、[docs/test-results/project-menu/browser/author-archive\.json](../docs/test-results/project-menu/browser/author-archive.json) |

平台：Linux Node作者服务、Chrome156中英日390px、Godot4.7.2音频修订/Xvfb/Mesa软件GL/XTest键鼠。边界：只识别精确且实际绑定的官方普通TXT，成员/组装/descriptor/生成输出分别要求project.menu和project.pause；自定义源不推断，单独scene生成拒绝。；配置仅title/items_json/display_mode三String；每模式每场景一份，默认Exit。1–8项/8192UTF8字节，旧String4096UTF16单元保持，160标量标签、严格JSON/重复键/Unicode/精确命令字段校验。；中立values预算为ASCII键与标量载荷，最多16键/4096字节；文本不含C0/C1。通用Double语义保留，Godot会读成零的极小非零数显式拒绝；全零指数只规范解析副本，原作者JSON保持。；场景命令只允许scene/retry/restart/finish，复用原导航/重试/重开端口与累计额度；暂停模式只resume/finish，同场景官方暂停控制器仍须显式绑定，不暂时恢复普通玩法执行跳转。；内置真实GUI持有按钮和焦点，不授予作者ALWAYS或任意回调；首次显示/重新聚焦/执行前等待全部注册动作与鼠标键释放，长按/重复键不重复提交，失焦撤销待执行选择，旧访问/移除节点的端口失效。；scene菜单不冻结InputMap轮询，标题和结果推荐独立成员；paused菜单沿原冻结层替代基础提示，恢复保持同一访问/节点/状态。业务协议4/7/10/11、作者格式、事务日志和89份旧GD/text保持。；当前descriptor0.49.0；仅含菜单工程叠加0.49.0认证外层，无菜单暂停工程0.48.0、普通0.47.0生成字节保持。Bevy/ns-nova尚未接入，不从Godot能力推导其他后端。；真实Chrome创建普通TXT/引用/绑定/三参数，原13条绑定逐字节保持；UI104作者文件和标准作者ZIP真实Rust恢复。原生4/4含拒绝与失效、原窗口/标准ZIP离线完整流程、场景重开鼠标和Enter长按释放。；不代表从空白完成整款游戏、暂停中重开/导航事务、跨启动存档、30分钟运行、字体闭包、独立无引擎发行、硬GPU/真实设备或候选安装；开发验收时应用0.2.10；现纳入0.3.0源码，安装验收仍0.2.0。。

下一步：Exercise the two author-created menus after reopening and moving their projects on the installed candidate. Keep the export and save profile scopes separate.

<a id="project.film_template"></a>
### 影视创作模板、剧本与分镜素材迁移

`project.film_template` · 创作与工程 · 源码交付

入口：新建影视→人物/剧本场次/分镜→普通编辑保存→图片音视频引用→作者ZIP换根恢复

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **声明式影视包与八类起始正文**；类型和起始正文属于工程副本；prose/structured语义复用，不推断执行能力。 | 4 / 4 / 4 / 3 | [docs/test-results/film-template/README\.md](../docs/test-results/film-template/README.md)、[docs/test-results/film-template/final-verification\.json](../docs/test-results/film-template/final-verification.json)、[docs/test-results/film-template/media/workflow\.json](../docs/test-results/film-template/media/workflow.json) |
| 本机服务与适配 | **普通解析、资源与HTTP作者接线**；复用通用文档/资源/导出链；新集成测试证明影视场次与分镜不绑定运行引擎。 | 4 / 4 / 3 / 3 | [docs/test-results/film-template/README\.md](../docs/test-results/film-template/README.md)、[docs/test-results/film-template/final-verification\.json](../docs/test-results/film-template/final-verification.json)、[docs/test-results/film-template/media/workflow\.json](../docs/test-results/film-template/media/workflow.json) |
| 存储与事务 | **原生模板快照与归档互通**；实际Rust模块复制新包并保持来源摘要；标准作者ZIP携带模板、正文、登记和媒体，不执行制作计划。 | 4 / 4 / 3 / 3 | [docs/test-results/film-template/README\.md](../docs/test-results/film-template/README.md)、[docs/test-results/film-template/final-verification\.json](../docs/test-results/film-template/final-verification.json)、[docs/test-results/film-template/media/workflow\.json](../docs/test-results/film-template/media/workflow.json) |
| 交互与渲染 | **共用选择器和三语模板名称**；共用动态包目录和普通文档编辑，新增翻译；不新增影视专用渲染控制器或重复存储。 | 4 / 4 / 3 / 3 | [docs/test-results/film-template/README\.md](../docs/test-results/film-template/README.md)、[docs/test-results/film-template/final-verification\.json](../docs/test-results/film-template/final-verification.json)、[docs/test-results/film-template/media/workflow\.json](../docs/test-results/film-template/media/workflow.json) |

平台：Linux Node编辑服务与直接引用实际Rust workspace/mobile_storage模块的临时原生测试宿主、Chrome桌面选择器与移动预览日语390px；系统选择器/窗口与IPC由测试桥接，不代表安装或Android设备。边界：org.viento.oc-film 1.0.0为纯声明包，共用原catalog schema1和workspace3；新增影视成为6个可选包，默认空白和兼容OC保持。旧5个可选包与1个兼容包逐对象canonical摘要完全不变。；八类为影视说明、人物、故事大纲、剧本场次、分镜、拍摄地点、制作计划、道具；新工程正文与素材为空，类型/模板/来源摘要复制到工程，不随应用升级自动替换。；场次和大纲沿原prose，重复人物对白、冒号、时间码、BOM/CRLF保持正文；分镜沿structured，镜头号/景别/运镜/预计时长为普通文字，人物背景保留在人物自身。；场景类型名scene只属于本工程文档，Markdown不因此取得Scene2D/3D身份或后端能力；无新parser、studioProfile、运行协议、事务或Godot/Bevy执行适配。；桌面HTTP实际导入PNG/WAV/MP4并保存stable asset UUID引用，重复导入复用身份；三样本ffmpeg解码只验证输入，不代表Studio播放、剪辑或成片渲染。；现有Rust真实创建、模板快照及标准ZIP导出/检查/异地导入；原路径失效后重建，索引后20份作者文件和8模板、文档/素材ID逐字节保持。首次Node登记重排manifest键序属既有行为，另记录语义等价，不假称索引前后原manifest字节不变。；真实浏览器六选项/三语/空影视创建/场次prose/分镜字段与普通保存重开，旧drama/software同行验收。旧CDP驱动过早导入DOM缓存模块及未等待workspace的初始化竞态仅修驱动，失败证据与最终通过分开。；JS定向33项、Rust模板5项、共用解析/媒体/导出119项及新媒体迁移1项分别通过；不重复外推上一轮9670项完整应用为影视本轮全量。；开发验收时应用0.2.10；现纳入0.3.0源码，安装验收仍0.2.0；未含镜头时间线/自动摄影机调度/剪辑/逐帧渲染/成片输出、影视专用OC投影、物理设备或安装验收。；The working tree adds an optional nine-type Shorts preset with its own package digest. Existing Film projects and the standard eight-type package keep their previous templates.。

下一步：Exercise real episode transfer and prop continuity before adding other film presets. See film.episode_authoring.

<a id="behavior.menu_target_authoring"></a>
### 菜单按钮的成员名称接线与原文保真编辑

`behavior.menu_target_authoring` · 创作与工程 · 源码交付

入口：Saved assembly → select or add a button → edit label, command, order or values → review → apply to source draft and ordinary Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **菜单嵌套目标的纯保真编辑**；严格有限菜单复验与源码token位置补丁；无DOM、I/O、执行或持久写权限。 Use one source splice to rename, insert, reorder or remove an action without normalizing unrelated parameters\. | 4 / 4 / 3 / 3 | [docs/test-results/menu-target-authoring/README\.md](../docs/test-results/menu-target-authoring/README.md)、[docs/test-results/menu-target-authoring/browser/browser\.json](../docs/test-results/menu-target-authoring/browser/browser.json)、[docs/test-results/menu-target-authoring/native/verification\.json](../docs/test-results/menu-target-authoring/native/verification.json) |
| 交互与渲染 | **菜单目标选择与异步行所有权**；显式目录/选择与写前复验；单行结果交给原检查、草稿应用和普通保存。 Keep pending button and state-value input separate from the parent review\. Block saving or switching the binding until the input is applied or discarded\. | 4 / 4 / 3 / 3 | [docs/test-results/menu-target-authoring/README\.md](../docs/test-results/menu-target-authoring/README.md)、[docs/test-results/menu-target-authoring/browser/browser\.json](../docs/test-results/menu-target-authoring/browser/browser.json)、[docs/test-results/menu-target-authoring/native/verification\.json](../docs/test-results/menu-target-authoring/native/verification.json) |

平台：Linux Node作者服务、Chrome中英日390px、Godot4.7.2音频修订/Xvfb/Mesa软件GL/XTest键鼠，原路径及构建ZIP离线。边界：A target edit replaces one target token. Appending preserves existing entries. Moving swaps two adjacent item spans and retains whitespace, escapes and numeric spelling.；Use official Godot menu parameters. Navigation and retry/restart state require scene mode. Valid paused menus allow Resume and Finish, with labels, insertion, ordering and removal.；显式读取及选择保存态组装/其他成员，不自动选取。插入前重读branded目录并比较revision和完整fingerprint；来源、绑定、行节点/身份、输入、选择和异步epoch均复验。；最终普通Check重新核对全部脚本依赖；辅助目录读取不代表重新抓取官方脚本，也不获得持久保存权限。读取/选择/取消/相同目标保留审阅，真正改单行后重新检查。；追加retry写values:{}，不猜分数/生命初值；旧retry values原文保留。1..8项、String4096UTF16、菜单8192UTF8与32成员原预算继续。；真实三场景空白结构只证明菜单作者纵切和原窗口/离线导航，不代表完整游戏复建、持续运行、跨启动存档、独立发行、Bevy对等或安装验收。；作者格式、事务、宿主API、Godot0.49.0与业务协议4/7/10/11保持；开发验收时应用0.2.10；现纳入0.3.0源码，安装验收仍0.2.0。；Current post-0.3.3 working-tree extension also edits explicit retry/restart state overlays in the existing menu view through shared key/type/value rows. Selection and loading preserve the local draft and ordinary review; only explicit Apply contributes a one-row items_json proposal after the saved directory is freshly rechecked. Booleans, finite bounded numbers and Unicode text reuse the existing 16-key/4096-byte scalar contract; explicit remove/clear never infer gameplay defaults.；The state-values proposal replaces only the chosen decoded values object; decoded menu bytes outside it and semantic no-op spelling stay intact. The outer parameter fragment rewrites only its items_json String token. No new author format, publisher, runtime port/protocol, adapter version, installed release or complete-game acceptance is implied. Current-round scope and engine/application results are recorded separately in docs/test-results/menu-state-values-authoring/README.md.；Recovery is an explicit draft merge from saved destination or current-scene character bindings. Pending drafts block order changes until insertion or discard.；Add Restart and Finish in scene mode. Scene and Retry still use a named member. Keep at least one button. The separate menu-edit read scope has no automatic write or game input.。

下一步：Check changes to recovery bindings across subsequent editing sessions.

<a id="behavior.script_creation_return"></a>
### 首次行为配置与普通脚本创建的显式往返

`behavior.script_creation_return` · 创作与工程 · 源码交付

入口：首次行为表单→暂存配置→普通脚本草稿/保存或取消→显式返回→目录双重核验→选择脚本/重新审阅/保存

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **瞬时脚本返回会话与可信写入回执**；无DOM的注入式会话守护；只观察普通保存与受护导航，不取得文件写入权限。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-script-return/README\.md](../docs/test-results/scene-script-return/README.md)、[docs/test-results/scene-script-return/browser/browser\.json](../docs/test-results/scene-script-return/browser/browser.json)、[docs/test-results/scene-script-return/checks/full-application-status\.json](../docs/test-results/scene-script-return/checks/full-application-status.json) |
| 交互与渲染 | **跨区显式交接与原表单恢复**；原表单持有草稿和审阅；装配受限服务、明确返回、新目录双核与焦点各自负责。 | 4 / 4 / 3 / 3 | [docs/test-results/scene-script-return/README\.md](../docs/test-results/scene-script-return/README.md)、[docs/test-results/scene-script-return/browser/browser\.json](../docs/test-results/scene-script-return/browser/browser.json)、[docs/test-results/scene-script-return/checks/full-application-status\.json](../docs/test-results/scene-script-return/checks/full-application-status.json) |

平台：Linux Node编辑服务与Chrome中英日390px，真实GUI作者步骤、Godot4.7.2音频修订，成功样例仅真实构建和一次headless事件。边界：仅首次行为创建，原表单在闭包保留文档/绑定UUID、所有未完成字段、Profile/Type/Path/选择和dirty；不导出可重灌draft DTO。；跨区纯意图含world/root/场景两修订/路径/后端/语言，一次性内存token；不写作品格式、事务、恢复日志或运行协议。关闭的dirty表单仍参与退出保护，reload不恢复这份临时配置。；装配层以受限服务连接scripts/build，不互传控制器。服务只有两模块均active才注入，picker初选对应后端，实际语言和脚本选择仍由作者核对。；host在成功writeDoc点观察path/content修订，未把saveNewDoc正常返回或isCreating=false视为注册完成；新Save失败/重试、后续已有Save、迟到创建会话与index失败分别测试。；显式返回先fresh目录核scene object/source revision和实际written script path/revision，再既有受护导航、fresh build context及表单第二次inspect。允许普通TXT创建带来的world baseRevision变化，旧preview不复用。；不自动选新TXT、补绑定或关系。原空选择仍空；无效新目录保留设置供只读查看/明确取消，来源变化前置拒绝不拉走当前正文。显式Discard只清暂存配置，脚本草稿另处理。；真实Chrome三独立零正文空结构，成功4文档10文件/取消2文档6文件/改源恢复3文档8文件；17截图、549生产来源稳定，实际Godot第二实例及原binding发context_ready [dock,0]。；本轮30host/协调器、102创建相邻、6保存接线、34构建UI与完整应用分别按回执验证；首轮运行中源码变化/截图遮挡、Node夹具新导入失败独立留证，不计最终通过。；The 0.3.0 source-release acceptance covers first creation only, not existing dirty behavior source. The latter is now a separate source 0.3.3 feature, behavior.existing_script_creation_return, with its own report; original release and installed0.2.0 evidence are not extended.。

下一步：Continue the complete from-blank reference-game author task; use the separate existing-behavior continuation feature for current dirty-source navigation scope.

<a id="behavior.creation_parameters"></a>
### 首次行为创建的逐绑定参数草稿与显式接口补齐

`behavior.creation_parameters` · 创作与工程 · 源码交付

入口：已保存场景/TXT→首次添加行为→逐绑定参数JSON→明确补齐默认项→完整正文/关系审阅→既有三文件事务

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **首次参数JSON标量审阅、默认项插入与创建正文保真嵌入**；首次参数JSON标量审阅、默认项插入与创建正文保真嵌入 | 4 / 4 / 4 / 3 | [docs/test-results/scene-behavior-create-parameters/README\.md](../docs/test-results/scene-behavior-create-parameters/README.md)、[docs/test-results/scene-behavior-create-parameters/checks/application-status\.json](../docs/test-results/scene-behavior-create-parameters/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |
| 本机服务与适配 | **首次目录的同快照可选参数接口发现**；首次目录的同快照可选参数接口发现 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-parameters/README\.md](../docs/test-results/scene-behavior-create-parameters/README.md)、[docs/test-results/scene-behavior-create-parameters/checks/application-status\.json](../docs/test-results/scene-behavior-create-parameters/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |
| 交互与渲染 | **独立首次参数提示与逐绑定草稿接线**；独立首次参数提示与逐绑定草稿接线 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-parameters/README\.md](../docs/test-results/scene-behavior-create-parameters/README.md)、[docs/test-results/scene-behavior-create-parameters/checks/application-status\.json](../docs/test-results/scene-behavior-create-parameters/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |

平台：Linux Node编辑服务与Chrome三语390px；实际结果见本轮回执、0.3.1源码收录；最近安装验收仍0.2.0，非新安装、Bevy对等或实体设备验收。边界：每条绑定独立保留原始参数JSON；选择脚本、切绑定/语言、刷新目录及首次脚本往返不隐式填值，不丢稳定身份与未完成输入。；只从同一次只读来源快照发现既有固定provider及受支持动画接口；任意GDScript/Rust不猜接口，不执行或返回作者代码，合同与来源修订成对。；明确补齐只按原文范围追加缺失默认项，已有值、空白、转义和数值写法保持；不推断UUID、动作、目标或共享状态。坏接口降级手工编辑，语法未完成和预算失败保留输入；无变化/失败保留既有审阅。；旧identity-only planner保持严格，独立纯参数片段校验及范围插入后，最终完整manifest继续由原inspect及behavior.create预览/应用/恢复准入；无格式、事务或运行层升级。；参数为最多32项有界标量，完整行为最多32KiB；先拒绝超预算正文再建索引。浏览器textarea按标准规范化输入行尾，便携BOM/CRLF保真与实际可见控件分别记录。；本轮作者纵切不是完整游戏从空白、既有dirty行为原文往返、长期运行、跨启动存档、独立发行、Bevy执行对等或新安装验收。。

下一步：继续从空白完成第一款关卡的完整作者任务；按实际操作补名称接线与诊断交接，既有行为dirty往返另定义宿主草稿边界。

<a id="behavior.creation_references"></a>
### 首次行为创建时按名称连接文本参数

`behavior.creation_references` · 创作与工程 · 源码交付

入口：首次添加行为→显式读取保存态目录→选择实例/组装成员/输入动作及现有String→重核来源→替换词元→原完整审阅及创建事务

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **首次参数目录独立品牌与精确字符串词元替换**；首次参数目录独立品牌与精确字符串词元替换 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-references/README\.md](../docs/test-results/scene-behavior-create-references/README.md)、[docs/test-results/scene-behavior-create-references/checks/application-status\.json](../docs/test-results/scene-behavior-create-references/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |
| 交互与渲染 | **独立名称选择与首次创建草稿所有权保护**；独立名称选择与首次创建草稿所有权保护 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-references/README\.md](../docs/test-results/scene-behavior-create-references/README.md)、[docs/test-results/scene-behavior-create-references/checks/application-status\.json](../docs/test-results/scene-behavior-create-references/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |
| 交互与渲染 | **首次创建的可选只读目录宿主接线**；首次创建的可选只读目录宿主接线 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-references/README\.md](../docs/test-results/scene-behavior-create-references/README.md)、[docs/test-results/scene-behavior-create-references/checks/application-status\.json](../docs/test-results/scene-behavior-create-references/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |

平台：Linux Node编辑服务与Chrome三语390px；实际键鼠Godot纵切按专题、0.3.1源码收录；最近安装验收仍0.2.0，非新安装、Bevy对等或实体设备验收。边界：首次创建尚无行为登记，使用独立只读来源品牌；复用既有目录HTTP和服务，不伪造已登记行为或借用旧原文编辑器的brand。；只列出当前原始参数JSON内已有String；实例身份与定义身份分别展示，成员和输入动作须明确选择组装，不推断参数名、创建键、关系或共享状态。；填入前重新读取，核对world/baseRevision/scene来源和完整目录；会话、脚本、实例、绑定、语言、创建读轮次、选项及原始片段均受保护。迟到请求不覆盖新输入。；仅替换所选字符串词元，便携BOM/CRLF/负零/指数数值保持；读取、选择、同值、失败和超预算保留参数及父审阅，实际变更才撤审阅。；纯规则、独立界面、只读宿主端口和已有事务分离；最终完整正文仍由原inspect和behavior.create准入，没有作者格式、持久化或运行协议升级。；真实空白八文档作者任务与Godot键鼠运行按本轮证据，不替代整款参考游戏从空白、长期运行、存档、独立发行或安装验收。。

下一步：继续第一款参考关卡的完整从空白作者任务，按实际使用打通诊断和跨区交接；已有dirty行为原文往返另定义保真边界。

<a id="behavior.creation_audio"></a>
### 首次行为创建的声明音轨选择与文本填入

`behavior.creation_audio` · 创作与工程 · 源码交付

入口：保存场景声音→首次创建行为→明确读取并选择音轨及现有String→重核来源→完整审阅→原创建事务→构建/实际播放观察

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **首次音轨来源捕获与原文String提案**；首次音轨来源捕获与原文String提案 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-audio/README\.md](../docs/test-results/scene-behavior-create-audio/README.md)、[docs/test-results/scene-behavior-create-audio/checks/application-status\.json](../docs/test-results/scene-behavior-create-audio/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |
| 交互与渲染 | **音轨选择视图与首次创建的共同草稿守卫**；音轨选择视图与首次创建的共同草稿守卫 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-audio/README\.md](../docs/test-results/scene-behavior-create-audio/README.md)、[docs/test-results/scene-behavior-create-audio/checks/application-status\.json](../docs/test-results/scene-behavior-create-audio/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |
| 交互与渲染 | **可选只读音轨端口与构建创建入口接线**；可选只读音轨端口与构建创建入口接线 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-audio/README\.md](../docs/test-results/scene-behavior-create-audio/README.md)、[docs/test-results/scene-behavior-create-audio/checks/application-status\.json](../docs/test-results/scene-behavior-create-audio/checks/application-status.json)、[docs/RELEASE\_0\.3\.1\.md](../docs/RELEASE_0.3.1.md) |

平台：Linux Node与Chrome三语390px；实际Godot Dummy音频驱动状态按专题、0.3.1源码收录；最近安装验收仍0.2.0，非新安装、Bevy对等或实体设备验收。边界：复用既有只读音轨目录API和native/WASM声音声明校验；首次创建另立来源品牌，不制造已登记行为或借用旧编辑器品牌。；只选择当前保存态声明的音轨身份，不选素材身份；同资源不同音轨各自显示序号/角色/身份，显式选择既有String，不推断参数用途、增键或创建关系。；填入前fresh读取，比较world/base/scene及声音声明修订与音轨身份目录；会话、绑定、脚本、实例、脚本语言、读轮次、控件与完整原片段均受保护。目录不是伪造宿主的字节认证。；读/选/同值/失败保留原文与审阅；真改才撤审阅，有完整approval时共用全bindings预算预检；无approval的未完成兄弟绑定保留到普通检查。；纯提案、视图、只读宿主和原事务分离；native/WASM声音校验不可用时ready读取失败，empty/null合法，手工参数和普通审阅仍可；不添加JS替代规则。；真实7文档1WAV作者纵切和只读播放器观察，不代表整款游戏从空白、设备出声、跨启动存档、持续运行、独立发行或候选安装。。

下一步：继续从空白完成参考关卡；首次动画片段选择与已有dirty行为脚本往返分别验证，保持来源与草稿边界。

<a id="studio.leselang_control"></a>
### Inspect the saved World and review explicit Lese proposals

`studio.leselang_control` · 创作与工程 · 源码交付

入口：Lese control → load the catalog → run a program → review a proposal → apply once

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **LeseLang数据合同与标量预算**；LeseLang数据合同与标量预算 | 4 / 4 / 3 / 3 | [docs/test-results/leselang-control/README\.md](../docs/test-results/leselang-control/README.md)、[docs/test-results/leselang-control/browser\.json](../docs/test-results/leselang-control/browser.json)、[docs/test-results/leselang-control/final-verification\.json](../docs/test-results/leselang-control/final-verification.json) |
| 本机服务与适配 | **官方Rust worker桥接、只读运行和提案单次发布**；官方Rust worker桥接、只读运行和提案单次发布 Confirm property proposals against the freshly saved field and keep dispatched IDs consumed on uncertain outcomes\. | 4 / 4 / 3 / 3 | [docs/test-results/leselang-control/README\.md](../docs/test-results/leselang-control/README.md)、[docs/test-results/leselang-control/browser\.json](../docs/test-results/leselang-control/browser.json)、[docs/test-results/leselang-control/final-verification\.json](../docs/test-results/leselang-control/final-verification.json) |
| 交互与渲染 | **独立Lese控制台与三语审阅交互**；独立Lese控制台与三语审阅交互 | 4 / 4 / 3 / 3 | [docs/test-results/leselang-control/README\.md](../docs/test-results/leselang-control/README.md)、[docs/test-results/leselang-control/browser\.json](../docs/test-results/leselang-control/browser.json)、[docs/test-results/leselang-control/final-verification\.json](../docs/test-results/leselang-control/final-verification.json) |
| 交互与渲染 | **Studio模块与实时编辑器控制端口**；Studio模块与实时编辑器控制端口 | 4 / 4 / 3 / 3 | [docs/test-results/leselang-control/README\.md](../docs/test-results/leselang-control/README.md)、[docs/test-results/leselang-control/browser\.json](../docs/test-results/leselang-control/browser.json)、[docs/test-results/leselang-control/final-verification\.json](../docs/test-results/leselang-control/final-verification.json) |
| 可移植 JS 语义 | **Editor identity for Lese**；Observe the live document session, grant and draft at read and dispatch\. Treat an observed edit and undo as intervening work\. | 4 / 4 / 4 / 3 | [docs/test-results/editor-host-boundaries/README\.md](../docs/test-results/editor-host-boundaries/README.md)、[docs/test-results/scene-service-boundaries/README\.md](../docs/test-results/scene-service-boundaries/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |

平台：Linux Node host with the external Rust worker on protocol 4、Browser UI in English, Japanese and Simplified Chinese。边界：The original source release introduced the saved-state controller. The 0.4.2 working tree used the LeseLang 0.5.1 implementation at 8452f423459db66140f47a055ff5073d23055693. Studio 0.4.7 used the 0.5.2 SDK and revision-selected worker at 18e6d83c0eacebb96969839f1cd5e781ce6d22a5. Studio 0.4.8 pairs the 0.5.3 SDK with implementation 4bf946f7304e55247e1cd7b174502834cfd5a697. An override carries no inferred release version.；The World catalog exposes 23 reads, six pure edits and three proposals. Other scopes require their own grants. Programs cannot grant themselves access or call apply.；A single frozen revision and a verified worker result precede proposal publication. Each proposal expires after five minutes and is consumed before a single explicit dispatch.；A local worker is prepared separately from the author workspace. The SDK version describes the adapter only. The registered WebAssembly entry is inactive.。

下一步：Keep authority with the host and verify new operations against their author workflow.

<a id="behavior.creation_animation"></a>
### 首次行为创建的命名动画片段选择与保真文本填入

`behavior.creation_animation` · 创作与工程 · 源码交付

入口：保存命名动画→首次添加行为→明确选择片段名称/UUID和已有String→重核来源→完整审阅→原三文件事务

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **首次动画来源捕获、无行为source投影与String词元提案**；首次动画来源捕获、无行为source投影与String词元提案 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-animation/README\.md](../docs/test-results/scene-behavior-create-animation/README.md)、[docs/test-results/scene-behavior-create-animation/browser\.json](../docs/test-results/scene-behavior-create-animation/browser.json)、[docs/test-results/scene-behavior-create-animation/domain-regression\.log](../docs/test-results/scene-behavior-create-animation/domain-regression.log) |
| 交互与渲染 | **命名动画辅助与首次创建共享草稿/审阅守卫**；命名动画辅助与首次创建共享草稿/审阅守卫 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-animation/README\.md](../docs/test-results/scene-behavior-create-animation/README.md)、[docs/test-results/scene-behavior-create-animation/browser\.json](../docs/test-results/scene-behavior-create-animation/browser.json)、[docs/test-results/scene-behavior-create-animation/domain-regression\.log](../docs/test-results/scene-behavior-create-animation/domain-regression.log) |
| 交互与渲染 | **可选动画目录端口、构建入口和能力接线**；可选动画目录端口、构建入口和能力接线 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-animation/README\.md](../docs/test-results/scene-behavior-create-animation/README.md)、[docs/test-results/scene-behavior-create-animation/browser\.json](../docs/test-results/scene-behavior-create-animation/browser.json)、[docs/test-results/scene-behavior-create-animation/domain-regression\.log](../docs/test-results/scene-behavior-create-animation/domain-regression.log) |

平台：Linux Node编辑服务与真实Chrome中英日390px；官方Godot4.7.2音频修订无头实际变换/事件观察、0.3.2源码收录，未更新安装；不推断Android、Bevy动画执行或实体设备验收。边界：复用captureSceneAnimationDirectory与Rust/WASM inspect，source-neutral目录投影无需已有行为正文；首次创建使用origin私有品牌，与旧saved-source品牌分离，不制造已登记行为来源。 入口仅对尚无behavior关联的场景开放，已有行为继续原编辑链。；只读保存态当前场景显式动画关联，按作者顺序列出clipId/name/startSeconds/endSeconds/loop；同名按UUID区分。合法schema1/2及schema3/4空列表保持无候选，不生成默认片段或升级作者声明。；World/baseRevision、场景对象修订与原文、动画清单身份/修订分别捕获。读取/选择不写，填入前fresh读取并比对；目录不构成伪造宿主的字节认证，也不读取图片或执行动画。；只替换一个已存在String词元，不猜参数用途、增键、转换标量或添加引用关系；手工参数、未改原文、转义/负零/指数保持，同值保留原lexeme。纯模块覆盖BOM/CRLF，实际textarea依浏览器规范显示行尾。；会话、绑定、实例、脚本、后端/语言、创建读轮次、选项及完整原参数片段约束异步请求；迟到、来源变化、坏JSON和失败保留原输入/有效审阅，真改才要求重审。；原片段和完整行为继续由既有标量/32KiB与全清单预算准入；已有完整审阅时先做全manifest预算预检。声明无效或core缺失保留手工JSON和名称/音轨辅助。；普通保存继续原behavior.create完整校验及三文件可恢复事务；片段字符串不保护删除、不授予播放权限，不修改脚本、场景正文或动画清单。；真实Chrome从空白模板创建6文档再保存第7份行为，两同名片段明确选第二个；六截图含三语390px。GUI作者真实Godot无头12事件/51样本，第二片段驱动Node2D约55→100并自然完成；28作者与46生成文件保持。非可见窗口/GPU、完整参考游戏、既有dirty行为往返、独立发行或安装验收，topdown示例原文不改。。

下一步：继续完整参考关卡从空白复建与既有dirty行为脚本往返，保持手工参数、稳定身份及来源/草稿边界；实际后端结果独立验收。

<a id="studio.leselang_behavior_creation"></a>
### Lese动画与首次行为目录、纯参数填入和完整创建提案

`studio.leselang_behavior_creation` · 创作与工程 · 源码交付

入口：冻结World→真实Rust VM目录分页/摘要→共享String填入→完整behavior.create预览→SDK验证→完整审阅→显式单次应用

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Lese新增9项场景操作、创建摘要与标量合同**；Lese新增9项场景操作、创建摘要与标量合同 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-animation/README\.md](../docs/test-results/scene-behavior-create-animation/README.md)、[docs/test-results/scene-behavior-create-animation/browser\.json](../docs/test-results/scene-behavior-create-animation/browser.json)、[docs/test-results/scene-behavior-create-animation/domain-regression\.log](../docs/test-results/scene-behavior-create-animation/domain-regression.log) |
| 本机服务与适配 | **可信领域目录、共享纯fill与behavior\.create预览/单次派发**；可信领域目录、共享纯fill与behavior\.create预览/单次派发 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-animation/README\.md](../docs/test-results/scene-behavior-create-animation/README.md)、[docs/test-results/scene-behavior-create-animation/browser\.json](../docs/test-results/scene-behavior-create-animation/browser.json)、[docs/test-results/scene-behavior-create-animation/domain-regression\.log](../docs/test-results/scene-behavior-create-animation/domain-regression.log) |
| 交互与渲染 | **完整行为正文与两逻辑变更的独立提案审阅**；完整行为正文与两逻辑变更的独立提案审阅 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-animation/README\.md](../docs/test-results/scene-behavior-create-animation/README.md)、[docs/test-results/scene-behavior-create-animation/browser\.json](../docs/test-results/scene-behavior-create-animation/browser.json)、[docs/test-results/scene-behavior-create-animation/domain-regression\.log](../docs/test-results/scene-behavior-create-animation/domain-regression.log) |
| 本机服务与适配 | **Node目录单例注入与CLI已验证World命令导出**；Node目录单例注入与CLI已验证World命令导出 | 4 / 4 / 3 / 3 | [docs/test-results/scene-behavior-create-animation/README\.md](../docs/test-results/scene-behavior-create-animation/README.md)、[docs/test-results/scene-behavior-create-animation/browser\.json](../docs/test-results/scene-behavior-create-animation/browser.json)、[docs/test-results/scene-behavior-create-animation/domain-regression\.log](../docs/test-results/scene-behavior-create-animation/domain-regression.log) |

平台：Linux Node可信宿主/固定HTTP/CLI与真实Chrome；官方外置Rust worker v4、0.3.2源码收录，模块24/46保持；未更新安装或验收移动执行/远程控制。边界：在原7操作上新增9项，总catalog16：动画clips.page/clip.summary，首次行为summary/instances.page/instance.summary/sources.page/source.summary，animation.fill及behavior.propose_create。原7操作历史评分单独保留。；目录复用现scene-animation-directory与scene-behavior-creation可信只读服务，校验冻结World/场景/脚本修订并按场景缓存；分页UUID和逐项摘要避免返回完整manifest/TXT。新元数据不截断以凑标量预算。 首次创建目录、fill和创建只接受尚无behavior关联的保存场景；已有行为走原编辑链，独立动画目录读取不据此扩大为行为管理接口。；read与纯fill只需studio.world.read。fill复用首次创建捕获/提案规则，只返回完整JSON；目标须已存在String且clipId为目录成员，输入/输出各4096UTF8，无提案、作者写入或游戏执行。；behavior.propose_create独立要求studio.behavior.propose，只有allowProposals与宿主当前策略同时允许才授予；content最多4096字节，采用现行为schema1，调用方明确bindingId/instance/source/backend/language，宿主分配新文档UUID及可信actor/来源修订。；调用原behavior.create preview，不另建写入逻辑；干净worker、官方execute/单次verify与fresh World后才发布。完整content与behavior.create/relation.add两项逻辑changes供作者审阅，实际保存新正文/登记/场景登记三个文件。；字段与行为共用一程序一提案、最多16待处理记录、5分钟TTL；apply只接opaque ID，派发前消费，撤权/冲突/取消拒绝旧审阅，派发失联unknown不重放。CLI从私有已验证命令导出普通World applyRequest，退出不保留跨进程ID。；真实Chrome twin工程通过真实Rust clips.page、同一纯fill、完整行为提案审阅及显式apply，目录/preview零写、只改三个文件、重复apply拒绝；原场景/脚本/动画保持。新功能现纳入0.3.2源码，发布前工作树证据仍按原时点阅读，不借旧7ops证据推断新增验证。 Lese保存作者真实Godot无头12事件/52样本，沿原官方脚本播放第二片段至自然完成，28作者与46生成文件保持；不证明可见窗口/GPU。；Lese控制Studio创作合同，保存的行为仍为Godot GDScript/Bevy Rust声明；不增加游戏语言、JS解释器、模型调用、运行协议、workspace或worker版本，不授予播放/构建/任意命令能力。；剩余6个新增目录操作另以默认缓存真实Rust worker完成8个只读程序；pre-create副本经过forward equality、14项非隐藏树与browser.beforeBehavior及World修订校核，原GUI28文件/副本26文件前后保持，零World命令/提案。该副本不是第二次GUI全程创建或故障恢复验收。；0.3.2之后工作树适配仅抽可信运行器并增catalog.runtime/control发现数据：13只读/1纯填入/2提案、缺域端口/运行器/策略条件独立。原16签名与SDK保持，不以available授予grants；仅native适配器要求worker4，通用载体元数据可省略。未接模型、聊天UI、Lese WASM或自动应用，既有评分/开发证据保留原范围，新定向证据单列。；Sky Crossing verifies the existing native operations against the selected Runner, script and edited spawn. Reopening uses exact saved source locations. A separate proposal preserves every behavior byte. No new grant or runtime control.；The native worker independently selected the health script, changed max_health and produced the same saved behavior bytes. Other bindings in this combined project came from a fixture.；The separate menu-edit scope lists and describes eligible characters and returns pure move and recovery fragments. World identity and revision remain required. The console keeps input drafts separate and drops prior reports and proposals when switching scopes.。

下一步：优先为AI完整作者任务补诊断/资源/关系上下文，再连接有状态取消/结果的构建验证；按需求增受限领域操作。模型、对话/授权控制会话、WASM及ns-nova适配分别验收，不以全映射或永久JS/HTTP组织为前置。

<a id="behavior.existing_script_creation_return"></a>
### Existing behavior draft → create script → explicit return

`behavior.existing_script_creation_return` · 创作与工程 · 源码交付

入口：Existing behavior JSON/source+form draft → retain in memory → ordinary script create/Save or cancel → explicit return → fresh review/Apply draft/ordinary Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 交互与渲染 | **Editor-owned source capsule and explicit existing-form continuation**；Local views retain drafts; composition root injects restricted services, and ordinary source publishers retain write authority\. | 4 / 4 / 3 / 3 | [docs/test-results/scene-existing-script-return/README\.md](../docs/test-results/scene-existing-script-return/README.md)、[docs/test-results/scene-existing-script-return/verification\.json](../docs/test-results/scene-existing-script-return/verification.json)、[docs/test-results/scene-existing-script-return/browser/browser\.json](../docs/test-results/scene-existing-script-return/browser/browser.json) |

平台：Linux local HTTP editor and real Chrome, English/Japanese/Chinese390px、Source 0.3.3; installed 0.2.0 unchanged; no Android/Bevy execution claim。边界：The source editor owns one opaque in-memory capsule with exact raw draft, original saved baseline/version, caret/scroll; the behavior view retains all local binding rows and selected binding. No persistent draft or game-save format.；Original manifest/scene and saved script identity/revisions are checked through existing saved directories; stale baseline refuses return and preserves the continuation. Ordinary script Save is the only script registration publisher.；Return is explicit and one-use; old approval is discarded. Full before/after behavior review, Apply to source draft and ordinary Save remain separate. Failed script Save blocks return; canceling the chooser may return without a script.；No automatic script selection, implementation replacement, dependency relation insertion or author-code execution. A new script still needs explicit association.；GUI navigation does not add a Lese domain operation. Existing16 typed queries/fills/proposals and grants/revision/single-apply contracts are unchanged; this local continuation is not a mapped AI/Lese workflow.；Focused126 tests pass; realChrome8screenshots plus original first-create3cases/17screenshots and one actual Godot regression are separate scopes. Broad application regression is recorded by the current task, not inferred from targeted counts.；No installed-host, Android, crash-resilient multi-document drafts, whole-game from-blank, persistent progress, thirty-minute play or standalone-game acceptance.。

下一步：Use the continuation in the full reference-game author task; persistent multi-document recovery and wider Lese control require separate contracts and evidence.

<a id="behavior.creation_menu_targets"></a>
### First behavior menu targets by saved scene name

`behavior.creation_menu_targets` · 创作与工程 · 源码交付

入口：Saved assembly → select or add a button → edit label, command, order or values → review → first save with relations

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Source-bound first-menu parameter proposals**；Source-bound first-menu parameter proposals; publication remains the existing reviewed creation transaction\. Use one source splice to rename, insert, reorder or remove an action without normalizing unrelated parameters\. | 4 / 4 / 4 / 2 | [docs/test-results/scene-behavior-create-menu/README\.md](../docs/test-results/scene-behavior-create-menu/README.md)、[docs/test-results/scene-behavior-create-menu/browser/browser\.json](../docs/test-results/scene-behavior-create-menu/browser/browser.json)、[docs/test-results/scene-behavior-create-menu/native-gui/verification\.json](../docs/test-results/scene-behavior-create-menu/native-gui/verification.json) |
| 交互与渲染 | **First-create view ownership and explicit menu insertion**；First-create view ownership and explicit menu insertion; publication remains the existing reviewed creation transaction\. Keep pending button and state-value input separate from the parent review\. Block saving or switching the binding until the input is applied or discarded\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-create-menu/README\.md](../docs/test-results/scene-behavior-create-menu/README.md)、[docs/test-results/scene-behavior-create-menu/browser/browser\.json](../docs/test-results/scene-behavior-create-menu/browser/browser.json)、[docs/test-results/scene-behavior-create-menu/native-gui/verification\.json](../docs/test-results/scene-behavior-create-menu/native-gui/verification.json) |
| 本机服务与适配 | **Saved menu directories and pure native Lese callbacks**；Saved menu directories and pure native Lese callbacks; publication remains the existing reviewed creation transaction\. The menu-edit scope gains four pure edits that also accept a local fragment after first creation\. All use the saved assembly and scene directory under studio\.world\.read\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-behavior-create-menu/README\.md](../docs/test-results/scene-behavior-create-menu/README.md)、[docs/test-results/scene-behavior-create-menu/browser/browser\.json](../docs/test-results/scene-behavior-create-menu/browser/browser.json)、[docs/test-results/scene-behavior-create-menu/native-gui/verification\.json](../docs/test-results/scene-behavior-create-menu/native-gui/verification.json) |

平台：Linux local HTTP editor and real Chrome, English/Japanese/Chinese390px、Real Rust Lese worker4; Godot4.7.2 audiofix1 in isolated Xvfb/Mesa/XTest original and relocated ZIP windows。边界：Scene-mode targets, explicit recovery values and one-step ordering in the first-create form. Valid paused menus allow Resume and Finish, with labels, insertion, ordering and removal. Ordinary review still owns publication and sibling bindings.；Shared pure helper checks privately captured saved World/scene/assembly/member origin and patches only items_json String. Existing retry values/order remain exact; append retry uses explicit empty values, without gameplay-state inference.；Reads/selection/no-op/failures preserve review; changed source requires new review and existing behavior.create publication. Late, pending, observed ABA, foreign binding and replaced DOM cannot publish.；At the first publication, six typed Lese additions are four read directories and two pure complete parameter edits. Original sixteen signatures/grants, two proposals, single dispatch, unknown outcome and worker4 stay unchanged.；At the first publication, actual blank-template GUI creates ten author documents and saved menus before first creation; VM comparison copies the pre-behavior GUI workspace. Each GUI/VM author runs original and relocated ZIP windows with five visits/seventeen events.；The earlier target-only observation had no full-game coverage. The working-tree game now creates a paused menu from starter defaults. Malformed or ambiguous parameters still need explicit correction.；Current post-0.3.3 working-tree extension adds the same explicitly loaded retry/restart key/type/value draft to the first-create view. The shared pure wrapper patches only the current items_json String; unchanged outer tokens and sibling bindings remain under the existing creation owner. Invalid or unfinished input and language changes preserve the local typed draft; effective Apply still requires ordinary review and Save.；At the first publication, one new pure studio.behavior.creation.menu.set_values operation appends to the preceding 26 default World operations; the separate 3 task operations, existing grants/signatures, two publishers and worker 4 remain unchanged. Current-round GUI/VM/generated-project evidence is distinct from complete reference-game reconstruction, sustained play, persistent progress, standalone distribution or installed-host acceptance.；Add Restart and Finish in scene mode. Scene and Retry still use a named member. Keep at least one button. The separate menu-edit read scope has no automatic write or game input.；On the current working tree, the matching ten-document menu sample runs five visits and 21 events in each GUI/VM window. This is separate from the 32-document game. The default World registry still has 32 operations.。

下一步：Apply the same draft and revision protections to remaining script-defined state parameters.

<a id="studio.world_snapshot_reads"></a>
### Host-owned concurrent saved-World capture

`studio.world_snapshot_reads` · 创作与工程 · 源码交付

入口：Ordinary World + first-behavior context/member inspection → shared active capture → consumer-owned result; native Lese retains entry/final/apply checks

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **Concurrent immutable saved capture and trusted host read group**；Concurrent immutable saved capture and trusted host read group; only read scheduling and observation ownership change\. | 4 / 4 / 3 / 2 | [docs/test-results/world-snapshot-backend/README\.md](../docs/test-results/world-snapshot-backend/README.md)、[docs/test-results/world-snapshot-backend/read-profile\.json](../docs/test-results/world-snapshot-backend/read-profile.json)、[docs/test-results/world-snapshot-backend/review\.json](../docs/test-results/world-snapshot-backend/review.json) |
| 本机服务与适配 | **Ordinary authoring and native Lese shared read integration**；Ordinary authoring and native Lese shared read integration; only read scheduling and observation ownership change\. | 4 / 4 / 3 / 2 | [docs/test-results/world-snapshot-backend/README\.md](../docs/test-results/world-snapshot-backend/README.md)、[docs/test-results/world-snapshot-backend/read-profile\.json](../docs/test-results/world-snapshot-backend/read-profile.json)、[docs/test-results/world-snapshot-backend/review\.json](../docs/test-results/world-snapshot-backend/review.json) |
| 本机服务与适配 | **Fenced World snapshot reader**；Read author source, projection and registration ordering together\. Keep action discovery at the query host\. | 4 / 4 / 4 / 3 | [docs/test-results/snapshot-boundaries/README\.md](../docs/test-results/snapshot-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/README\.md](../docs/test-results/host-inspection-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/checks\.json](../docs/test-results/host-inspection-boundaries/checks.json) |
| 本机服务与适配 | **Editor panel inspection host**；Compose 16 read services and the shared Studio controls with a single host-owned reader\. | 4 / 4 / 4 / 3 | [docs/test-results/host-inspection-boundaries/README\.md](../docs/test-results/host-inspection-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/checks\.json](../docs/test-results/host-inspection-boundaries/checks.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |

平台：Linux Node24 local authoring and Lese CLI、Actual Chrome three-language authoring, native Rust worker4, Godot4.7.2 original/offline regression。边界：Only active equivalent captures within one trusted host/root/policy are shared; settled results are discarded, failures evict and canonical root mapping is revalidated.；Shared source/projection is detached and deeply frozen. Consumers keep independent cancellation/session ownership; shared IO is not a write or permission grant.；Original full hash/inventory/registration/source and transaction-fence checks stay in readWorldSnapshot; later reads, commands and builds remain fresh.；Lese concurrently inspects creation/member directories, preserves creation-error precedence and retains initial/final saved-World verification. All22 signatures/grants and two proposal publishers unchanged.；Deterministic tests prove ordinary three-port one-capture and native menu three-versus-four captures. Small shared-host six-pair timing observations are not controlled capacity or installed-host acceptance.；Node ownership only: no Rust World rewrite, persistent cache, asynchronous core or Nuis/ns-nova carrier.。

下一步：Measure stateless source inspect/patch scheduling and actual-host responsiveness before migrating mutable sessions or additional domains.

<a id="studio.scene_source_worker"></a>
### Stateless Rust source tasks outside the browser UI thread

`studio.scene_source_worker` · 创作与工程 · 源码交付

入口：Source draft → Worker inspect → layout → Worker review/final patch → guarded memory apply → ordinary Save

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Exact source-task transport and compatible core receipt validation**；Exact source-task transport and compatible core receipt validation; execution boundary changes without new authoring or runtime authority\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-source-worker/README\.md](../docs/test-results/scene-source-worker/README.md)、[docs/test-results/scene-source-worker/browser/browser\.json](../docs/test-results/scene-source-worker/browser/browser.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 可移植 JS 语义 | **Asynchronous source-layout draft preparation with generation and abort ownership**；Asynchronous source-layout draft preparation with generation and abort ownership; execution boundary changes without new authoring or runtime authority\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-source-worker/README\.md](../docs/test-results/scene-source-worker/README.md)、[docs/test-results/scene-source-worker/browser/browser\.json](../docs/test-results/scene-source-worker/browser/browser.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 交互与渲染 | **Dedicated source Worker carrier, shared module bytes and guarded ordinary editor flow**；Dedicated source Worker carrier, shared module bytes and guarded ordinary editor flow; execution boundary changes without new authoring or runtime authority\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-source-worker/README\.md](../docs/test-results/scene-source-worker/README.md)、[docs/test-results/scene-source-worker/browser/browser\.json](../docs/test-results/scene-source-worker/browser/browser.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |

平台：Actual Chrome158 HTTP editor、Node24 domain/host tests and native Rust VM/CLI contract regression。边界：One reusable dedicated Worker per port; capacity one, no queue, bounded exact source requests/results and explicit unavailable/busy failures.；Cancellation/timeout/crash retires the worker; monotonic task IDs, worker generation, geometry revision and source/session/content epochs reject stale or ABA results.；The same cached at-most4MiB WASM byte snapshot feeds main geometry and an independent Worker instance; byte/cache/copy costs are not a measured heap bound.；Only existing stateless source inspect/patch computations move. Mutable layout/history, provenance decoding and ordinary Save retain current owners. Default synchronous domain/core APIs remain compatible.；No author-write or generic RPC authority in the worker. All22 Lese signatures/grants, two proposal publishers, Rust ABI/source feature and runtime/schema/version contracts remain unchanged.；Actual128actor120KiB96task Chrome fixture records RAF/timer progress; it does not establish installed-host, whole-project native or large-scene capacity.。

下一步：Measure transport/resource lifetimes and complete from-blank2D authoring before migrating additional computation or mutable sessions.

<a id="studio.scene_preview_image_ownership"></a>
### Preview image leases across saved/source and composition layout

`studio.scene_preview_image_ownership` · 创作与工程 · 源码交付

入口：Decoded preview → exact provenance owner → temporary handoff before await → child lease → independent close → final disposal

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Bounded opaque preview image owner with exact snapshot leases**；Bounded opaque preview image owner with exact snapshot leases; resource lifetime only, without new semantic write or execution authority\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-preview-image-resources/focused-result\.json](../docs/test-results/scene-preview-image-resources/focused-result.json)、[docs/test-results/scene-preview-image-resources/browser/attempt-5/browser\.json](../docs/test-results/scene-preview-image-resources/browser/attempt-5/browser.json)、[docs/test-results/scene-preview-image-resources/review-final\.json](../docs/test-results/scene-preview-image-resources/review-final.json) |
| 交互与渲染 | **Browser preview image provenance, disposer and legacy-copy adapter**；Browser preview image provenance, disposer and legacy-copy adapter; resource lifetime only, without new semantic write or execution authority\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-preview-image-resources/focused-result\.json](../docs/test-results/scene-preview-image-resources/focused-result.json)、[docs/test-results/scene-preview-image-resources/browser/attempt-5/browser\.json](../docs/test-results/scene-preview-image-resources/browser/attempt-5/browser.json)、[docs/test-results/scene-preview-image-resources/review-final\.json](../docs/test-results/scene-preview-image-resources/review-final.json) |
| 交互与渲染 | **Producer handoffs and independent four-entry layout resource lifetimes**；Producer handoffs and independent four-entry layout resource lifetimes; resource lifetime only, without new semantic write or execution authority\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-preview-image-resources/focused-result\.json](../docs/test-results/scene-preview-image-resources/focused-result.json)、[docs/test-results/scene-preview-image-resources/browser/attempt-5/browser\.json](../docs/test-results/scene-preview-image-resources/browser/attempt-5/browser.json)、[docs/test-results/scene-preview-image-resources/review-final\.json](../docs/test-results/scene-preview-image-resources/review-final.json) |

平台：Actual Chrome158 local HTTP editor with software Canvas2D、Node24 owner/domain/host regression and unchanged native Rust Lese worker4 contracts。边界：One owner adopts opaque decoded drawables once; independent leases and shallow Maps separate resource lifetime from rendering. At most128 image entries and256 live references per pool; bounds do not expand scene/texture admission.；Saved layout, unsaved-source layout and single/batch recipe layout retain before asynchronous opening; false/stale/error/replacement/close release their own owners. Renderer exceptions cannot skip resource cleanup.；Exact preview/snapshot/scene/source provenance and active carrier-local branding reject a foreign or retired port. No cross-preview cache or serializable authority; missing legacy port alone keeps centralized independent clones.；Actual4096² PNG with legal2048² actor decodes2048² pixels. Historical-loop reference makes one4,194,304pixel copy (16MiB logical RGBA); all four actualnewentrypaths have zero resource copies. This does not establish process/GPU-memory reduction.；Browser image fetch/decode/resampling, 16M target-pixel budget, two decoder concurrency and per-view tint caches remain. No native decoder, Rust resource owner, Nuis/ns-nova or installed-host acceptance.；All22 Lese signatures/grants, author files/formats, normal Save and runtime protocols remain unchanged. GUI layout operations remain unmapped to Lese; opaque view-resource ownership adds no author capability.。

下一步：Measure compressed-image streaming and complete decode/tint peak resources separately; job summary/delta transport and full from-blank2D authoring remain future gates.

<a id="studio.project_job_output"></a>
### Bounded current-job raw output independent of status polling

`studio.project_job_output` · 创作与工程 · 源码交付

入口：Ordinary plan/build/run → compact status → visible event delta and explicit raw-log details → bounded cursor append/gap → consumer revocation

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Portable strict raw-output cursor and receipt contract**；Data-only bounded current-job output with exact cursors, disabled streams, explicit gaps, whole-event paging and DTO validation\. | 4 / 4 / 3 / 2 | [docs/test-results/project-job-output/host-summary\.json](../docs/test-results/project-job-output/host-summary.json)、[docs/test-results/project-job-output/ui-final\.log](../docs/test-results/project-job-output/ui-final.log)、[docs/test-results/project-job-output/lese-summary\.json](../docs/test-results/project-job-output/lese-summary.json) |
| 本机服务与适配 | **Owned Node task tails and compatible compact/output HTTP reads**；Reuse the same host-owned job; omit raw before cloning and read bounded tails without tool discovery, author access or a second task ledger\. | 4 / 4 / 3 / 2 | [docs/test-results/project-job-output/host-summary\.json](../docs/test-results/project-job-output/host-summary.json)、[docs/test-results/project-job-output/ui-final\.log](../docs/test-results/project-job-output/ui-final.log)、[docs/test-results/project-job-output/lese-summary\.json](../docs/test-results/project-job-output/lese-summary.json) |
| 交互与渲染 | **Bounded GUI output session separate from build semantics**；Demand-driven raw details/events with one active read, monotonic window eviction, literal stable DOM and fresh current-owner guards\. | 4 / 4 / 3 / 2 | [docs/test-results/project-job-output/host-summary\.json](../docs/test-results/project-job-output/host-summary.json)、[docs/test-results/project-job-output/ui-final\.log](../docs/test-results/project-job-output/ui-final.log)、[docs/test-results/project-job-output/lese-summary\.json](../docs/test-results/project-job-output/lese-summary.json) |

平台：Linux Node24 local HTTP editor and actual Chrome158、Controlled transport fixture plus separate actualGodot4.7.2 audiofix1 regression; no installed-host or Android acceptance。边界：Default full status stays compatible; opt-in raw=0 omits only job.logs/events before cloning and adds an exact marker. Catalogs, diagnostics and complete domain observations remain unchanged.；Exact current-job readOutput uses monotonic UTF-16 log and record cursors over existing32768/128 retained tails. Dropped data and pair alignment report gaps; suite resets may evict data without resetting totals. This is not a replay ledger.；The complete serialized portable output DTO including metadata is at most1MiB, with whole-event prefix paging or explicit error. HTTP JSON wrapper and headers add overhead; the exact scratch boundary measured70 extra envelope bytes.；A separate bounded GUI controller owns one active read and current session. Events load only on the visible build tab; logs only with raw details open. Close/preview/owner change aborts the read; old receipts and failures never trigger a full-raw fallback.；ActualChrome52 assertions record six unchanged full49807/compact4677-byte data pairs, three compact GUI polls with no raw body reads, literal append, cancellation drainage144events, late second-run receipt rejection and exact author preservation. Controlled executable transport evidence is separate from actualGodot regression.；Only display/output ownership changes. Existing commands, execution cancellation, runtime observations, author/runtime formats and ordinary Save stay with their original owners. No Rust/native service implementation, RSS/GPU reduction or broad capacity claim.。

下一步：Measure complete runtime-observation payloads and additional resource transport independently, while continuing the full from-blank2D author task; broader deltas and native host ports need separate contracts and evidence.

<a id="studio.leselang_task_reads"></a>
### Independent read-only Lese host-task scope

`studio.leselang_task_reads` · 创作与工程 · 源码交付

入口：Explicit host-task catalog and expected job UUID/null → task-only typed registry/grant → shared host task output → native VM verification → final stable-owner check

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Exact independent task-read signatures and readiness contract**；Twelve independent host-task reads share a task grant\. The latest read compares two saved assembly jobs by ID and page\. The World registry and proposal capabilities remain independent\. | 4 / 4 / 3 / 2 | [docs/test-results/project-job-output/host-summary\.json](../docs/test-results/project-job-output/host-summary.json)、[docs/test-results/project-job-output/ui-final\.log](../docs/test-results/project-job-output/ui-final.log)、[docs/test-results/project-job-output/lese-summary\.json](../docs/test-results/project-job-output/lese-summary.json) |
| 本机服务与适配 | **Shared host-task callbacks with isolated grants and verified Rust VM carrier**；Keep task identities, read grants and consumer cancellation in the host\. The assembly comparison and page bounds are shared Rust rules\. | 4 / 4 / 3 / 2 | [docs/test-results/project-job-output/host-summary\.json](../docs/test-results/project-job-output/host-summary.json)、[docs/test-results/project-job-output/ui-final\.log](../docs/test-results/project-job-output/ui-final.log)、[docs/test-results/project-job-output/lese-summary\.json](../docs/test-results/project-job-output/lese-summary.json) |

平台：Linux Node24 shared job service and local HTTP、Actual external Rust compiler/VM worker4; graphical Lese dialog remains saved-World-only, standalone CLI has no cross-process GUI task access。边界：Twelve host-task reads use studio.task.read. The eight initial reads cover task state, output, diagnostics and plan comparison. Four further reads cover extended playtests, standalone export, hosted save receipts and saved scene comparisons. The 32 World operations and their publishers keep a separate registry.；Each file page binds both job IDs. At most 16 complete file groups fit per page within 4 KiB. An oversized single path fails explicitly.；Exact task and World request unions reject mixed fields, proposal opt-in and runtime/tool overrides. Discovery separately reports runtime, trusted output-port and strict-true policy readiness without World capture or VM launch.；Entry/final checks bind job/backend/kind and admitted build/snapshot IDs. Missing IDs remain null; status/phase/output may advance. Wrong or replaced IDs, disposal, cancellation and policy exceptions reject results.；The injected closure shares currentTask/readOutput with the ordinary build reader. Logs request at most256 UTF-16 units, disable event bodies, retain precise safe-integer cursors and return complete JSON within4KiB or fail explicitly.；RealRust VM and actualHTTP reads work while the disposable author root is offline, with unchanged author hashes and zero World reads/commands. Independent throw-policy probes fail closed;256NUL log units produce a complete2012-byte scalar.；Canceling task inspection retires only that VM consumer. Starting/canceling jobs, raw event bodies, full runtime/build results and author writes remain unmapped; no GUI task mode, cross-process task manager, Lese WASM or native Studio host is introduced.；The current assembly job and the immediately preceding job identify one saved comparison. At most 16 rows and 4 KiB are returned per page. The task reader cannot open or save source, start jobs or approve results.；The existing scene comparison read includes scenePath. The same Rust rules pair reviewed jobs, validate the complete receipt and page it in the GUI host and the VM callback.。

下一步：Preserve task ownership and cancellation checks when adding new operations or replacing the host.

<a id="studio.native_json_source_locations"></a>
### Bounded Rust JSON source-location computation

`studio.native_json_source_locations` · 创作与工程 · 源码交付

入口：Exact JSON source and typed pointer batch → Rust scanner → ordered UTF-16 token locations → independently checked receipt

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Stateless Rust UTF16 JSON Pointer lookup over original source**；Rust owns strict bounded JSON source scanning, decoded UTF16 key lookup and original token offsets, with native/WASM conformance and no author state\. | 4 / 4 / 3 / 2 | [docs/test-results/native-json-source-query/core-node-final\.log](../docs/test-results/native-json-source-query/core-node-final.log)、[docs/test-results/native-json-source-query/core-all-final\.log](../docs/test-results/native-json-source-query/core-all-final.log)、[docs/test-results/native-json-source-query/core-final\.json](../docs/test-results/native-json-source-query/core-final.json) |
| 可移植 JS 语义 | **Pure source-query contract and independent synchronous WASM carrier**；Data-only request/receipt capture and an independent optional WASM capability keep the source domain distinct from its current JavaScript carrier\. | 4 / 4 / 3 / 2 | [docs/test-results/native-json-source-query/core-node-final\.log](../docs/test-results/native-json-source-query/core-node-final.log)、[docs/test-results/native-json-source-query/core-all-final\.log](../docs/test-results/native-json-source-query/core-all-final.log)、[docs/test-results/native-json-source-query/core-final\.json](../docs/test-results/native-json-source-query/core-final.json) |

平台：Rust1.95 native JSON-lines CLI and real WASM through Node24、Actual Chrome158 HTTP editor and separate actual Godot4.7.2 audiofix1 regression; no new installed-host acceptance。边界：Stateless Rust jsonSource.locate supports at most128KiB UTF-8 source,64queries,1024canonical UTF-16 pointer units per query and inherited depth64/node100000 scanner budgets. It returns locations, not parsed values, author identities or write authority.；Decoded pointer segments cross the ABI as numeric UTF-16 units, including escaped isolated surrogate keys. Returned offsets include original BOM and CRLF; source numbers and unrelated lexical bytes are never reconstructed. Literal raw isolated surrogates are rejected explicitly.；A separate optional feature probe extends existing ABI1. Earlier protocol1 cores keep their existing domains; missing source-query support and invalid receipts fail explicitly. No persistent source cache, mutable session or generic RPC is added.；The pure JavaScript request/receipt contract is separate from the synchronous WASM bridge and facade. Current Web and Node production calls still use synchronous WASM; a native JSON-lines executable proves core conformance, not a native Studio host.；Full Rust425passes and Node13real native/WASM conformance passes are scoped evidence. Twelve measured warm WASM end-to-end batches are all slower than genericJS by1.5–19.6times; debug native process/startup measurements are not release performance or throughput acceptance.；The original8Mi UTF-16 generic parser and all old author/runtime formats remain. Diagnostic compatibility routing is explicit before native admission; a failed native carrier is never silently retried using JavaScript.。

下一步：Keep this bounded native domain and measure narrower binary/retained-index or worker carriers before promoting it as a performance optimization; no future transport or full World rewrite is accepted by these results.

<a id="world.saved_source_locations"></a>
### Saved-World source locations shared by GUI CLI and Lese

`world.saved_source_locations` · 创作与工程 · 源码交付

入口：Existing saved World snapshot and revision → object.locate → shared Rust source query → ordinary diagnostic jump or typed Lese source_location → final owner verification

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **Saved World source query and shared CLI adapter**；World/source revision matching and existing host fences expose the same read-only object\.locate operation to ordinary HTTP and CLI callers\. | 4 / 4 / 3 / 2 | [docs/test-results/native-json-source-query/core-final\.json](../docs/test-results/native-json-source-query/core-final.json)、[docs/test-results/native-json-source-query/review-core\.json](../docs/test-results/native-json-source-query/review-core.json)、[docs/test-results/native-json-source-query/review-host\.json](../docs/test-results/native-json-source-query/review-host.json) |
| 本机服务与适配 | **Saved-plan and frozen-backend diagnostic batch adapter**；Per-document native pointer batches enrich only saved/frozen diagnostic navigation; explicit legacy routing preserves larger-source semantics before admission\. | 4 / 4 / 3 / 2 | [docs/test-results/native-json-source-query/core-final\.json](../docs/test-results/native-json-source-query/core-final.json)、[docs/test-results/native-json-source-query/review-core\.json](../docs/test-results/native-json-source-query/review-core.json)、[docs/test-results/native-json-source-query/review-host\.json](../docs/test-results/native-json-source-query/review-host.json) |
| 本机服务与适配 | **Read-only typed Lese source-location callback and verified VM receipts**；One appended World-read operation shares the same source query, verifies receipts/final ownership through actual RustVM, and adds no author publication effect\. | 4 / 4 / 3 / 2 | [docs/test-results/native-json-source-query/lese-author\.json](../docs/test-results/native-json-source-query/lese-author.json)、[docs/test-results/native-json-source-query/core-final\.json](../docs/test-results/native-json-source-query/core-final.json)、[docs/test-results/native-json-source-query/review-core\.json](../docs/test-results/native-json-source-query/review-core.json) |

平台：Linux Node24 local World HTTP service and CLI、Actual Chrome158 trilingual diagnostic source navigation, external Rust Lese worker4 and separate actual Godot4.7.2 regression。边界：New read-only object.locate uses existing object/source identity, complete content hashes, World revisions, inventory and author transaction fences. CLI --property-path uses the same service; reads publish no author content.；Saved invalid-plan and frozen-backend diagnostic adapters batch pointers per exact author source. They preserve diagnostic meaning/order and restrict frozen navigation to the original object set; unsaved-source/composite preview provenance keeps its existing path.；Saved-source lookup explicitly rejects unavailable, nonJSON, ambiguous and larger-than128KiB sources. Diagnostic enrichment alone preserves existing larger-source/raw-text compatibility through its declared legacy-JS path; this is not a generic parser replacement.；The typed studio.object.source_location read extends the default saved-World registry to23operations; the original22operation objects remain an exact prefix. The independent3host-task operations, grants, proposal publishers and Rust worker4 carrier are unchanged.；Lese validates the complete scalar receipt, source/object/World revisions, exact-versus-nearest range and final saved-World ownership. Linear JSON Pointer validation avoids exponential rejection work; permission denial, cancellation, stale results and foreign receipts fail closed.；Scoped acceptance includes host120tests with118passes and2conditional Godot skips,133Lese regression passes plus42post-fix boundary passes,63actualChrome assertions and a separate actualGodot run. Counts overlap and are never summed into full-application coverage.；Working-tree source only: no source release, local installer update, native Studio GUI, Android source-location acceptance, new game runtime semantics or performance improvement is claimed.。

下一步：Continue the from-blank2D authoring pipeline and source navigation while measuring complete query/transport costs. Additional author commands, source mutations and native GUI carriers require their own grants, review and acceptance.

<a id="project.capability_requirements"></a>
### Saved project capability requirements shared by GUI CLI and Lese

`project.capability_requirements` · 创作与工程 · 源码交付

入口：Saved studioProfile v1 → shared World snapshot and registered requirement plan → read-only settings view, HTTP/CLI or typed Lese → revision and ownership verification

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Pure saved-project capability DTO and registered requirement planner**；Pure scoped DTO owns only the validated saved declaration and deterministic registered plan; data capture rejects executable or forged receipts\. | 4 / 4 / 3 / 2 | [docs/test-results/project-capabilities/README\.md](../docs/test-results/project-capabilities/README.md)、[docs/test-results/project-capabilities/domain-focused\.log](../docs/test-results/project-capabilities/domain-focused.log)、[docs/test-results/project-capabilities/review-domain\.json](../docs/test-results/project-capabilities/review-domain.json) |
| 本机服务与适配 | **Saved World capability query and shared HTTP/CLI adapter**；World HTTP and CLI share the same saved capture, author recovery fence, project identity and expected revision\. | 4 / 4 / 3 / 2 | [docs/test-results/project-capabilities/README\.md](../docs/test-results/project-capabilities/README.md)、[docs/test-results/project-capabilities/domain-focused\.log](../docs/test-results/project-capabilities/domain-focused.log)、[docs/test-results/project-capabilities/review-domain\.json](../docs/test-results/project-capabilities/review-domain.json) |
| 交互与渲染 | **Read-only project-settings capability sessions and trilingual view**；Collapsed read-only requirements leave template selection/draft/busy and Save authority with the existing settings controller\. | 4 / 4 / 3 / 2 | [docs/test-results/project-capabilities/README\.md](../docs/test-results/project-capabilities/README.md)、[docs/test-results/project-capabilities/review-core-ui\.json](../docs/test-results/project-capabilities/review-core-ui.json)、[docs/test-results/project-capabilities/review-core-ui\.log](../docs/test-results/project-capabilities/review-core-ui.log) |
| 本机服务与适配 | **Read-only typed Lese requirement directory and verified VM receipts**；Three typed World reads share the same query, preserve complete bounded output and old grants, and verify final saved ownership through the actualRustVM\. | 4 / 4 / 3 / 2 | [docs/test-results/project-capabilities/README\.md](../docs/test-results/project-capabilities/README.md)、[docs/test-results/project-capabilities/lese-author\.json](../docs/test-results/project-capabilities/lese-author.json)、[docs/test-results/project-capabilities/lese-focused-final\.log](../docs/test-results/project-capabilities/lese-focused-final.log) |

平台：Linux Node24 local HTTP editor and actual Rust Lese worker4、Controlled UI session tests and independent core/GUI admission review; no new installer, mobile, robotics or native-host acceptance。边界：Uses the existing24-module/46-capability registry and strictstudioProfile v1. No new workload persistence schema, module provider, template package, author source or runtime format is introduced.；Absent, valid-empty and explicitly invalid/null declarations remain distinct. Invalid declarations expose only profileState invalid and the existing standard diagnostic; their raw payload is not returned or rewritten.；project.capabilities shares the exact saved World capture, content-hashed revision, project identity and author recovery fence with ordinary reads. A detached data-only receipt recomputes the registered plan and rejects forged readiness/provider/diagnostic data, getters and serializers.；The scope is registered-studio-requirements with hostAvailabilityVerified false. Registered active providers do not establish mounted browser views, tool identity, backend/platform acceptance, execution readiness or author-write permission.；A collapsed local project-settings section owns only read sessions. Refresh, close/reopen and workspace replacement retire late results without replacing template drafts, selected types, busy state or Save. Ordinary form operations retain their existing authority.；Three appended World-read Lese operations report summary, sorted registered/requested IDs in16-entry pages and complete single-capability receipts. Requested missing providers stay inspectable; neither-registered-nor-requested IDs fail explicitly. Complete scalars retain the4KiB bound without truncation.；All23 preceding saved-World operation declarations/grants, independent3task operations, worker4 profile and both proposal publishers remain exact. ActualRustVM11focused passes and145broader Lese passes overlap; independent domain/core/UI checks do not imply installed or full-workload maturity.；This remains portable JavaScript and Node/browser integration. It adds no Rust computation, dynamic plugin loading, Nuis transport, native GUI, device execution, author migration or performance improvement claim.。

下一步：Continue the first playable2D authoring/delivery task while defining workload-specific operations behind these existing identity, requirement and authority boundaries; only add a persistent workload package or replacement native planner after its own reviewed contract and acceptance.

<a id="storage.game_progress"></a>
### Independent durable game-progress storage foundation

`storage.game_progress` · 宿主与存储 · 源码交付

入口：Explicit bounded profile and exact slot inspection → reviewed complete entries → once-only locked CAS apply → independent process reinspection

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Portable bounded game-progress profile, envelope and save proposal**；Owns data-only profile/envelope identity, limits, integrity and review semantics; it cannot choose paths, modify author sources or initialize runtime session state\. | 2 / 2 / 1 / 0 | [docs/test-results/game-progress-storage/README\.md](../docs/test-results/game-progress-storage/README.md)、[docs/test-results/game-progress-storage/verification\.json](../docs/test-results/game-progress-storage/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 存储与事务 | **Node progress slot lock, exact-byte CAS and conservative publication receipt**；Own the player slot and cooperative revision check\. Seal only a synced candidate\. Verify the lease and exact physical files before explicit publish or acknowledgement\. | 2 / 2 / 1 / 0 | [docs/test-results/game-progress-storage/README\.md](../docs/test-results/game-progress-storage/README.md)、[docs/test-results/game-progress-storage/verification\.json](../docs/test-results/game-progress-storage/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |
| 本机服务与适配 | **Explicit independent progress inspect/review/apply CLI**；Expose inspect, review and apply, with separate recovery review and application\. Reconstruct each decision against current storage before dispatch\. | 2 / 2 / 1 / 0 | [docs/test-results/game-progress-storage/README\.md](../docs/test-results/game-progress-storage/README.md)、[docs/test-results/game-progress-storage/verification\.json](../docs/test-results/game-progress-storage/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |
| 验证与维护 | **Isolated progress contract/store/host/CLI/VM conformance and failure probes**；Verify interruption, live contention, unknown evidence, changed data, cancellation and acknowledgement loss with temporary slots and separate processes\. | 2 / 2 / 1 / 0 | [docs/test-results/game-progress-storage/README\.md](../docs/test-results/game-progress-storage/README.md)、[docs/test-results/game-progress-storage/verification\.json](../docs/test-results/game-progress-storage/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |

平台：Linux Node local filesystem and explicit CLI; isolated actual process acceptance、No generated Godot/Bevy runtime integration, native Studio GUI, mobile, source-release or installed acceptance。边界：Profile v1 binds stable gameId/assemblyId/slotId/contentVersion and 1–32 sorted selected keys. Version is an explicit positive compatibility integer; selected keys are a whitelist, not a persisted full-profile hash.；Envelope v1 carries validated scalar entries, a commit UUID, monotonic bounded generation and checksum. Exact raw UTF-8 file bytes including BOM determine the sha256 revision; checksum integrity is checked before valid foreign identity is attributed.；Default persistent dataRoot/game-progress ownership is separate from author source, generated projects, temporary sessions and caches. Missing inspection/review is read-only and never synthesizes a default save. A trusted explicit root override has its own ownership responsibility.；Host-issued proposals are store-bound and consumed once. CLI serialized review is data; apply reconstructs and compares a fresh local proposal, then rechecks revision/generation under a cooperative slot lock. Complete entries replace the previous selected snapshot, rather than merging silently.；Same-directory candidate sync and a final cancellation check precede rename publication. Readback/directory-sync/receipt failures or late cancellation after publication are unknown and require reinspection; neither cancellation nor receipt loss permits blind replay.；A Linux host with /usr/bin/flock can seal a private v2 journal after syncing a candidate. Recovery requires a fresh exclusive lease, matching profile, physical identities and exact revisions. Live or unknown owners, corrupt records and unverified files stay protected.；Explicit application publishes the exact pending file or acknowledges the original committed file without rewriting it. The v1 envelope is unchanged. No automatic repair, power-loss guarantee or cross-platform recovery claim.。

下一步：Repeat transfer and recovery on other filesystems. Keep independent authority for standalone and preview data.

<a id="studio.leselang_progress_reads"></a>
### Independent read-only Lese game-progress scope

`studio.leselang_progress_reads` · 创作与工程 · 源码交付

入口：Explicit host-bound progress profile → exact identity/revision → independent typed read registry/grant → actual Rust VM callback verification → final unchanged snapshot

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Independent typed Lese progress read contract and shared capture helpers**；Declare the four original reads with progress identity, blocked status, exact revision and scoped grant\. The two newer transfer plans have independent evidence\. | 2 / 2 / 1 / 0 | [docs/test-results/game-progress-storage/README\.md](../docs/test-results/game-progress-storage/README.md)、[docs/test-results/game-progress-storage/verification\.json](../docs/test-results/game-progress-storage/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |
| 本机服务与适配 | **Narrow trusted Lese progress service with CLI and authenticated HTTP consumers**；Bind a trusted slot to the VM, CLI and HTTP\. Verify the snapshot and recovery decision at entry, callback and completion\. Expose no pending values or writes\. | 2 / 2 / 1 / 0 | [docs/test-results/game-progress-storage/README\.md](../docs/test-results/game-progress-storage/README.md)、[docs/test-results/game-progress-storage/verification\.json](../docs/test-results/game-progress-storage/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |
| 验证与维护 | **Isolated progress contract/store/host/CLI/VM conformance and failure probes**；Check grant, identity, cancellation, transaction drift and redacted recovery results with the native worker\. | 2 / 2 / 1 / 0 | [docs/test-results/game-progress-storage/README\.md](../docs/test-results/game-progress-storage/README.md)、[docs/test-results/game-progress-storage/verification\.json](../docs/test-results/game-progress-storage/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |

平台：Linux Node local service, authenticated HTTP union and independent CLI、Existing external Rust worker4 carrier; ordinary graphical Lese dialog remains saved-World oriented。边界：The game-progress scope exposes summary, keys.page, value.read, recovery.review and two transfer plans under studio.progress.read. World and task reads remain separate.；A host may expose exactly one explicitly configured profile. Ordinary hosts grant no progress policy by default. Caller data cannot select a filesystem path or mix task/World selectors; discovery exposes status/revision and readiness without saved values.；Exact identity and revision bind the read. Null means missing unless the request explicitly pins busy or interrupted. Only a ready slot can expose saved values. The optional trusted recovery query must retain the same decision across admission, callback and completion.；Read cancellation/disposal retires only the consuming VM operation. Dynamic policy denial, stale/foreign/invalid snapshots and unknown operations fail closed. The shared native Rust worker executes the program; the domain/read callbacks remain JavaScript.；A redacted decision carries no candidate values, paths, publication grant or recovery authority. Runtime control and author proposals remain separate.；Transfer planning requires an explicit host profile. Import planning also needs the exact incoming digest and a separate file binding. The host checks the file and recipient slot again before returning.。

下一步：Keep player reads and changes separate when integrating explicit preview storage.

<a id="runtime.game_progress"></a>
### Selected game progress across hosted Godot launches

`runtime.game_progress` · 运行后端与演进 · 源码交付

入口：Explicit profile and frozen assembly → pinned slot → normal behavior state writes → observed revision → reviewed save → relaunch

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Portable runtime progress selection**；Select entries from the observed binding and revision using only portable inputs\. | 3 / 3 / 3 / 0 | [docs/test-results/game-progress-runtime/README\.md](../docs/test-results/game-progress-runtime/README.md)、[docs/test-results/game-progress-runtime/verification\.json](../docs/test-results/game-progress-runtime/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 本机服务与适配 | **Run-scoped progress host**；Bind the frozen project and external slot, coordinate capture and retire requests on stop\. | 3 / 3 / 2 / 0 | [docs/test-results/game-progress-runtime/README\.md](../docs/test-results/game-progress-runtime/README.md)、[docs/test-results/game-progress-runtime/verification\.json](../docs/test-results/game-progress-runtime/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 执行后端 | **Generated Godot progress port**；Provide startup reads and visit-owned receipts without changing project events\. | 3 / 3 / 2 / 0 | [docs/test-results/game-progress-runtime/README\.md](../docs/test-results/game-progress-runtime/README.md)、[docs/test-results/game-progress-runtime/verification\.json](../docs/test-results/game-progress-runtime/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 验证与维护 | **Progress workflow and lifecycle probes**；Compare disk revisions and Rust VM observations across process restarts, relocation and both interruption points\. | 2 / 3 / 2 / 0 | [docs/test-results/game-progress-runtime/README\.md](../docs/test-results/game-progress-runtime/README.md)、[docs/test-results/game-progress-runtime/verification\.json](../docs/test-results/game-progress-runtime/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |
| 执行后端 | **Crystal Courtyard checkpoint menu and level behaviors**；Restore selected values at spawn through Continue, including after reviewed recovery\. Suppress already collected sensors\. | 3 / 3 / 2 / 0 | [docs/test-results/topdown-progress/README\.md](../docs/test-results/topdown-progress/README.md)、[docs/test-results/topdown-progress/verification\.json](../docs/test-results/topdown-progress/verification.json)、[docs/test-results/game-progress-recovery/README\.md](../docs/test-results/game-progress-recovery/README.md) |

平台：Linux x86_64, Node interactive project CLI, Godot 4.7.2 headless logic、Independent read-only Lese observations through the Rust worker、Linux x86_64, private X11 game windows with keyboard input, explicit CLI profile。边界：Protocol 1 is dormant until the host grants one profile and data root. The loaded values remain separate from the live ledger, which begins at revision zero.；Only the current binding can request a selected replacement at an exact admitted state revision. An unknown result blocks further writes in that run.；A relocated hosted Godot fixture exercises relaunch after publish and acknowledgement. Crystal Courtyard resumes selected values at spawn after a reviewed interruption. Editor Run, standalone, Bevy, full scene restoration and installed acceptance remain unverified.；Sky Crossing also resumed after both reviewed recovery actions. The two games retain separate profiles and behavior logic.。

下一步：Exercise the dedicated playtest slot, transfer and interruption recovery on an installed candidate.

<a id="delivery.source_evidence_profiles"></a>
### Local evidence checkout and source archive profiles

`delivery.source_evidence_profiles` · 验证与交付 · 源码交付

入口：Inspect inventory → select verified local Git attachments → full or indexed lean source delivery → restore exact bytes

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 构建与分发 | **Evidence selection and platform staging**；Keep historical attachments recoverable and avoid duplicating them in a lean development archive\. | 3 / 3 / 2 / 0 | [docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json)、[docs/DEVELOPMENT\_STORAGE\.md](../docs/DEVELOPMENT_STORAGE.md)、[scripts/tests/evidence-checkout\.test\.mjs](../scripts/tests/evidence-checkout.test.mjs) |
| 验证与维护 | **Storage and source delivery verification**；Check exact stored bytes, independent checkout ownership and fixed staging cleanup in disposable repositories\. | 2 / 3 / 2 / 0 | [docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json)、[scripts/tests/evidence-checkout\.test\.mjs](../scripts/tests/evidence-checkout.test.mjs)、[scripts/tests/build-cleanup-policy\.test\.mjs](../scripts/tests/build-cleanup-policy.test.mjs) |

平台：Linux development checkout with Python 3 and Git、Extracted full source trees retain non-Git packaging。边界：Local sparse checkout is opt-in. Only matching committed and indexed regular files outside required evidence can be omitted. An independent sparse profile is preserved.；Full packaging reads omitted objects locally. Lean delivery includes a recovery index and needs matching source history for offline evidence audits.；Platform staging cleanup keeps the shared core and runtime download. This developer workflow exposes no author, player, Lese or installer mutation authority.。

下一步：Verify checkout and packaging on additional Git and operating-system combinations before making portability claims.

<a id="world.object_actions"></a>
### Actions and outputs for a saved object

`world.object_actions` · 创作与工程 · 源码交付

入口：Select a saved object to discover outputs or prepare a plan. A Scene2D selection also supports instance and field reads through World and Lese.

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Saved target recognition and object action receipt**；Map source and host facts to exact ordered rows\. Reconstruct and check the receipt before display or VM use\. | 4 / 4 / 3 / 2 | [docs/test-results/object-actions/README\.md](../docs/test-results/object-actions/README.md)、[docs/test-results/object-actions/verification\.json](../docs/test-results/object-actions/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 本机服务与适配 | **Object action queries on the local host and CLI**；Bind a saved source to export eligibility, build recognition and passive tool availability without creating a job\. | 4 / 4 / 3 / 2 | [docs/test-results/object-actions/README\.md](../docs/test-results/object-actions/README.md)、[docs/test-results/object-actions/verification\.json](../docs/test-results/object-actions/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 交互与渲染 | **On-demand output list in the object inspector**；A collapsed inspector reads one saved selection and retires stale replies without taking ownership of a draft\. | 4 / 4 / 3 / 2 | [docs/test-results/object-actions/README\.md](../docs/test-results/object-actions/README.md)、[docs/test-results/object-actions/verification\.json](../docs/test-results/object-actions/verification.json)、[docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md) |
| 本机服务与适配 | **Independent Lese object and saved scene reads**；Expose seven typed reads in object-actions with the existing World read grant\. The field operations require the resolver and the two edit previews also require the edit capability\. | 4 / 4 / 3 / 2 | [docs/test-results/object-actions/README\.md](../docs/test-results/object-actions/README.md)、[docs/test-results/object-actions/verification\.json](../docs/test-results/object-actions/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |

平台：Linux local HTTP editor in Chrome 159, Node 24 CLI and Rust Lese worker 4。边界：Document exports and the complete author backup remain visible without an engine. Only registered Scene2D and project assembly declarations add build operations.；The host checks the local access boundary and tool file availability. A candidate still requires verification. Discovery produces no archive or build, issues no proposal and cannot authorize a job.；The World revision covers saved inputs. Tool and permission facts can change independently. The GUI discards late reads and the VM checks World and source identity.；The default 32 World signatures remain fixed. In 0.4.8, object-actions adds instance pages and a saved field lookup to discovery and review preparation. These two reads require the optional field resolver. No write, proposal or job grant is added.；Instance identity distinguishes two occurrences even when a definition or value matches. A saved World read cannot inspect the current unsaved draft. The host rechecks the saved revision after the VM read.；Two additional read-only operations predict a local override or a return to inheritance. They require the edit capability, an exact saved revision and a valid scene instance. No draft or write access is granted.；The seventh read lists saved uses of a mapped projection. It needs the existing field resolver. No application or multi-field proposal is available in this scope.。

下一步：Check target selection and handoff from a clean repaired assembly plan to an explicit build.

<a id="world.scene_authoring"></a>
### Scene authoring with Build disabled

`world.scene_authoring` · 创作与工程 · 源码交付

入口：Open World → create or select a saved Scene2D → inspect seven editor services → review and save → refresh the selection

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Host-independent scene tool availability**；Derive ordered command and reason pairs from host ports and local access\. Check the returned structure against the selected target\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-authoring-independent/README\.md](../docs/test-results/scene-authoring-independent/README.md)、[docs/test-results/scene-authoring-independent/verification\.json](../docs/test-results/scene-authoring-independent/verification.json)、[scripts/tests/object-actions\.test\.mjs](../scripts/tests/object-actions.test.mjs) |
| 本机服务与适配 | **Local camera and HUD editor service**；Share revision-checked camera and HUD document inspection and updates across local authoring and Build requests\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-authoring-independent/README\.md](../docs/test-results/scene-authoring-independent/README.md)、[docs/test-results/scene-authoring-independent/verification\.json](../docs/test-results/scene-authoring-independent/verification.json)、[scripts/tests/scene-author-documents\.test\.mjs](../scripts/tests/scene-author-documents.test.mjs) |
| 交互与渲染 | **Scene editors shared by World and Build**；Launch each editor with its own session and saved selection\. Recheck revisions before saving and refresh the originating view\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-authoring-independent/README\.md](../docs/test-results/scene-authoring-independent/README.md)、[docs/test-results/scene-authoring-independent/verification\.json](../docs/test-results/scene-authoring-independent/verification.json)、[docs/test-results/scene-service-boundaries/README\.md](../docs/test-results/scene-service-boundaries/README.md) |
| 本机服务与适配 | **Editor availability in CLI, HTTP and native Lese reads**；Use the saved object action read to carry the same seven editor offers without widening the default Lese registry\. | 4 / 4 / 3 / 2 | [docs/test-results/scene-authoring-independent/README\.md](../docs/test-results/scene-authoring-independent/README.md)、[docs/test-results/scene-authoring-independent/verification\.json](../docs/test-results/scene-authoring-independent/verification.json)、[scripts/tests/leselang-object-actions\.test\.mjs](../scripts/tests/leselang-object-actions.test.mjs) |
| 交互与渲染 | **Scene inspection requests**；Bind fifteen scene queries and preflight requests to fixed routes with the existing translation, transport and authentication helpers\. | 4 / 4 / 4 / 3 | [docs/test-results/scene-service-boundaries/README\.md](../docs/test-results/scene-service-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/README\.md](../docs/test-results/host-inspection-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/checks\.json](../docs/test-results/host-inspection-boundaries/checks.json) |
| 本机服务与适配 | **Scene inspection endpoints**；Declare inspection methods, availability and errors with the existing domain contract paths\. | 4 / 4 / 4 / 3 | [docs/test-results/host-inspection-boundaries/README\.md](../docs/test-results/host-inspection-boundaries/README.md)、[docs/test-results/host-inspection-boundaries/checks\.json](../docs/test-results/host-inspection-boundaries/checks.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |

平台：Linux local HTTP editor in Chrome 159, Node 24 CLI and Rust Lese worker 4。边界：World and Build share editor dialogs. The selected scene, drafts, busy state, source navigation and refresh belong to each launcher.；Availability depends on commands, inspection ports and local access. Opening a form issues no write. First creation uses the existing World transactions.；Camera and HUD edits require the scene and document revisions. The script continuation, preview and engine execution remain in Build.；The object-actions scope returns the same authoring rows. It cannot apply edits or start jobs.。

下一步：Check target selection and handoff from a clean repaired assembly plan to an explicit build.

<a id="world.saved_targets"></a>
### Saved selection across document sharing and build replay

`world.saved_targets` · 创作与工程 · 源码交付

入口：Select an object → inspect outputs → review a reading copy against its saved revision, or reconstruct an executable target from its own snapshot

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Saved source identity and target lookup**；Bind object and World identity to the exact saved path, registration and source revision\. | 4 / 4 / 3 / 2 | [docs/test-results/saved-targets/README\.md](../docs/test-results/saved-targets/README.md)、[docs/test-results/saved-targets/verification\.json](../docs/test-results/saved-targets/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 可移植 JS 语义 | **Shared plan resolution for fresh and frozen inputs**；Plan from one supplied observation, keeping editor-only model metadata separate from the frozen payload\. | 4 / 4 / 3 / 2 | [docs/test-results/saved-targets/README\.md](../docs/test-results/saved-targets/README.md)、[docs/test-results/saved-targets/verification\.json](../docs/test-results/saved-targets/verification.json)、[docs/test-results/project-architecture/README\.md](../docs/test-results/project-architecture/README.md) |
| 本机服务与适配 | **Revision-checked document export from a World selection**；Recheck four fields from the object action receipt, reuse one registry capture and verify each source while preparing the archive\. | 4 / 4 / 3 / 2 | [docs/test-results/saved-targets/README\.md](../docs/test-results/saved-targets/README.md)、[docs/test-results/saved-targets/verification\.json](../docs/test-results/saved-targets/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 交互与渲染 | **Review another document without switching the active editor**；Open the existing export dialog for the selected object, retire stale responses and restore ordinary choices on exit\. | 4 / 4 / 3 / 2 | [docs/test-results/saved-targets/README\.md](../docs/test-results/saved-targets/README.md)、[docs/test-results/saved-targets/verification\.json](../docs/test-results/saved-targets/verification.json)、[docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md) |

平台：Linux x86_64, local Node 24 editor, Chrome 159, Rust Lese worker 4, Godot and Bevy。边界：The World inspector opens HTML and Markdown export with the saved object while a separate source stays active. Backup, generation and execution still use their own entry points.；The host rechecks World and source revisions. A path-derived document stays shareable without gaining executable registration. The Lese object action read can identify a selection but cannot create a job.；Fresh builds and frozen reconstruction share the selector and planner. Animation preflight is specific to fresh builds. Draft and recipe previews are independent.；Snapshot and document package formats are unchanged. Backend fingerprints track the new source dependency.。

下一步：Check target selection and handoff from a clean repaired assembly plan to an explicit build.

<a id="build.selected_review"></a>
### Review a selected scene or assembly from World

`build.selected_review` · 创作与工程 · 源码交付

入口：World & objects → Actions and outputs → Review build plan → Go to Build and run

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Typed review request and matching plan response**；Prepare a plan request from a saved directory\. Verify the target, task, source, snapshot and backend before transfer\. | 4 / 4 / 3 / 2 | [docs/test-results/world-build-review/README\.md](../docs/test-results/world-build-review/README.md)、[docs/test-results/world-build-review/verification\.json](../docs/test-results/world-build-review/verification.json)、[docs/test-results/build-diagnostic-return/README\.md](../docs/test-results/build-diagnostic-return/README.md) |
| 本机服务与适配 | **Selected plan admission and snapshot capture**；Recheck the registration and saved World before allocating a job and again on the snapshot inputs\. | 4 / 4 / 3 / 2 | [docs/test-results/world-build-review/README\.md](../docs/test-results/world-build-review/README.md)、[docs/test-results/world-build-review/verification\.json](../docs/test-results/world-build-review/verification.json)、[docs/test-results/build-diagnostic-return/README\.md](../docs/test-results/build-diagnostic-return/README.md) |
| 本机服务与适配 | **Read-only Lese request preparation**；Expose studio\.object\.build\_review under the existing World read grant\. A separate host request starts the plan\. | 4 / 4 / 3 / 2 | [docs/test-results/world-build-review/README\.md](../docs/test-results/world-build-review/README.md)、[docs/test-results/world-build-review/verification\.json](../docs/test-results/world-build-review/verification.json)、[docs/test-results/function-atlas-recalibration-0\.4\.5/release\.json](../docs/test-results/function-atlas-recalibration-0.4.5/release.json) |
| 交互与渲染 | **World selection to Build review and explicit handoff**；Open a constrained review with diagnostics and cancellation\. Preserve the selected object and transfer the reviewed plan on confirmation\. | 4 / 4 / 3 / 2 | [docs/test-results/world-build-review/README\.md](../docs/test-results/world-build-review/README.md)、[docs/test-results/world-build-review/verification\.json](../docs/test-results/world-build-review/verification.json)、[docs/test-results/full-blank-platformer/README\.md](../docs/test-results/full-blank-platformer/README.md) |
| 共享 Rust 核心 | **Comparison of saved assembly members**；Distinguish a scene move from other input edits, pair stable identities, validate both inventories and bound the output page\. | 4 / 4 / 4 / 3 | [docs/test-results/native-scene-review/native-window\.json](../docs/test-results/native-scene-review/native-window.json)、[docs/test-results/native-scene-review/game-preview\.json\.gz](../docs/test-results/native-scene-review/game-preview.json.gz)、[docs/test-results/native-scene-review/assembly-visit\.json\.gz](../docs/test-results/native-scene-review/assembly-visit.json.gz) |

平台：Linux x86_64, Node 24 local editor, Chrome 159, Rust Lese worker 4 and Godot 4.7.2。边界：Review requires an explicit request. It preserves the active source and accepts a registered scene or project assembly with the same saved World and source revisions.；A missing engine does not block a plan. The host checks local access, identity and job ownership. Generation and execution need separate requests.；The Lese object-actions scope prepares a read-only request. The separate host-task scope reads status and individual diagnostics. Neither scope starts or cancels a job.；A refreshed status checks the saved selection against the same World read as the scene catalog. Cached task reads alone cannot establish that an old report is current.；The browser test generated a real Godot project once. The new entry has no installed, mobile or Bevy generation acceptance.；A current saved member can open after checking the reviewed pair, World, membership and source revision. Stale shortcuts, removed members and unverified plans have no such handoff.；In 0.4.8, a member path change has its own category. Opening a moved member can recover a missing catalog row only with a matching saved registration and final source read. A changed revision or conflicting identity leaves the active document intact.。

下一步：Check the same author flow from an installed build, including how an author judges the result after seeing it in play.

<a id="build.diagnostic_repair"></a>
### Repair a diagnostic and review the original build target

`build.diagnostic_repair` · 创作与工程 · 源码交付

入口：Current task problems → Open source → Save → Review target again → Back to source

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Build diagnostic and saved target resolution**；Separate the original target from the failing source\. Resolve the original ID and registered path against a new World and the saved revision\. Check source ownership through readback and retire the consumed ticket\. Retain the source diagnostic for contextual repairs\. | 4 / 4 / 3 / 2 | [docs/test-results/world-build-repair/README\.md](../docs/test-results/world-build-repair/README.md)、[docs/test-results/world-build-repair/verification\.json](../docs/test-results/world-build-repair/verification.json)、[docs/test-results/assembly-input-impact/README\.md](../docs/test-results/assembly-input-impact/README.md) |
| 本机服务与适配 | **Read one diagnostic through the shared task owner**；Expose studio\.task\.diagnostic under studio\.task\.read with a current job ID, a bounded index and a complete 4 KiB result limit\. | 4 / 4 / 3 / 2 | [docs/test-results/world-build-repair/README\.md](../docs/test-results/world-build-repair/README.md)、[docs/test-results/world-build-repair/verification\.json](../docs/test-results/world-build-repair/verification.json)、[docs/test-results/project-architecture/README\.md](../docs/test-results/project-architecture/README.md) |
| 交互与渲染 | **Source repair and return to the original review**；Keep the return action with the active editor session\. Restore a verified report on request and submit a new plan only on explicit review\. Keep return to review after a matching verified replacement or key rebind\. Offer an ordinary draft with the missing action filled in\. | 4 / 4 / 3 / 2 | [docs/test-results/world-build-repair/README\.md](../docs/test-results/world-build-repair/README.md)、[docs/test-results/world-build-repair/verification\.json](../docs/test-results/world-build-repair/verification.json)、[docs/test-results/build-diagnostic-return/README\.md](../docs/test-results/build-diagnostic-return/README.md) |

平台：Linux x86_64 local editor, Node 24, Chrome 159 and the protocol 4 Rust Lese worker。边界：A completed plan or build supplies a registered scene or assembly and a saved diagnostic location. Runtime jobs and frozen-only targets have no return shortcut.；The editor holds a temporary return within the same source session. The ordinary Save can advance the saved revision. It starts no new job.；An explicit review checks fresh source and target revisions before requesting one plan for the original target. An external member edit blocked admission.；The native VM reads one diagnostic in host-task and prepares the new plan request separately in object-actions. Author edits, job dispatch and cancellation remain host actions.；Only a complete, finished plan pinned to the saved World can reopen without a new plan. Saving or changing another member retires the old report. A replaced task or backend cannot resume it.；During a file step from a pinned review the editor checks the saved selection and the complete report, then verifies the destination before switching. A draft blocks navigation. Save retires both source orders.；Only the first accepted recheck after an explicit save carries the original plan location. The controller verifies that location against the retained job. Input during review prevents an automatic focus change.；The browser repair test ended at a plan. Separate tests verified explicit Godot generation from a selected plan. Installed, Bevy and mobile acceptance remain open.；Comparison rows and diagnostic locations share source return and recheck. A comparison row can open a clean member without creating a diagnostic. Saving the member and rechecking the original assembly are separate decisions.。

下一步：Check target selection and handoff from a clean repaired assembly plan to an explicit build.

<a id="build.diagnostic_changes"></a>
### Compare consecutive plan diagnostics

`build.diagnostic_changes` · 创作与工程 · 源码交付

入口：Review a target → edit a reported field → Save → Review target again → compare resolved, remaining and new issues by file

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Pair diagnostic occurrences, count changes by file and select the next eligible issue**；Pair repeated diagnostics in report order, validate counts by source and use the pairs to choose a current match after a saved repair\. | 4 / 4 / 3 / 2 | [docs/test-results/build-diagnostic-changes/README\.md](../docs/test-results/build-diagnostic-changes/README.md)、[docs/test-results/build-diagnostic-changes/verification\.json](../docs/test-results/build-diagnostic-changes/verification.json)、[docs/test-results/build-diagnostic-files/README\.md](../docs/test-results/build-diagnostic-files/README.md) |
| 本机服务与适配 | **Read consecutive changes and paged file counts under the task grant**；Retain one comparable predecessor\. Return grouped indices or a page of source counts under the task read grant\. | 4 / 4 / 3 / 2 | [docs/test-results/build-diagnostic-changes/README\.md](../docs/test-results/build-diagnostic-changes/README.md)、[docs/test-results/build-diagnostic-changes/verification\.json](../docs/test-results/build-diagnostic-changes/verification.json)、[docs/test-results/build-diagnostic-files/README\.md](../docs/test-results/build-diagnostic-files/README.md) |
| 交互与渲染 | **File counts, current issue groups and scoped resolved history**；Show all files and counts\. A filename scopes the list and history\. New and Remaining counts select a complete current group\. Resolved locations are read-only\. | 4 / 4 / 3 / 2 | [docs/test-results/build-diagnostic-changes/README\.md](../docs/test-results/build-diagnostic-changes/README.md)、[docs/test-results/build-diagnostic-changes/verification\.json](../docs/test-results/build-diagnostic-changes/verification.json)、[docs/test-results/build-diagnostic-files/README\.md](../docs/test-results/build-diagnostic-files/README.md) |

平台：Linux x86_64, Node 24 local editor, Chrome 159, Rust Lese worker protocol 4。边界：Two complete consecutive plans must agree on workspace, backend and target. Intervening jobs, truncation, cancellation and snapshot conflicts prevent comparison.；The code, source path and property path identify a report entry. Repeated entries pair in report order. A moved property can look new.；Only current rows can navigate. The VM can read grouped indices and counts by source path. Previous source ranges and author bytes stay private.；The full file table lists current paths first and then files with only resolved issues. A missing path forms one read-only group. A file selection narrows the current list and the read-only history.；Nonzero New and Remaining counts with a source path open the full group. Resolved and unlocated counts are read-only. An issue without a saved revision stays visible but cannot open source.；Pair complete reports before restricting the choice to current navigable matches. Prefer the edited occurrence, then surviving issues in cyclic previous order and finally new issues in current order.；No generation-to-plan comparison, persistent history, installed desktop, mobile or Bevy acceptance.。

下一步：Check target selection and handoff from a clean repaired assembly plan to an explicit build.

<a id="build.diagnostic_navigation"></a>
### Filter problems and navigate saved sources

`build.diagnostic_navigation` · 创作与工程 · 源码交付

入口：Current task problems → F8 → Next file in source → Save → Review target again → focused issue → F8

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Ordered diagnostic indices and the first saved match in each file**；Compute neighboring matching files in report order and preserve the original row index of each first eligible match\. | 4 / 4 / 3 / 2 | [docs/test-results/build-diagnostic-navigation/README\.md](../docs/test-results/build-diagnostic-navigation/README.md)、[docs/test-results/build-diagnostic-navigation/verification\.json](../docs/test-results/build-diagnostic-navigation/verification.json)、[docs/test-results/build-diagnostic-recheck/README\.md](../docs/test-results/build-diagnostic-recheck/README.md) |
| 本机服务与适配 | **Read eligible diagnostic indices under the task grant**；Read current diagnostics and eligible indices across all files or an exact path\. A host can combine these with the retained predecessor to follow a saved repair\. | 4 / 4 / 3 / 2 | [docs/test-results/build-diagnostic-navigation/README\.md](../docs/test-results/build-diagnostic-navigation/README.md)、[docs/test-results/build-diagnostic-navigation/verification\.json](../docs/test-results/build-diagnostic-navigation/verification.json)、[docs/test-results/build-diagnostic-recheck/README\.md](../docs/test-results/build-diagnostic-recheck/README.md) |
| 交互与渲染 | **Problem and file steps across build review and the source editor**；Move between files from the report or source, preserve the chosen scope, return to the verified row and focus the next eligible problem on recheck\. | 4 / 4 / 3 / 2 | [docs/test-results/build-diagnostic-navigation/README\.md](../docs/test-results/build-diagnostic-navigation/README.md)、[docs/test-results/build-diagnostic-navigation/verification\.json](../docs/test-results/build-diagnostic-navigation/verification.json)、[docs/test-results/build-diagnostic-recheck/README\.md](../docs/test-results/build-diagnostic-recheck/README.md) |

平台：Linux x86_64, Node 24 local editor, Chrome 159 and Rust Lese worker protocol 4。边界：Completed plans and builds supply ordered current rows with a saved path and revision. New and remaining filters require comparable plans.；The step order stays in the current source session. Dirty edits block stepping and a successful Save retires the order. The original review target remains available.；Task reads filter by change and severity with an optional exact source path. All retain original report indices. Localized search, keyboard handling and caret placement belong to the editor.；An explicit source recheck can carry file, search, severity and change to a consecutive comparable nonempty plan. A file with no remaining issues keeps its zero count until the author changes the file or clears filters.；Closing a verified report preserves the source selection and updates F8 to follow the latest filters. A hidden source or fewer than two eligible rows disables stepping.；Selecting a count clears search and includes every severity. One local return point retains the first selection and focus until a manual filter change or a new report. A recheck can carry only the active filters.；File traversal follows first appearance in the current report and keeps change, severity and search. A retained file with no matches can lead to another matching path. Rows without a revision remain visible but cannot open source.；Source file buttons require two matching paths with saved revisions. They choose the first eligible issue per destination. A single-file filter follows a successful open. All files retains the global F8 order.；The refreshed list keeps its order. F8 on the highlighted source button confirms the recommendation. A selected file with zero matches can focus Next file. Manual filter changes retire the highlight.；Chrome checks cover two fields in one member and the same field in two separate scene files. An external destination edit stops navigation. Installed desktop, mobile and Bevy acceptance remain open.；Four source files with repeated names, bytes and ranges retain the original assembly across six saves. The seventh plan is clean and clears the recommendation.。

下一步：Check target selection and handoff from a clean repaired assembly plan to an explicit build.

<a id="film.episode_authoring"></a>
### Shorts planning, edit handoff and review

`film.episode_authoring` · 创作与工程 · 源码交付

入口：Film → Vertical narrative Shorts → Episode brief → shots and cues → handoff → MP4 review → archive

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Episode source, plan identity and review sequence**；Preserve shot identity and cue ownership, check the plan and derive versioned handoff and review records\. | 4 / 4 / 3 / 2 | [docs/test-results/film-shorts/README\.md](../docs/test-results/film-shorts/README.md)、[docs/test-results/film-shorts/verification\.json](../docs/test-results/film-shorts/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Saved film directory and media verification**；Read saved documents and verify referenced media on handoff\. Resolve registered dependencies for document export\. | 4 / 4 / 3 / 2 | [docs/test-results/film-shorts/README\.md](../docs/test-results/film-shorts/README.md)、[docs/test-results/film-shorts/verification\.json](../docs/test-results/film-shorts/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Episode editor and review player**；Edit the episode, navigate shots by planned time, inspect an imported video and return a checked draft\. | 4 / 4 / 3 / 2 | [docs/test-results/film-shorts/README\.md](../docs/test-results/film-shorts/README.md)、[docs/test-results/film-shorts/verification\.json](../docs/test-results/film-shorts/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Film scope for the Lese worker**；Expose five reads and a pure shot move against a saved revision under the World read grant\. | 4 / 4 / 3 / 2 | [docs/test-results/film-shorts/README\.md](../docs/test-results/film-shorts/README.md)、[docs/test-results/film-shorts/verification\.json](../docs/test-results/film-shorts/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Linux local editor in Chrome, Node, native Rust workspace and Lese worker、Mobile preset and source editing through a test bridge。边界：Planning uses stable shot IDs and estimated time. The form returns to ordinary draft review and save.；The host checks saved dependencies and registered bytes on handoff and review. Receipts log human decisions about existing video.；The film scope reads saved episodes and previews a bounded move. Writing, publishing and rendering remain outside that scope.。

下一步：Check real production continuity and move into the frame-based picture track through film.picture_timeline.

<a id="film.picture_timeline"></a>
### Non-destructive picture timeline

`film.picture_timeline` · 创作与工程 · 源码交付

入口：Saved episode → choose frame rate → generate → trim, split, reorder or replace → check → save cut → export and restore

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Film edit operations and frame mapping**；Derive a version from a saved plan\. Project shot cues and bind review identity to the active edit\. | 4 / 4 / 3 / 2 | [docs/test-results/film-timeline/README\.md](../docs/test-results/film-timeline/README.md)、[docs/test-results/film-timeline/verification\.json](../docs/test-results/film-timeline/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Picture track, range controls and single-source preview**；Select and seek a clip, trim, split, replace, reorder, undo, compare versions and stage an edit in the source draft\. | 4 / 4 / 3 / 2 | [docs/test-results/film-timeline/README\.md](../docs/test-results/film-timeline/README.md)、[docs/test-results/film-timeline/verification\.json](../docs/test-results/film-timeline/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Saved timeline access and typed edit previews**；Verify registered files and expose five cut reads and five pure previews under the saved World read grant\. | 4 / 4 / 3 / 2 | [docs/test-results/film-timeline/README\.md](../docs/test-results/film-timeline/README.md)、[docs/test-results/film-timeline/verification\.json](../docs/test-results/film-timeline/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Linux local editor in Chrome and native Lese worker、Narrow layout checks in Chrome。边界：One picture track with source scrubbing, half-open frame ranges, planned sound spans and immutable prior versions in the structured editor.；The saved JSON is editable. Clip media are external and pinned by identity and revision. Keep a full archive for recovery.；The edit model covers one picture track. Playback, overlapping audio and movie export have separate evidence.。

下一步：Use film.timeline_playback, film.audio_tracks and film.movie_render to check the saved edit.

<a id="film.timeline_playback"></a>
### Film playhead, cross-clip preview and synchronized cue audio

`film.timeline_playback` · 创作与工程 · 源码交付

入口：Episode brief → Edit timeline → Play → seek across cuts → mute → return to source frame → compare history

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Rational playhead mapping and cue spans**；Intersect cue onset and trim boundaries in integer ticks and locate each sequence frame in a source clip\. | 4 / 4 / 3 / 2 | [docs/test-results/film-playback/README\.md](../docs/test-results/film-playback/README.md)、[docs/test-results/film-playback/verification\.json](../docs/test-results/film-playback/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Preview transport and media monitor**；Start, pause, drag and resume across cuts, then return to the exact source position or compare a saved version\. | 4 / 4 / 3 / 2 | [docs/test-results/film-playback/README\.md](../docs/test-results/film-playback/README.md)、[docs/test-results/film-playback/verification\.json](../docs/test-results/film-playback/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Audio scheduling and the preview clock**；Load registered audio by identity, check its hash and schedule clipped playback with bounded lookahead and mute\. | 4 / 4 / 3 / 2 | [docs/test-results/film-playback/README\.md](../docs/test-results/film-playback/README.md)、[docs/test-results/film-playback/verification\.json](../docs/test-results/film-playback/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Lese playback position and cue reads**；Read one frame or page the matching cues for a saved version without moving the editor playhead\. | 4 / 4 / 3 / 2 | [docs/test-results/film-playback/README\.md](../docs/test-results/film-playback/README.md)、[docs/test-results/film-playback/verification\.json](../docs/test-results/film-playback/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Chrome on Linux with registered media, Web Audio and a native Lese worker、Chinese, English and Japanese layouts at 390 px in the browser。边界：The playhead and live mute state belong to the open preview. No new author fields, game build or background render.；The audio clock drives picture sampling. Browser seeking and timing are subject to device and decoder limits. Only registered audio cues play. Native video sound stays muted.；Saved frame and cue queries describe timing. They grant no playback, publication or author writes.。

下一步：Use film.cue_mix for per-cut cue settings. Measure longer workloads and hardware latency before extending to independent tracks.

<a id="film.cue_mix"></a>
### Per-cut volume, mute, fades and cue location

`film.cue_mix` · 创作与工程 · 源码交付

入口：Episode brief → Edit timeline → Mix audio → Go to cue → Apply mix → save → export → reopen

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Cut-local mix settings and linear gain**；Validate sparse cue settings and compute original-time gain points for playback, frame queries and timeline export\. | 4 / 4 / 3 / 2 | [docs/test-results/film-mix/README\.md](../docs/test-results/film-mix/README.md)、[docs/test-results/film-mix/verification\.json](../docs/test-results/film-mix/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Mix controls and undo**；Edit one recorded cue, display the gain curve, locate the first visible frame, undo and review a new version\. | 4 / 4 / 3 / 2 | [docs/test-results/film-mix/README\.md](../docs/test-results/film-mix/README.md)、[docs/test-results/film-mix/verification\.json](../docs/test-results/film-mix/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Signal scheduling for each cue**；Connect each mixed recording to a separate gain stage and skip silent recordings during preview\. | 4 / 4 / 3 / 2 | [docs/test-results/film-mix/README\.md](../docs/test-results/film-mix/README.md)、[docs/test-results/film-mix/verification\.json](../docs/test-results/film-mix/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Lese cue inspection and pure mix preview**；Query a recorded cue and preview a mix override using the saved World read grant\. | 4 / 4 / 3 / 2 | [docs/test-results/film-mix/README\.md](../docs/test-results/film-mix/README.md)、[docs/test-results/film-mix/verification\.json](../docs/test-results/film-mix/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Local editor in Chrome on Linux, desktop and three locales at 390 px、Lese CLI and native Rust worker。边界：Optional mix overrides for recorded cues. The working draft uses ordinary timeline undo and the guarded episode save.；The cue clock survives trims and splits. Exports use timeline v2 for mixed cuts, with no audio bytes embedded.；Independent track placement and local file encoding are separate features. Hardware latency and mastering remain unmeasured.。

下一步：Check levels in a longer production with overlapping independent tracks.

<a id="film.audio_tracks"></a>
### Independent audio clips across picture cuts

`film.audio_tracks` · 创作与工程 · 源码交付

入口：Episode brief → Edit timeline → Audio tracks → place, trim and overlap → preview → review → export and restore

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Independent audio placement, timing and handoff**；Place, move, trim and mix recordings against sequence frames\. Preserve outlying audio and pin the source assets through history\. | 4 / 4 / 3 / 2 | [docs/test-results/film-audio-tracks/README\.md](../docs/test-results/film-audio-tracks/README.md)、[docs/test-results/film-audio-tracks/verification\.json](../docs/test-results/film-audio-tracks/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Time-aligned audio lanes and clip fields**；Arrange clips by dragging or entering frames, inspect overlaps, cancel pending changes and undo edits\. | 4 / 4 / 3 / 2 | [docs/test-results/film-audio-tracks/README\.md](../docs/test-results/film-audio-tracks/README.md)、[docs/test-results/film-audio-tracks/verification\.json](../docs/test-results/film-audio-tracks/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Cross-shot audio scheduling**；Schedule each absolute recording once, retaining the trimmed source offset and independent level controls\. | 4 / 4 / 3 / 2 | [docs/test-results/film-audio-tracks/README\.md](../docs/test-results/film-audio-tracks/README.md)、[docs/test-results/film-audio-tracks/verification\.json](../docs/test-results/film-audio-tracks/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Track placements and read-only Lese previews**；Read saved audio clips and preview placement, mixing, removal and lane mute against the saved revision\. | 4 / 4 / 3 / 2 | [docs/test-results/film-audio-tracks/README\.md](../docs/test-results/film-audio-tracks/README.md)、[docs/test-results/film-audio-tracks/verification\.json](../docs/test-results/film-audio-tracks/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Local editor and Web Audio in Chrome on Linux with three interface languages、Native archive helper and Lese VM。边界：Dialogue, music, ambience and Foley share the sequence time base. Overlaps are allowed. Up to 512 audio clips in a cut.；Picture duration bounds playback. V3 timeline exports keep authored tails, asset revisions and track mute.；The browser uses registered recordings. Hardware latency and the final master remain untested.。

下一步：Compare longer multitrack exports against a reference mix.

<a id="film.visual_layers"></a>
### Timed captions and multi-picture compositing

`film.visual_layers` · 创作与工程 · 源码交付

入口：Episode brief → Edit timeline → Captions and compositing → preview → check → save → export and restore

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Sequence-relative visual layer model and handoff**；Validate the layer stack, intersect ranges with picture duration and retain media revisions through version history\. | 4 / 4 / 3 / 2 | [docs/test-results/film-layers/README\.md](../docs/test-results/film-layers/README.md)、[docs/test-results/film-layers/verification\.json](../docs/test-results/film-layers/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Caption and overlay lanes and fields**；Edit captions, titles, video and stills\. Coordinate pending fields with the existing trim, mix and audio tools\. | 4 / 4 / 3 / 2 | [docs/test-results/film-layers/README\.md](../docs/test-results/film-layers/README.md)、[docs/test-results/film-layers/verification\.json](../docs/test-results/film-layers/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Keyed visual layers on a shared playback clock**；Keep active decoders across base cuts\. Scale literal text and pictures into the episode canvas\. Toggle inspection guides\. | 4 / 4 / 3 / 2 | [docs/test-results/film-layers/README\.md](../docs/test-results/film-layers/README.md)、[docs/test-results/film-layers/verification\.json](../docs/test-results/film-layers/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Layer inspection and pure Lese previews**；Read the saved stack and preview text, media, placement, style, order and removal against the latest cut\. | 4 / 4 / 3 / 2 | [docs/test-results/film-layers/README\.md](../docs/test-results/film-layers/README.md)、[docs/test-results/film-layers/verification\.json](../docs/test-results/film-layers/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Local editor and Chrome on Linux in Chinese, English and Japanese、Native archive helper and Lese VM。边界：One caption and up to eight overlays per frame, including three simultaneous overlay videos. Up to 512 layers in a cut.；Picture duration bounds playback. Timeline v4 preserves original ranges, stack, revisions and placement.；Browser text and native Pango use different layout engines. Cross-host font parity remains unverified.。

下一步：Compare multilingual typography across Linux hosts and fonts.

<a id="film.motion"></a>
### Layer keyframes and picture transitions

`film.motion` · 创作与工程 · 源码交付

入口：Episode brief → Edit timeline → Keyframes and transitions → inspect an overlap → save → export and restore

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Frame sampling, transition timing and handoff**；Resolve layer-relative keys with linear, smooth or hold interpolation\. Project the incoming picture blend and preserve the time base and audio\. | 4 / 4 / 3 / 2 | [docs/test-results/film-motion/README\.md](../docs/test-results/film-motion/README.md)、[docs/test-results/film-motion/verification\.json](../docs/test-results/film-motion/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Keyframe and transition editing**；Select keys and incoming clips on the timeline, sample the playhead, change easing, preview transitions, undo and save\. | 4 / 4 / 3 / 2 | [docs/test-results/film-motion/README\.md](../docs/test-results/film-motion/README.md)、[docs/test-results/film-motion/verification\.json](../docs/test-results/film-motion/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Two-shot preview and animated overlay boxes**；Retain the outgoing decoder during a transition\. Apply sampled boxes and opacity to active overlays and show matching guides\. | 4 / 4 / 3 / 2 | [docs/test-results/film-motion/README\.md](../docs/test-results/film-motion/README.md)、[docs/test-results/film-motion/verification\.json](../docs/test-results/film-motion/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Film motion catalog and typed previews**；Read saved timing and sampled poses\. Preview keys and transitions against a saved revision with an independent film-motion catalog\. | 4 / 4 / 3 / 2 | [docs/test-results/film-motion/README\.md](../docs/test-results/film-motion/README.md)、[docs/test-results/film-motion/verification\.json](../docs/test-results/film-motion/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Local editor and Chrome on Linux in Chinese, English and Japanese、Native archive helper and Rust Lese VM。边界：Integer keyframes relative to each layer animate placement, dimensions and opacity. One cut holds 4096 keys with at most 256 per layer.；Dissolve or left-to-right wipe on incoming picture frames. The outgoing frame freezes or advances from the source out point. No sound retiming.；Timeline v5 records absolute positions and transition sources. See film.movie_render for the local encoder.。

下一步：Compare more source time bases and real footage against the preview.

<a id="film.movie_render"></a>
### Export the saved timeline as MP4

`film.movie_render` · 创作与工程 · 源码交付

入口：Episode brief → Edit timeline → Render MP4 → Download MP4 → Clear temporary video

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Saved movie plan and sampled frames**；Validate the latest saved cut and expose sampled pictures and overlays on the same rational clock as the timeline\. | 4 / 4 / 3 / 2 | [docs/test-results/film-render/README\.md](../docs/test-results/film-render/README.md)、[docs/test-results/film-render/verification\.json](../docs/test-results/film-render/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 执行后端 | **Linux frame drawing, mixing and MP4 encoding**；Mix 48 kHz stereo using the saved gain curves\. Composite literal text and sampled pictures, encode with FFmpeg and verify streams\. | 4 / 4 / 3 / 2 | [docs/test-results/film-render/README\.md](../docs/test-results/film-render/README.md)、[docs/test-results/film-render/verification\.json](../docs/test-results/film-render/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Temporary render jobs and local export**；Fence the saved inputs, bound active jobs, retain the finished file for download and clean up on release, expiry or shutdown\. | 4 / 4 / 3 / 2 | [docs/test-results/film-render/README\.md](../docs/test-results/film-render/README.md)、[docs/test-results/film-render/verification\.json](../docs/test-results/film-render/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Render and download from the timeline**；Enable rendering for saved cuts, pause preview and display progress, cancellation, verified download and release\. | 4 / 4 / 3 / 2 | [docs/test-results/film-render/README\.md](../docs/test-results/film-render/README.md)、[docs/test-results/film-render/verification\.json](../docs/test-results/film-render/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Read-only render plan and job status in Lese**；Inspect the active saved plan and a matching local job, including cancellation, completion and digest\. | 4 / 4 / 3 / 2 | [docs/test-results/film-render/README\.md](../docs/test-results/film-render/README.md)、[docs/test-results/film-render/verification\.json](../docs/test-results/film-render/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Local Linux editor and CLI with FFmpeg, FFprobe, Python, Cairo and Pango、Native Lese VM for plan and status reads。边界：Only the checked latest saved cut can start. The service checks revisions and media before and after encoding and retains results temporarily.；Bounded H.264 and stereo AAC exports use the saved frame rate, dimensions, layer order, transitions, cue gains and independent recordings.；Registration and delivery are separate user actions. No automatic approval, persistent job queue, mobile encoder or Lese job mutations.。

下一步：Use film.master_delivery to register and compare results. Measure longer productions and interrupted renders.

<a id="film.master_delivery"></a>
### Compare review movies and deliver a master

`film.master_delivery` · 创作与工程 · 源码交付

入口：Rendered or registered MP4 → Review and delivery → compare → record candidate → approve → designate master → download package

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Review identities and delivery eligibility**；Match historical receipts to their original cuts and distinguish registered video identity from edit identity\. Require an uninterrupted review chain for delivery\. | 4 / 4 / 3 / 2 | [docs/test-results/film-delivery/README\.md](../docs/test-results/film-delivery/README.md)、[docs/test-results/film-delivery/verification\.json](../docs/test-results/film-delivery/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Register a retained render**；Pin the result, verify its bytes and source revision and register or reuse an MP4 under the media lock\. | 4 / 4 / 3 / 2 | [docs/test-results/film-delivery/README\.md](../docs/test-results/film-delivery/README.md)、[docs/test-results/film-delivery/verification\.json](../docs/test-results/film-delivery/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 交互与渲染 | **Return to review and compare two movies**；Open the registered selection, compare available versions on a shared clock, choose a soundtrack and record each decision through the ordinary source draft\. | 4 / 4 / 3 / 2 | [docs/test-results/film-delivery/README\.md](../docs/test-results/film-delivery/README.md)、[docs/test-results/film-delivery/verification\.json](../docs/test-results/film-delivery/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Verified recipient archive**；Build a bounded ZIP with the selected MP4, current plan, manifest, matching reviews and checksums\. Recheck active sources before serving\. | 4 / 4 / 3 / 2 | [docs/test-results/film-delivery/README\.md](../docs/test-results/film-delivery/README.md)、[docs/test-results/film-delivery/verification\.json](../docs/test-results/film-delivery/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |
| 本机服务与适配 | **Lese review reads**；List and compare saved receipt identities and report delivery eligibility in the film-motion scope\. | 4 / 4 / 3 / 2 | [docs/test-results/film-delivery/README\.md](../docs/test-results/film-delivery/README.md)、[docs/test-results/film-delivery/verification\.json](../docs/test-results/film-delivery/verification.json)、[docs/test-results/film-architecture/README\.md](../docs/test-results/film-architecture/README.md) |

平台：Local Linux editor in Chrome, English, Japanese and Chinese、CLI packaging, native Lese VM and workspace archive helper。边界：Import registers the movie independently of source Save. Recording any review stage requires a separate explicit decision.；Synchronized browser playback uses elapsed time and stops at the shorter end. The editor checks both media registrations.；Only a saved master or a later decision in the same valid cycle can produce a ZIP. It includes the current review notes. No automatic publication or signed approvals.。

下一步：Measure playback drift on longer media and real devices and evaluate external feedback on review packages.

<a id="runtime.godot_project_preview"></a>
### Repair sources across an existing Godot project and rerun

`runtime.godot_project_preview` · 场景与构建 · 源码交付

入口：Library or CLI → inspect project.godot → follow diagnostics or search → select matches and edit drafts → review one file or a batch → save and rerun

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Project metadata and portable source contracts**；Resolve the configured Godot entry and indexed references while reusing draft revisions, match selection, limits and text fidelity\. | 3 / 3 / 3 / 3 | [docs/test-results/godot-project-preview/README\.md](../docs/test-results/godot-project-preview/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-draft-roundtrip/README\.md](../docs/test-results/source-draft-roundtrip/README.md) |
| 桌面宿主 | **Library admission and editor lifecycle**；Choose native paths, track generated Library modules and protect pending saves and background drafts on close\. | 3 / 3 / 3 / 3 | [docs/test-results/godot-project-preview/README\.md](../docs/test-results/godot-project-preview/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/release-0\.4\.2/README\.md](../docs/test-results/release-0.4.2/README.md) |
| 本机服务与适配 | **Godot session over shared source storage**；Attach job admission and preview commands to reviewed source reads, search, publication, recovery and session undo\. | 3 / 3 / 3 / 3 | [docs/test-results/godot-project-preview/README\.md](../docs/test-results/godot-project-preview/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-disk-comparison/README\.md](../docs/test-results/source-disk-comparison/README.md) |
| 执行后端 | **Godot editor import and existing-game window**；Stage the reviewed project and user directories, then verify the tool, import and start the configured game\. | 3 / 3 / 3 / 3 | [docs/test-results/godot-project-preview/README\.md](../docs/test-results/godot-project-preview/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-disk-comparison/README\.md](../docs/test-results/source-disk-comparison/README.md) |
| 交互与渲染 | **Godot navigation, diagnostics and save-and-run extension**；Mount scene and configuration shortcuts, problems, the trust prompt and a rerun action on the shared editor\. | 3 / 3 / 3 / 3 | [docs/test-results/godot-project-preview/README\.md](../docs/test-results/godot-project-preview/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/release-0\.4\.2/README\.md](../docs/test-results/release-0.4.2/README.md) |
| 本机服务与适配 | **Godot task reader and source observation profile**；Keep four task reads and the existing Godot file and saved search vocabulary on a single inspection slot\. | 3 / 3 / 3 / 3 | [docs/test-results/godot-project-preview/README\.md](../docs/test-results/godot-project-preview/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/function-atlas-recalibration-0\.4\.5/runs\.json](../docs/test-results/function-atlas-recalibration-0.4.5/runs.json) |

平台：Linux x86_64 desktop and Node.js 24 local session, /proc and flock for saving、Godot 4 editor, graphical session, optional Rust Lese worker。边界：The host selects the project and executable. Each run uses a verified private copy and fresh user data. Trusted project code has the current user’s permissions.；One reviewed save covers up to 32 owned text files and 4 MiB per version. Each rename is atomic. Interrupted batches require explicit recovery. The last confirmed set can be restored as drafts in the session.；The Rust VM reads a job, an indexed file or a saved search. One opt-in line or selection proposal can fill drafts. Saving, recovery and process control remain explicit host actions.；Godot owns execution and engine diagnostics. No conversion to a World, standalone export, external platform services or Android execution.。

下一步：Measure repeated searches in large Godot trees and compare name lookup with engine-reported locations.

<a id="studio.source_workspace"></a>
### Edit existing sources across a directory

`studio.source_workspace` · 工程与工作台 · 源码交付

入口：Library → Open source folder or source:open → browse or search → fill drafts → review → confirm → undo or inspect recovery

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Portable source model**；Capture draft identities, validate budgets, select literal matches, preserve line separators and compute changed regions\. | 3 / 3 / 3 / 3 | [docs/test-results/source-workspace/README\.md](../docs/test-results/source-workspace/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-draft-roundtrip/README\.md](../docs/test-results/source-draft-roundtrip/README.md) |
| 本机服务与适配 | **Source session, search and command hosts**；Keep one reviewed index, validate selected occurrences and accept a one-use save ticket\. HTTP and CLI share the same session operations\. | 3 / 3 / 3 / 3 | [docs/test-results/source-workspace/README\.md](../docs/test-results/source-workspace/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-disk-comparison/README\.md](../docs/test-results/source-disk-comparison/README.md) |
| 存储与事务 | **Indexed Linux store and recoverable writer**；Check the entire proposed index, pin the original files, lock the directory and preserve interrupted batches for explicit restoration\. | 3 / 3 / 3 / 3 | [docs/test-results/source-workspace/README\.md](../docs/test-results/source-workspace/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-workspace-sweep/README\.md](../docs/test-results/source-workspace-sweep/README.md) |
| 交互与渲染 | **Shared source editor and plain folder view**；Navigate tabs, search drafted text, compare external changes, review selected edits, inspect receipts and stage undo\. | 3 / 3 / 3 / 3 | [docs/test-results/source-workspace/README\.md](../docs/test-results/source-workspace/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/release-0\.4\.2/README\.md](../docs/test-results/release-0.4.2/README.md) |
| 本机服务与适配 | **Selected-file and saved-search Lese controls**；Expose six typed file and search operations with separate read and proposal grants under the active host vocabulary\. | 3 / 3 / 3 / 3 | [docs/test-results/source-workspace/README\.md](../docs/test-results/source-workspace/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-draft-roundtrip/README\.md](../docs/test-results/source-draft-roundtrip/README.md) |
| 本机服务与适配 | **Plain folder admission and local commands**；Index supported text files, skip generated outputs and nested projects, and offer reviewed source operations without engine commands\. | 3 / 3 / 3 / 3 | [docs/test-results/source-workspace/README\.md](../docs/test-results/source-workspace/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-draft-roundtrip/README\.md](../docs/test-results/source-draft-roundtrip/README.md) |
| 桌面宿主 | **Library admission and editor lifecycle**；Choose a Linux source directory and guard editor switching, dirty close and resume without registering a Viento project\. | 3 / 3 / 3 / 3 | [docs/test-results/source-workspace/README\.md](../docs/test-results/source-workspace/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/release-0\.4\.2/README\.md](../docs/test-results/release-0.4.2/README.md) |

平台：Linux x86_64 desktop or Node.js 24 on Linux, /proc and flock for saving、Optional Lese protocol 4 worker。边界：The plain folder profile admits supported existing files without project registration, task routes, engine launch or code execution. Managed roots require their dedicated entry.；Up to 32 tabs and 32 files per review, 1 MiB per buffer and 4 MiB per version. The host checks the index and file identities. Individual renames are atomic and interrupted batches need explicit recovery.；Manual search includes drafts. Lese has separate file and saved search reads and opt-in proposals. Only an explicit host confirmation publishes changes. Drafts and one previous save are session state.；The editor works with existing files. Android, file creation, renaming and repository operations are outside this release.。

下一步：Measure repeated searches in large source trees. See the separate language-service workflow for provider limits and draft checks.

<a id="studio.source_language"></a>
### Analyze an indexed source and review formatting in drafts

`studio.source_language` · 工程与工作台 · 源码交付

入口：Source folder or Godot project → language services → outline, definition or diagnostics → inspect the source → preview formatting → draft → review

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Language provider and source position model**；Resolve extension-specific actions, normalize UTF-16 positions, index named declarations and check single-document formatting ranges\. | 3 / 3 / 3 / 3 | [docs/test-results/language-services/README\.md](../docs/test-results/language-services/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-draft-roundtrip/README\.md](../docs/test-results/source-draft-roundtrip/README.md) |
| 本机服务与适配 | **Reviewed language queries and result lifetime**；Capture indexed files and draft versions, bound work, recheck the review and validate the last result before navigation or draft handoff\. | 3 / 3 / 3 / 3 | [docs/test-results/language-services/README\.md](../docs/test-results/language-services/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/function-atlas-recalibration-0\.4\.5/runs\.json](../docs/test-results/function-atlas-recalibration-0.4.5/runs.json) |
| 本机服务与适配 | **Local compiler and standard I/O adapters**；Analyze strict JSON, run TypeScript on virtual buffers and translate a subset of LSP with a private source mirror for Rust and C-family tools\. | 3 / 3 / 3 / 3 | [docs/test-results/language-services/README\.md](../docs/test-results/language-services/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/language-stdio/README\.md](../docs/test-results/language-stdio/README.md) |
| 交互与渲染 | **Source language actions and navigation**；Show only available actions, resolve result ranges in the ordinary reader and return formatter changes to undoable drafts\. | 3 / 3 / 3 / 3 | [docs/test-results/language-services/README\.md](../docs/test-results/language-services/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/release-0\.4\.2/README\.md](../docs/test-results/release-0.4.2/README.md) |
| 本机服务与适配 | **Typed saved language observations**；Expose studio\.language\.info, item and propose\_format on a distinct grant pair, bound to one saved document and action\. | 3 / 3 / 3 / 3 | [docs/test-results/language-services/README\.md](../docs/test-results/language-services/README.md)、[docs/RELEASE\_0\.4\.2\.md](../docs/RELEASE_0.4.2.md)、[docs/test-results/source-draft-roundtrip/README\.md](../docs/test-results/source-draft-roundtrip/README.md) |

平台：Linux x86_64 desktop or Node.js 24 on Linux、Optional TypeScript compiler library, rust-analyzer, clangd and Lese protocol 4 worker。边界：An extension and action select a registered provider. The built-in name index finds declarations. Strict JSON has diagnostics and formatting. GDScript runtime checks stay with Godot.；Optional TypeScript uses virtual files. One-shot standard I/O servers receive source-only mirrors. Rust uses one synthetic crate. The C family uses fallback settings. External tools must be trusted.；At most 256 documents and 8 MiB per language input, 256 result rows and a 15 second analysis deadline. A response references a review, a saved snapshot and the exact draft overlay.；The language scope can read saved observations and propose one formatter result. Review and confirmation remain with the source editor. External IDE control and integration into World documents remain open.。

下一步：Test reusable document sessions and tracked updates on large projects before adding further language actions or external editor handoff.

<a id="runtime.extended_playtest"></a>
### Run an extended 2D assembly playtest

`runtime.extended_playtest` · 场景与执行 · 源码交付

入口：World → assembly review → build with Godot → Extended playtest → inspect the same job in Studio or Lese → close or cancel

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Admission policy and bounded playtest reader**；Validate sample identity, aggregate charges and causal references\. Retain a bounded tail and reject incomplete closure\. | 4 / 4 / 3 / 3 | [docs/test-results/project-playtest/README\.md](../docs/test-results/project-playtest/README.md)、[docs/test-results/project-playtest/results\.json](../docs/test-results/project-playtest/results.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 执行后端 | **Session-only Godot playtest observer and scheduling budget**；Substitute a session observer and atomic tick-based quota on verified templates\. Preserve delivery order, command identity and visit-local playback state\. | 4 / 4 / 3 / 3 | [docs/test-results/project-playtest/README\.md](../docs/test-results/project-playtest/README.md)、[docs/test-results/project-playtest/results\.json](../docs/test-results/project-playtest/results.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 本机服务与适配 | **Frozen playtest process and job lifecycle**；Verify the frozen build, record overlay hashes, supervise the process and finalize an incomplete record on timeout, cancellation or invalid output\. | 4 / 4 / 3 / 3 | [docs/test-results/project-playtest/README\.md](../docs/test-results/project-playtest/README.md)、[docs/test-results/project-playtest/results\.json](../docs/test-results/project-playtest/results.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 交互与渲染 | **Current playtest in the build panel**；Gate the action on a matching assembly, display elapsed and game time plus activity, and reuse the current job cancellation action\. | 4 / 4 / 3 / 3 | [docs/test-results/project-playtest/README\.md](../docs/test-results/project-playtest/README.md)、[docs/test-results/project-playtest/results\.json](../docs/test-results/project-playtest/results.json)、[docs/test-results/prepared-editor/README\.md](../docs/test-results/prepared-editor/README.md) |
| 本机服务与适配 | **Typed read of the current playtest**；Expose studio\.task\.playtest under studio\.task\.read with admission and completion identity checks and no authority to start or stop a game\. | 4 / 4 / 3 / 3 | [docs/test-results/project-playtest/README\.md](../docs/test-results/project-playtest/README.md)、[docs/test-results/project-playtest/results\.json](../docs/test-results/project-playtest/results.json)、[docs/test-results/desktop-panels/README\.md](../docs/test-results/desktop-panels/README.md) |

平台：Linux x86_64 source editor and CLI、Generated Godot assembly with interactive window support、Optional Lese protocol 4 worker for task inspection。边界：The selected frozen build supplies the runtime files. Only the temporary session copy receives a verified playtest overlay.；Physics ticks replenish scheduling credit. Sequence IDs and live delivery queues continue across replenishment. The session retains a latest observation, causal references and up to 16 recent samples.；The interactive run lasts up to 45 minutes. It grants no player progress slot, case verdict, exact replay trace or standalone export.；The host owns launch and cancellation. The typed task read reports the current job only. Its input cannot dispatch a run.。

下一步：Repeat extended sessions in the installed candidate. The Linux player has separate short launch evidence.

<a id="studio.leselang_compiler_diagnostics"></a>
### Locate a compiler error in the Lese control draft

`studio.leselang_compiler_diagnostics` · 创作与工程 · 源码交付

入口：Lese control → run a draft with an invalid call → locate the error → edit and run again

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 本机服务与适配 | **LeseLang SDK and compiler diagnostic adapter**；Select the adapter by source revision and deliver typed compile diagnostics through the shared execution failure response\. | 4 / 4 / 3 / 3 | [docs/test-results/leselang-0\.5\.1/README\.md](../docs/test-results/leselang-0.5.1/README.md)、[docs/test-results/leselang-0\.5\.1/verification\.json](../docs/test-results/leselang-0.5.1/verification.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 交互与渲染 | **Lese version display and editor selection**；Show the SDK version and select the validated range on the still-current control draft\. | 4 / 4 / 3 / 3 | [docs/test-results/leselang-0\.5\.1/README\.md](../docs/test-results/leselang-0.5.1/README.md)、[docs/test-results/leselang-0\.5\.1/verification\.json](../docs/test-results/leselang-0.5.1/verification.json)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |

平台：Linux x86_64 source editor and CLI using the revision-specific LeseLang 0.5.1 worker、Studio 0.4.7 source candidate on Linux x86_64, Chrome and native LeseLang 0.5.2 on protocol 4、Studio 0.4.8 source candidate on Linux x86_64 with Chrome and the native LeseLang 0.5.3 worker on protocol 4。边界：The official Node operation host requests v2 diagnostics only for the configured source pin.；A located diagnostic provides a half-open byte range and a UTF-16 selection for the submitted source. A reason-only failure cannot move the caret.；A stale reply cannot select a new draft. The SDK version does not imply the version of a custom worker. Compilation grants no author writes.。

下一步：Recheck diagnostic parity when introducing another execution adapter.

<a id="runtime.checkpoint_progress"></a>
### Save and resume a platformer checkpoint

`runtime.checkpoint_progress` · 运行后端与演进 · 源码交付

入口：Saved course → companion starter and named binding → map two inputs → download profile → save → reopen → Continue

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Saved course profile and input readiness**；Resolve one saved course and character, a stable slot, two selected keys and two distinct actions from a captured assembly directory\. | 4 / 4 / 3 / 3 | [docs/test-results/checkpoint-progress/README\.md](../docs/test-results/checkpoint-progress/README.md)、[docs/test-results/checkpoint-progress/editor\.json](../docs/test-results/checkpoint-progress/editor.json)、[docs/test-results/checkpoint-progress/verification\.json](../docs/test-results/checkpoint-progress/verification.json) |
| 执行后端 | **Hosted checkpoint companion for an existing course**；Use the optional progress port and restart overlay to save an active checkpoint and continue once from the next startup\. | 4 / 4 / 3 / 3 | [docs/test-results/checkpoint-progress/README\.md](../docs/test-results/checkpoint-progress/README.md)、[docs/test-results/checkpoint-progress/editor\.json](../docs/test-results/checkpoint-progress/editor.json)、[docs/test-results/checkpoint-progress/verification\.json](../docs/test-results/checkpoint-progress/verification.json) |
| 本机服务与适配 | **Read the saved checkpoint plan through Lese**；Use studio\.behavior\.checkpoint\.plan with studio\.world\.read and a current saved assembly\. This operation returns a suggested profile without granting a slot\. | 4 / 4 / 3 / 3 | [docs/test-results/checkpoint-progress/README\.md](../docs/test-results/checkpoint-progress/README.md)、[docs/test-results/checkpoint-progress/editor\.json](../docs/test-results/checkpoint-progress/editor.json)、[docs/test-results/checkpoint-progress/verification\.json](../docs/test-results/checkpoint-progress/verification.json) |
| 交互与渲染 | **Connect checkpoint inputs and download the proposed grant**；Keep actor and assembly selection explicit, recheck the source and named field, fill the draft and download a separate profile\. | 4 / 4 / 3 / 3 | [docs/test-results/checkpoint-progress/README\.md](../docs/test-results/checkpoint-progress/README.md)、[docs/test-results/checkpoint-progress/editor\.json](../docs/test-results/checkpoint-progress/editor.json)、[docs/test-results/checkpoint-progress/verification\.json](../docs/test-results/checkpoint-progress/verification.json) |

平台：Linux x86_64 source editor, Node CLI and hosted Godot 4.7.2、LeseLang 0.5.1 Rust worker for World plans and optional slot inspection。边界：A saved gravity character and one recognized course in the selected assembly own the two suggested keys. The profile contains no player data.；Continue consumes the startup values via the existing course restart. Activation and an optional fall count survive a successful save. Physics and health are outside this profile.；Only a trusted interactive launch grants access to one slot. Ordinary Run and the standalone Linux player remain session-only.。

下一步：Exercise the dedicated playtest slot, transfer and interruption recovery on an installed candidate.

<a id="storage.progress_transfer"></a>
### Transfer one player slot between local installations

`storage.progress_transfer` · 运行后端与演进 · 源码交付

入口：Inspect a committed save → export a new file → review differences → confirm the target → apply once → inspect → relaunch

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Portable selected values and deterministic import plans**；Validate the canonical bounded transfer and classify a destination as create, replace, unchanged or blocked\. Compute added, removed, changed and unchanged keys\. | 4 / 4 / 3 / 3 | [docs/test-results/progress-transfer/README\.md](../docs/test-results/progress-transfer/README.md)、[docs/test-results/progress-transfer/verification\.json\.gz](../docs/test-results/progress-transfer/verification.json.gz)、[docs/test-results/progress-transfer/focused\.tap\.gz](../docs/test-results/progress-transfer/focused.tap.gz) |
| 存储与事务 | **Explicit transfer publication and slot ownership**；Export an expected revision to a new file only\. Verify the transfer and recipient under separate ownership, require confirmation for replacement and reuse the ordinary save transaction\. | 4 / 4 / 3 / 3 | [docs/test-results/progress-transfer/README\.md](../docs/test-results/progress-transfer/README.md)、[docs/test-results/progress-transfer/verification\.json\.gz](../docs/test-results/progress-transfer/verification.json.gz)、[docs/test-results/progress-transfer/focused\.tap\.gz](../docs/test-results/progress-transfer/focused.tap.gz) |
| 本机服务与适配 | **Observe slot export and import plans through Lese**；Compute the prospective export digest and a redacted diff against a host-bound file\. Recheck both the selected file and the receiving snapshot\. | 4 / 4 / 3 / 3 | [docs/test-results/progress-transfer/README\.md](../docs/test-results/progress-transfer/README.md)、[docs/test-results/progress-transfer/verification\.json\.gz](../docs/test-results/progress-transfer/verification.json.gz)、[docs/test-results/progress-transfer/focused\.tap\.gz](../docs/test-results/progress-transfer/focused.tap.gz) |

平台：Linux x86_64 source CLI with local file publication and a cooperating slot store、Hosted Godot 4.7.2 and Rust LeseLang 0.5.1。边界：A transfer includes a complete selected profile, source revision and generation, scalar values and checksum. It contains no author content, paths, host locks or launch grant.；Only compatible profiles can import. A reviewed replacement also needs the current recipient revision. Identical content preserves the local generation.；The local destination owns commit, journal and recovery. CLI publication is explicit. The VM reads only plans and uses a host-bound file.；Both games continued at separate local roots and after explicit recovery. A local transfer exercises neither public distribution nor standalone storage.。

下一步：Exercise the dedicated playtest slot, transfer and interruption recovery on an installed candidate.

<a id="runtime.editor_progress"></a>
### Review an isolated playtest slot and resume a saved game in the editor

`runtime.editor_progress` · 运行后端与演进 · 源码交付

入口：Select a verified Godot assembly → choose a profile → review slot → launch once → save → stop → review again → continue

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Reviewed slot and terminal save summaries**；Define strict profile, slot review, single-use launch and observation data\. Preserve commit order and separate confirmed saves from run status\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-progress/README\.md](../docs/test-results/editor-progress/README.md)、[docs/test-results/editor-progress/verification\.json\.gz](../docs/test-results/editor-progress/verification.json.gz)、[docs/test-results/editor-progress/focused\.tap\.gz](../docs/test-results/editor-progress/focused.tap.gz) |
| 本机服务与适配 | **Own one preview selection and pin the slot on open**；Validate the selected build, choose a host-owned directory, pin missing or ready revision and route live receipts through the existing task owner\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-progress/README\.md](../docs/test-results/editor-progress/README.md)、[docs/test-results/editor-progress/verification\.json\.gz](../docs/test-results/editor-progress/verification.json.gz)、[docs/test-results/editor-progress/focused\.tap\.gz](../docs/test-results/editor-progress/focused.tap.gz) |
| 交互与渲染 | **Opt in to a save-enabled preview**；Separate file choice, slot review and launch\. Reset approval when the selection or job changes\. Keep live results visible when the panel is collapsed\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-progress/README\.md](../docs/test-results/editor-progress/README.md)、[docs/test-results/editor-progress/verification\.json\.gz](../docs/test-results/editor-progress/verification.json.gz)、[docs/test-results/editor-progress/focused\.tap\.gz](../docs/test-results/editor-progress/focused.tap.gz) |
| 本机服务与适配 | **Read a hosted save result with Lese**；Expose studio\.task\.progress\(job\_id\) with the existing host task read grant\. Return slot identity, revisions and receipt counts from the selected task\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-progress/README\.md](../docs/test-results/editor-progress/README.md)、[docs/test-results/editor-progress/verification\.json\.gz](../docs/test-results/editor-progress/verification.json.gz)、[docs/test-results/editor-progress/focused\.tap\.gz](../docs/test-results/editor-progress/focused.tap.gz) |

平台：Linux x86_64 source editor, loopback host and Godot 4.7.2、LeseLang 0.5.1 Rust VM task observation。边界：The selected build, snapshot, game, assembly and profile must match. Studio owns the preview root and checks the slot revision again when starting.；The reviewed window is limited to five minutes. Ordinary runs, extended playtests, headless checks and standalone players have no access to the slot.；The game requests saves. Host-task observers read identity, status and counters with no field values, file selection, launch or write authority.；Two independent source-editor workflows used a software display. Installed candidate, human input timing and standalone persistence are separate.。

下一步：Exercise the dedicated playtest slot, transfer and interruption recovery on an installed candidate.

<a id="storage.editor_transfer"></a>
### Send and return a reviewed playtest save across Studio installations

`storage.editor_transfer` · 运行后端与演进 · 源码交付

入口：Review slot → export a committed save → compare in another Studio → import → keep playing → review the return file → replace explicitly

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Compare a transfer with a selected Studio slot**；Check strict transfer requests and responses, show only the changed field groups and bind receipts to the selected build, source and destination\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-transfer/README\.md](../docs/test-results/editor-transfer/README.md)、[docs/test-results/editor-transfer/verification\.json\.gz](../docs/test-results/editor-transfer/verification.json.gz)、[docs/test-results/editor-transfer/focused\.tap\.gz](../docs/test-results/editor-transfer/focused.tap.gz) |
| 本机服务与适配 | **Consume a single reviewed playtest import**；A single private review binds the selected frozen project, file and live target\. Recheck both before a conditional save\. Consume the import once, even after an uncertain result\. Resolve the reviewed file again before a bounded private handoff\. The webview supplies neither filename nor file bytes\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-transfer/README\.md](../docs/test-results/editor-transfer/README.md)、[docs/test-results/editor-transfer/verification\.json\.gz](../docs/test-results/editor-transfer/verification.json.gz)、[docs/test-results/editor-transfer/focused\.tap\.gz](../docs/test-results/editor-transfer/focused.tap.gz) |
| 交互与渲染 | **Export, review and replace a Studio test save**；Verify downloads, re-read both inputs on apply, compare local and source versions and require an explicit replacement confirmation\. Distinguish native save, refusal, cancellation, failure and unknown\. Leave the destination choice with the user\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-transfer/README\.md](../docs/test-results/editor-transfer/README.md)、[docs/test-results/editor-transfer/verification\.json\.gz](../docs/test-results/editor-transfer/verification.json.gz)、[docs/test-results/editor-transfer/focused\.tap\.gz](../docs/test-results/editor-transfer/focused.tap.gz) |
| 本机服务与适配 | **Observe a preview transfer with the Rust VM**；Bind two typed export and import plan reads to one active Studio review under studio\.progress\.preview\.read\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-transfer/README\.md](../docs/test-results/editor-transfer/README.md)、[docs/test-results/editor-transfer/verification\.json\.gz](../docs/test-results/editor-transfer/verification.json.gz)、[docs/test-results/editor-transfer/focused\.tap\.gz](../docs/test-results/editor-transfer/focused.tap.gz) |
| 桌面宿主 | **Save a verified playtest transfer with the Linux file chooser**；Verify the bounded handoff, suggested name and digest\. Protect author files, external resources and slot data\. Publish through the native chooser\. | 4 / 4 / 3 / 3 | [docs/test-results/desktop-progress/README\.md](../docs/test-results/desktop-progress/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux x86_64 local source editor and Godot 4.7.2、LeseLang 0.5.1 Rust VM plan reads。边界：Only the selected frozen project and a compatible Studio preview profile can participate. Empty and ready slots have distinct decisions.；Downloads contain plaintext. Confirm the digest and origin separately. A replacement discards the previous field set and requires its exact local revision.；The separate preview-transfer registry has two plan reads. It has no access to paths, raw data, mutation or gameplay dispatch.；CLI player data, standalone ZIPs and workspace packages remain separate. No installation was modified.；Linux WebKit receives an explicit result from its native file picker. The web download path can only confirm a request. If the result is lost, check the destination before another gesture.。

下一步：Exercise the dedicated playtest slot, transfer and interruption recovery on an installed candidate.

<a id="storage.editor_recovery"></a>
### Resume or acknowledge an interrupted Studio playtest save

`storage.editor_recovery` · 运行后端与演进 · 源码交付

入口：Inspect blocked playtest slot → review verified save → defer or confirm → review again → export or resume

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Validate a playtest recovery proposal and its outcome**；Pin the decision to a specific identity, candidate revision, generation and transaction evidence\. Accept only a matching acknowledgment or publication receipt\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-recovery/README\.md](../docs/test-results/editor-recovery/README.md)、[docs/test-results/editor-recovery/verification\.json\.gz](../docs/test-results/editor-recovery/verification.json.gz)、[docs/test-results/editor-recovery/focused\.tap\.gz](../docs/test-results/editor-recovery/focused.tap.gz) |
| 本机服务与适配 | **Consume a single interrupted playtest decision**；Review only store-owned interrupted writes\. Revalidate on use and consume each approval once while tracking pending work\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-recovery/README\.md](../docs/test-results/editor-recovery/README.md)、[docs/test-results/editor-recovery/verification\.json\.gz](../docs/test-results/editor-recovery/verification.json.gz)、[docs/test-results/editor-recovery/focused\.tap\.gz](../docs/test-results/editor-recovery/focused.tap.gz) |
| 交互与渲染 | **Choose whether to restore or acknowledge a playtest save**；Show which action is available, expose complete transaction details on demand and require confirmation before changing the slot\. Defer without editing the candidate\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-recovery/README\.md](../docs/test-results/editor-recovery/README.md)、[docs/test-results/editor-recovery/verification\.json\.gz](../docs/test-results/editor-recovery/verification.json.gz)、[docs/test-results/editor-recovery/focused\.tap\.gz](../docs/test-results/editor-recovery/focused.tap.gz) |
| 本机服务与适配 | **Inspect the reviewed recovery decision with the Rust VM**；Bind studio\.progress\.recovery\.review to the current preview-recovery selection with a dedicated read grant\. | 4 / 4 / 3 / 3 | [docs/test-results/editor-recovery/README\.md](../docs/test-results/editor-recovery/README.md)、[docs/test-results/editor-recovery/verification\.json\.gz](../docs/test-results/editor-recovery/verification.json.gz)、[docs/test-results/editor-recovery/focused\.tap\.gz](../docs/test-results/editor-recovery/focused.tap.gz) |

平台：Linux x86_64 local source editor and Godot 4.7.2、LeseLang 0.5.1 Rust VM inspection。边界：Recovery requires the same profile, reviewed build and interrupted Studio save. Active writers and uncertain ownership stay blocked.；Publication can replace the last save. Acknowledgment only completes the transaction. Neither happens automatically.；The preview-recovery registry exposes one typed query for an existing proposal. It cannot confirm or read the game values.；No repair of arbitrary files, user installation, general player storage or standalone ZIPs.。

下一步：Repeat interruption, review and resume on the desktop candidate alongside the installed authoring gates.

<a id="behavior.action_state_values"></a>
### Set individual shared values for retry or restart actions

`behavior.action_state_values` · 创作与工程 · 源码交付

入口：Select the saved starter → edit health, score or flags → apply to parameters → review the behavior → save → reopen

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Source-preserving reset value edits**；Parse one valid action fragment and splice only the affected nested values, using the same bounds as assembly review\. | 4 / 4 / 4 / 3 | [docs/test-results/behavior-state/README\.md](../docs/test-results/behavior-state/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **State rows in the new and saved behavior editors**；Keep pending table input separate from binding review\. Apply, discard, restore focus and retire stale approvals while retaining the draft\. | 4 / 4 / 4 / 3 | [docs/test-results/behavior-state/README\.md](../docs/test-results/behavior-state/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 本机服务与适配 | **Read or edit a local reset fragment with a saved script identity**；Offer one read and three pure operations in behavior-state\. Require a current World and an exact registered starter\. No proposals\. | 4 / 4 / 4 / 3 | [docs/test-results/behavior-state/README\.md](../docs/test-results/behavior-state/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux source editor, Chrome, English/Japanese/Chinese、Native Lese 0.5.1, Godot 4.7.2 on a virtual display。边界：Exact action retry and restart starters. Menu buttons keep their own editor and ownership.；Up to 16 keys and 4,096 bytes for the inner object. Lese also bounds each complete string independently. Publication belongs to the reviewed parent.。

下一步：Repeat with installed input devices, assistive technology and a migrated project.

<a id="authoring.input_map_rebind"></a>
### Replace one key in a registered input map

`authoring.input_map_rebind` · 创作与工程 · 源码交付

入口：Inspect the current key and shared uses → replace one binding → review → save → rebuild → test both keys

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Input-map source and reviewed binding identity**；Validate the complete map, find one action and key and preserve the exact surrounding JSON\. Check the projected source and exact field receipt\. | 4 / 4 / 4 / 3 | [docs/test-results/input-rebind/README\.md](../docs/test-results/input-rebind/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Physical key choice and review in two editors**；Select a key to replace, inspect sharing and preserve a draft until ordinary Save\. The console reviews the explicit field and reports a verified rejection or an uncertain result separately\. | 4 / 4 / 4 / 3 | [docs/test-results/input-rebind/README\.md](../docs/test-results/input-rebind/README.md)、[docs/test-results/input-action-add/README\.md](../docs/test-results/input-action-add/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 本机服务与适配 | **Input map observations and one approved field replacement**；Offer ordered action and key inspection, reverse usage, pure preview and a separately granted proposal over a saved World\. | 4 / 4 / 4 / 3 | [docs/test-results/input-rebind/README\.md](../docs/test-results/input-rebind/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux source editor, Chrome in English/Japanese/Chinese、Native Lese 0.5.1, Godot 4.7.2 on a virtual display。边界：One physical key on one existing action. The form edits the source draft. The separately authorized Lese route publishes one registered field.；No assembly edit, command to launch a build, unattended approval or runtime rebinding. Shared keys across actions are reported and allowed.。

下一步：Recheck with installed builds, real keyboards and assistive input.

<a id="authoring.input_map_create"></a>
### Create a separate project keyboard input map

`authoring.input_map_create` · 创作与工程 · 源码交付

入口：Check available types and keys → compose actions → review the new map → save and reopen by ID → separately select and play

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Shared input map creation and review checks**；Require a fresh registered path and project type\. Validate actions, key names and the canonical source\. Compare the approved registration and content with the receipt\. | 4 / 4 / 4 / 3 | [docs/test-results/input-map-creation/README\.md](../docs/test-results/input-map-creation/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Input map creation and separate assembly selection**；Retain the assembly draft through ordinary creation or inspect a new registration in the Lese console\. Keep the review visible after language changes\. | 4 / 4 / 4 / 3 | [docs/test-results/input-map-creation/README\.md](../docs/test-results/input-map-creation/README.md)、[docs/test-results/input-action-add/README\.md](../docs/test-results/input-action-add/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 本机服务与适配 | **Read saved creation settings and stage a new keyboard map**；Bind one native VM run to saved types and physical keys\. Only an explicit grant can stage a registered object\.create with a host-assigned identity\. | 4 / 4 / 4 / 3 | [docs/test-results/input-map-creation/README\.md](../docs/test-results/input-map-creation/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux source editor, Chrome in English/Japanese/Chinese、Native Lese 0.5.1 and Godot 4.7.2 on a virtual display。边界：Exactly one new registered map. No implicit replacement, scene edit or assembly change.；Explicit review by token on the Lese route. Application and game launch remain separate operations.。

下一步：Validate a second layout in the installed desktop editor and on hardware.

<a id="authoring.assembly_input"></a>
### Select or unlink a saved assembly input map

`authoring.assembly_input` · 创作与工程 · 源码交付

入口：Find the assembly and map → compare versions and source → select, switch or clear → save → reopen

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Source-preserving assembly changes**；Patch the required assembly members with exact source locations and validate the resulting model\. Reconstruct a map-only edit and verify the complete save receipt\. | 4 / 4 / 4 / 3 | [docs/test-results/assembly-input/README\.md](../docs/test-results/assembly-input/README.md)、[docs/test-results/assembly-input-impact/README\.md](../docs/test-results/assembly-input-impact/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 交互与渲染 | **Separate link and unlink reviews**；The assembly form selects the layout\. The console offers separate explicit set and clear examples with old and new identities and complete before and after text\. | 4 / 4 / 4 / 3 | [docs/test-results/assembly-input/README\.md](../docs/test-results/assembly-input/README.md)、[docs/test-results/assembly-input-impact/README\.md](../docs/test-results/assembly-input-impact/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 本机服务与适配 | **Saved assembly input selection with a single-use proposal**；Check registered paths, content digests and World revisions before staging a single versioned assembly-save\. Require independent authority and a fresh World to dispatch\. | 4 / 4 / 4 / 3 | [docs/test-results/assembly-input/README\.md](../docs/test-results/assembly-input/README.md)、[docs/test-results/assembly-input-impact/README\.md](../docs/test-results/assembly-input-impact/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |

平台：Linux source editor, Chrome in English/Japanese/Chinese、Native Lese 0.5.1 on Linux。边界：Console scope changes only inputMapId and the necessary schema version on a valid saved assembly. Both maps stay registered.；No scene, resource, launch, build or general document write grant. An unconfirmed write consumes the approval.。

下一步：Repeat switching and unlinking on the installed candidate.

<a id="authoring.input_impact"></a>
### Compare shortcut changes and repair blocked checkpoint controls

`authoring.input_impact` · 创作与工程 · 源码交付

入口：Review a saved layout change → read missing keys and known uses → open the competing key → repair → review the original target

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Project action usage and map differences**；Compare two validated layouts, identify used shortcuts and locate the conflicting assignment for checkpoint controls\. | 4 / 4 / 4 / 3 | [docs/test-results/assembly-input-impact/README\.md](../docs/test-results/assembly-input-impact/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 本机服务与适配 | **Saved assembly input inspection**；Validate assembly, World and map versions before providing a pure comparison to the form, CLI and Lese\. Page through change rows under the existing read grant\. | 4 / 4 / 4 / 3 | [docs/test-results/assembly-input-impact/README\.md](../docs/test-results/assembly-input-impact/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Key impact in assembly review and proposal confirmation**；Show competing keys and known action uses before saving\. Keep a verified diagnostic return associated with its source\. | 4 / 4 / 4 / 3 | [docs/test-results/assembly-input-impact/README\.md](../docs/test-results/assembly-input-impact/README.md)、[docs/test-results/input-action-add/README\.md](../docs/test-results/input-action-add/README.md)、[docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md) |

平台：Linux source editor in Chrome、Native Lese 0.5.1 on Linux。边界：Known starter scripts in the saved scene plan. A missing plan cannot prove zero uses. A shared checkpoint key disables the pair. No user script execution.；The read grants no write authority. One reviewed input change or ordinary source save precedes a new plan.。

下一步：Repeat warning and return checks on the next installed candidate.

<a id="authoring.input_map_action"></a>
### Append an action to a saved keyboard layout

`authoring.input_map_action` · 创作与工程 · 源码交付

入口：Open the missing-action diagnostic or a Lese suggestion → review the source → save once → recheck the assembly → relaunch

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Action suggestions and source-bound additions**；Inspect key ownership and preserve existing source bytes when adding an action\. | 4 / 4 / 4 / 3 | [docs/test-results/input-action-add/README\.md](../docs/test-results/input-action-add/README.md)、[docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 本机服务与适配 | **One-action publication from a saved layout**；Allow a dedicated Lese scope to inspect or propose one append\. Recheck source identity and authority inside the document save\. | 4 / 4 / 4 / 3 | [docs/test-results/input-action-add/README\.md](../docs/test-results/input-action-add/README.md)、[docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |
| 交互与渲染 | **Missing-action source shortcut and console review**；Open the saved warning in the ordinary form, review both sources and return to the original build target after save\. | 4 / 4 / 4 / 3 | [docs/test-results/input-action-add/README\.md](../docs/test-results/input-action-add/README.md)、[docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md) |

平台：Linux source editor in Chrome、Native Lese 0.5.1 on Linux、Godot 4.7.2 on isolated X displays。边界：The reviewed operation appends one action with one physical key. It leaves every previous action in place.；Only exact checkpoint warnings prefill the ordinary editor. Suggestions use saved bindings. No script execution during inspection.。

下一步：Repeat action creation and key edits on a desktop candidate.

<a id="authoring.input_map_bindings"></a>
### Edit the keys of an existing action

`authoring.input_map_bindings` · 创作与工程 · 源码交付

入口：Select an action or follow the exact conflicting key → review one addition or removal → save → recheck and try both keys

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **One-key change and source preservation**；Plan a key addition or removal, locate a secondary conflict and retain the rest of the saved text\. | 4 / 4 / 4 / 3 | [docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 本机服务与适配 | **Saved key inspection and publication**；Inspect or preview in a read scope and publish one reconstructed change with an independent grant\. | 4 / 4 / 4 / 3 | [docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Key review in the form and console**；Open a scoped draft, hold World entry during index replacement and recheck the original target on save\. | 4 / 4 / 4 / 3 | [docs/test-results/input-key-bindings/README\.md](../docs/test-results/input-key-bindings/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux source editor in Chrome、Native Lese 0.5.1 on Linux、Godot 4.7.2 on isolated X displays。边界：Review one key in a saved action with one to sixteen keys. Protect the last key and other actions.；Only an exact conflicting secondary key can prefill a removal. The game decides which keys to display in its own prompts.。

下一步：Verify the same source and console handoff in the desktop editor.

<a id="runtime.progress_profile"></a>
### Draft a game save profile

`runtime.progress_profile` · 创作与工程 · 源码交付

入口：Choose a frozen assembly in the editor or a saved assembly in Lese → select a slot and fields → review the profile

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Shared profile draft**；Validate identity, slot, version and a unique list of case-sensitive shared state keys\. | 4 / 4 / 4 / 3 | [docs/test-results/progress-profile/README\.md](../docs/test-results/progress-profile/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 本机服务与适配 | **Saved and verified assembly identity**；Read a saved assembly through a source-bound handler or expose an immutable game ID on the matched preview build\. | 4 / 4 / 4 / 3 | [docs/test-results/progress-profile/README\.md](../docs/test-results/progress-profile/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |
| 交互与渲染 | **Save profile in the form and console**；Retain an in-memory draft and require a fresh slot review after any change\. | 4 / 4 / 4 / 3 | [docs/test-results/progress-profile/README\.md](../docs/test-results/progress-profile/README.md)、[docs/RELEASE\_0\.4\.3\.md](../docs/RELEASE_0.4.3.md)、[docs/test-results/release-0\.4\.3/source-membership\.json](../docs/test-results/release-0.4.3/source-membership.json) |

平台：Linux source editor in Chrome、Native Lese 0.5.1 on Linux。边界：A profile describes identity and allowed fields. It grants no access to a slot and schedules no task.；UI identity comes from the verified build. The read operation uses a saved World and assembly revision.。

下一步：Verify the form and a saved-assembly query on a desktop candidate.

<a id="studio.leselang_field_draft"></a>
### Review a provider-independent suggestion for one saved property

`studio.leselang_field_draft` · 创作与工程 · 源码交付

入口：World and objects → edit one property → review a Lese suggestion → use in draft → preview → apply → verify the source

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Lese model requests and task limits**；Copy bounded message cards and final replies, stop on incomplete streams, and track the optional read and compiler correction\. Report bounded usage on a terminal stop without forwarding any program\. | 4 / 4 / 4 / 3 | [docs/test-results/lese-harness/responses\.md](../docs/test-results/lese-harness/responses.md)、[docs/test-results/lese-harness/README\.md](../docs/test-results/lese-harness/README.md)、[docs/test-results/lese-harness/adapter\.md](../docs/test-results/lese-harness/adapter.md) |
| 可移植 JS 语义 | **Property visit, typed decisions and handoff**；Bind a saved target, expose three draft operations and a separately granted read, recheck the selection and hand over one scalar\. Describe accepted boolean strings on switch cards without granting access to their saved value\. | 4 / 4 / 4 / 3 | [docs/test-results/lese-harness/responses\.md](../docs/test-results/lese-harness/responses.md)、[docs/test-results/lese-harness/checks\.json](../docs/test-results/lese-harness/checks.json)、[docs/test-results/lese-harness/portable\.md](../docs/test-results/lese-harness/portable.md) |
| 本机服务与适配 | **Local Lese draft inspection and CLI replay**；Admit one visit, check the host grant, seal one intent, validate one World preview and return a local review without issuing an application ID\. A separately injected Node driver can relay card messages to Responses and return one text or a typed stop\. | 4 / 4 / 4 / 3 | [docs/test-results/lese-harness/responses\.md](../docs/test-results/lese-harness/responses.md)、[docs/test-results/lese-harness/README\.md](../docs/test-results/lese-harness/README.md)、[docs/test-results/lese-harness/checks\.json](../docs/test-results/lese-harness/checks.json) |
| 交互与渲染 | **Field suggestions inside World and objects**；Show the action card, request limit, local program, original value and suggestion\. An explicit handoff fills the ordinary editor\. Keep failed manual replies editable, select compiler errors and highlight changes\. Draft recovery and a separately confirmed inverse stay with the author\. Keyboard users can compare saved, proposed and draft values and keep their place when resizing the panel\. A connected host can identify the model before a request and show metered turns and stop reasons\. | 4 / 4 / 4 / 3 | [docs/test-results/lese-harness/responses\.md](../docs/test-results/lese-harness/responses.md)、[docs/test-results/lese-harness/README\.md](../docs/test-results/lese-harness/README.md)、[docs/test-results/lese-harness/checks\.json](../docs/test-results/lese-harness/checks.json) |

平台：Linux source editor and CLI with LeseLang 0.5.1、Local browser with manual replies or a host-supplied offline adapter、Working tree after 0.4.3 · Node host with opt-in Responses adapter on synthetic projects、Studio 0.4.7 source candidate on Linux x86_64, Chrome and native LeseLang 0.5.2 on protocol 4、Studio 0.4.8 source candidate on Linux x86_64 with Chrome and the native LeseLang 0.5.3 worker on protocol 4。边界：A local inspector binds the object and its revisions. The model port receives a limited action card and a cancellation signal.；One optional read and one optional compiler correction can add at most two calls. No unknown outcome permits an automatic retry.；One verified receipt permits a review. Adoption returns text to the original draft. Publication requires an ordinary preview, explicit apply and a fresh read.；The default editor uses local replies. A trusted host can supply one model and a display label. No project-selected driver, autonomous publication, project-wide model access or persistent session.；The author can reset and restore a draft locally. Only one acknowledged single-field save in the open World can offer an exact, separately confirmed inverse.；The host can report token counts on a stopped turn. A stop conveys no program and authorizes no repair or automatic retry.。

下一步：Verify destination, permission, spending limits across restarts and source readback before exposing an external provider in an installed editor.

<a id="studio.leselang_assistant"></a>
### Discuss a creative goal and review one selected field in the assistant

`studio.leselang_assistant` · 创作与工程 · 源码交付

入口：AI assistant → ask or quote one exchange → choose a field → review → hand text to the author

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Assistant turn, quote and ownership**；Bound one explicit quote, track separate turns and permissions, retire late completions and consume a field offer before reinspection\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/assistant\.md](../docs/test-results/lese-harness/assistant.md)、[docs/test-results/lese-harness/assistant\.json](../docs/test-results/lese-harness/assistant.json)、[docs/RELEASE\_0\.4\.4\.md](../docs/RELEASE_0.4.4.md) |
| 本机服务与适配 | **Discussion inspector and local CLI**；Verify one reply with a disposable Rust VM visit, check live permission and refuse World operations or publication\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/assistant\.md](../docs/test-results/lese-harness/assistant.md)、[docs/test-results/lese-harness/assistant\.json](../docs/test-results/lese-harness/assistant.json)、[docs/RELEASE\_0\.4\.4\.md](../docs/RELEASE_0.4.4.md) |
| 桌面宿主 | **Optional private desktop session driver**；Attach one process-owned driver, validate the complete card and origin, reserve identifier and capacity before dispatch, and retain the physical slot through disconnect\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/assistant\.md](../docs/test-results/lese-harness/assistant.md)、[docs/test-results/lese-harness/assistant\.json](../docs/test-results/lese-harness/assistant.json)、[docs/RELEASE\_0\.4\.4\.md](../docs/RELEASE_0.4.4.md) |
| 交互与渲染 | **Assistant dialog and selected field handoff**；Show the destination, grants, input feedback and checked answer\. Keep discussion separate from unsaved text\. Only the selected field can receive the reviewed value\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/assistant\.md](../docs/test-results/lese-harness/assistant.md)、[docs/test-results/lese-harness/assistant\.json](../docs/test-results/lese-harness/assistant.json)、[docs/test-results/lese-harness/assistant-discussion\.png](../docs/test-results/lese-harness/assistant-discussion.png) |
| 桌面宿主 | **Assistant provider catalog and request routing**；Resolve qualified IDs inside the host, pin one driver for a turn and reserve a shared slot for desktop requests\. An unresolved request cannot authorize a retry\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/workload\.md](../docs/test-results/lese-harness/workload.md)、[docs/test-results/lese-harness/workload\.json](../docs/test-results/lese-harness/workload.json)、[docs/RELEASE\_0\.4\.4\.md](../docs/RELEASE_0.4.4.md) |

平台：Linux source checkout with LeseLang 0.5.1 and Chrome、CLI discussion without opening a project、Private desktop HTTP session in Chrome, with an explicitly supplied host driver、Studio 0.4.7 source candidate on Linux x86_64, Chrome and native LeseLang 0.5.2 on protocol 4、Studio 0.4.8 source candidate on Linux x86_64 with Chrome and the native LeseLang 0.5.3 worker on protocol 4。边界：Discussion accepts a goal and one explicitly selected pair of plain texts. Its single reply operation has no World access or publication rights.；Field visits have separate history and grants. Author selection binds one saved field. A fresh check precedes a single handoff to the existing property editor.；Default startup uses manual replay. A private driver may handle one request at a time. Stop retires local authority immediately. A lost result cannot authorize a retry.；An in-memory request ceiling survives page reloads within one attached host. No installed provider settings, durable budget, persistent chat history or automatic publication.；A host catalog can supply several models. Each turn is pinned to one qualified choice. Changing the choice clears the quote, grants and unclaimed review. The default host has no catalog.。

下一步：Verify host consent, credential and budget management across restarts before enabling a paid provider in a distributed build.

<a id="studio.leselang_workload"></a>
### Fill selected template fields with a reusable Lese program

`studio.leselang_workload` · 创作与工程 · 源码交付

入口：Fields → Fill with assistant → select rows → check a program → review differences → accept or undo → author save and reopen

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Template slots, local arguments and candidate validation**；Bind stable slots, check capabilities, reparse original and candidate bytes and release one reviewed batch to the current editor\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/workload\.md](../docs/test-results/lese-harness/workload.md)、[docs/test-results/lese-harness/workload\.json](../docs/test-results/lese-harness/workload.json)、[docs/RELEASE\_0\.4\.4\.md](../docs/RELEASE_0.4.4.md) |
| 本机服务与适配 | **Local template VM and CLI**；Build a fresh operation signature and check the selected input policy, typed output and single VM receipt\. The CLI checks a source and layout revision\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/workload\.md](../docs/test-results/lese-harness/workload.md)、[docs/test-results/lese-harness/workload\.json](../docs/test-results/lese-harness/workload.json)、[docs/RELEASE\_0\.4\.4\.md](../docs/RELEASE_0.4.4.md) |
| 交互与渲染 | **Field selection, comparison and batch undo**；Display selected fields and current values, compare a verified batch and return it to Fields\. Preserve unrelated edits on undo and withdraw stale reviews\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/workload\.md](../docs/test-results/lese-harness/workload.md)、[docs/test-results/lese-harness/workload\.json](../docs/test-results/lese-harness/workload.json)、[docs/test-results/lese-harness/workload-outline-fields\.png](../docs/test-results/lese-harness/workload-outline-fields.png) |

平台：Linux source checkout, Chrome 159 and the local LeseLang 0.5.1 Rust worker、CLI inspection and review of a document with an optional project root、Studio 0.4.7 source candidate on Linux x86_64, Chrome and native LeseLang 0.5.2 on protocol 4、Studio 0.4.8 source candidate on Linux x86_64 with Chrome and the native LeseLang 0.5.3 worker on protocol 4。边界：Bind one to eight existing scalar fields or short sections in source order. The card contains their descriptors and the goal. A separate grant passes values to the local worker.；The only VM operation returns a private receipt. The parser must preserve the layout and every unselected value. Existing files must still match the read source.；The editor can take a reviewed batch once. Authors keep control of edits, undo and normal saving. The CLI ends at review.；No media binding, structural editing, automatic file writes, installed host or paid provider trial in this workflow.；Source 0.4.6. Local CLI replay accepts --preserve with selected slot names. The VM still returns every output. The inspector verifies the resulting draft with the current protected values.。

下一步：Validate additional workload types against their actual editor constraints and confirm the same handoff and readback before adding new operations.

<a id="studio.leselang_field_rule"></a>
### Preview a local Lese rule as the author edits

`studio.leselang_field_rule` · 创作与工程 · 源码交付

入口：Fields → Fill with assistant → allow local arguments → verify a program → start live preview → edit → review or keep → save and reopen

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Live rule owner and current draft inspection**；Bind a verified rule to one field editor, retire stale reviews and check the entire current draft before a single handoff\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/field-rule\.md](../docs/test-results/lese-harness/field-rule.md)、[docs/test-results/lese-harness/field-rule\.json](../docs/test-results/lese-harness/field-rule.json)、[docs/RELEASE\_0\.4\.5\.md](../docs/RELEASE_0.4.5.md) |
| 本机服务与适配 | **Local template VM and CLI**；Offer keep alongside fill only for granted local inputs, verify one typed receipt and share inspection with the CLI\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/field-rule\.md](../docs/test-results/lese-harness/field-rule.md)、[docs/test-results/lese-harness/field-rule\.json](../docs/test-results/lese-harness/field-rule.json)、[docs/RELEASE\_0\.4\.5\.md](../docs/RELEASE_0.4.5.md) |
| 交互与渲染 | **Field editor rule preview, comparison and takeover**；Show selected slots, program, keep reason or changed rows\. Return accepted values to the existing draft and its undo path\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/field-rule\.md](../docs/test-results/lese-harness/field-rule.md)、[docs/test-results/lese-harness/field-rule\.json](../docs/test-results/lese-harness/field-rule.json)、[docs/test-results/lese-harness/field-rule-preview\.png](../docs/test-results/lese-harness/field-rule-preview.png) |

平台：Linux source checkout with Chrome 159 and the pinned LeseLang 0.5.1 Rust worker、CLI one-shot inspection and replay、Studio 0.4.7 source candidate on Linux x86_64, Chrome and native LeseLang 0.5.2 on protocol 4、Studio 0.4.8 source candidate on Linux x86_64 with Chrome and the native LeseLang 0.5.3 worker on protocol 4。边界：A verified local turn can hand off its source and selected slot identities on explicit request. There is no model connection in a running rule.；One open Fields draft, up to eight scalar slots, one check at a time and 64 checks per binding. Composition waits. A new edit immediately retires the old review.；Each visit verifies one fill or keep receipt. Keep gives a reason without a proposal. Only the author may take a fresh proposal into the current draft.；Saving, leaving Fields and stopping end the binding. A separate explicit action can stage source and selectors for the template editor. No active grant persists.；Source 0.4.6. Pause discards the offer. Resume restarts the same rule on fresh inputs after composition and pending work settle. The original permission and check budget remain in force.。

下一步：Check pause, revised input, protected values and explicit save in an installed desktop window. Project-wide resumption remains a design direction.

<a id="studio.leselang_template_rules"></a>
### Keep a Lese rule on a document type and reuse it across drafts

`studio.leselang_template_rules` · 创作与工程 · 源码交付

入口：Project types and templates → Template rules → write, stage or remap → test with sample values → save type → Fields → review source and grant preview → take or keep → save and reopen

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 工程定义与格式 | **Type-owned program declarations and starter content**；Declare ordered paths, kinds, program text and identity on the document type\. Seed a new verification type in Software design 1\.1\.0\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/template-rules\.md](../docs/test-results/lese-harness/template-rules.md)、[docs/test-results/lese-harness/template-rules\.json](../docs/test-results/lese-harness/template-rules.json)、[docs/test-results/lese-harness/template-rules-desktop\.json](../docs/test-results/lese-harness/template-rules-desktop.json) |
| 可移植 JS 语义 | **Parser paths, local rehearsal and field binding**；Resolve paths by parser identity, check a sample or follow one draft and withdraw stale reviews before handoff\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/template-rules\.md](../docs/test-results/lese-harness/template-rules.md)、[docs/test-results/lese-harness/template-rules\.json](../docs/test-results/lese-harness/template-rules.json)、[docs/test-results/lese-harness/template-rules-desktop\.json](../docs/test-results/lese-harness/template-rules-desktop.json) |
| 本机服务与适配 | **Project publication, CLI replay, preview service and package boundary**；Validate the saved type under its revision, serve scoped fields, separate preview traffic from saves, and offer reviewed CLI execution\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/template-rules\.md](../docs/test-results/lese-harness/template-rules.md)、[docs/test-results/lese-harness/template-rules\.json](../docs/test-results/lese-harness/template-rules.json)、[docs/test-results/lese-harness/template-rules-desktop\.json](../docs/test-results/lese-harness/template-rules-desktop.json) |
| 交互与渲染 | **Template editor and per-document rule review**；Stage a checked program, copy a mapping, locate a compiler diagnostic, compare values, take changes into the draft and undo\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/template-rules\.md](../docs/test-results/lese-harness/template-rules.md)、[docs/test-results/lese-harness/template-rules\.json](../docs/test-results/lese-harness/template-rules.json)、[docs/test-results/lese-harness/template-rules-desktop\.json](../docs/test-results/lese-harness/template-rules-desktop.json) |
| 存储与事务 | **Native validation and portable workspace declarations**；Keep type declarations in isolated projects and full backups without transferring a live grant\. | 4 / 4 / 3 / 3 | [docs/test-results/lese-harness/template-rules\.md](../docs/test-results/lese-harness/template-rules.md)、[docs/test-results/lese-harness/template-rules\.json](../docs/test-results/lese-harness/template-rules.json)、[docs/test-results/lese-harness/template-rules-desktop\.json](../docs/test-results/lese-harness/template-rules-desktop.json) |

平台：Linux source checkout and staged desktop service in Chrome 159 with the LeseLang 0.5.1 Rust worker、Staged Linux Tauri window with WebKitGTK 2.52.6 on a virtual display, two cold restarts and a fresh grant on the copied program、CLI inspection and one local preview on a template or registered document、Desktop archive and mobile storage CLI round trip、Studio 0.4.7 source candidate on Linux x86_64, Chrome and native LeseLang 0.5.2 on protocol 4、Studio 0.4.8 source candidate on Linux x86_64 with Chrome and the native LeseLang 0.5.3 worker on protocol 4。边界：Up to eight declarations per type. Each program reads one to eight ordered text arguments from distinct typed paths. A copied program has an independent mapping. No model, callback or saved permission is required.；The author starts each preview. The local worker can fill the selected fields or return a keep reason. A trial in settings has no adoption or save path. Entering Fields and restoring a backup never run a program.；Recheck owner, saved bytes, active draft, slot kinds and layout before handoff. A temporary limit or missing worker waits for manual retry. A conflicting source or type retires the preview.；Projects and full backups carry declarations. Resource packages omit them. Author adoption, type publication and document saving are separate actions. The staged binary was exercised without installation. No Android device or external model was used.；On 2026-12-29 one of four working-tree browser attempts exceeded the one-pixel anchor limit at 390 px. Focus, caret and the current draft survived. See the independent template-input-anchor check.；Source 0.4.6. The template uses its own ordered slot names when an author protects a field. A second input shift was observed before limiting toolbar transitions. Three source runs and a prepared-service run then met the original limit at every sampled phase.。

下一步：Check on installed WebKit with the same position bound, including a narrow resize during active editing. Recheck current permissions and template changes independently.

<a id="scene.instance_field_edit"></a>
### Edit one Scene2D instance field

`scene.instance_field_edit` · 场景与构建 · 源码交付

入口：Saved scene preview → select an instance → preview a field → apply to source draft → undo or save → check the assembly

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 共享 Rust 核心 | **Instance declaration edit**；Change one declaration in the original text\. Reject ambiguous identities, unsupported edits and oversized results\. | 4 / 4 / 4 / 3 | [docs/test-results/scene-field-edit/parity\.json](../docs/test-results/scene-field-edit/parity.json)、[docs/test-results/scene-field-edit/example\.json](../docs/test-results/scene-field-edit/example.json)、[docs/test-results/scene-field-edit/browser\.json](../docs/test-results/scene-field-edit/browser.json) |
| 可移植 JS 语义 | **Field preview and editor handoff**；Verify saved field ownership, hand a reviewed change to one editor and admit only its own confirmed index refresh on return\. | 4 / 4 / 3 / 3 | [docs/test-results/scene-field-edit/browser\.json](../docs/test-results/scene-field-edit/browser.json)、[docs/test-results/scene-field-edit/desktop\.json](../docs/test-results/scene-field-edit/desktop.json)、[docs/test-results/scene-field-edit/example\.json](../docs/test-results/scene-field-edit/example.json) |
| 交互与渲染 | **Saved instance inspector and native draft**；Display field ownership and before and after values\. Return to the live editor with one undoable change\. Keep Save separate\. | 4 / 4 / 3 / 3 | [docs/test-results/scene-field-edit/browser\.json](../docs/test-results/scene-field-edit/browser.json)、[docs/test-results/scene-field-edit/desktop\.json](../docs/test-results/scene-field-edit/desktop.json)、[docs/test-results/scene-field-edit/README\.md](../docs/test-results/scene-field-edit/README.md) |
| 本机服务与适配 | **World and Lese instance previews**；Expose the shared read under a required saved revision and verify the preview before returning it to a Lese caller\. | 4 / 4 / 3 / 3 | [docs/test-results/scene-field-edit/example\.json](../docs/test-results/scene-field-edit/example.json)、[docs/test-results/scene-field-edit/browser\.json](../docs/test-results/scene-field-edit/browser.json)、[docs/test-results/scene-field-edit/README\.md](../docs/test-results/scene-field-edit/README.md) |

平台：Local Linux editor, Chrome and staged WebKitGTK、World CLI, HTTP and LeseLang Rust worker。边界：Speed, color and movement controls on ordinary saved Scene2D sources. A mapped field can become a local override even at the same value. Restore inheritance removes only that declaration.；Rust checks both texts against 128 KiB. The host pins the World revision, distinguishes a definition from an occurrence and checks editor ownership before changing a draft.；The CLI and Lese predict the effective value and resulting source hash. Only the editor can apply this particular preview. Saving and building remain separate author actions.；Local Linux observations only. Composition recipes, unsaved scene previews, automatic writes, installed applications and mobile devices are outside this scope.；A verified row in a full projection review can also open the field editor. A shared configuration key may supply several fields. Check the individual inherited field before accepting the visit.。

下一步：Check the same author handoff with more field types only where the source owner and undo boundary are unambiguous.

<a id="scene.projection_uses"></a>
### Review shared Scene2D defaults

`scene.projection_uses` · 场景与构建 · 源码交付

入口：World → edit projection settings → review inherited instances → optionally pin one field → undo or save the scene → return and review the current list → save the projection

| 架构 | 实现／职责 | 四项评分 | 证据入口 |
| --- | --- | --- | --- |
| 可移植 JS 语义 | **Projection usage, field comparison and review checks**；Look up actual inherited field keys per occurrence and compare the saved source, draft and current values before review\. | 4 / 4 / 3 / 3 | [docs/test-results/projection-impact/models\.json](../docs/test-results/projection-impact/models.json)、[docs/test-results/projection-impact/browser\.json](../docs/test-results/projection-impact/browser.json)、[docs/test-results/projection-impact/desktop\.json](../docs/test-results/projection-impact/desktop.json) |
| 本机服务与适配 | **Saved projection uses through World and Lese**；Read saved uses at a required revision and expose a compact paged result through the existing World read grant\. | 4 / 4 / 3 / 3 | [docs/test-results/projection-impact/example\.json](../docs/test-results/projection-impact/example.json)、[docs/test-results/projection-impact/browser\.json](../docs/test-results/projection-impact/browser.json)、[docs/test-results/projection-impact/README\.md](../docs/test-results/projection-impact/README.md) |
| 交互与渲染 | **Projection conflict choices and affected instances**；Review affected fields, keep the form while editing one instance, and request a fresh comparison before the author can save the shared change\. | 4 / 4 / 3 / 3 | [docs/test-results/projection-impact/browser\.json](../docs/test-results/projection-impact/browser.json)、[docs/test-results/projection-impact/desktop\.json](../docs/test-results/projection-impact/desktop.json)、[docs/test-results/projection-impact/list\.json](../docs/test-results/projection-impact/list.json) |

平台：Linux source, Chrome and staged Tauri with WebKitGTK、World CLI, local HTTP and a LeseLang Rust worker。边界：Registered, saved, ordinary Scene2D v1–3 documents. A scene and stable instance identify each occurrence. Equal local and inherited values can react differently.；Search up to 1,024 other registered JSON files and 8 MiB of candidate text. At most 512 occurrences are returned. Missing coverage is visible.；Only the author can choose values and confirm the projection form. The property editor has a single-field review and a separate reverse preview. World and Lese expose a saved-state directory.；Unsaved buffers, recipes, 3D scenes, automatic conflict resolution, installed applications and mobile devices are outside this check.；The full form can resume in the same window after a local speed, color or controls edit. The affected list is read again. Only a clean scene can return to an editable review. A retired review can be copied. Closing the window ends the session.。

下一步：Check whether an author can return a remaining creative task with a protected exception and a new saved baseline, without repeating completed work.

## 旧功能链路映射

旧版四份图谱原字节保留；F01–F50 均明确映射，其中遗留维护工具仍标为历史用途。此映射表示主题继承，不表示旧测试自动覆盖新增链路。

| 旧链 | 当前功能 | 备注 |
| --- | --- | --- |
| F01 启动与最近作品 | [作品库、起始模板与最近工程](#host.library) | 历史主题映射；新增实现需独立验收。 |
| F02 新建空白项目 | [五类独立工程起始模板包](#project.starter-packs)、[作品库、起始模板与最近工程](#host.library) | 历史主题映射；新增实现需独立验收。 |
| F03 选择已有作品 | [作品库、起始模板与最近工程](#host.library) | 历史主题映射；新增实现需独立验收。 |
| F04 打开作品和启动引擎 | [桌面会话、服务进程与关闭保护](#host.desktop-session) | 历史主题映射；新增实现需独立验收。 |
| F05 打开系统文件夹 | [作品库、起始模板与最近工程](#host.library) | 历史主题映射；新增实现需独立验收。 |
| F06 返回作品库与继续编辑 | [桌面会话、服务进程与关闭保护](#host.desktop-session) | 历史主题映射；新增实现需独立验收。 |
| F07 关闭编辑窗口或退出 | [桌面会话、服务进程与关闭保护](#host.desktop-session) | 历史主题映射；新增实现需独立验收。 |
| F08 导入完整项目包 | [完整工程归档和恢复](#storage.full-archive) | 历史主题映射；新增实现需独立验收。 |
| F09 作品库导出备份 | [完整工程归档和恢复](#storage.full-archive) | 历史主题映射；新增实现需独立验收。 |
| F10 探测编辑能力和切换模式 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit)、[本机编辑/只读服务与能力边界](#host.local-service) | 历史主题映射；新增实现需独立验收。 |
| F11 加载索引与重试 | [通用解析、静态索引与阅读](#authoring.parse-index) | 历史主题映射；新增实现需独立验收。 |
| F12 分类、搜索与列表 | [通用解析、静态索引与阅读](#authoring.parse-index) | 历史主题映射；新增实现需独立验收。 |
| F13 文档详情与卡片 | [通用解析、静态索引与阅读](#authoring.parse-index) | 历史主题映射；新增实现需独立验收。 |
| F14 角色背景与附属故事 | [稳定身份、登记、归属及历史背景迁移](#identity.registration-ownership)、[引用／共享归属关系追加](#world.relation-add) | 历史主题映射；新增实现需独立验收。 |
| F15 读取原文并开始编辑 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 历史主题映射；新增实现需独立验收。 |
| F16 新建文档并选模板 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 历史主题映射；新增实现需独立验收。 |
| F17 源码与区块往返 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit)、[字段表原位保真编辑](#authoring.field-edit) | 历史主题映射；新增实现需独立验收。 |
| F18 保存已有文档 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit)、[字段表原位保真编辑](#authoring.field-edit) | 历史主题映射；新增实现需独立验收。 |
| F19 保存新文档 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 历史主题映射；新增实现需独立验收。 |
| F20 处理保存冲突 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 历史主题映射；新增实现需独立验收。 |
| F21 取消、切换与未保存保护 | [源码／分段草稿、创建、保存与冲突](#authoring.document-edit) | 历史主题映射；新增实现需独立验收。 |
| F22 手动刷新预览与局部重建 | [通用解析、静态索引与阅读](#authoring.parse-index) | 历史主题映射；新增实现需独立验收。 |
| F23 读取项目类型和模板 | [工程自定义类型、解析规则与文档模板](#project.type-templates) | 历史主题映射；新增实现需独立验收。 |
| F24 预览模板解析 | [工程自定义类型、解析规则与文档模板](#project.type-templates) | 历史主题映射；新增实现需独立验收。 |
| F25 保存类型、模板与规则 | [工程自定义类型、解析规则与文档模板](#project.type-templates) | 历史主题映射；新增实现需独立验收。 |
| F26 取消新增、放弃修改与返回 | [工程自定义类型、解析规则与文档模板](#project.type-templates) | 历史主题映射；新增实现需独立验收。 |
| F27 列出、筛选和复用素材 | [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) | 历史主题映射；新增实现需独立验收。 |
| F28 导入、粘贴和拖入媒体 | [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) | 历史主题映射；新增实现需独立验收。 |
| F29 把媒体引用嵌入草稿 | [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) | 历史主题映射；新增实现需独立验收。 |
| F30 草稿预览与播放 | [图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) | 历史主题映射；新增实现需独立验收。 |
| F31 稳定 ID 与元数据附件 | [稳定身份、登记、归属及历史背景迁移](#identity.registration-ownership)、[为对象追加已登记素材用途](#world.resource-bind)、[图片／视频／音频导入、引用、草稿预览与播放](#media.embed-play) | 历史主题映射；新增实现需独立验收。 |
| F32 导出文档阅读分享包 | [文档阅读分享包与受控下载生命周期](#export.document-share) | 历史主题映射；新增实现需独立验收。 |
| F33 编辑器导出完整项目包 | [完整工程归档和恢复](#storage.full-archive) | 历史主题映射；新增实现需独立验收。 |
| F34 下载与原生保存对话框 | [文档阅读分享包与受控下载生命周期](#export.document-share)、[导出准备、下载、原生保存及清理](#export.jobs-delivery) | 历史主题映射；新增实现需独立验收。 |
| F35 取消导出、释放与过期 | [文档阅读分享包与受控下载生命周期](#export.document-share)、[导出准备、下载、原生保存及清理](#export.jobs-delivery) | 历史主题映射；新增实现需独立验收。 |
| F36 语言切换、记忆与跨窗口同步 | [中英日界面切换及草稿保留](#authoring.languages) | 历史主题映射；新增实现需独立验收。 |
| F37 标准化主链 | [通用解析、静态索引与阅读](#authoring.parse-index) | 历史主题映射；新增实现需独立验收。 |
| F38 构建三份索引 | [通用解析、静态索引与阅读](#authoring.parse-index) | 历史主题映射；新增实现需独立验收。 |
| F39 增量登记作品对象 | [稳定身份、登记、归属及历史背景迁移](#identity.registration-ownership)、[工程核验、外置素材绑定和旧登记迁移](#storage.workspace-maintenance) | 历史主题映射；新增实现需独立验收。 |
| F40 绑定外置素材根 | [工程核验、外置素材绑定和旧登记迁移](#storage.workspace-maintenance)、[程序/工程/本机数据隔离](#storage.application-isolation) | 历史主题映射；新增实现需独立验收。 |
| F41 核验作品、素材和模板 | [稳定身份、登记、归属及历史背景迁移](#identity.registration-ownership)、[工程核验、外置素材绑定和旧登记迁移](#storage.workspace-maintenance) | 历史主题映射；新增实现需独立验收。 |
| F42 旧背景归属迁移 | [稳定身份、登记、归属及历史背景迁移](#identity.registration-ownership)、[引用／共享归属关系追加](#world.relation-add)、[工程核验、外置素材绑定和旧登记迁移](#storage.workspace-maintenance) | 历史主题映射；新增实现需独立验收。 |
| F43 采用官方示范项目定义 | [工程自定义类型、解析规则与文档模板](#project.type-templates)、[五类独立工程起始模板包](#project.starter-packs)、[工程核验、外置素材绑定和旧登记迁移](#storage.workspace-maintenance) | 历史主题映射；新增实现需独立验收。 |
| F50 查询轻量文件目录 | [通用解析、静态索引与阅读](#authoring.parse-index) | 历史主题映射；新增实现需独立验收。 |
| F44 命令行浏览/编辑启动 | [本机编辑/只读服务与能力边界](#host.local-service) | 历史主题映射；新增实现需独立验收。 |
| F45 运行诊断与失败恢复 | [契约检查、回归与证据保存](#quality.validation-support) | 历史主题映射；新增实现需独立验收。 |
| F46 自动检查与原生回归 | [契约检查、回归与证据保存](#quality.validation-support) | 历史主题映射；新增实现需独立验收。 |
| F47 打包与交付 | [程序/工程/本机数据隔离](#storage.application-isolation)、[源码、桌面与移动资源交付](#delivery.packaging) | 历史主题映射；新增实现需独立验收。 |
| F48 清理构建缓存 | [构建缓存与磁盘清理](#delivery.generated-cleanup) | 历史主题映射；新增实现需独立验收。 |
| F49 历史专用维护工具 | [旧作品专用维护脚本](#maintenance.legacy_tools) | 历史主题映射；新增实现需独立验收。 |

## 维护与验证

权威目录为 `docs/function-atlas.json`；编辑条目、证据、关系和评分后生成其他三种视图：

```sh
node scripts/function-atlas.mjs --check
# 完成受影响条目的重新审查后，显式更新文件指纹和派生视图
node scripts/function-atlas.mjs --write --refresh-sources
```

只改说明／评分而来源未变时可用 `--write`。检查包括 ID／坐标唯一性、文件路径、已发布／未发布评分门槛、四维完整性、工作流步骤／缺口和优先项的引用及唯一性、旧 50 链映射、源码及证据指纹、派生视图一致性。它不证明评分正确或产品测试通过，也不能自动发现目录外新增功能；每次新增能力需人工补图并核对 [STATUS](STATUS.md) 与 [ROADMAP](ROADMAP.md)。报告路径是仓库相对路径，不读取作者工程或本机配置。交互页内嵌同一数据，可脱机筛选和点开证据；单独复制 HTML 后仍可浏览，但源码链接需保持仓库相对布局。
