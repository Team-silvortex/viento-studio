# Viento Studio 0.3.5

2026-12-07. This source release improves the 2D authoring path from definitions to an actual moving collection prototype, adds native source-query and saved project capability boundaries, and expands reviewed Lese control. It includes the completed mainline work since the preceding commit; it does not install Studio or close the full-game delivery gate.

## Authoring

- **Create all initial physics bodies together.** Add, select and remove body drafts, retain each body's unfinished fields, review the complete declaration and save source, registration and scene relationship in one existing transaction. A Player and pickup sensor no longer require the initial Save/Open/append detour. The shared pure plan delegates whole-document rules to Rust; existing documents keep their identities and source-editing workflow. [Guide](SCENE_PHYSICS2D.md) · [Acceptance](test-results/scene-physics2d-multibody-creation/README.md)
- **Enter typed first-behavior and menu values.** Text/Number/Boolean parameters and retry/restart state values use shared bounded source edits, preserving unrelated raw tokens. Named scene/instance/member directories avoid copying identities into parameters. Review and explicit publication remain separate from pure edits. [Behavior guide](SCENE_BEHAVIORS.md) · [Scalar acceptance](test-results/behavior-scalar-authoring/README.md) · [Menu-value acceptance](test-results/menu-state-values-authoring/README.md)
- **Create an input map and explicitly return to an unsaved assembly.** Ordinary input-map Save and assembly publication keep independent owners; return does not automatically select or publish anything. [Assembly guide](PROJECT_ASSEMBLY.md) · [Acceptance](test-results/assembly-input-map-return/README.md)
- **Follow a reproducible blank-workspace collection task.** Built-in scene, source, input, assembly, HUD, physics and behavior editors produce a Player that moves through a real sensor, increments score once and consumes the collectible. Public controller/zone TXT is explicitly reused through the ordinary editor. [Tutorial](FIRST_2D_COLLECTION.md) · [Original integration](test-results/from-blank-collect/README.md) · [Updated first-physics route](test-results/scene-physics2d-multibody-creation/README.md)

## Control and backend boundaries

Lese now exposes **32 saved-World operations: 23 reads, six pure edits and three proposals**, plus **three separately granted host-task reads**. New first-physics publication uses `studio.physics2d.propose`, the shared directory/command and an opaque proposal ID. The console reviews complete source and both registration changes before separate explicit host application. Complete receipt validation checks source SHA-256, objects, relationships and proposal preconditions; unknown outcomes never automatically retry. The original sixteen release signatures and all preceding working-tree signatures remain intact. [Lese control](LESELANG_CONTROL.md)

The current SDK's 32-operation saved-World registry is full; further expansion needs deliberate scope/profile design. The existing 4 KiB VM String budget remains, so Lese may admit fewer bodies than the GUI's 128-body limit. This release adds no AI dialog, automatic authoring policy or enabled Lese WASM/JSPI runtime. Native worker protocol **4** and the pinned SDK are unchanged.

Saved JSON source locations now share Rust rules through native/WASM carriers and the HTTP/CLI/Lese domain service. Saved diagnostics use a bounded batch adapter; generic/large-source parsing stays separate. Local profiling found the strict warm WASM bridge slower than generic JS in all twelve cases, so this is a semantics/conformance step, not a speedup claim. [Source-query evidence](test-results/native-json-source-query/README.md)

Project settings, CLI and Lese share registered capability requirements from the same saved World. Declaration support, missing providers and host/tool availability remain distinct; reading requirements does not grant build/execution authority. Active saved captures, stateless Worker source-layout requests, preview-image leases and bounded task-output ownership retain their separate contracts. [Capability guide](PROJECT_CAPABILITIES.md) · [Architecture](ARCHITECTURE.md)

Build cleanup and source packaging share a fixed output-layout declaration. Cleanup stays scoped to known generated locations; source packages include the policy and author examples while excluding generated state. Workspaces, assets and tool caches have separate ownership. [Layout](WORKSPACE_LAYOUT.md) · [Maintenance evidence](test-results/architecture-disk-maintenance/README.md)

## Versioning and verification

The preceding commit was titled `0.3.4` but retained `0.3.3` in every application version carrier. This release uses **0.3.5** to avoid reusing that pushed identity and synchronizes all nine carriers: Android installation code **1003005**, macOS build version **1.3.5**. No commit history is rewritten; application identity `io.viento.studio`, dependencies, workspace/author formats and Godot adapter **0.49.0** remain unchanged.

[Release verification](test-results/release-0.3.5/README.md) records the final versioned source checks. Development evidence retains its original dates, source versions and hashes; earlier browser/Godot sessions are not relabeled as release reruns. Atlas feature identities, maturity scores, dependencies and historical evidence are preserved while current source fingerprints refresh.

The last locally accepted Linux installation remains **0.2.0**. Full from-blank victory/loss, damage/gates and menu/restart authoring, imported-media closure, cross-launch saves, sustained play, standalone distribution, Android/device acceptance, native ns-nova hosting and Bevy graphics/physics parity remain separate [roadmap](ROADMAP.md) and [0.5.0 gates](MILESTONE_0.5.0.md).
