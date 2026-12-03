# Viento Studio 0.3.3

2026-12-03. This source release improves cross-editor authoring, combines the reference game's existing play controls, separates Lese execution from its control catalog, and makes maintained documentation English-first.

## Authoring and reference game

- **Create a script from an existing behavior draft and return explicitly.** The source editor retains exact unsaved text, its saved baseline/version, caret and scroll; the behavior editor retains all local binding rows and selection. Return checks source and dependency revisions, discards old approval, and still requires fresh review, Apply to source draft, and ordinary Save. The script is never selected or linked automatically. This is an in-memory GUI continuation, not persistent multi-document recovery. [Guide](SCENE_BEHAVIORS.md) · [Scoped acceptance](test-results/scene-existing-script-return/README.md)
- **Play the combined Crystal Courtyard flow.** Ordinary author TXT and behavior documents now combine start/result keyboard and mouse menus, P pause/resume, a pause menu, and R restart during play. The original eleven gameplay bindings remain; the level has fourteen bindings and eight actual scripts. A fresh attempt explicitly resets score, health and door state. Native original-window and relocated offline generated-project routes each recorded seven visits, fifteen stages and 137 admitted events. [Reference game](../examples/topdown-collect/README.md) · [Development evidence](test-results/topdown-game-flow/README.md)

## Lese and documentation

The trusted execution adapter is separate from the typed control manifest. Catalogs distinguish runtime readiness, missing domain ports and policy conditions, and describe effects: thirteen reads, one pure fill and two proposals. The sixteen operation signatures, grants, revision checks and explicit single-dispatch application remain unchanged. GUI, CLI and Lese retain shared domain services. This release does not enable Lese WASM/JSPI, an AI chat assistant or automatic writes. The GUI-only draft continuation adds no domain operation. [Lese control](LESELANG_CONTROL.md) · [Runtime adaptation evidence](test-results/leselang-execution-adaptation/README.md)

English is now primary for seventy-six maintained guides. Seventy-four exact Chinese companions, the original Chinese issue template and 839 compatibility anchors preserve earlier references; versioned reports and historical evidence keep their original language and claims. Source archives include both root README languages. [Documentation policy](DOCUMENTATION.md) · [Conversion evidence](test-results/english-docs-mainline/README.md)

## Contracts and delivery

Studio still registers twenty-four modules and forty-six declared capabilities. Workspace v3, author formats, transaction and runtime protocols are unchanged. Godot adapter **0.49.0**, native Lese worker protocol **4**, the pinned official SDK and application identity **io.viento.studio** remain unchanged. Existing author projects are not migrated.

[Release verification](test-results/release-0.3.3/README.md) records checks after the version bump. Earlier development reports retain their actual source-version dates and are not relabeled as release reruns. The atlas promotes only the existing-behavior script-return delivery cell from working-tree 2 to source-release 3; other maturity scores and prior evidence objects remain intact.

This is a source commit and push. The last locally accepted Linux installation remains **0.2.0**. From-blank full-game creation, cross-launch saves, sustained play, standalone games with fonts/license closure, and a current installed candidate remain separate [roadmap](ROADMAP.md) and [0.5.0 acceptance](MILESTONE_0.5.0.md) gates.
