# 用 LeseLang 控制 Studio

当前源码为 Studio 自身提供 **Lese 控制**：程序读取已保存的 World、对象、字段和场景目录，按已保存动画片段填写参数 JSON，或准备一个字段修改／首次行为创建提案。审阅后显式应用提案，才沿既有 `property.set` 或 `behavior.create` 保存。执行使用独立的原生 Rust LeseLang 编译器与 VM；控制台不调用模型。

这是编辑器控制接口。游戏行为仍使用已有的 Godot GDScript／Bevy Rust 路径；LeseLang 没有成为场景行为语言。上述纵切已纳入 0.3.2 源码；当前工作树进一步分离运行器与控制服务，并提供操作分类和可用条件，方便后续接入 AI 对话与不同宿主。当前仍使用原生 worker，没有接入模型、完整自动化或 Lese WASM 执行。本机安装仍为 0.2.0，本轮不构建或更新安装包。

## 当前覆盖与控制缺口

当前 **16 个 VM 操作分别为 13 个只读、1 个纯参数填入、2 个提案操作**。它们形成字段修改与首次行为创建两条控制纵切；Studio 已有领域能力和 World 命令并未全部映射到 Lese。

| 作者任务 | Lese 当前范围 | 仍需接线 |
| --- | --- | --- |
| 理解保存态工程 | World 概况、是否存在 error 级诊断、对象搜索／分页、对象来源及字段读取 | 诊断明细、完整正文、关系与资源目录；概况中的数量不能代替这些内容 |
| 修改既有字段 | 有界字段读取、一个 `property.set` 预览及宿主明确应用 | 多对象字段批次；当前不提供任意正文或任意属性路径写入 |
| 首次连接场景行为 | 场景实例／脚本目录、动画片段目录、纯参数填入及一个 `behavior.create` 提案 | 已关联行为的编辑、脚本创建往返、音轨／成员／输入动作辅助；现有作者界面具有这些能力不代表 Lese 已接通 |
| 创建设定、投影和场景 | 可查询已有对象及字段 | `object.create`、`projection.create`／`projection.update`、`scene.create`／`scene.update` |
| 连接资源及场景子系统 | 可查询部分行为与动画声明 | `relation.add`、`resource.bind`；声音、动画、物理、相机和 HUD 的创建与编辑 |
| 组装、验证与交付 | 尚无对应 Lese 操作 | 组装、构建计划、运行、任务状态／取消／结果、导出和工程交付 |
| 代理与跨宿主执行 | 类型化目录、提案及单次应用可供宿主复用 | AI 对话、模型配置、持久代理会话、自动应用策略及 WASM／原生 GUI 适配 |

领域命令及其副作用见 [World 合同](../engine/world-command-contract.mjs)，作者和任务服务见 [本机服务装配](../scripts/lib/doc-api-service.mjs)。新增入口继续复用这些规则；字段提案不能作为跨越其他领域检查的通用写文件接口。

不以所有按钮都拥有 Lese 别名作为目标。下一步按一项完整作者任务补足所需的上下文、提案、结果和诊断，让 GUI、CLI 与助手调用同一领域服务。已接入操作的签名、权限与输入结果保持稳定，未来迁移 ns-nova 时替换实现与宿主适配。

## 准备本机执行工具

Studio 附带官方 JavaScript 桥接模块，Rust worker 由本机显式准备。读取操作目录只检查工具是否存在且可执行，不启动 worker、不下载依赖，也不探测任意程序的版本。真正执行时，SDK 按严格 worker v4 协议校验交付。

固定上游为 [Team-silvortex/leselang](https://github.com/Team-silvortex/leselang/tree/1122a926b1aa80973dc526dc17180d39ff1fa577)，源码修订：

```text
1122a926b1aa80973dc526dc17180d39ff1fa577
```

先准备该修订的干净本地 checkout。初次获取源码、Rust 工具链和 Cargo 依赖由开发者显式完成；准备命令不会代办下载。以下路径需换成本机绝对路径，在 Studio 仓库执行：

```sh
cargo +stable fetch --locked --manifest-path /absolute/path/to/leselang/hosts/registered/Cargo.toml
npm run leselang:prepare -- --source /absolute/path/to/leselang
```

准备器先检查 checkout 根、精确 SHA、已跟踪内容及未跟踪文件，再以 `cargo +stable build --locked --offline --profile lean` 编译独立 `leselang-agent-worker`。构建产物位于临时目录；源码复查通过后安装 worker 和 `receipt.json`，失败清理临时产物。receipt 保存源码树、源码内容 SHA-256、二进制 SHA-256、Rust 版本及其摘要、Cargo 版本、构建参数和平台。重复准备只复用与 receipt 匹配的现有安装；不覆盖不匹配的目录。

上游 `rust-toolchain.toml` 固定 **Rust 1.98.0**；本机验证使用 **Rust 1.95.0**，准备器显式选择已安装的 `+stable` 覆盖上游 pin。这不声明 1.95 是最低兼容版本，也不自动安装或更换 Rust。构建失败时检查当前 stable 工具链及离线依赖。

默认安装在应用本机缓存，独立于作者工程：

| 系统 | 应用缓存根 |
| --- | --- |
| Linux | 绝对 `XDG_CACHE_HOME/io.viento.studio`；未设置或为相对路径时使用 `~/.cache/io.viento.studio` |
| macOS | `~/Library/Caches/io.viento.studio` |
| Windows | `%LOCALAPPDATA%\io.viento.studio`；缺失时使用用户目录的 `AppData\Local\io.viento.studio` |

缓存根之下是 `toolchains/leselang/<源码SHA>/leselang-agent-worker`，Windows 文件名带 `.exe`。可指定独立安装目录：

```sh
npm run leselang:prepare -- --source /absolute/path/to/leselang --output /absolute/path/to/worker-install
```

`--output` 是直接包含 worker 和 receipt 的最终目录。内部工具发现接口的 `cacheRoot` 则是上表的应用缓存根，两者含义不同。自定义位置通过启动 Studio 时的 **`VIENTO_LESELANG_WORKER` 绝对可执行文件路径**选择；该变量是可信本机配置，不接受程序、HTTP 请求或模型输出指定。准备命令不修改环境、工程或用户偏好。

## 在编辑器中使用

1. 在本机 Node 编辑宿主打开工程，保存或取消当前正文草稿，等待其他工程操作结束。
2. 点击世界对象入口旁的 **Lese 控制**，读取保存态操作目录与 World 修订。未准备 worker 时会显示不可运行状态；准备后点 **重新读取操作目录**。
3. 载入 **读取工程概况** 或 **列出对象** 示例，点 **运行并审阅**。参数区可留空，也可填写最多八个文本值的 JSON 对象。
4. 修改字段时使用 **提出字段修改** 示例，明确填写对象 ID、`/properties/field-N` 字段路径和新值。运行只准备提案；核对对象、字段、来源、前后值和修订后，再点 **应用提案**。
5. 首次添加行为时，使用 **创建行为提案** 示例，先按下节查询场景、实例、脚本和动画目录，填写完整行为 JSON。审阅新文档身份、完整正文及两项逻辑变更后，再点 **应用提案**。
6. 输入变化、来源切换或编辑状态变化会撤销界面的旧提案。关闭控制台保留当前页面内的源码及参数草稿；重新打开后重读目录。它不自动保存为工程文件，也不提供跨重启草稿保证。

读取和运行可停止；应用进入普通 World 发布后，界面等待回执并阻止重复应用。只读编辑状态仅可查询。Android、静态浏览和远程宿主没有因此获得本机进程执行能力。

## 十六个宿主操作

catalog 的执行 profile 为 `lese.operations`。每条 operation 声明 `name`、命名 `parameters`、`result` 和 `capability`，不携带 handler 或权限授予。

| 操作 | 命名参数 | 返回值 |
| --- | --- | --- |
| `studio.world.summary` | 无 | `string`：有界 JSON 工程概况 |
| `studio.world.valid` | 无 | `boolean`：保存态没有 error 级诊断 |
| `studio.objects.page` | `search: string`、`type_ref: string`、`offset: integer` | `string_list`：对象 ID；空筛选字符串表示全部 |
| `studio.object.summary` | `object_id: string` | `string`：有界 JSON 对象与来源概况 |
| `studio.properties.page` | `object_id: string`、`offset: integer` | `string_list`：字段路径 |
| `studio.property.read` | `object_id: string`、`property_path: string` | `optional_string`：字段文本；不存在或路径不支持时为 `null` 空值 |
| `studio.property.propose_set` | `object_id: string`、`property_path: string`、`value: string` | `string`：字段提案 ID |
| `studio.animation.clips.page` | `scene_object_id: string`、`offset: integer` | `string_list`：按声明顺序列出的片段 UUID |
| `studio.animation.clip.summary` | `scene_object_id: string`、`clip_id: string` | `string`：片段名称、范围、循环及来源 JSON |
| `studio.behavior.creation.summary` | `scene_object_id: string` | `string`：首次创建上下文 JSON |
| `studio.behavior.creation.instances.page` | `scene_object_id: string`、`offset: integer` | `string_list`：可绑定的场景实例 UUID |
| `studio.behavior.creation.instance.summary` | `scene_object_id: string`、`instance_id: string` | `string`：实例 UUID、定义对象 UUID 与名称 JSON |
| `studio.behavior.creation.sources.page` | `scene_object_id: string`、`offset: integer` | `string_list`：可用的已登记脚本对象 UUID |
| `studio.behavior.creation.source.summary` | `scene_object_id: string`、`source_object_id: string` | `string`：脚本来源、名称及可选参数接口 JSON，不含脚本正文 |
| `studio.behavior.creation.animation.fill` | `scene_object_id: string`、`parameters: string`、`parameter: string`、`clip_id: string` | `string`：完整参数 JSON，仅替换已有 String |
| `studio.behavior.propose_create` | `scene_object_id: string`、`document_type: string`、`source_path: string`、`content: string` | `string`：首次行为创建提案 ID |

所有读取及纯参数填入要求 `studio.world.read`。字段提案要求 `studio.property.propose`，首次行为提案另要求 `studio.behavior.propose`；提案权限只有请求显式允许提案且当前宿主策略允许时授予。完整程序及冷分支在第一次回调前检查签名、类型与 grants；脚本不能自行生成 grant。

每次运行使用同一份冻结保存态。准备提案后的读取仍观察原保存值，直到显式应用后另行读取新 World。对象和字段来自现有投影，动画和首次行为目录来自现有只读领域服务；每份目录与本次 World／场景来源核对后按场景缓存。未知对象、只读字段、类型不符或无法保真写回的值由原有 World 规则拒绝。

源程序最多 **16 KiB UTF-8**；入口为 `main`，最多八个命名字符串参数，每个 4096 字节、合计 16 KiB。拒绝 NUL、无效 Unicode、额外字段和保留参数名。worker 初始 **10000 Fuel**，原生 worker 交换默认超时 15 秒（保存态读取及后续 World 复核不计入该交换时限）；Fuel 计量 VM 工作，不提供原生回调沙箱。

操作字符串最多 4096 UTF-8 字节；列表最多 64 项、合计 4096 字节。分页 `offset` 是无符号 64 位整数，SDK 以 `bigint` 处理，wire 及报告中的整数使用十进制字符串，避免 JavaScript Number 舍入。超出标量边界会使运行失败，不截断字段值后继续修改。

晶石庭院的菜单／暂停／重开组合只新增普通作者数据，没有增加Studio领域命令或运行端口，因此保留这16项签名。暂停菜单标题等已投影标量继续通过原有 `studio.property.read`／`studio.property.propose_set` 审阅与单次应用；真实Rust VM验证了新增脚本查询、拒绝未授予的提案、零写预览和原字段发布器保存，另13条绑定原文保持。证据见[游戏流程组合](test-results/topdown-game-flow/README.md)。Lese控制作者工程，不代替游戏内暂停或重开输入；构建任务等未接入范围仍按覆盖表阅读。

## 动画目录与首次行为创建

`behavior.creation.*` 与 `behavior.propose_create` 面向尚未关联行为文档的场景；已有行为继续使用原有编辑链。这些操作不会把已关联行为重建成首次创建目录，也不覆盖原文。

先用 `studio.behavior.creation.summary` 取得 `worldId`、`baseRevision`、正文根 `documentRoot`、可选 `documentTypes`（`id`／`label`）、场景 `objectId`／`objectRevision`／`sourcePath`／`sourceRevision`，以及实例、脚本数量。通过两组 `page` 取得稳定身份，再逐项 `summary`；实例结果为 `instanceId`、定义 `objectId` 与名称，脚本结果为 `objectId`、`sourcePath`、`sourceRevision`、名称及可选 `parameterContract`。同一定义的实例不能互换编号；脚本目录不返回 TXT 正文，也不猜普通 GDScript／Rust 的参数接口。

动画 `clips.page` 只列当前场景显式关联的保存态声明；`clip.summary` 返回 `clipId`、`name`、`startSeconds`、`endSeconds`、`loop`，以及场景和动画清单的 `objectId`／`sourcePath`／`sourceRevision`。同名片段按 UUID 区分，秒数位于返回的 JSON 文本中。合法旧 schema 1／2 或空命名列表不产生默认片段；无效声明报错。目录只检查声明，不要求图片可用，不执行动画或完整构建。

纯填入操作复用[首次创建辅助](SCENE_BEHAVIORS.md#首次创建时选择动画片段)，输入是整份参数对象的 JSON 文本：

```lese
fn main(scene_object_id: string, parameters: string, parameter: string, clip_id: string) =
  studio.behavior.creation.animation.fill(scene_object_id: scene_object_id, parameters: parameters, parameter: parameter, clip_id: clip_id)
```

它只返回修改后的参数 JSON，不创建提案或写入作者文件。目标必须是输入中已有的 String，值必须是该保存态目录中的片段 UUID；其他手工参数、未改原文、BOM、CRLF、转义与数值拼写保持，同值直接返回原文。输入与完整输出各受 4096 UTF-8 字节限制，超限报错，不截断或只返回局部替换。普通手输仍可使用；填入不增加引用关系、播放权限或对删除的保护。

`studio.behavior.propose_create` 接受完整现有 `viento-scene-behaviors` schema 1 正文。调用方明确提供每项 `bindingId`、实例、脚本、后端、语言、参数与信号映射；新行为文档的对象 UUID 由宿主分配，World／场景修订与 actor 也由可信宿主附入。类型须来自创建目录，目标路径仍受普通 `behavior.create` 的目录、冲突和登记规则限制，不能覆盖已有行为或绕过依赖检查。Lese 的 `content` 上限是 4096 字节；普通作者界面的完整行为上限仍为 32 KiB，二者不混用。

运行只调用同一个 `behavior.create` 预览。验证后的公开提案包含完整 `content`、新对象／场景身份、类型、路径、World／场景修订和完整 `changes`：一项 `behavior.create` 与一项场景 `relation.add`。这是 **两项逻辑变更、三个实际作者文件**：新行为正文、新行为登记，以及增加 `behavior` 关系的原场景登记。作者须审阅全部内容后明确应用；场景正文、TXT、动画清单及其他登记内容保持。没有给 Lese 另建写入逻辑，也没有把 Lese 程序存成游戏行为脚本。

该纵切保持 workspace、worker v4、作者格式和运行协议；系统仍为 24 模块／46 项声明能力的启动装配范围；本能力纳入 0.3.2 源码，不更新安装。实际普通作者链与 Rust VM 验证见[发布前专题](test-results/scene-behavior-create-animation/README.md)，该报告保留 0.3.1 工作树执行时点；升版验证另见[0.3.2 发布检查](test-results/release-0.3.2/README.md)。

## 运行、提案与应用的边界

```text
Lese 源码 + 文本参数 + 保存态 World 修订
  → 官方 SDK 声明 catalog 与当前 grants
  → 原生 Rust 编译与 VM：poll → authorize → dispatch → accept
  → 只读查询／纯参数填入，或一次 property.set／behavior.create preview
  → 干净 worker 退出 + SDK 单次验证 + 再读保存态修订
  → 发布提案 ID → 作者明确 apply → 既有 World 锁、复查与原文保存
```

字段与行为创建合计，一份程序最多准备 **一个提案**；第二次提案调用、后续源码失败、异常退出、坏回执、尾随输出、取消、权限撤销或修订变化均不会发布本次暂存提案。没有 `apply` 宿主操作供 Lese 程序调用。

每个服务最多留存 **16 个待应用提案**，有效期为发布后 **5 分钟**。ID 只在原服务实例内有效；关闭工程服务或重启后失效。界面撤销审阅不等于立刻删除服务中的记录，剩余记录在到期后回收。运行与应用共用一个活动槽，不能重叠执行。

应用请求只接受提案 ID，不接受替换值、命令或文件路径。应用前再次检查期限、编辑策略、World ID 和修订；进入现有发布器前消费 ID。成功、`unchanged`、失联或异常都不会用同一 ID 再次派发。

若已派发后连接丢失、取消或回执无法确认，返回 **`leselang_apply_unknown` / `outcome: unknown`**。这表示原文可能已经修改：先重读工程核对，不能将它视为未执行或自动重试。取消不回滚已经完成的普通 World 写入。

## 命令行

读取目录无需运行 worker：

```sh
npm run leselang -- --root /absolute/path/to/workspace --catalog
```

将下面内容保存到工程之外的 `summary.lese`，或自行管理的程序文件：

```lese
fn main() = studio.world.summary()
```

```sh
npm run leselang -- --root /absolute/path/to/workspace --source /absolute/path/to/summary.lese
```

字段示例使用真实对象 ID 和字段路径；可先通过 `npm run world -- --root ... --command object.list` 与 `object.inspect --object ...` 查询。

```lese
fn main(object_id: string, property_path: string, value: string) =
  studio.property.propose_set(object_id: object_id, property_path: property_path, value: value)
```

```sh
npm run leselang -- --root /absolute/path/to/workspace --source /absolute/path/to/property.lese --arg object_id=OBJECT_ID --arg property_path=/properties/field-1 --arg value=125 --allow-proposals
```

首次行为提案可保存以下程序，并用 `--arg` 明确传入场景、目录内类型、未占用 JSON 路径和完整行为正文，再加 `--allow-proposals`：

```lese
fn main(scene_object_id: string, document_type: string, source_path: string, content: string) =
  studio.behavior.propose_create(scene_object_id: scene_object_id, document_type: document_type, source_path: source_path, content: content)
```

CLI 同样只读取或准备提案。它退出时释放服务，输出中的 ID 不能交给另一个进程应用；每个已验证提案另附一个供人工审阅的普通 World `applyRequest`。确需保存时，将审阅后的该对象单独存为 JSON，再显式调用 `npm run world -- --root /absolute/path/to/workspace --request /absolute/path/to/apply.json`。这使用普通 World 命令自己的修订合同，不是跨进程复用 Lese 提案 ID。

## 宿主、模块与依赖

本机 API 为 `GET /api/leselang`、`POST /api/leselang/run` 和 `POST /api/leselang/apply`，沿用本地会话、鉴权及请求边界。run 请求固定包含源码、字符串参数、`expectedWorldId`、`expectedRevision`，可选 `allowProposals`。HTTP 不返回 worker 的完整宿主路径，也不能指定执行程序。

目录保留原有 `operations`、`world`、`canPropose` 与预算，另提供 `runtime` 和 `control` 元数据，完整目录在控制台展示：

| 字段 | 含义 |
| --- | --- |
| `runtime` | 当前适配器必填的 `id`、`profile`（`lese.operations`）、`available`，以及可选的 `protocolVersion`、`reason`；默认 `native-worker`，不包含本机路径 |
| `control.operations` | 每项现有操作的 `name`、`effect`（`read`／`pure`／`propose`）、`available`、`unavailableReasons`；仅两个提案操作附对应 World `command` |
| `control.proposals` | 程序须主动请求提案、每次最多一项；`programApply: false` 表明程序不能自行应用 |
| `control.apply` | 宿主 `apply` 只接收 `proposalId`，要求明确应用并只派发一次；结果未知时先刷新再行动 |

`runtime.protocolVersion` 是可选的载体元数据；默认原生 worker 为 4，其他适配器可不提供。兼容保留的目录顶层 `protocolVersion` 使用该值，未提供时为 `null`，不将原生 worker v4 当作通用领域协议。

控制清单的 `schemaVersion` 为 1，`coverage` 为 `incremental`，`snapshot` 为 `saved-world`。定义位于 [`engine/leselang-control-manifest.mjs`](../engine/leselang-control-manifest.mjs)，与 SDK 严格操作签名分开，不向原 VM 操作定义追加字段。

不可用原因可同时包含 `runtime_unavailable`、`behavior_creation_unavailable`、`animation_directory_unavailable` 或 `proposal_policy_denied`，分别表示运行器、两个领域目录端口或当前提案策略未就绪。`available` 仅反映目录读取时的宿主条件，不是本次程序的 grants；即使标为可用，提案运行仍须显式 `allowProposals: true`，并在实际派发时复查权限、保存态修订与领域规则。目录不能授予模型执行、写文件或启动进程的权限。

`org.viento.leselang-control` 提供 `workbench.leselang`，依赖 `org.viento.document` 和 `org.viento.world`。启动装配仍为 boot-only；模块启用、宿主支持、worker 可用和当前写入策略分别判断，不因新模块而增加动态插件或热卸载。

`engine/leselang-control.mjs` 保存可移植数据合同；`engine/leselang-control-manifest.mjs` 独立描述现有操作的效果与可用性。`scripts/lib/leselang-service.mjs` 持有保存态、权限、领域回调和提案记录；Web 控制器只持有源码草稿与显式审阅手势。

服务通过可信 `runtime` 端口使用 `describe()` 与 `createHost(options)`，由宿主装配适配器。默认原生适配位于 `scripts/lib/leselang-runtime.mjs`，负责工具发现、worker v4 与绝对执行路径检查，再创建官方 Node operation host。运行器描述不包含本机路径；请求和模型输出不能自行选择或注入运行器。此分离保持 `lese.operations`、16 个 VM 操作与既有预览／应用规则；当前只有原生适配，并未因此新增 WASM 执行。控制服务仍使用 `node:crypto` 与 `node:util`；抽出执行器不代表该服务已能原样在浏览器运行。

本轮执行边界与能力发现通过 **130 项定向测试，零失败、零跳过**，包含真实 Rust VM／CLI，以及迟到宿主释放、权限和提案应用回归。范围、原始 TAP 与保全检查见[适配验证](test-results/leselang-execution-adaptation/README.md)；未重复全应用、原生编译或浏览器安装验收。

### WASM 接入的实际边界

上游 LeseLang 0.2.4（源码修订 `6de947fbf8558206babe231a6a9858ecbd407575`）已有 WASM 路径，实际入口见其[官方接入说明](https://github.com/Team-silvortex/leselang/blob/6de947fbf8558206babe231a6a9858ecbd407575/docs/javascript-sdk.md)、[WASM transport](https://github.com/Team-silvortex/leselang/blob/6de947fbf8558206babe231a6a9858ecbd407575/packages/javascript/src/wasm/index.ts) 与 [Rust WASM 入口](https://github.com/Team-silvortex/leselang/blob/6de947fbf8558206babe231a6a9858ecbd407575/hosts/wasm/src/lib.rs)。

| 执行边界 | Studio 当前固定接入 | 上游该修订的 WASM |
| --- | --- | --- |
| Profile 与启动 | `lese.operations`／worker v4 | `javascript.registered`／registered v3（`start` schema 3） |
| 宿主入口 | `createNodeOperationHost` 与类型化操作 registry | `createWasmTransport(module, { semantics })` 与 registered 任务语义 |
| 浏览器要求 | 当前不在浏览器运行 Lese VM | JSPI：`WebAssembly.Suspending` 与 `WebAssembly.promising` |

因此上游支持 WASM 不表示当前固定 SDK 和执行合同可以直接替换。本轮保留 `1122a926b1aa80973dc526dc17180d39ff1fa577` 的 SDK 与工具来源，未导入或重打包新上游产物；可信运行器描述要求 `lese.operations` profile，但不将所有载体绑定到 worker v4，只有默认原生适配器严格核对该版本。新增载体仍需完成操作语义、异步回调与验证适配。

后续适配应先核对上游公开执行接口、操作声明、异步宿主回调、预算／取消和结果验证，并用相同作者任务比较原生与 WASM 的语义结果。浏览器的 JSPI 支持、模块加载和移动端 WebView 各自验收；缺少所需能力时显示不可用。适配器内部的协议与传输变化不应改变领域身份、来源修订或把模型连接到 DOM、文件系统与 Shell。

`scripts/vendor/leselang/` 是固定源码修订的官方 TypeScript SDK，经其锁定的 **TypeScript 5.9.3** 构建后原样保留的 **27 个运行 JS 模块**，无新增 npm 运行依赖。MIT 许可见其 `LICENSE`，输入与输出 SHA-256、构建命令和版本见 `provenance.json`；不手改第三方生成模块。上游项目版本为 0.2.3，crate／SDK manifest 版本为 0.1.0，不能混用版本号推断兼容。

本机 Linux 已验证真实 Rust worker 的编译、提案、普通 World 应用、缺权限拒绝、撤权及取消；模块和 UI 测试分别验证界面来源与审阅守护。Windows／macOS 安装、Android、本机 GUI 原生迁移和完整代理工作流仍需各自验收，不继承这次 Linux 结果。

## AI 助手的渐进接入

助手目标是自然语言驱动完整作者任务；当前控制台没有模型调用，对话框与完整自动化仍待实现。优先顺序为：

1. **理解当前工程。** 让助手读取当前可用操作、保存态身份及来源，补足当前任务需要的诊断与资源／关系上下文；避免按名称猜稳定身份。
2. **完成一个可核对的小任务。** 先复用字段或首次行为提案，在对话中呈现完整结果与来源；由既有宿主明确应用，再读取新保存态确认。当前一程序一提案及单次 ID 规则继续保留。
3. **把结果接回任务。** 按同一任务接通构建计划、任务状态、取消、结果和诊断；再逐步增加场景、投影、组装和交付操作，不先建立全量界面包装层。
4. **明确自动控制的会话权限。** 自动应用策略由可信宿主控制会话决定，区分查询、提案、作者写入和运行任务，并记录来源与回执。模型不能自行授予权限；写入结果未知时先核对保存态，不能自动重放。

对话 UI、模型提供方、Lese 执行适配和领域服务各自独立。未来 ns-nova 接替当前 JS／Tauri 时，保留的是任务与操作语义、身份、修订、权限和结果，当前 HTTP 路由或 JavaScript 对象组织不作为永久接口。WASM 与原生执行适配也不以完成全部功能映射为前置条件。

## 主线能力的同步验收

完善主线能力时，Lese 接入属于同一轮交付。当前十六个操作覆盖保存态查询、纯动画参数填入及字段／首次行为提案；后续沿真实作者任务扩展控制范围，受影响的既有缺口同步补齐。开发时先列明领域能力、现有 GUI／CLI 端口及对应 Lese 操作或缺口，再完成下列交付项：

| 交付项 | 验收要求 |
| --- | --- |
| 能力与操作 | 新增或调整的作者／工程能力有对应类型化操作，输入、输出、预算和可用条件明确；语义未变时说明既有操作如何覆盖。 |
| 共用领域规则 | GUI、CLI、Lese 调用同一服务／命令合同，复用稳定身份与来源；控制接口不依赖 DOM、界面布局或当前渲染实现。 |
| 权限与副作用 | 读取、提案、作者写入、构建／导出任务分别声明权限及副作用；延续检查／预览、明确应用、修订、锁与恢复规则。当前仅派发已实现的字段修改或首次行为创建合同；其他多步骤／混合写入须先实现并验收独立合同。 |
| 生命周期与诊断 | 同步操作结果、来源变化、权限拒绝、取消、过期及未知结果；任务控制覆盖状态与结果，已派发写入不自动重试。 |
| 实际验证 | 同一作者任务分别通过普通工作流与真实 Rust VM 控制路径，核对语义结果一致；按副作用验证拒绝、冲突、取消、单次派发和作者数据保真。 |
| 文档与图谱 | 同步操作目录、示例、能力／平台边界、功能图谱及本轮证据；未完成的控制接线明确列为该轮未完成项。 |

引擎新增运行能力时，这里的接入对象是 Studio 对该能力的创作、配置、绑定、构建和观察操作。游戏行为脚本和引擎执行继续沿自身接口演进。仅视觉布局调整且领域与控制合同未变时，可复用既有操作，记录无需修改的理由并核对回归。

主线顺序见[路线图](ROADMAP.md#主线与-lese-同步推进)，代理开发约定见[根目录 AGENTS.md](../AGENTS.md)。
