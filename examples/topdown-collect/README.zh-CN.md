# Crystal Courtyard / 晶石庭院

第一份俯视收集参考游戏，使用普通作者文件连接设定、玩家投影、四场景、原生物理触发、相机、HUD、动画、声音、键鼠运行菜单、暂停和新尝试。先复制本目录，再用当前源码 Studio 打开副本；作者步骤、玩法与素材许可见 [工程内指南](documents/guide.md)。

方向键移动，收集三枚金色晶体后青色门开启，进入门后出口通关。红色区域每次进入扣一点生命，三点耗尽后失败。开始／通关／失败页可点击按钮，或使用 Tab／方向键选择、Enter／Space 确认，开始新尝试或结束预览。游玩时 **P 暂停／恢复，R 从当前关卡重新开始**；暂停菜单支持继续／结束，重新开始需先恢复。**Escape 始终结束预览，不是暂停。**

从仓库根目录检查和构建：

```sh
npm run project:build -- --command plan --root examples/topdown-collect --target documents/projects/game.json
VIENTO_GODOT_BIN=/绝对路径/Godot可执行文件 npm run project:build -- \
  --command build --root examples/topdown-collect --target documents/projects/game.json
```

在界面中选择 **构建与运行 → 项目组装**，打开 `documents/projects/game.json`，检查、构建后启动窗口预览。直接运行生成工程前需要用 Godot 导入素材；正常 Studio 运行链负责这一步。全部玩法保存在已登记 TXT 行为中，不修改生成工程。菜单、暂停与重开使用现有官方起始脚本的完整原文；旧的按动作重试脚本仍作为已登记作者数据保留，但不再同时绑定到三页菜单。

玩家背景只保存在设定原文，投影保留引用；拾取后隐藏触发区并关闭监测，开门后关闭碰撞，始终保留逻辑实例直到该次场景退出。新尝试明确复位 `score=0`、`health=3`、`door_open=false`，重建关卡实例；暂停保持本次位置、收集和生命进度。

这是有限会话下的参考工程，不代表 0.3 或 0.5.0 完整验收。保存态示范组合与本轮实际验证范围分别阅读；没有据此声称从空白逐步界面复建、跨启动存档、30 分钟持续运行或独立游戏发行完成。当前运行仍需 Godot，HUD 和运行菜单英文避免依赖尚未接通的中日文字体资源。源码／平台／安装覆盖见 [状态](../../docs/STATUS.md)。

本目录全部为合成示范数据。六份 SVG 与三份短 WAV 为原创 **CC0-1.0** 素材；作者脚本与其余文本遵循仓库 [GNU GPL v3 许可证](../../LICENSE)。`.viento.zip` 保留工程内指南及许可说明，顶层 README 不属于作者正文。
