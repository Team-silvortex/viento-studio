# Studio LeseLang 控制验证

日期：**2026-12-02**。基线 `ef6ea97a55ff04ae2e4a9ea910c571ded438cd29`，应用版本保持 **0.3.1**，本目录记录后续工作树的 Studio 控制接入；没有发新版、更新已安装程序或迁移作者格式。[操作与工具准备指南](../../LESELANG_CONTROL.md)。

## 已接通的范围

独立 **Lese 控制** 工作台使用固定官方 SDK 与外置 Rust worker v4，查询冻结保存态 World／对象／字段，或准备一个 `property.set` 提案。程序运行不保存；验证并发布提案后，由作者审阅并明确应用。应用沿原 World 修订、锁与保真发布流程；失联结果标为 unknown，ID 已消费，不自动重派发。游戏脚本、构建和引擎运行保持各自接口。

## 本轮结果

| 验证 | 结果与边界 |
| --- | --- |
| 完整应用 | **9947 项：9247 通过、700 条件跳过、0 失败／取消**；1796 份 JS 语法、API 契约、版本一致性通过。Node24.21.0，906个测试文件；Lese原生用显式worker路径启用。 |
| 最终相关回归 | **136/136**，含Lese合同、服务、真实VM／CLI、HTTP、UI、传输、World、模块和三语；与完整应用重叠，不相加。 |
| 跨域模块 | **46/46**；新增控制模块后，物理与3D各编辑域的依赖／端口隔离保持。 |
| 官方协议 | **2/2**，固定上游的真实worker v4 wire测试。 |
| 本机默认工具 | 七个操作 **12次 verified**；无env覆盖，发现应用缓存worker。u64分页、optional命中／缺失和字段提案实际执行，10文件全程不变、apply为0。 |
| 新控制台浏览器 | Chrome→真实HTTP→Rust VM→World；6组断言、5请求、7截图，中文／英文／日文390px无横向溢出。 |
| 原工作台浏览器 | 7组既有设置／模板／World／构建／导出入口、普通剧本保存与可选导出隔离验证通过。 |
| 保真 | 15641个受保护旧文件字节不变；包括180份示例／Schema及15454份旧验证材料。完整应用前后2077份应用来源摘要一致。 |
| 打包／移动 | 只读枚举和规则检查包含新SDK／合同／视图，不包含worker；实际移动能力缺省，三个Lese路由501。不是新安装或设备验收。 |

首次完整检查暴露八处旧模块数量断言（23／45），已同步为24／46，隔离断言保留；[首轮日志](application-initial.log.gz)单独保存。最终完整检查是在冻结源码上重跑取得的结果。实测还修复了具体VM诊断被通用消息遮盖、无效UTF-8被替换后执行两项问题；裸非法字节、分块多字节和未完成TCP正文断开均有拒绝／取消回归。

## 真实作者纵切

临时合成双文档工程的10份初始文件在查询、坏源程序和提案阶段全部原字节保持。唯一一次点击 **应用提案** 只把 `documents/characters/traveler.md` 的字段值100改为125；BOM、CRLF、另九份文件及稳定身份保持，普通Studio刷新显示保存后的字段。未保存正文会阻断控制请求，并保留原草稿。该流程没有自动创建作品库工程或调用原生文件选择器。

[浏览器原始报告](browser.json) · [宽屏提案](proposal-1440.png) · [中文390px](proposal-zh-CN-390.png) · [英文390px](proposal-en-390.png) · [日文390px](proposal-ja-390.png) · [具体编译诊断](invalid-source-1440.png) · [普通草稿保护](dirty-draft-protection.png)

## 保存的证据

- [最终回执](final-verification.json)、[完整应用日志](application-check.log.gz)、[最终相关回归](targeted-tests.log)、[跨域模块回归](domain-assembly.log)、[正文／HTTP回归](http-body-regression.log)。
- [七操作真实报告](native-catalog.json)、[官方wire测试](upstream-wire.log)、[本机准备receipt](tool-preparation.json)、[打包与移动探针](packaging-mobile.json)、[原工作台浏览器](existing-system-browser.json)。
- [源码前摘要](application-sources-before.json.gz)、[源码后摘要](application-sources-after.json.gz)、[保护核对](preservation.json)、[受保护文件摘要](protected-files.json.gz)、[图谱旧对象保留](atlas-review.json)、[证据完整索引](evidence-inventory.json)。

## 范围限制

只验证Linux Node／Chrome与Rust控制worker。原生编译使用已安装stable Rust1.95覆盖上游1.98 pin，准备到作者工程之外的应用缓存；发现本身只检查存在及执行权限，不能认证二进制来源。默认缓存与显式preparereceipt、官方SDK 27模块摘要及MIT来源分别保存。

一程序一提案、每服务16份／5分钟，审阅撤销不立即删除服务记录。应用只收ID，派发前消费；unknown不重试，取消不撤销已完成普通保存。没有模型调用、游戏行为语言替换、跨重启控制草稿、更多领域命令、移动原生VM、Tauri安装或设备交付声明。
