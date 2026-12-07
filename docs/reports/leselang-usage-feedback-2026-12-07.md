# LeseLang 使用反馈：Viento Studio 嵌入式控制实践

日期：2026-12-07。视角：应用集成、作者工作流与真实 Rust VM 验证。

本文是可向 LeseLang 开发者转交的中文使用记录。项目当前英文操作指南仍以 [Lese control](../LESELANG_CONTROL.md) 为准；本文不替代能力清单，也不代表对上游最新版的全面评估。

## 1. 我的判断

**值得继续使用。Lese 已经能承担一层边界明确、可审阅的 Studio 控制接口；下一步最需要改善的是“能否容易写对、看懂失败、发现能力、完成一个作者任务”。**

实际获益最明显的是具名参数与类型化宿主操作、显式权限、运行与提案应用分离，以及同一操作可复用宿主领域服务。这些设计与未来 AI 助手、CLI、原生 GUI 共用语义接口的方向相符。

目前最明显的阻力是 **scalar operations 桥接、嵌套 JSON 文本和宿主适配代码叠加**。编写一个很小的领域修改时，调用者仍可能需要处理对象 ID、World 修订、目录、完整参数 JSON、提案和应用结果。操作能运行，距离容易组合成完整作者任务还有工作。

## 2. 本次评价的使用基线

| 项目 | 实际范围 |
| --- | --- |
| Studio | 清单版本 0.3.3，加上当前未发布工作树能力；不是已安装版本验收 |
| Lese SDK | 仓库保留的官方 JavaScript bridge，固定 revision `1122a926b1aa80973dc526dc17180d39ff1fa577` |
| 执行方式 | 原生 `leselang-agent-worker`，worker protocol 4，执行 profile `lese.operations` |
| 已映射操作 | 27 个 saved-World 操作：21 读、4 参数变换、2 提案；另有独立的 3 个宿主任务读取操作 |
| 实际使用 | 保存态查询、来源定位、能力目录、菜单与动画参数、字段／首次行为提案、任务状态和有限日志读取 |
| 尚未在 Studio 验证 | Lese WASM 执行、AI 对话与模型生成代码、跨重启代理任务、完整自动化作者链路 |

固定版本来自 [vendor 说明](../../scripts/vendor/leselang/README.md)；能力与执行边界来自 [控制合同](../../engine/leselang-control.mjs)、[发现元数据](../../engine/leselang-control-manifest.mjs) 和 [运行适配器](../../scripts/lib/leselang-runtime.mjs)。这里的 worker protocol、Studio 控制合同和游戏运行协议属于不同层，不能混为一个版本。

VM 报告中的 `effects` 包含成功的读取和参数变换调用，不是作者写入次数。下文的零写入结论来自提案／publisher 与作者文件核对。

## 3. 实际好用的地方

### 3.1 小程序易读，调用意图明确

例如，当前已测试的程序：

```lese
fn main() = studio.objects.page(search: "", type_ref: "", offset: 0)
```

操作名和具名参数直接表达目标；整数偏移按无符号 64 位值跨桥传递，SDK 使用 `bigint`，线上使用十进制字符串，避免被 JavaScript Number 悄悄舍入。参数和结果的边界可以在真正执行回调前检查。[SDK 值合同](../../scripts/vendor/leselang/operations/index.js) 与 [真实 VM 分页测试](../../scripts/tests/leselang-project-capabilities.test.mjs) 提供了具体证据。

### 3.2 权限和提交边界适合创作工具

读取与四个纯参数变换共用 `studio.world.read`；字段和首次行为提案分别需要额外授权，副作用分类另有显式声明。当前宿主不会因为程序生成了提案就自动保存；应用只接受已经审阅的提案 ID，并通过原来的 World publisher 执行。单次派发和“结果未知，需要重新核对”的处理也已落在宿主服务中。

这让自动化有机会保持可审阅性。应当保留这种设计；其中提案台账、过期、World 修订检查和未知结果处理是 **Viento 的实现**，不能理解成语言天然附送的事务系统。[应用边界](../LESELANG_CONTROL.md#运行提案与应用的边界)、[服务实现](../../scripts/lib/leselang-service.mjs)。

### 3.3 能接到真正的领域能力，保留作者原文

真实 VM 已经调用与 GUI 相同的菜单参数领域函数，修改 retry/restart 的初始值。语义无变化时，BOM、CRLF、`-0`、数字字面量、Unicode 转义和未修改的兄弟节点可以保留。另一个流程先通过普通编辑器保存输入映射，再由真实 VM 读取 UUID、来源修订和精确 UTF-16 `/actions` 位置。

这里最有价值的是 **共享领域服务**：原文保真和定位算法由 Viento 提供，Lese 通过声明的操作调用它们，避免再造一套编辑语义。[菜单独立探针](../test-results/menu-state-values-authoring/review-lese-probe.json)、[保存后读取证据](../test-results/assembly-input-map-return/lese-author.json)、[浏览器中的真实 VM 结果](../test-results/assembly-input-map-return/browser/browser.json)。

### 3.4 已有合理的承载解耦起点

Studio 使用独立的运行适配器描述就绪情况并创建执行宿主；控制合同本身不引用 DOM。运行路径不由程序参数随意选择。这有利于后续换成 ns-nova GUI 或增加其他受信执行承载。能否迁移成功仍需另一承载运行同一组合同测试，不能只依据接口存在就宣称完成。[运行适配器](../../scripts/lib/leselang-runtime.mjs)。

## 4. 最值得改进的使用阻力

### 4.1 复杂值穿过多层 JSON 字符串

当前 vendored operations SDK 只声明 `string`、`integer`、`boolean`、`none`、`optional_string`、`string_list`。Viento 的摘要、参数片段和行为正文因此经常走完整 JSON String；有些片段内部又包含 `items_json`。

这会增加转义、检查和错误定位的负担。它是 **当前桥接 profile 与应用数据封装的组合问题**，不构成“Lese 整个语言没有结构化类型”的结论。建议先改善 JSON schema／编码工具和结果检查，再评估有界 record/list 或宿主管理的句柄方案；不建议用任意文件写入接口绕过它。[SDK 类型表](../../scripts/vendor/leselang/operations/index.js)、[菜单值测试](../../scripts/tests/leselang-menu-state-values.test.mjs)。

### 4.2 预算明确，但调用者不容易预判完整结果大小

当前 scalar bridge 的 String 和 StringList 总文本均受 4,096 UTF-8 bytes 约束，Viento 也执行这一限制。独立真实 VM 探针验证过：恰好 4,096 bytes 的完整外层参数可通过；两个输入分别合规，合成后仍可能超限，返回 `leselang_scalar_limit`，不会截断后继续。

这种完整拒绝是正确的。可用性问题是调用者需要提前知道**完整编码后的结果**预算。建议目录暴露输入／结果预算、分页方式和可恢复错误，提供统一的 UTF-8 计量工具。项目能力目录每页 16 条、启动参数总计 16 KiB 等则是 Viento 的具体选择，应与 SDK profile 边界分别说明；其他目录不能一概视为每页 16 条。[边界探针](../test-results/menu-state-values-authoring/review-lese-probe.json)、[Viento 限制](../../engine/leselang-control.mjs)。

它已经影响完整作者任务：现有 [关卡行为示例](../../examples/topdown-collect/documents/behaviors/level.json) 原文为 6,557 bytes，紧凑 JSON 仍为 4,937 bytes。这个静态尺寸检查意味着完整正文无法直接塞进当前 `propose_create` 的单 String 参数；这不是本轮实际执行了一次创建失败。应讨论有界作者 DTO、明确的分步领域命令或受控数据句柄，不宜靠剪断原文适配预算。

### 4.3 操作目录容量很快会影响主线扩展

当前 SDK `createOperationRegistry` 最多接收 **32 项**，Viento 默认 saved-World 目录已有 **27 项**，只剩 **5 项**容量。独立 task scope 的 3 项不占这个目录，不能合算为 30/32。当前仍在边界内，未来若直接再追加 6 项就会违反这份 registry 合同。[registry 构建限制](../../scripts/vendor/leselang/operations/index.js)。

这不是编译器一般性的语言限制，却是做完整 IDE 自动化时需要近期解决的接口规划问题。建议明确每个 profile 的可发现容量、版本协商和按领域／任务划分目录的规则；如需扩大上限，应同步定义验证与资源边界。分范围后仍须保留类型、授权和修订的一致性，避免悄悄降级或随意拼接权限。

### 4.4 组合示例与实际诊断应一起提供

本轮用真实固定 worker 做了五次轻量执行：简单读取、未知操作、参数错型、辅助函数加 `main`、`bind` 组合。使用的是不可变的合成 World 查询端口和实际 Viento 服务，没有作者目录或写权限；它们验证编译／调用反馈，不替代真实工程验收。[原始记录](leselang-usage-feedback-2026-12-07.diagnostics.json)。

**辅助函数加 `main` 与 `bind` 均通过。** 例如当前已通过的组合写法：

```lese
fn main() = bind(
  first: studio.project.capabilities.summary(),
  body: studio.project.capability.summary(capability: "document.edit"))
```

这也校正了旧记录：能力目录测试的 [初始失败](../test-results/project-capabilities/lese-focused-initial.log) 曾被 [当轮记录](../test-results/project-capabilities/lese-author.json) 归因为多 `fn` 写法，但未保留完整失败源码和编译诊断；本轮最小程序证明不能把它概括成“多函数不支持”。最小示例、反例与 profile 版本应当直接进入 SDK／控制台入口，使调用者不用靠试错判断支持范围。

### 4.5 诊断需要贯穿 worker、SDK、宿主和编辑器

当前 worker transport 接受一个有长度限制的错误字符串，Node host 会包装为 `node_worker_failed: …`；Viento 再把执行失败和回调诊断包装到服务响应，控制台以文本显示。错误并非完全丢失，但这些层并不等于一个稳定的编辑器诊断合同。

建议保留并贯穿 `phase`、稳定 `code`、操作名、参数路径、源码 span 与修复提示。编译失败、权限拒绝、来源冲突、结果超限、用户取消和派发后的结果未知，应能被助手与编辑器区别处理。首先核对是哪一层压平了已有信息，再决定改上游协议还是 Viento 展示；本报告不假设编译器内部没有这些信息。[worker transport](../../scripts/vendor/leselang/node/transport.js)、[服务](../../scripts/lib/leselang-service.mjs)、[控制台](../../web/modules/app-leselang-control.js)。

本轮实际观察到的返回：

| 输入问题 | 诊断正文 | 缺少的实用信息 |
| --- | --- | --- |
| `studio.world.summry()` 拼错操作名 | `node_worker_failed: catalog expression operation signature rejected` | 具体错误名称、对应源码位置、候选操作名 |
| 把 `offset` 写成 String `"0"` | `node_worker_failed: catalog expression control source rejected` | `offset` 参数路径、期望 integer／实际 String、对应位置 |

两者最外层均为 `leselang_execution_failed`，内层 code 为 `leselang_worker_failed`。它们确实被拒绝，但返回没有可供编辑器消费的独立 span／hint。建议优先改善这一条真实出现的使用障碍，不要求为了诊断改动领域权限。

固定版本源码还能进一步定位归属：`CompileError` 已保留语法诊断／原生错误树；registered operations worker 在 `compile_task` 后将错误 `to_string()`，部分 `Display` 仅输出上表的类别。因而这里应优先**把已有编译信息穿透输出合同**，而不是从头给语言发明诊断系统。源码路径、固定 revision、指纹及对应片段保存在 [诊断记录](leselang-usage-feedback-2026-12-07.diagnostics.json) 中。

### 4.6 集成方仍承担大量生命周期工作

快照身份、回调期间及结束时的新鲜度、取消、权限撤销、单次应用、未知结果、提案失效与来源保真都需要宿主接好。当前实现已经证明这套分工能工作，也暴露了接入成本。

最具体的教训是曾在 Viento 的 JSON Pointer 回调验证中发现同步正则回溯阻塞。后来改成有界线性扫描，并用独立可终止进程验证。**VM Fuel 不会自动约束任意宿主回调；同一事件循环里的超时也无法打断同步阻塞。** 这是已修复的 Viento 问题，适合转化为 SDK 嵌入指南、取消检查及隔离测试模板。[缺陷与修复记录](../test-results/native-json-source-query/README.md#independent-input-admission-correction)。

就绪状态也应准确命名：当前目录发现只检查 worker 是否存在／可执行，实际协议有效性到执行时才验证；worker 交换超时也不覆盖所有运行前后 World 查询。建议保留发现的无副作用特性，区分 presence、最近一次验证和操作就绪，并单独定义宿主查询的取消／期限。具体影响需要在真实大工程里测量。[工具发现](../../scripts/lib/leselang-tool.mjs)、[服务](../../scripts/lib/leselang-service.mjs)。

## 5. 属于 Viento 的待办，不应记为语言缺陷

| 缺口 | 当前归属与后果 |
| --- | --- |
| 输入映射、组装、构建与交付未形成 Lese 作者闭环 | Viento 尚未映射对应操作；能从 GUI 完成或从 Lese 读取，不代表能由 Lese 创建／发布 |
| 复杂领域操作只覆盖少数片段 | 应复用已有领域服务补齐完整任务，避免按每个按钮机械生成操作 |
| 控制台仍是源码和 JSON 参数文本框 | 当前只有四个基础示例，目录主要是原始文本；缺少随操作目录生成的输入辅助、补全和来源导航 |
| 宿主任务只有独立读取范围 | 能读状态与有限日志，不能据此启动／取消任务；Lese 读取取消也不等于取消引擎任务 |
| 尚无 AI 对话和 Lese WASM 承载验收 | 不能由此推断上游没有 agent、模型或 WASM 能力；这里只评价 Studio 实际走过的路径 |

当前 27+3 的目录是覆盖清单，不是自动化成熟度评分。[当前缺口](../LESELANG_CONTROL.md#coverage-and-control-gaps)、[宿主任务范围](../LESELANG_CONTROL.md#host-task-read-scope)。

## 6. 建议推进顺序

以下是需求建议，不是已经确认的上游缺陷。

| 顺序 | 建议 | 主要归属 | 可验收的结果 |
| --- | --- | --- | --- |
| 近期 | 规划 32 项 registry 边界与领域／任务目录 | Lese SDK profile 与 Viento | 在主线新增操作前知道容量，按声明范围注册并验证；权限与来源合同不退化 |
| 近期 | 把 profile 语法、具名参数、组合、权限和取消做成版本绑定的最小示例 | Lese 文档／SDK，Viento 展示 | 初次接入者可完成一次读取、组合、提案和明确应用，失败能定位原因 |
| 近期 | 贯通结构化诊断与编辑器定位 | worker／SDK／Viento 分层核对 | 拼错操作、参数错型、拒权、来源冲突和结果超限有稳定类别及适当位置；不泄露不应暴露的上下文 |
| 近期 | 用一个真实作者任务补齐 Viento 控制闭环 | Viento | 从发现目标到审阅／应用／重新读取；覆盖权限拒绝、取消、冲突、未知结果，沿用同一领域服务 |
| 下一步 | 提供 schema、预算与分页的机器可读发现 | SDK 元数据扩展与 Viento 目录 | 人和助手可在运行前知道类型、效果、就绪原因、输入／结果边界；发现不等于授权 |
| 下一步 | 研究有界结构化值／编码工具，减少嵌套 JSON 负担 | SDK profile 与应用共同设计 | Unicode、完整结果、取消和原文保真不退化；通过测量证明减少了实际接入成本 |
| 持续 | 提供宿主生命周期及跨承载一致性测试套件 | Lese SDK 与 Viento | 用同一组读取／提案案例核对 native 与未来 WASM／原生 GUI，明确哪些保证由宿主实现 |

## 7. 不应从现有证据推出的结论

- 未针对 Lese 编译器／VM 做隔离的吞吐、内存、冷启动或大工程基准；不能据此断言比 JavaScript 快或慢。
- 原生 JSON 来源查询的 Rust/WASM 与 JS 比较属于 **Studio 核心与桥接成本**，不是 Lese VM 性能测量。Lese WASM 执行仍未在这条 Studio 路径验收。
- 保存态修订冲突、scalar 超限和权限拒绝中的预期失败不算语言 bug；测试夹具的导入、冻结对象或格式假设错误也不算。
- 目前这些接入记录没有提供一个新确认的上游编译器／VM 缺陷。它们支持可用性与 SDK 集成建议，不构成全面安全审计或成熟度认证。

**最希望保留的是“声明操作、明确权限、可核对结果”的小核心；最希望优先改善的是围绕这个核心的发现、诊断、结构化数据与宿主接入工具。** 对 Viento 而言，下一轮应把这些反馈落实到一个完整作者任务，而后再扩大操作数量。
