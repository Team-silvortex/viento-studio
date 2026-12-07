# From blank to moving collection — acceptance

Reviewed 2026-12-07 against the post-0.3.3 working tree. This is a **real blank-template authoring integration**, followed by a separately built real Godot keyboard run. It joins existing facilities and adds reproducible drivers and an [author tutorial](../../FIRST_2D_COLLECTION.md); it changes no production domain, GUI, author format, runtime protocol, operation or grant.

## Accepted route

The harness initializes only the official blank template layout: one generic Document type, no authored documents, registrations or assets. It does not automate the desktop project library or native folder picker. All subsequent author documents are created through actual Chrome Studio controls and ordinary Save/review transactions: two Markdown definitions, Start and Level scenes, three TXT scripts, an input map, assembly, HUD, physics and two behavior declarations — **13 registered documents and 28 retained author files**.

Controller and zone TXT are explicitly reused from the public reference through the ordinary new-script/source editor; retry uses the existing starter. No prepared scene, behavior metadata, registration, scene UUID, physics declaration or gameplay event is injected into the author workspace. Source reuse is not a claim of writing new gameplay logic from nothing. The Player and Token are independent definitions/instances, and target references are chosen from saved name directories.

The current first-physics form creates one body. This route saves the Player character, opens the saved physics source, appends a Token sensor through the independent physics field editor, applies only to the draft, then performs ordinary Save. That required Save/Open/append is recorded as an editor interruption rather than represented as a new multi-body creator.

Both first behavior declarations are fully configured before their first save. The Start retry explicitly initializes score 0, health 3 and `door_open:false`. Level has controller `score_goal:1` and a collector bound to Token, with Player selected by name. Both declarations retain empty signal-alias arrays: collection uses ordinary script/project-event ports. Each first-behavior apply changes exactly its new source, its registration and its scene registration — two successful apply requests, with no empty-parameter save followed by patching.

After ordinary reload, the same retained workspace is built for actual Godot. XTest Enter enters Level; real Right input moves the Player from X=120 past Token at X=320. Score becomes 1, Health remains 3 and `door_open` becomes true. Token is hidden and monitoring disabled. Left and Right cross the consumed location twice more without another collection. Escape exits cleanly. Player X positions in the final samples are approximately **120 → 389.33 → 117.33 → 389.33**, with Y fixed at 260.

## Results and evidence

| Phase | Actual result | Record |
| --- | --- | --- |
| Relevant scene/physics/behavior/reference/Lese regressions | **144 passed; zero failed, cancelled or skipped**, 11 test files | [Compressed log](logs/focused-regression.log.gz) |
| Final actual Chrome authoring | 14 saved-author stages; 13 documents/28 files; six images; zero page errors; three languages at 390 px | [Browser receipt](browser/browser.json.gz), [author receipt](reviews/author-browser.json) |
| Real Rust Lese VM in that author task | 8 pure scalar sets + 1 saved instance read + 13 saved object reads = **22 verified runs**, zero proposals/author writes | Browser receipt and [independent review](reviews/independent-browser-result-review.json) |
| Real Godot keyboard run from the same author workspace | Two scene visits, five recorded stages, **22 admitted events**, three rendered captures, clean exit; collection and door-open publications each exactly once | [Native receipt](native/verification.json), [samples](native/keyboard.json.gz), [window output](native/window-output.log.gz), [author receipt](reviews/author-native-final.json) |
| Author/generated closure | Browser final hashes = native before = native after for all **28 author files**; all **59 generated files** checked unchanged | Native receipt and [independent joint review](reviews/independent-joined-result-review.json) |
| Captured sources | All **835 captured browser inputs**, native-driver inputs and public reference author files remain exact before/after/current | Browser/native receipts; [verification](verification.json) |

These are separate overlapping phases, not an added full-suite test total. The native path is an integration driver rather than 22 test-runner tests. The 144 focused cases include existing real-VM tests; browser/native probes are not added to them. This round did not repeat the previous full application suite or enable native-core parity tests. It reused the exact built Rust WASM core, cached native Lese worker and cached patched Godot; no Rust/toolchain download or rebuild was performed. Tool hashes and source/build checks are in [tools](tools.json).

- [English at 390 px](browser/collection-binding-en-390.png), [Japanese](browser/collection-binding-ja-390.png), [Chinese](browser/collection-binding-zh-CN-390.png)
- [Two-body physics review](browser/physics-two-bodies-reviewed-desktop.png), [configured first behavior](browser/collection-first-behavior-reviewed-desktop.png), [ordinary reopen](browser/collection-saved-reopened-desktop.png)
- [Actual collected Level](native/frames/visit-02-state-0005-frame-001234.png)
- [Retained final workspace](author-final/workspace.json) — copy this directory to a disposable author root before editing; keep evidence immutable.

## Control and instrumentation boundaries

The VM uses the same saved creation context and shared pure scalar functions as the GUI. Complete retry/controller/zone fragments match the GUI's exact raw JSON before Save. Later reads confirm all thirteen saved identities. This is pure-result parity over the GUI-authored workspace, **not** an independently published VM twin or a fully automated author task. Saved-World scope remains **29 operations: 21 reads, six pure edits, two proposals**, with three independent task reads. Physics/input-map/assembly and wider scene publication remain control gaps. Existing `property.set`/`behavior.create` publishers and explicit apply retain ownership.

The native observer is a separate script/scene. Only its `extends` path selects the actual generated outer runtime; inherited `_ready` and `_physics_process` run once. No generated runtime, solver or ordinary author script is patched. Input uses XTest in a real Godot 4.7.2 `viento_audiofix1` window under Xvfb/Mesa software rendering. Samples, images and formally admitted backend events are checked together, including native CharacterBody2D/Area2D classes, movement, visibility, monitoring and HUD state. This does not measure physical GPU/device behavior or sustained performance.

The bounded prototype has one collectible, no actual gate, damage, victory/loss route, menu, pause/restart loop, persistence, offline relocation, standalone export, installed Studio or Android acceptance. `door_open:true` is shared state only, not proof of a door interaction. Those remain [mainline work](../../ROADMAP.md) and [0.5.0 gates](../../MILESTONE_0.5.0.md).

## Earlier attempts and preservation

[Earlier attempt summaries](attempts/summary.json) preserve unsuccessful harness/configuration checks: returning from clean source editing before a second new document, waiting for asynchronous name-directory reload, and explicitly removing the input form's initial sample KeyA. None is represented as a production bug fix. Intermediate successful browser4/native1 and a separately cropped-reference native-driver preflight are superseded; their duplicate workspaces are not stored in this proof and their counts are excluded.

All **19,741 pre-task files** remain present. Existing application source, reference author data, old reports and tool bytes are unchanged; only the maintained guide/atlas paths recorded by [verification](verification.json) may change. The atlas extends existing evidence without changing old maturity cells/scores or prior workflow/evidence prefixes. There is no release, commit, push or installation in this slice.

Evidence retains one final author workspace, compressed logs, six browser and three native images, small reviews and inventories. It retains no executable, Cargo target, engine cache, generated-project archive or duplicate intermediate author workspace; `src-tauri/target` remains absent.

## Reproduce

Use the current prepared tools for your machine, then choose fresh temporary evidence paths:

```sh
export VIENTO_LESELANG_WORKER=/absolute/path/to/leselang-agent-worker
export VIENTO_GODOT_BIN=/absolute/path/to/Godot

VIENTO_FROM_BLANK_COLLECT_OUTPUT=/tmp/viento-collect-browser-new \
node scripts/tests/from-blank-collect-smoke.mjs

xvfb-run -a node scripts/tests/from-blank-collect-native-smoke.mjs \
  /tmp/viento-collect-browser-new/author-final /tmp/viento-collect-native-new
```

The drivers use the already-built matching Rust WASM core. The browser case is headless Chrome with actual local Studio routes; programmatic DOM input invokes ordinary handlers. The native case independently generates/builds the retained project and drives only real keyboard events. For the focused test invocation and exact files, see [verification](verification.json). For human author steps, see [First 2D collection](../../FIRST_2D_COLLECTION.md).
