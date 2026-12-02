# Viento Studio

Viento 是面向原创设定、多媒介叙事与游戏创作的实验性 IDE，正在打通 **设定 → 投影 → 场景实现 → 组装构建 → 工程交付**。工程独立保存类型、模板、正文、元数据与素材；编辑器提供内置创作工具，语义核心和执行后端分别维护。

原生方向是 **Nuislang、ns-nova 与 yalivia runtime**。目前使用 Web / Tauri 宿主，通过 Godot 4 验证二维创作与运行闭环，通过 Bevy 无头通道检验引擎间的接口边界。原生执行和 GUI 迁移仍在开发路线内。

[快速开始](docs/GETTING_STARTED.md) · [文档中心](docs/README.md) · [当前能力与平台](docs/STATUS.md) · [项目工作流](docs/PROJECT_WORKFLOW.md) · [开发路线](docs/ROADMAP.md)

## 当前状态

当前源码版本为 **0.3.2**：首次添加场景行为时可按名称与完整 UUID 选择已保存动画片段，填入现有文本参数；Lese 控制台通过真实 Rust VM 提供 16 项保存态查询、参数填入和字段／首次行为提案操作，审阅后明确单次应用，复用原有 World 命令与三文件事务。0.3.1 的参数、名称与音轨辅助及此前影视、复制、往返、重启／暂停／菜单继续保留。本机 Linux 已安装版本仍为 **0.2.0**；本次只发布源码，不构建或更新安装。版本、平台与验证范围见[当前状态](docs/STATUS.md)，本版内容见[0.3.2 记录](docs/RELEASE_0.3.2.md)，本次发布检查见[发布验证](docs/test-results/release-0.3.2/README.md)。

| 创作环节 | 已有能力与操作指南 |
| --- | --- |
| 设定与资料 | [工程模板](docs/PROJECT_TEMPLATES.md)、Markdown / 文本 / JSON / YAML 的源码与[字段编辑](docs/FIELD_EDITING.md)、对象关系、中英日界面、[图片／视频／音频](docs/MEDIA_RESOURCES.md) |
| Studio 控制 | [LeseLang 控制台](docs/LESELANG_CONTROL.md)：读取保存态 World、对象／字段及场景创作目录，审阅字段修改或首次行为创建提案后明确应用；需显式准备外置原生 worker |
| 影视策划 | [影视模板与工作流](docs/FILM_WORKFLOW.md)：人物、剧本场次、分镜、拍摄地点、道具、制作计划与素材迁移；当前不含剪辑或成片渲染 |
| 设定投影 | 同一 OC 的独立 [RPG、视觉小说、文学与戏剧投影](docs/OBJECT_PROJECTIONS.md)，保留原对象身份与属性来源 |
| 二维场景 | 实例、分组、布局与草稿预览，[片段配方](docs/SCENE_COMPOSITION.md)、[行为](docs/SCENE_BEHAVIORS.md)、[声音](docs/SCENE_AUDIO.md)、[动画](docs/SCENE_ANIMATION.md)和[物理](docs/SCENE_PHYSICS2D.md)各自提供编辑入口 |
| 项目运行 | Godot [多场景组装](docs/PROJECT_ASSEMBLY.md)、切换、[共享状态](docs/PROJECT_SHARED_STATE.md)、[事件](docs/PROJECT_EVENTS.md)，以及独立运行观察与[验收用例](docs/RUNTIME_CASES.md) |
| 工程交付 | 检查来源、工具依赖及文件库存，导出可迁移的[后端工程](docs/BACKEND_PROJECTS.md)；作者工程、选择式资源包和单素材另走[导出流程](docs/EXPORT.md) |
| 三维实验 | 独立 [Scene3D 创作与预览](docs/SCENE3D.md)，含相机、灯光、雾和粒子场，以及 Godot 源工程导出 |

Godot 产物需要相应引擎工具。[Bevy](docs/BEVY_BACKEND.md)提供数据工程与 Rust 作者行为两条无图通道：数据通道支持简单项目组装及入口场景的有限无头回放；Rust 通道可交付 Cargo 源工程，但尚不支持项目组装。两者均未接入图像窗口、声音、动画和物理。嵌入运行视口、外部 IDE / LSP、独立游戏程序发行及原生 Nuis 执行仍待开发。细分范围与成熟度见 [功能图谱](docs/FUNCTION_ATLAS.md)。

运行观察分别保存已确认事实、未决请求和留存范围，来源来自冻结构建；事件面板可查看发布与逐接收者的业务帧、空闲帧和物理帧。**未确认不表示回调尚未执行，音频应用回执也不代表设备已经出声。** 当前仍受有限会话预算约束，具体合同见[执行中间层](docs/BACKEND_MIDDLEWARE.md)。

## 从源码开始

推荐使用已验证的 Node.js 24、Rust 稳定版及 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)。

```sh
git clone --depth 1 https://github.com/Team-silvortex/viento-studio.git
cd viento-studio
rustup target add wasm32-unknown-unknown
npm ci
npm run desktop:dev
```

在首页新建工程、打开已有文件夹或导入 `.viento.zip`。浏览器启动、第一份文档和可复制的合成样例见 [快速开始](docs/GETTING_STARTED.md)；安装包构建见 [桌面说明](desktop/README.md)，Android 预览宿主见 [移动端说明](mobile/README.md)。

源码另提供[本机 Lese 控制](docs/LESELANG_CONTROL.md)，从 `npm run leselang:prepare -- --source /absolute/path/to/leselang` 准备固定修订的 Rust worker；可在内置控制台或 `npm run leselang -- --root /absolute/path/to/workspace --catalog` 进入。程序只查询或准备提案，保存需显式应用。

应用代码检查使用 `npm run check -- --app-only`，测试创建临时样例；按修改范围选择其他检查，见 [测试指南](docs/TESTING.md)。

## 工程与资料

工程的清单、正文、模板、元数据、素材和可重建缓存分开保存。应用升级、作者工程迁移和后端工程交付各有入口，目录与数据权威规则见 [工程布局](docs/WORKSPACE_LAYOUT.md)。

原作品 **Epic of Viento Line** 是独立的[官方内容示范](docs/examples/README.md)。仓库中的 [Scene2D](examples/scene2d/README.md)、[动画](examples/scene-animation/README.md)、[声音](examples/scene-audio/README.md)等合成样例用于验证工作流；新建空白或游戏模板不会自动装入这些内容。

## 参与开发

先读 [贡献指南](.github/CONTRIBUTING.md) 与 [系统架构](docs/ARCHITECTURE.md)。模块边界见 [Studio 模块](docs/STUDIO_MODULES.md)，共享语义接口见 [engine](engine/README.md)，后端接入见 [执行中间层](docs/BACKEND_MIDDLEWARE.md)。

需求和问题通过 [Issues](https://github.com/Team-silvortex/viento-studio/issues) 反馈，安全问题使用[私密报告说明](.github/SECURITY.md)。程序许可证见 [LICENSE](LICENSE)。

仓库保留早期程序、作品正文和素材的完整 Git 历史；浅克隆适合当前开发。发布、修复与验收记录从 [历史索引](docs/history/README.md) 查阅，既有工程的版本兼容见 [ADR 0001](docs/adr/0001-product-version-and-data-compatibility.md)。
