<a id="从失败页重试关卡"></a>
# Retry a level from another scene

**Godot / Retry level by action** is ordinary author TXT, introduced in source0.2.10. Start→level or failure→level recreates a different assembly member and atomically applies explicit initial values before target behaviors become ready. Unlisted session state stays; author files/assets do not change.

[Same-scene restart](SCENE_RESTART.md), [pause](PROJECT_PAUSE.md), and [menus](PROJECT_MENU.md) are now separate implemented interfaces. New session/cross-launch saves/standalone release remain [0.5.0](MILESTONE_0.5.0.md) work. Exact prior wording is in [Chinese](SCENE_RETRY.zh-CN.md); [Status](STATUS.md) defines current scope.

<a id="在内置编辑器中配置"></a>
## Configure in the built-in editor

1. Save start/play/failure scenes into one [assembly](PROJECT_ASSEMBLY.md), start as entry, with stable behavior carrier instances. [HUD](SCENE_HUD2D.md) may display score/health/hints.
2. Save an input map, e.g. menu_confirm→Enter, explicitly reference/save it in assembly; starter creates no action.
3. **New Script → Godot / Retry level by action**, review/create normal TXT/save.
4. Associate/bind in start scene. Exact official source supports **Script parameter interface → Add missing parameters**, preserving existing values. Custom code stays manual. Use [name-based references](SCENE_BEHAVIORS.md#按名称填写成员实例与输入动作) to explicitly select assembly/action/different target, [edit the reset values](SCENE_BEHAVIORS.md#edit-retry-and-restart-values), apply them to the parameters and review the binding. Apply the review to your draft, then save.
5. Reuse script in failure with same target/defaults, full lowercase play UUID (never failure itself).
6. In play use [event navigation](SCENE_NAVIGATION.md), e.g. game.failed→failure. Damage/health/sensor gameplay publishes it; retry starter does not decide defeat.
7. Save all inputs, check/rebuild/window-run; initial and retried level should have recreated nodes/position and explicit state. Cross-visit held confirm must release before re-press.

| String | Example/default | Meaning |
| --- | --- | --- |
| action_name | menu_confirm; default ui_accept | Registered action |
| target_scene_id | Play scene UUID | Different current assembly member |
| state_values_json | `{"level":1,"score":0,"health":100,"key_found":false}` | Only listed keys reset |

Use **Values on retry** and choose **Apply to parameters**. You can also enter JSON in the raw string field. Studio escapes quotes in the source. Missing defaults to `{"score":0,"health":100}`; `{}` recreates target without state overwrite. New keys may be created, unlisted keys never deleted, target ready may then update normally.

<a id="初始值的规则"></a>
## Initial values

Strict JSON object **≤4096 UTF-8 /0–16 keys**; [shared-state](PROJECT_SHARED_STATE.md) legal keys/scalars, |finite number|≤1e9/valid Unicode. Reject null/array/nesting/decoded duplicate keys/BOM/trailing comma/bad escape/lone surrogate. Author preflight and actual Godot parser have separately tested sample parity.

Special build preflight only exact official source; invalid target/action/JSON locates binding/parameter. Earlier broken member source reports original errors first, not misleading assembly-member inference. Custom code has no inferred semantics but can use runtime port. Action mapping remains independent nonblocking advice.

<a id="重试何时生效"></a>
## When retry takes effect

Check current visit/target/pending switch/full candidate/quota. false refusal changes no state/reservation. Acceptance copies values and claims the same navigation slot; input hold/repeat/GUI/focus rules reuse navigation. Old event/audio/animation work drains, then apply all overrides to latest state once at actual exit boundary, close old scene, create target. Target behavior/HUD sees complete values. Old writes to unlisted keys remain; later old writes must still fit the already reserved merged-state capacity. All old state/event/media/retry ports expire on exit.

Reserve one mutation cost per declared key at acceptance, including equal values; actual state revisions record only changed keys. Finish/abort cancels accepted retry without overrides or refund. Same finite session preserves visit IDs/revision/event sequences/total elapsed/cumulative quotas; new local scene time0. No budget bypass or persistent save.

<a id="后端接口与交付"></a>
## Port and delivery

```gdscript
var retry = get_meta("viento_project_retry")
var accepted = retry.request_retry(target_scene_id, {"score": 0, "health": 100})
```

Visit-bound port accepts/copies0–16 scalar-key Dictionary, merges into latest state at switch; rejects self/outside-member/expired/competing/quota-excess. JSON byte limit is template text; direct dictionary still obeys complete state capacity. Original project/animation port identities stay.

Generator **0.46.0**, project.scene-retry; current descriptor **0.50.0** supports independent restart, pause, menu and progress layers. Retry retains/authenticates original entry/settings/clock/host and85 original GD/text bytes. No author/transaction/business-wire upgrade. Bevy does not support it. [Content-selected versions](PROJECT_BUILD.md#current-project-protocol-selection) supersede old application introductions.

New Godot assemblies wrap the selected layers with a [progress port](GAME_PROGRESS.md#run-a-godot-project-with-progress). Saving requires an explicit host grant.

Resource packages preserve ordinary scripts/behavior/HUD/input/assets through existing closure. Standard generated ZIP preserves retry and relocates with Godot tool, not standalone. See [retry evidence](test-results/scene-retry/README.md), [parameter starter](SCENE_BEHAVIORS.md#官方重试脚本的参数起始项), [separate from-blank structure authoring](test-results/scene-retry-parameters/README.md). Earlier proofs remain unchanged and scoped to their real time.
