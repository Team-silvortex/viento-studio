<a id="场景导航等待动作与事件"></a>
# Scene navigation by action or event

Two ordinary Godot author starters, introduced source0.2.10, connect start→play→result through existing scene requests, input maps, events, source review/save: **Switch scene by action** and **Switch scene by event**. They do not turn HUD into buttons or decide win/lose. [Menus](PROJECT_MENU.md), [pause](PROJECT_PAUSE.md), [retry](SCENE_RETRY.md), and [restart](SCENE_RESTART.md) now provide separate facilities.

This guide follows source **0.3.5**, not the locally verified **0.2.0** installation. [Status](STATUS.md) separates evidence. The exact preceding document remains in [Chinese](SCENE_NAVIGATION.zh-CN.md); earlier version/boundary wording is historical.

<a id="在内置编辑器中设置三个场景"></a>
## Configure start, play, and result

1. Save three Scene2D documents into one [assembly](PROJECT_ASSEMBLY.md), start as entry. Behavior carriers require stable v2/v3 instances; target may be any supported saved member. Start/result may use one controls:none carrier.
2. [HUD](SCENE_HUD2D.md) can show “Press Enter to start/return” and shared score. HUD is display-only; editor example values do not enter gameplay.
3. Save an [input map](PROJECT_ASSEMBLY.md#项目键盘输入映射), e.g. menu_confirm→Enter, then explicitly reference/save in assembly: two saves. Script creates no mapping.
4. **New Script → Godot / Switch scene by action**, review/create ordinary TXT/save. Associate/bind start, add String action_name=menu_confirm and target_scene_id=play UUID. Check → full Review → Apply source draft → normal Save.
5. Reuse script in result with start UUID. Entry-held Enter waits release/new press instead of skipping it.
6. Play uses **Switch scene by event**, explicit association/save, event_name/result UUID. Real gameplay publishes victory, e.g. sensor entered_event=game.complete and optional payload_filter=player instance UUID. Navigation does not generate win events.
7. Save all, **Check plan → Build project → Window preview**, use real window, inspect visit records. Any map/behavior/script/HUD edit needs rebuild. Two-step headless smoke is not keyboard-menu acceptance.

Target UUID comes from assembly review sceneIds or source. No hidden transition settings, inferred cross-scene relation, or manual generated-project patch.

<a id="参数与触发规则"></a>
## Parameters and triggers

| Starter | String | Rule |
| --- | --- | --- |
| Action | action_name | Default ui_accept, nonempty, registered in Godot; prefer explicitly referenced assembly map |
| Both | target_scene_id | Required full lowercase UUID, different current assembly member; no self restart |
| Event | event_name | Default game.complete; 1–64 ASCII, leading letter, letters/digits/dot/hyphen/underscore, reserved rejected |
| Event | payload_filter | Empty accepts all; otherwise exact case/type-sensitive String match, ≤4096 UTF-8 |

Action starter observes entry-held action until all mapped keys release. Only new/nonrepeat/GUI-unhandled press requests; another mapped key while held cannot retrigger. Focus loss clears candidate, refocus waits release. No action creation or polling retries.

Accepted request suppresses more from that visit. Normal false refusal does not auto-retry; a fresh post-release press/later matching event may explicitly try again. Event starter ready only subscribes. Nonmatching/repeated/competing events do not make a normal callback fail. Callback synchronous, exit unsubscribes.

Existing coordinator queues after current callback/required queues; scripts do not free trees or impersonate HUD behavior. New visit reconstructs behavior/HUD; old ports/input candidates/subscriptions expire. Invalid config/nonboolean port result/invalid port fails explicitly.

<a id="构建前检查与问题回源"></a>
## Build preflight and source diagnostics

Only exact complete official bytes receive special inference. Empty/nonlowercase/outside-member/self target or invalid parameter range/type blocks build. Locate behavior/binding/parameter, default at nearest container. At most **256 diagnostics**, explicit omitted count. If original member/resource/other declarations fail first, return original errors rather than infer targets from an incomplete member plan.

Independent mapping advice is nonblocking when custom action absent; ui_* conservatively retained because Godot/author may register it. A hint is not runtime availability. Modified source has no inferred semantics; old ready-immediate navigation starter keeps old rules.

One behavior can serve multiple assemblies, so check actual selected membership. String targets do not auto-expand assembly/resource closure. Export assembly with dependencies collects existing members/scripts/HUD/input/assets; after relocation recheck/rebuild. Ordinary navigation preserves all shared values; [retry](SCENE_RETRY.md) explicitly resets selected ones.

<a id="边界与验证"></a>
## Boundaries and validation

Starters are ordinary editable TXT on existing GDScript binding/visit-scoped viento_project. Navigation itself changes no author/transaction/wire/GD contract. Current Godot descriptor **0.50.0** and optional generator layers are [content-selected](PROJECT_BUILD.md#current-project-protocol-selection); source fingerprints include templates/preflight, so old frozen outputs rebuild when needed. No installed/author project auto-migration.

New Godot assemblies wrap the selected layers with a [progress port](GAME_PROGRESS.md#run-a-godot-project-with-progress). Saving requires an explicit host grant.

Windows retain existing five-minute preview plus visit/event/state budgets. Escape finishes, never means back/pause. Current separate menu/pause/restart implementations do not make navigation itself a persistent-save/new-session/standalone interface. See [0.5.0 acceptance](MILESTONE_0.5.0.md).

[Navigation evidence](test-results/scene-navigation/README.md) separately records real editor, native XTest keys versus script injection, migration, regression; XTest is not physical keyboard hardware acceptance. [Reference-game composition](test-results/topdown-game-flow/README.md) adds a combined real menu/gameplay flow without relabeling the original evidence.
