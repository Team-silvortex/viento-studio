# Current status

[Retained Chinese reference](STATUS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Reviewed **2026-12-03**. This page describes implemented scope and delivery boundaries; the [roadmap](ROADMAP.md) and [0.5.0 gates](MILESTONE_0.5.0.md) describe work still required.

## Versions and delivery

| Layer | Current scope |
| --- | --- |
| Source release | **0.3.3**: Lese runner/control-manifest separation; menu/pause/restart combined in Crystal Courtyard; existing dirty-behavior script return; English-primary maintained guides |
| Studio control scope | 16 typed Lese saved-state/query/fill/proposal operations; runtime discovery keeps effects/readiness separate from grants and dispatch authority |
| Last locally accepted Linux installation | **0.2.0**; later source changes are not implied to be installed |
| Godot adapter | **0.49.0**, separate from Studio product and author-format versions |
| Lese execution | Explicitly prepared native Rust worker, carrier protocol 4; no enabled official WASM/JSPI integration or AI chat assistant |

The [0.3.3 release notes](RELEASE_0.3.3.md) and [release verification](test-results/release-0.3.3/README.md) describe this source delivery. The [0.3.2 release](RELEASE_0.3.2.md) and [its verification](test-results/release-0.3.2/README.md) retain their original execution scope. This release does not update the locally installed application.

## Creation capabilities

| Area | Implemented | Current boundary |
| --- | --- | --- |
| Workspace and documents | Project-owned types/templates; Markdown/TXT/JSON/YAML; source, section and field editing; stable document/asset identity | New workspaces use v3; legacy formats retain their own paths. No automatic broad rewrite |
| Media and portability | Image/video/audio insertion and references; reader exports; complete author archives; selective packages; individual original files | Browser decoding and Android media support remain host-specific |
| World and projections | Read-only World view, property changes, recoverable commands, explicit relations/resources, multiple purpose-specific OC projections | Not an automatic conversion of arbitrary stories into executable games |
| 2D scene authoring | Instances/groups/layout, composition recipes, behavior bindings, sound, animation, physics, camera and HUD editors | Each editor has its own draft/revision boundary; organizational groups are not transform hierarchy |
| Project execution | Assembly, input mapping, session state, events, scene switching, retry/restart, optional pause and keyboard/mouse menus | Finite preview sessions and cumulative execution budgets remain |
| Studio automation | 16 Lese operations sharing existing domain services; reviewed, explicit, single-dispatch writes | Not full GUI/domain coverage; no general AI assistant, arbitrary RPC or game scripting replacement |
| Film | Characters, outlines, script scenes, shots, locations, props and production planning | No editing timeline, camera execution or finished-film render |
| 3D | Independent Scene3D blocks, camera/light/environment/fog/particles, preview and Godot source project | Not part of 2D project assembly; no general imported-model pipeline |
| Bevy | Data and Rust headless channels, limited data-project execution and source delivery | No graphics/audio/animation/physics parity; Rust channel lacks project assembly |

## Reference-game verification

[Crystal Courtyard](../examples/topdown-collect/README.md) combines real collection, scoring, a gated exit, damage, win/loss, retry, start/result menus, P pause/resume and R in-play restart using ordinary author documents and the existing runtime.

The [combined-flow report](test-results/topdown-game-flow/README.md) records real Chrome authoring, native Rust Lese control, original Godot windows and a standard generated-project ZIP run offline after moving roots. Each new native route has seven visits, fifteen stages and 137 admitted events. Its non-overlapping application/atlas phases passed **9,337 tests**, with **700 conditional skips** and zero failures. Separate native tests are not added to that total. Original author data and historical evidence remained intact.

This verifies an existing editable reference project, not a full from-blank creation task, a cross-launch save, thirty-minute play, standalone distribution or acceptance in a current installed candidate. The original [gameplay report](test-results/topdown-collect/README.md) remains an earlier independent record.

## Existing behavior script handoff

The existing behavior editor now retains dirty raw JSON and local multi-binding edits while creating an ordinary TXT script, then explicitly returns after source/dependency checks. Previous approval is revoked; normal review, draft application and Save remain required. No script is selected or linked automatically. Its [separate acceptance](test-results/scene-existing-script-return/README.md) records 126 focused passes, 8 new Chrome screenshots and the original three-case/17-screenshot regression with one real Godot run. The continuation is in-memory, GUI-only and does not add a persisted format or Lese operation.

## Platform scope

| Host or backend | Evidence and limits |
| --- | --- |
| Linux desktop | Actual installed 0.2.0 evidence is retained separately. Current browser/native source tests do not update that installation |
| Local browser | Main authoring and build service; read-only browsing is separate. Requires an existing workspace and host-configured tools |
| Windows/macOS | Packaging configuration exists; native interaction, signing and current installer acceptance need their own machines |
| Android preview | Private workspace storage, editing, migration and three-language UI have separate device/emulator records; not the desktop Node/build/media workflow |
| Godot | Primary 2D verification backend. Native tests may use Xvfb/Mesa and injected input; this is not hardware-GPU or physical-input evidence |
| Bevy | Independently prepared trusted headless tools and separate declared capabilities |
| ns-nova/yalivia | Native target architecture; no claim that current execution or GUI already runs on it |

## Remaining release gates

Complete the first game through the built-in UI from a blank project. Then define persistent progress and bounded sustained execution, build the platformer reference, package standalone Linux x86_64 games with font/license closure, and repeat both full creation/delivery tasks in a current installed Studio candidate. Both games require actual thirty-minute sessions before 0.5.0 acceptance.

Author archives, generated source-project ZIPs, standalone games and Studio installers are distinct deliverables. A backend audio acknowledgement does not prove sound reached a speaker; an unresolved callback request does not prove the callback has not executed. Use the [middleware contracts](BACKEND_MIDDLEWARE.md) and scoped evidence to interpret observations.

For earlier iteration counts and results, use [validation history](history/VALIDATION.md) and the original reports. The [feature atlas](FEATURE_ATLAS.md) locates implementations and maturity evidence without treating them as an overall completion percentage.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="当前能力与平台"></a>
<a id="版本与交付"></a>
<a id="已实现的能力"></a>
<a id="平台接入"></a>
<a id="验证边界"></a>
<a id="尚未实现的目标"></a>
<a id="0010-之后的-3d-开发验证记录"></a>
<a id="菜单目标作者辅助"></a>
<a id="首次行为的脚本创建往返"></a>
