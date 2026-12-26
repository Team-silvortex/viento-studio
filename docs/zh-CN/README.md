# <img src="../../desktop/icon.svg" alt="" width="38" height="38" align="top"> Viento Studio

**讲好每一个故事，让每一种设计落地，让每个项目从构想走向交付。**

Viento Studio 是一款实验性的多用途 IDE。现在你可以写一份人物设定，让同一个角色走进 2D 游戏、小说和舞台，也可以把分镜剪成短片。

[我们的目标](../ROADMAP.md#general-workload-direction)是打造一款原生、可扩展的 IDE，让你既能亲手创作，也能把需求交给 Agent，由它在授权范围内独立完成设计、开发、验证和交付。你随时可以接手。

**[从源码启动](#从源码启动)** · [夜渡](#移动渡船) · [游戏](#做一个-2d-游戏) · [短片](#剪一部短片) · [文档](../README.md) · [English](../../README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../showcase/ferry-zh-CN.webp">
  <img src="../showcase/ferry-zh-CN-still.webp" alt="《夜渡》的场景编辑器。把渡船拖向灯塔，撤销，再重做。只有渡船的横坐标发生变化。">
</picture>

[回放 9 秒](../showcase/ferry-zh-CN.webp) · [静态图](../showcase/ferry-zh-CN-still.webp) · **[下载《夜渡》工程](../showcase/night-ferry.viento.zip?raw=true)**（54 KB）

## 移动渡船

*最后一位乘客，是一袋信。* 这是 `documents/characters/ferry.md` 里故事的开头。试着让船靠近灯塔，看看它的位置和故事分别存在哪里。

1. 在[桌面版作品库](#从源码启动)选择 **导入迁移包**，打开 `docs/showcase/` 下的 `night-ferry.viento.zip`，导入到新目录。
2. 进入 **构建与运行 → 场景预览 → 编辑场景布局**。选中 **Ferry**，把渡船拖向灯塔。
3. 按 <kbd>Ctrl</kbd> + <kbd>Z</kbd> 撤销，再按 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> 重做。此时移动还在草稿里。
4. 选择 **预览布局修改 → 保存布局**。重新打开场景，新位置保存在 `documents/scenes/harbor.json`，渡船的故事原样保留。

演示录自本地 [0.4.0 编辑器](../RELEASE_0.4.0.md)，另加了按键提示。这几步无需安装游戏引擎。

## 做一个 2D 游戏

人物的身世留在原始设定里，游戏专用的数值写进[玩家投影](../OBJECT_PROJECTIONS.md)。把角色放进场景，绑定操作，再将关卡组装成游戏。

| [水晶庭院 · Crystal Courtyard](../../examples/topdown-collect/README.md) | [空中穿越 · Sky Crossing](../SECOND_2D_GAME.md) |
| --- | --- |
| [![旅行者面前有三簇金色水晶和红色危险区，当前得分为零，生命值为三](../test-results/topdown-collect/native-final/keyboard/frames/visit-02-state-0003-frame-000001.png)](../test-results/topdown-collect/native-final/keyboard/frames/visit-02-state-0003-frame-000001.png) | [![跑者面前的平台、尖刺和检查点](../test-results/full-blank-platformer/early.png)](../test-results/full-blank-platformer/early.png) |
| 编辑前先复制[完整示例目录](../../examples/topdown-collect/)。集齐三颗水晶，打开大门。 | 导入 [Second Chance 版本](../test-results/menu-recovery-order/Sky%20Crossing%20-%20Second%20Chance.viento.zip?raw=true)，试试从检查点满血重来。 |

可以[从空白工程开始](../FIRST_2D_GAME.md)，也可以给游戏[加上存档和继续功能](../GAME_PROGRESS.md)。在 Linux 上试玩这两个工程需要 **Godot 4**。导出的引擎工程可以继续编辑，运行时仍需 Godot。

## 打开已有工程

在 Linux 作品库选择 **打开源码文件夹**，可以[跨文件检索、逐项选择替换和审阅保存](../SOURCE_WORKSPACE.md)。选中文件后，点左侧的 **ƒ** 打开[语言服务](../LANGUAGE_SERVICES.md)，按 **F12** 查找定义。选用本地语言工具前请先核对配置。

选择 **打开 Godot 工程** 并选中 `project.godot`，可以[从报错跳回源码、修复并再次运行](../GODOT_PROJECT_PREVIEW.md)。确认保存会更改原工程，运行使用临时副本。请只运行可信工程。

## 剪一部短片

从 *LAST TRAIN* 到 *NEXT STOP*，两个版本差在哪儿？导入[《末班车》工程](../test-results/film-delivery/Last%20Train.viento.zip?raw=true)，打开 `documents/episodes/platform.json`，选择 **源码编辑 → 单集制作卡**。工程保留了七版剪辑和两版成片，画面和提示音都很简单。

| [剪辑时间线](../FILM_TIMELINE.md) | [对比两版成片](../FILM_SHORTS.md#compare-two-movies) |
| --- | --- |
| [![《末班车》时间线里的文字动画和关键帧](../test-results/film-motion/motion-editor-zh-CN.png)](../test-results/film-motion/motion-editor-zh-CN.png) | [![同步对比两版成片，标题分别为 NEXT STOP 和 LAST TRAIN](../test-results/film-delivery/compare-zh-CN.png)](../test-results/film-delivery/compare-zh-CN.png) |
| 选择 **剪辑时间线**，试着裁短镜头、移动声音，或让标题动起来。 | 选择 **检查单集 → 审片与交付**。把 **版本 A** 设为 C007，**对照版本 B** 设为 C006。 |

把两版成片一起停在 **0.960 秒**，看看标题的变化。C007 的第一个镜头还短了四帧。

安装 FFmpeg 等依赖后即可[在 Linux 本地渲染](../FILM_TIMELINE.md#render-an-mp4-on-linux)。想直接看交付结果，可以[下载交付包](../test-results/film-delivery/EP01-C007-delivery.zip?raw=true)，其中有 MP4、时间线、审片记录和校验清单。

## 从源码启动

准备 **Node.js 24**、**稳定版 Rust** 和 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)。浅克隆可以跳过早期作品和素材的完整历史，节省下载量和磁盘空间。

```sh
git clone --depth 1 https://github.com/Team-silvortex/viento-studio.git
cd viento-studio
rustup target add wasm32-unknown-unknown
npm ci
npm run desktop:dev
```

在作品库中[选择模板新建工程](../GETTING_STARTED.md)，或导入上面的示例。界面支持简体中文、英语和日语。

[在浏览器中打开已有工程](../GETTING_STARTED.md#open-an-existing-workspace-in-a-browser) · [桌面版](../../desktop/README.md) · [Android 支持范围](../../mobile/README.md) · [源码和安装版本](../STATUS.md)

## 工程与开发

- **创作**　可[编辑原文或字段](../FIELD_EDITING.md)，也可以[插入媒体](../MEDIA_RESOURCES.md)。每个[工程](../WORKSPACE_LAYOUT.md)在应用目录之外保存自己的类型、模板、正文和素材。[Epic of Viento Line](../examples/README.md) 是独立的官方示例作品。
- **分享**　[导出工程或指定资源](../PROJECT_WORKFLOW.md#7-share-reuse-or-migrate)。要让对方接着编辑，选 `.viento.zip`。只想把部分内容带到另一个工程，选 `.viento-package.zip`。
- **架构**　当前的 [Web/Tauri 宿主](../ARCHITECTURE.md)支持用 [LeseLang](../LESELANG_CONTROL.md#coverage-and-control-gaps) 控制部分操作，写入提案由你审阅并明确应用。[Bevy](../BEVY_BACKEND.md) 目前只支持无头运行。基于 Nuislang、ns-nova 和 yalivia 的原生界面与运行时仍在[规划中](../ROADMAP.md)。

开发时可运行 `npm run check -- --app-only`，用临时工程完成[应用检查](../TESTING.md)。

[参与开发](../../.github/CONTRIBUTING.md) · [0.5.0 目标](../MILESTONE_0.5.0.md) · [反馈问题](https://github.com/Team-silvortex/viento-studio/issues) · [安全反馈](../../.github/SECURITY.md) · [GPLv3](../../LICENSE)

[0.4.2 更新说明](../RELEASE_0.4.2.md) · [源码与桌面验收](../test-results/release-0.4.2/README.md) · [历史记录](../history/README.md) · [英文文档维护约定](../DOCUMENTATION.md) · [0.3.2 中文存档](../../README.zh-CN.md)
