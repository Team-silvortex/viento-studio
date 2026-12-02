# cookie 私有 Cookie 的 fork 随机数修复

2026-12-02，0.3.2 之后的源码安全修复。处理仓库 Dependabot 告警 **9**：`GHSA-8wcq-xq25-7fhm`／`RUSTSEC-2026-0594`／`CVE-2026-140014`，等级为中危。

[cookie 官方公告](https://github.com/rwf2/cookie-rs/security/advisories/GHSA-8wcq-xq25-7fhm)说明，受影响版本的私有加密 Cookie 使用线程本地随机数生成器提供 AES-GCM nonce。下列条件同时成立时，fork 后的进程可能复用 nonce，影响私有 Cookie 的保密性和完整性：

1. Unix 类系统执行 `fork()`，随后没有 `exec()`。
2. 执行 fork 的线程在此前使用过 `rand::thread_rng()`，包括其他库的间接调用。
3. fork 后至少两个进程在原来那条线程上，以相同密钥继续密封私有 Cookie。

官方修复版 **0.18.3** 直接向操作系统取得 nonce 随机数。[RustSec 公告](https://rustsec.org/advisories/RUSTSEC-2026-0594.html)与[上游发布](https://github.com/rwf2/cookie-rs/releases/tag/0.18.3)记录相同补丁版本。

## 当前依赖与修复范围

`src-tauri/Cargo.lock` 将 `cookie` **0.18.2 → 0.18.3**，仅修改该包的版本和 checksum；其余 504 个锁定包、依赖边和 `Cargo.toml` 保持。本轮不增开可选 feature，也不更新 Tauri 或其他库。

本机当前产品依赖图经 `cargo tree --locked --offline --manifest-path src-tauri/Cargo.toml -e features -i cookie` 核对，cookie 由 Tauri／运行宿主传递引入，仅启用 `default`，没有启用 `private`、`secure` 或 `signed`。其中受告警影响的 `PrivateJar` 加密实现属于 `private` 可选能力，`secure` 也会引入它。

应用源码未发现 `PrivateJar` 使用或显式 `fork()` 调用，未发现满足上述“同一 fork 线程、多个进程、同密钥继续密封”的路径。这是当前源码与本机构建配置的核对结果，不能代替未来 feature／部署或其他平台审查。处理采用官方补丁升级，保留告警记录，不以手动 dismiss 代替修复；远端状态由推送默认分支后的依赖扫描确认。

## Lese、数据与交付

该变更属于 Tauri 承载的传递依赖补丁，未改变 Studio 领域能力，Lese 无需新增或修改合同。现有 **16 项操作**、权限、参数／结果、来源修订及单次提案／应用保持；真实 Rust VM 与现有 HTTP／宿主回归仍作为本轮检查的一部分。游戏行为、作者格式、运行协议、worker v4 和 Godot 0.49.0 均保持。

应用版本仍为 **0.3.2**。本次只修复源码锁定依赖，不重打安装包或更新本机程序；最近安装验收仍为 **0.2.0**。目标平台和现有安装是否包含补丁须按各自产物确认，不能由本机源码检查外推。

本机 `cargo test --locked` 为 **61 通过、1 忽略、零失败**，包含 5 项优化构建的 glib 检查；桌面关闭／库／工作区、版本／源码归档及真实 Lese VM／HTTP 宿主回归为 **56/56、零跳过**。2090 项应用输入中只有 `src-tauri/Cargo.lock` 变化，另外 2089 项保持。验证覆盖当前 feature 构建与既有行为兼容；未将它记作 fork 后私有 Cookie 路径的漏洞复现或启用验证。

依赖差异、feature 图、原生 Rust 检查、真实 VM／宿主回归、来源保全及实际命令见[本轮安全验证](test-results/cookie-security-2026-12-02/README.md)。旧发布与开发报告保留原版本、摘要和执行时点；功能图谱只刷新引用指纹，不改变功能、评分或证据语义对象。
