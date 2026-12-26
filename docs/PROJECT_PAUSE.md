<a id="项目暂停与恢复"></a>
# Project pause and resume

Pause entered source **0.3.0**; this guide follows source **0.4.2**. See [installation status](STATUS.md#versions-and-delivery). Godot assembly pause keeps the same visit/nodes/progress, freezing character/physics/ordinary behavior/animation/audio/game time, then resumes them. Enable through ordinary TXT/behavior save; existing author/generated projects are not rewritten.

See [Status](STATUS.md), [menu](PROJECT_MENU.md), [pause evidence](test-results/project-pause/README.md), and exact [retained Chinese reference](PROJECT_PAUSE.zh-CN.md). Browser authoring, native/offline, application regression, releases, and installed/device acceptance are separate. The topic's original counts remain historical; current [reference-game composition](test-results/topdown-game-flow/README.md) additionally combines P pause/resume with menus/restart without upgrading the contracts.

<a id="在-studio-中启用"></a>
## Enable in Studio

1. Save an [input map](PROJECT_ASSEMBLY.md#项目键盘输入映射), e.g. pause→KeyP; explicitly reference/save it in assembly. Other legal registered actions are allowed. Starter creates no map; ui_cancel/Escape stays finish-run, never pause.
2. **New Script → Godot / Pause and resume by action**, review and normal TXT save. It is author script, not a runtime/node patch.
3. Explicitly associate/bind it once in the desired scene. One official pause controller per visit; do not copy to every character. Different members may each have one.
4. **Edit scene behavior → Script parameter interface → Fill missing parameters** adds missing Strings without overwriting existing values; absent parameters otherwise use starter defaults.
5. Check → full source Review → Apply source draft → normal Save; Cancel writes nothing, Apply is memory only. Check/build whole assembly then run a window.

| String | Default | Meaning |
| --- | --- | --- |
| action_name | pause | Registered pause/resume action; separate P recommended |
| paused_text | Paused | Author title |
| resume_text | Release controls to resume | Release-wait hint |

Action **1–64 ASCII lowercase/digits/underscore**, lowercase first, not ui_cancel. Hints **1–160 Unicode characters**, no controls/invalid Unicode, count characters not bytes; no truncation/translation. Helper recognizes four exact official full-text LF/CRLF/BOM forms; arbitrary edits remain manual. Build/preflight only exact original official bytes. Unmapped action yields independent hint, actual config requires registration. Duplicate official bindings/invalid values block build with binding/parameter ranges.

<a id="暂停恢复与输入"></a>
## Input states

Only new, nonrepeat, GUI-unhandled presses trigger. Entry-held actions wait release; input edge is observed before GUI-consumption decision.

| Phase | Gameplay | Next transition |
| --- | --- | --- |
| running | Advances | New pause press or focus-loss request |
| paused | Frozen; base hint | New pause press requests resume |
| waiting-for-release | Still frozen; author hint | Focused and all registered actions released resumes |

Release gate includes defaults ui_* and pause itself. Holding movement/jump cannot immediately move/jump on resume. No global input clearing or old-script rewrite. Focus loss queues pause at next safe point; refocus never auto-resumes/replays held input. Losing focus during release-wait returns paused. Escape/close retain existing end behavior. Without [runtime menu](PROJECT_MENU.md), base hint has keyboard/text only; full accessible interaction needs its own acceptance.

<a id="同一访问与安全边界"></a>
## Same-visit safety

Preserve visit index/nodes/shared values/event-media sequences; no score reset/reentry/new session. For rebuilt nodes use [restart](SCENE_RESTART.md). Only current authenticated visit port can control.

Pause admission requires outside physics/flush, empty event/audio/animation/completion-delivery queues, no pending navigation/retry/restart/finish. Refusal changes no phase/tree/queue/quota/state; never discard queues to make a safe point. Independent ALWAYS controller owns input/focus/hint/close, coordinator/current scene/author behavior remain PAUSABLE. Signals/deferred callbacks may still arrive while tree-paused, so ordinary state/event/media/navigation ports and reserved flush check pause again. This is not a GDScript sandbox.

Exit/end/abort revoke controller/visit before releasing this layer's tree pause, without waking old gameplay. Old ports unavailable, next visit config separate. Repeated current phase/config with same values is idempotent and emits no extra transition; another controller cannot steal config.

Game local/total/media clocks freeze; host wall timeout/output/scheduling observations/cumulative finite budget continue. Resume refills nothing and clears no ledger. Long pause may still hit original preview timeout; this is not continuous runtime or cross-launch save.

<a id="构建后端与观察"></a>
## Build, backend, and observation

Current Godot descriptor **0.50.0**; optional pause generator **0.48.0** wraps full0.47, menus may add0.49. Exact official bound source derives project.pause for member+assembly, rechecked frozen/support so marker deletion cannot downgrade. Standalone scene must use an assembly; both Bevy channels reject pause.

New Godot assemblies wrap the selected layers with a [progress port](GAME_PROGRESS.md#run-a-godot-project-with-progress). Saving requires an explicit host grant.

Only pause-needed output adds two GD scripts/manifest/preserved original entry/settings, authenticated independently before full inner inventory. No-pause keeps0.47 output. Delivery remains inspectable/relocatable; author format/transactions/project business4/7/10/11 unchanged. Descriptor, generator, product versions remain distinct.

Independent `VIENTO_PROJECT_PAUSE` protocol1 validates assembly/member/visit/continuous sequence/legal transitions/frozen time. Default **32** retained transitions; host/build panel read-only, incomplete explicitly marked, last phase grants no control or live-position claim.

Complete author migration uses `.viento.zip`; generated `.viento-build.zip` needs Godot, not standalone. Original browser evidence includes102 files/35documents/9assets; standard author archive held101 standard members+manifest and original top-level README adjunct, including18 Git-ignored asset/registration files. Real Rust import preserved snapshot/all author hashes. These exact historical preservation conditions remain in [browser evidence](test-results/project-pause/browser/README.md), not inferred from Git tracking.

<a id="仍待完成的出口"></a>
## Acceptance limits and next work

Original final topic: **native3/3**, application **9623 total /8929 passed /694 conditional skips /zero failures-cancellations**, exit0, **2281 guarded sources unchanged**. These are that topic's counts, not a new rerun. Real windows/media freeze/release/focus/close/ZIP-offline tests and390×300/160-character text scroll/opaque panel checks are separately recorded. Later conditional animation fixture repairs retained semantic expectations and checked full stream/128-tail without production change; skips never become native passes.

[Menus](PROJECT_MENU.md) now add keyboard/mouse/relocated composition, while [Roadmap](ROADMAP.md)/[0.5.0](MILESTONE_0.5.0.md) still require full from-blank authoring, sustained runtime, persistent progress, standalone delivery, fonts, candidate installation.
