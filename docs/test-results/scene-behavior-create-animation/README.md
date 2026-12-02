# 首次行为动画片段选择与 Lese 创作控制验证

2026-12-02，0.3.1 后续工作树。本轮补齐首次创建行为的命名动画片段选择，以及共享领域目录、String 词元填入与 `behavior.create` 提案的 Lese 控制链。未发布、安装或修改作者格式／运行协议；既有示例保持原文。

## 实测结果

- [真实 Chrome 报告](browser.json)：从官方空模板开始，通过正常创建、源码保存和审阅入口形成七文档工程；同名片段按不同 ID 区分，明确选择第二片段并填入已有 String 参数。读取、选择和审阅均零写入；普通界面与 Lese 各沿原有事务保存三个文件。中英日 390px 布局无页面或对话框水平溢出。
- [GUI 作者的 Godot 实测](native-gui/verification.json)与 [Lese 作者的 Godot 实测](native-lese/verification.json)：各有十二条账本事件，分别记录 51／52 个实际 Node2D 样本。未改动的官方脚本发布 `checkpoint/hello`，驱动第二片段的 `select`、`play`，对象偏移从约 55 逐步到 100 并自然完成；独立观察器只读取结果，不发事件、播放、跳转或推进时钟。每份工程的二十八个作者文件、四十六个标准生成文件字节不变。
- [针对性 UI 测试](targeted-ui.log) 72/72，[相邻 UI 回归](adjacent-ui.log) 295/295；[Lese 核心与 HTTP](lese-host.log) 37/37，[创建／目录领域回归](domain-regression.log) 30/30，[既有 HTTP／World 回归](http-regression.log) 27/27。以上分组存在交叉，不相加作为覆盖率。

[新增目录操作的原生验收](native-directory/report.json)另运行六项操作、八个真实 Rust VM 程序，核对两个同名片段及两份脚本的身份与来源。它在临时副本中逆转本次精确追加，再以浏览器保存前的十四项非隐藏文件哈希及 World 修订核对创建前状态；原 GUI 二十八文件、副本二十六文件在读取前后不变。没有 World 命令或提案；这不是第二次 GUI 创作，也不是故障恢复测试。报告与原样探针源码保留当次绝对路径，复现时需换成本机仓库与临时验收路径。

## 完整回归与保全

[完整应用日志](application-check.log.gz)涵盖 1803 份 JavaScript 语法、API 契约、0.3.1 版本一致性与 909 个测试文件：**10016 项，9316 通过，700 条件跳过，零失败或取消**。本轮 Lese 原生测试显式启用。前后 [2084 项应用输入](application-sources-before.json.gz)与[结束摘要](application-sources-after.json.gz)一致；[15668 项既有文件保全](preservation.json)包含全部旧 Lese 证据。详见[最终验证](final-verification.json)。

## 证据与复现

浏览器驱动位于 `scripts/tests/scene-behavior-create-animation-smoke.mjs`，使用真实 Chrome、HTTP 服务与显式准备的外置 Rust worker。仅初始化官方空模板目录；定义、场景、两份原样官方 TXT 脚本、动画、同名片段、组装与首次行为均经正常 Studio 控件或普通源码保存创建。Lese 比较工程复制自保存首次行为之前的 GUI 工程，单独运行 Rust VM 查询、纯填入、完整提案和明确应用；并非第二次从空白创建整工程。

[GUI 作者归档](gui-author.tar.gz)和 [Lese 作者归档](lese-author.tar.gz)保留本次完整二十八文件树，含真实创作产生的 `.viento` 事务登记，不依赖 Git 忽略目录。归档来自临时验收工程，不含用户作品。相应 [GUI 计划](gui-plan.json)和 [Lese 计划](lese-plan.json)保留冻结构建输入。

原生驱动 `scripts/tests/scene-behavior-create-animation-native-smoke.mjs <authorRoot> <新的临时输出目录>` 通过 `VIENTO_GODOT_BIN` 明确指定工具，运行真正 `buildProject` 和独立观察场景。原始进程输出、观察器源码、事件、快照、作者哈希和全部生成文件哈希分别保存在 `native-gui/`、`native-lese/`。

## 范围

首次选择不会推断参数语义，不增加参数、不改动画或启动播放；只填入用户明确选择的现存 String。旧 schema 1／2 无命名片段时保留手动输入，不升级或生成片段。Lese 目录与参数结果受官方 worker 单 String 4096 UTF-8 字节限制；普通创作参数继续使用已有 32KiB 预算。提案完整展示正文和两项逻辑变化，通过 opaque ID 明确应用既有三文件事务；未知结果不重试。

本轮只证明首次动画行为创建这一段，不代表完整游戏从空白复建、安装包验收、Bevy 动画运行、Android 设备或任意 GUI 自动化已经完成。旧 Lese 七操作与旧音频验收仍保留各自历史范围。
