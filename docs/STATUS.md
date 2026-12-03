# Current status

[Retained Chinese reference](STATUS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Reviewed **2026-12-03**. This page describes implemented scope and delivery boundaries; the [roadmap](ROADMAP.md) and [0.5.0 gates](MILESTONE_0.5.0.md) describe work still required.

## Versions and delivery

| Layer | Current scope |
| --- | --- |
| Source release | **0.3.3**: Lese runner/control-manifest separation; menu/pause/restart combined in Crystal Courtyard; existing dirty-behavior script return; English-primary maintained guides |
| Working-tree increment | First-create menu targets and six read/pure Lese additions, for 22 saved-World operations; three separate host-task reads; host-owned concurrent World/creation/member captures; asynchronous Worker source-layout inspect/patch; shared preview-image leases across layout editors; bounded raw task-output cursors and compact status. Source 0.3.3 retains its sixteen-operation release scope |
| Studio control scope | Runtime discovery keeps effects/readiness separate from grants and dispatch authority; existing proposal publishers and explicit application remain unchanged |
| Last locally accepted Linux installation | **0.2.0**; later source changes are not implied to be installed |
| Godot adapter | **0.49.0**, separate from Studio product and author-format versions |
| Lese execution | Explicitly prepared native Rust worker, carrier protocol 4; no enabled official WASM/JSPI integration or AI chat assistant |

The [0.3.3 release notes](RELEASE_0.3.3.md) and [release verification](test-results/release-0.3.3/README.md) describe this source delivery. The [0.3.2 release](RELEASE_0.3.2.md) and [its verification](test-results/release-0.3.2/README.md) retain their original execution scope. This release does not update the locally installed application.

The [first backend ownership slice](test-results/world-snapshot-backend/README.md) shares only active saved captures, preserving fresh later reads, cancellation ownership and source/transaction checks. It remains a Node implementation; that saved-read slice does not implement a native World rewrite, asynchronous core or persistent cache.

## Asynchronous source-layout boundary

The working tree routes initial source-layout inspection, review patching and final apply preparation through a real Web Worker running the same Rust WASM source operations. The source-task port admits one active request and no queue; unavailable Worker support fails explicitly. Cancel/timeout terminates the worker and allows a later request to recreate it. This preserves guarded source preview → layout → review → editor-memory apply → ordinary Save; source/owner changes and observed ABA cannot authorize a stale apply.

The bounded cached module bytes and separate worker/WASM instance add memory costs. Mutable geometry/history/save state and other synchronous core calls remain on the UI thread, and World/build orchestration remains in Node/JavaScript. This changes execution location for two stateless operations, not the whole project's native implementation, installed scope or Lese's **22 signatures/grants**. Implementation details and verification scope are separated in [architecture](ARCHITECTURE.md#asynchronous-source-worker) and [source-worker evidence](test-results/scene-source-worker/README.md).

## Preview image ownership

The working tree shares decoded preview images with saved/source Scene2D layout and single/batch recipe layout through separate parent, temporary handoff and editor leases. An editor retains before asynchronous opening; replacement, cancellation, failure and closure release only that owner. Final release clears each distinct drawable, including when renderer cleanup fails. Exact preview/snapshot/scene/source provenance prevents a lease from being used for a different capture.

The portable owner handles opaque resources and bounded metadata; the browser adapter still owns canvas disposal. Browser fetching, decoding/resampling, the 16M target-pixel budget and per-view 32MiB tint caches remain. This removes layout-image copies without claiming native image processing, GPU execution, a cross-snapshot cache or a measured peak-memory reduction. Author formats, Save, module/capability counts and Lese's **22 operations/grants** remain unchanged. See [architecture](ARCHITECTURE.md#scene-preview-image-ownership) and [scoped evidence](test-results/scene-preview-image-resources/README.md).

## Bounded task output and Lese reads

Compact build status omits only raw logs/events before cloning; domain observations and catalogs remain complete. An exact-job, bounded cursor port returns detached log/event pages with explicit dropped-history gaps. The browser owns its in-flight read and bounded view, reading logs only when raw details are open. Closing or replacing an owner retires late responses. These are display tails, not the validated runtime event ledger.

Lese adds three independently granted `host-task` reads beside the unchanged 22 saved-World operations. Its catalog and entry/final checks use the same owned task slot without reading author World; task identity is fixed while status/output may advance. No start/cancel execution, author write or proposal authority is added. The graphical Lese console remains World-only; CLI does not access another process's in-memory job. [Evidence](test-results/project-job-output/README.md) separates real HTTP/Chrome controlled-output checks, native VM control and real-engine regression. Broader summary/section deltas, native GUI and peak-process-memory acceptance remain open.

## Creation capabilities

| Area | Implemented | Current boundary |
| --- | --- | --- |
| Workspace and documents | Project-owned types/templates; Markdown/TXT/JSON/YAML; source, section and field editing; stable document/asset identity | New workspaces use v3; legacy formats retain their own paths. No automatic broad rewrite |
| Media and portability | Image/video/audio insertion and references; reader exports; complete author archives; selective packages; individual original files | Browser decoding and Android media support remain host-specific |
| World and projections | Read-only World view, property changes, recoverable commands, explicit relations/resources, multiple purpose-specific OC projections | Not an automatic conversion of arbitrary stories into executable games |
| 2D scene authoring | Instances/groups/layout, composition recipes, behavior bindings, sound, animation, physics, camera and HUD editors | Each editor has its own draft/revision boundary; organizational groups are not transform hierarchy |
| Project execution | Assembly, input mapping, session state, events, scene switching, retry/restart, optional pause and keyboard/mouse menus | Finite preview sessions and cumulative execution budgets remain |
| Studio automation | 22 saved-World operations plus three separately granted host-task reads in the working tree; shared domain services and reviewed, explicit, single-dispatch writes | Not full GUI/domain coverage; no general AI assistant, arbitrary RPC or game scripting replacement |
| Film | Characters, outlines, script scenes, shots, locations, props and production planning | No editing timeline, camera execution or finished-film render |
| 3D | Independent Scene3D blocks, camera/light/environment/fog/particles, preview and Godot source project | Not part of 2D project assembly; no general imported-model pipeline |
| Bevy | Data and Rust headless channels, limited data-project execution and source delivery | No graphics/audio/animation/physics parity; Rust channel lacks project assembly |

## Reference-game verification

[Crystal Courtyard](../examples/topdown-collect/README.md) combines real collection, scoring, a gated exit, damage, win/loss, retry, start/result menus, P pause/resume and R in-play restart using ordinary author documents and the existing runtime.

The [combined-flow report](test-results/topdown-game-flow/README.md) records real Chrome authoring, native Rust Lese control, original Godot windows and a standard generated-project ZIP run offline after moving roots. Each new native route has seven visits, fifteen stages and 137 admitted events. Its non-overlapping application/atlas phases passed **9,337 tests**, with **700 conditional skips** and zero failures. Separate native tests are not added to that total. Original author data and historical evidence remained intact.

This verifies an existing editable reference project, not a full from-blank creation task, a cross-launch save, thirty-minute play, standalone distribution or acceptance in a current installed candidate. The original [gameplay report](test-results/topdown-collect/README.md) remains an earlier independent record.

## Existing behavior script handoff

The existing behavior editor now retains dirty raw JSON and local multi-binding edits while creating an ordinary TXT script, then explicitly returns after source/dependency checks. Previous approval is revoked; normal review, draft application and Save remain required. No script is selected or linked automatically. Its [separate acceptance](test-results/scene-existing-script-return/README.md) records 126 focused passes, 8 new Chrome screenshots and the original three-case/17-screenshot regression with one real Godot run. The continuation is in-memory, GUI-only and does not add a persisted format or Lese operation.

## First-create menu handoff

The working-tree [menu slice](test-results/scene-behavior-create-menu/README.md) lets an author select saved assembly/member names and edit nested menu targets before first behavior Save. It uses the existing directory and pure menu rules; the six new read/pure Lese operations add no write capability. Its three-scene blank-template authoring pilot remains a bounded handoff task, not complete Crystal Courtyard creation, persistent progress, installed or standalone acceptance.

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
