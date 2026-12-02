# cookie 安全修复验证

2026-12-02，基线 `135a0a42`，应用仍为 0.3.2。针对[Dependabot 9](https://github.com/Team-silvortex/viento-studio/security/dependabot/9)／`GHSA-8wcq-xq25-7fhm`，将 Tauri 传递依赖 `cookie 0.18.2` 定向升级为 `0.18.3`。[安全说明](../../SECURITY_COOKIE_2026-12-02.md)与[原告警摘要](alert-before.json)说明适用条件；未以手动关闭代替补丁。

## 实际修改与检查

- [依赖更新日志](cargo-update.log)、[原始差异](lock-change.patch)和[锁文件核对](lock-audit.json)：505 个锁定包中仅 cookie 的版本与 checksum 两个值变化，其余 504 个包及依赖边不变，Cargo.toml 不变。
- [反向依赖](tree-after.txt)和[完整特性树](features-after.txt)：Tauri／tauri-runtime／wry 引入 cookie 0.18.3，仅 cookie default；没有 private／secure／signed。未发现应用层 PrivateJar 或显式 fork 后继续密封 Cookie 路径。兼容检查没有启用新 feature 或伪造漏洞复现。
- `CARGO_BUILD_JOBS=2 cargo test --manifest-path src-tauri/Cargo.toml --locked` **61 通过、1 忽略、零失败**，包含全部 5 项既有 glib 优化回归。[原始日志](native-tests.log.gz)保留已有编译警告。忽略项为需要明确源工程的全尺寸迁移，不算通过。
- 桌面关闭、库、工作区、源码归档、版本及 Lese 真实 Rust VM／HTTP 宿主回归 **56/56，零失败、零跳过**。[日志](host-regression.log)与[最终命令和回执](final-verification.json)保留实际范围；不把它标为再次运行完整应用测试集。
- [来源核对](source-delta.json)：0.3.2 发布的 2090 项应用／锁输入中，仅 Cargo.lock 变化，另外 2089 项不变。[结束摘要](application-sources-after.json.gz)留存本次结果。[保全核对](preservation.json)验证 15740 项既有示范、schema 和历史证据原字节不变，完整路径见[摘要清单](protected-files.json.gz)。

Lese 操作、领域合同与作者数据没有变化，沿原 16 操作验收；本轮不新建功能评分或修改历史证据，图谱仅刷新当前来源指纹。没有重打包或更新安装，未新增 Android、其他系统、可见窗口或私有 Cookie 的利用路径验收。告警是否自动关闭以推送默认分支后 GitHub 的实际状态为准。
