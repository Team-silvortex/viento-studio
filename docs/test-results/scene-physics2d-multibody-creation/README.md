# First-create multiple 2D physics bodies

This working-tree slice removes the first physics form's required Save/Open/append detour. An ordinary author creates a Player character and Token sensor in the same first form, reviews both, then saves source, registration and scene relationship in one existing transaction. A real Godot window subsequently moves through the sensor, updates the score once and does not recount a second crossing.

This is a source 0.3.3 working-tree acceptance, not a release, installed-app test or complete game gate. The [author tutorial](../../FIRST_2D_COLLECTION.md), [physics guide](../../SCENE_PHYSICS2D.md) and [Lese contract](../../LESELANG_CONTROL.md#first-physics-creation) describe the maintained behavior. The earlier [blank collection record](../from-blank-collect/README.md) remains immutable and describes its original single-body interruption.

## Change and ownership

- The dialog owns a list of raw body forms, one document identity and stable body UUIDs reserved for its session. Switching rows and languages retains incomplete input and inactive dimensions. Adding/removing is local; zero bodies, repeated instances, unavailable targets or any invalid row prevent publication. The GUI/domain limit is 128 bodies.
- The new pure `createScenePhysics2DCreationBodiesDraft` captures strict data and delegates full validation/schema selection to the existing Rust core. The original single-body helper remains a strict convenience. No new Rust ABI, physics document, World command, journal or game runtime version is introduced.
- Three typed Lese operations append to the previous 29: creation summary, named target pages and a first-physics proposal. The saved-World scope is now 32 operations (23 read, 6 pure, 3 propose), the existing SDK registry bound. Three independent task reads and protocol 4 stay unchanged. Publication requires the distinct `studio.physics2d.propose` capability, request opt-in and trusted host policy.
- GUI/CLI/VM share the saved directory and `physics2d.create`. A VM program only previews; complete source and both registration changes are reviewed before separate host apply of the opaque proposal ID. The existing transaction owns locking, revisions and recovery. A consumed/unknown apply is never automatically dispatched again.
- Complete Lese source still has the 4096-byte String budget, so it may fit fewer bodies than the GUI. Complete JSON may use existing native fields; only the basic character/sensor route is newly accepted. Existing-body editing and structured motion helpers are not newly mapped. Static/sensor motion constraints remain full build preflight checks.

## Final, non-overlapping checks

| Layer | Final evidence | Scope |
| --- | --- | --- |
| Focused application regression | 357 passed, 0 failed/cancelled/skipped/todo; 34 distinct files | Shared drafts, UI/response capability, command contract, transport/HTTP, locks/recovery, complete Lese control/runtime/task/CLI and actual cached Rust VM |
| Actual browser authoring | 13 save stages, 13 documents / 28 author files, zero assets | Official blank-template boilerplate only; all author documents/registrations then result from real ordinary Studio controls |
| First physics Save | Exactly one apply, 2 bodies, 3 changed author paths | No source-editor append or second physics Save |
| Actual author VM | 24 runs, no proposals or author writes | Existing exact behavior parameter parity/object reads plus 2 new saved physics directory reads on the same GUI-created author workspace |
| Native Godot | 2 visits, 5 keyboard stages, 22 admitted events, 3 captures | Real XTest Enter/Right/Left/Right/Escape, original scripts and generated runtime, actual body-entry collection and HUD |
| Preservation | 835 captured browser inputs before/after/current exact; 105 reference inputs exact; 28 author files exact across browser/native | 59 generated files unchanged during the native route; old repository evidence and author/sample data preserved |
| Narrow layouts | English, Japanese and Simplified Chinese, 390 px | Both initial rows, selected sensor, approved source, Save state and no horizontal overflow preserved |

The 357 application count is the deduplicated final run; earlier 18 plan, 41 GUI, 190 physics and 198 Lese runs overlap it and are not added. Browser VM runs, native events, independent review reproductions and atlas checks are separate observations, not extra application test cases. Exact test files and log are retained below. No full-repository regression is claimed for this round.

## Receipt finding and final source

Independent review reproduced a missing preview-admission check: an injected trusted preview with an empty reverse registration relation was exposed as a verified Lese proposal. The real publisher produced correct records, the console rejected that malformed proposal and the reproduction changed no author bytes.

The fix reuses the complete physics creation receipt validator with the actual SHA-256 source revision and a fixed trusted tool actor. The default GUI actor remains unchanged. Source/registration, reverse relations, resource bindings, scene/object/relation closure and proposal preconditions must all agree before staging. Eleven corrupted-preview variants and descriptor-safe trusted/default actor cases are covered; the independent original reproduction now rejects `leselang_preview_invalid`, publishes no proposal and preserves author bytes. See [review](reviews/review.json) and the separate reproduction logs.

The first browser/native pair succeeded before this hardening and is explicitly superseded. Only `browser-final` and `native-final` supply the retained author workspace, screenshots and final pair report. Their source captures match the final production files. One initial console unit assertion expected a different existing prompt word; it was corrected without changing application text. Initial runs and the superseded pair are recorded separately, without duplicate workspaces or generated projects.

## Actual runtime result

Player begins at `[120,260]`, crosses right to approximately `[386.67,260]`, returns left to `[122.67,260]` and crosses right again. Score changes from 0 to 1 only once; health remains 3. The consumed Token is hidden and its monitoring is disabled; `game.collect` and `game.door_open` occur once each. `door_open` is shared state only: this prototype has no door, damage, win/loss or outcome scene.

![Japanese initial-body creator at 390 px](browser/physics-two-bodies-first-create-ja-390.png)

![Collected state in the real Godot window](native/frames/visit-02-state-0005-frame-001611.png)

The browser uses actual DOM controls/handlers, with only official blank workspace/type/template initialization supplied by the harness. Public controller/zone TXT is explicitly entered through the ordinary source editor; no prepared scene, registration or behavior is injected. The native observer preserves original `_ready`/`_physics_process` callbacks and generated bytes; input and rendering use isolated Xvfb/XTest/Mesa, not a physical GPU/device. A same-project saved read is not an independently autonomous Lese from-blank author project.

## Reproduce

Use already prepared trusted absolute Node, Lese worker and Godot paths; these commands do not install or build toolchains. Start with fresh output directories beneath `/tmp`. Run from the repository root. `final-test-files.json` lists the exact application suite; actual VM cases require `VIENTO_LESELANG_TEST_WORKER`.

```sh
VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker \
  node --test --test-reporter=spec --test-concurrency=2 \
  scripts/tests/scene-physics2d-multibody-create-plan.test.mjs \
  scripts/tests/scene-physics2d-create-ui.test.mjs \
  scripts/tests/leselang-physics2d-create.test.mjs \
  scripts/tests/leselang-control-ui.test.mjs

VIENTO_LESELANG_WORKER=/absolute/path/to/leselang-agent-worker \
VIENTO_GODOT_BIN=/absolute/path/to/godot \
VIENTO_FROM_BLANK_COLLECT_OUTPUT=/tmp/new-multibody-browser \
  node scripts/tests/from-blank-collect-smoke.mjs /usr/bin/google-chrome

VIENTO_GODOT_BIN=/absolute/path/to/godot \
  xvfb-run -a node scripts/tests/from-blank-collect-native-smoke.mjs \
  /tmp/new-multibody-browser/author-final /tmp/new-multibody-native
```

## Retained record

- [Aggregate verification](verification.json), [exact proof manifest](manifest.json), [tool fingerprints](tools.json) and [test file list](final-test-files.json).
- [Final author pairing](reviews/author-acceptance.json), [production/control freeze](reviews/lese-final.json) and [code review](reviews/review.json).
- One `author-final/` workspace, complete compressed browser report, ten browser screenshots; native verification/contract/observer/build phases, compressed keyboard/window reports and three captures.
- The final focused regression log and independent before/fix reproduction logs; compact summaries/logs for superseded attempts. Atlas and local-link checks are recorded separately.

There is no duplicated executable, Cargo target, engine cache or generated-project archive. No dependency/toolchain was rebuilt or downloaded; `src-tauri/target` remains absent. Victory/loss, actual gate/damage, menu/restart/pause authoring from blank, imported media closure, saved progress, sustained play, relocation/standalone delivery and current installed Studio acceptance remain open. See the [0.5.0 gates](../../MILESTONE_0.5.0.md).
