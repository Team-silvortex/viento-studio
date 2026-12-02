# 0.3.2 源码发布验证

2026-12-02。本轮将 Studio 的 Lese 控制台、16 项类型化操作和首次行为命名动画片段选择纳入 **0.3.2 源码版本**。功能、预算与交付范围见[发布记录](../../RELEASE_0.3.2.md)。既有 [Lese 初版](../leselang-control/README.md)和[动画／Lese 专题](../scene-behavior-create-animation/README.md)保留其 0.3.1 工作树执行时点与原始字节，不改标为本轮浏览器或 Godot 重跑。

版本与源码归档专项 **8/8 通过，零跳过**。[日志](version-source-archive.log)覆盖版本、安装计数、数据身份和临时源码包；[版本变化](version-change.json)记录九份版本文件，Android 编号 `1003002`、macOS 包编号 `1.3.2`，应用身份仍为 `io.viento.studio`。

[内容审查](content-audit.json)核对官方 SDK 来源、MIT 许可证、证据索引和作者归档；worker、工具链和构建缓存不纳入提交或源码分发。枚举数量保留审查当时范围，不重标为最终完整提交的文件数。图谱只将三个功能的十一个交付单元从 2 调整为源码交付 3，其他评分、实现、关系和旧证据保持，见[语义核对](atlas-semantics.json)。

升版后的[完整应用日志](application-check.log.gz)与[回执](application-status.json)确认 **10016 项，9316 通过，700 条件跳过，零失败／取消**；1803 份 JavaScript、API 契约、版本一致性和 909 个测试文件均完成。2090 项应用／锁文件输入在[开始](application-sources-before.json.gz)与[结束](application-sources-after.json.gz)摘要一致；[旧文件保全](preservation.json)核对 15723 项旧文件零变更，[版本逆变换核对](version-only-audit.json)另外证明九份版本文件仅含预期版本字段变化。实际交付边界见[最终验证](final-verification.json)。指纹预检发现此前应用清单未包括 Cargo.lock，已[停止早期运行并保留日志](application-initial-interrupted.log.gz)；正式运行前补齐全部 tracked 锁文件。这是发布输入清单范围修正，不是应用测试失败。

本轮仅提交推送源码，不更新本机安装、不自动创建标签或 GitHub Release。最近安装验收仍为 0.2.0；没有新增 Android／其他系统安装、可见窗口、扬声器、Bevy 功能对等、完整参考游戏、存档或独立游戏发行验收。远端 CI 状态按 GitHub Actions 的实际运行另行判断。
