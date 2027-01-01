# A scene field, a moved file and the original assembly

Linux development checks on a working tree after [0.4.7](https://github.com/Team-silvortex/viento-studio/commit/970986ecc5b1596d5d22d25e6013cf5035609f1b), 30 December 2026. All writes used disposable projects. No release, installation, physical device, external model or user project was involved.

## What an author could do

- **Inspect an instance.** Three actors shared one projection. Their speeds were all 0 and none drew an image. The inspector distinguished inheritance, a local override equal to its default, explicit image clearing and an unspecified image. Width and height led to separate tokens. The combined inherited size opened the projection without selecting a guessed range. Chinese, English and Japanese were checked at 390 CSS pixels.
- **Distinguish equal numbers on the desktop.** In a separate [Tauri visit](native-axes.json), open the imported *Sky Crossing* scene through **Build and run → Scene preview**, select Runner and follow **Width**. Repeat with **Height**. Both values are 48. The focused source editor selected offsets 362–364 and 374–376 respectively, with the end excluded. The temporary accessibility observer checked the entire source text and all 49 author files stayed unchanged.
- **Change one occurrence.** The author selected the local speed through its source link and typed 125. A saved Lese read still returned 0. After an explicit save, the old revision returned `leselang_world_changed`. A fresh read agreed with the editor on speeds 0, 125 and 0. The 23 other field values and their origins stayed the same. Only the intended scene file changed. [Field evidence](preview-fields.json) · [full staged visit](field-visit.json.gz)
- **Return to the same assembly.** Moving a registered member on disk with its registration produced `scenePath` alone. Enter opened the new file directly. A native Lese read located one position in that scene. The browser used its exact range, moving the first instance from (232, 220) to (240, 220). Its sibling stayed at (500, 220). The next review kept the assembly and entry, and reported just the actor edit. Twelve plan requests, two guarded saves and no forced write. A separate move with an external edit during lookup left the visible document and later file intact. [Browser visits](browser.json) · [full combined visit](assembly-visit.json.gz)
- **Reopen and play.** A temporary Tauri debug build imported the reference archive through the Library on a private virtual display. Moving a member and returning it restored the initial snapshot and all 49 author files. During a later edit, the dirty draft blocked a recheck. After saving, the editor reopened the same member. The Godot window and runtime receipt showed the edited actor at (840, 115) after health changed from 2 to 1 to 0. [Window evidence](native-window.json) · [game receipt](game-preview.json.gz)

The field and assembly browser visits used real Chrome, the local HTTP service and the pinned Rust LeseLang 0.5.2 worker. The desktop visit used the Tauri application and Godot separately. The VM located fields and read saved observations. Only explicit editor actions saved source. A browser run without a worker verified the ordinary author path independently.

## What moved to Rust

The [field resolver](../../../crates/viento-studio-core/src/scene_fields.rs) chooses where each value comes from using identity, declaration presence and mapping keys. One observation inspects each distinct definition once. JavaScript keeps the exact author values, source text, revisions, ranges and effective model validation. The [assembly comparator](../../../crates/viento-studio-core/src/scene_changes.rs) pairs members, classifies changes and validates the whole comparison before paging. The host still owns saved jobs, dependency fingerprints, editor sessions and writes.

Both operations run through the existing protocol 1 Rust core. The Node host loads its WASM build. The native executable was checked separately. A core lacking the optional exports can still serve the existing planning and object reads. Missing comparison or origin support must never be presented as a verified unchanged value. The default 32 World signatures remain unchanged. The two extra reads belong to [object-actions](../../LESELANG_CONTROL.md#read-a-saved-scene-field).

The [differential check](differential.json) matched 743 requests between the native executable and WASM. It covered 144 synthetic comparisons, 4,484 result rows, 451 nonempty pages, 144 terminal pages and 1,536 field decisions across 192 declaration combinations. The previous JavaScript implementation served as a reference only for shared categories with the path fingerprint held constant. Dedicated regressions check the new move category, simultaneous edits, invalid trailing rows and the 4,096-byte page boundary.

## Cost on this host

[Paired measurements](measurements.json) used the same saved files, five warm-ups and 24 alternating measured reads per build. The table uses the final checkout with other Studio suites stopped (the `repeat` record). Model time starts with an observed World. Preview time includes a fresh saved capture. Times are medians in milliseconds. The baseline used the previous checkout and its own WASM. Plan hashes and snapshot IDs matched. Removing only the preview handle and new field origins gave equal preview contents.

| Instances / distinct definitions | Model 0.4.7 | Model local | Preview 0.4.7 | Preview local |
| --- | ---: | ---: | ---: | ---: |
| 1 / 1 | 1.14 | 0.51 | 31.42 | 27.96 |
| 2 / 1 | 1.74 | 0.63 | 30.99 | 29.23 |
| 32 / 1 | 24.13 | 2.12 | 61.79 | 38.34 |
| 128 / 1 | 91.94 | 5.68 | 154.62 | 71.94 |
| 32 / 32 | 24.61 | 6.40 | 196.69 | 146.92 |

Shared definition inspection and the JSON source index changed in the same round. These measurements cannot isolate the effect of Rust. At 128 instances the preview grew from 739,128 to 764,024 bytes. The WASM module grew from 774,079 to 912,424 bytes.

An isolated 32-member comparison went from 0.027 to 0.747 ms over 120 samples. Sharing one classification rule adds transport cost. The complete two-member read, comparison, validation and page took 35.09 ms before and 34.12 ms here. In the earlier run alongside other tests it took 41.22 and 41.97 ms respectively, while the 128-instance preview went from 181.56 to 77.24 ms. The assembly figures show no consistent end-to-end speedup. These observations do not establish a cold-start, frame-rate or device budget.

### JavaScript footprint

The [remote language snapshot](https://api.github.com/repos/Team-silvortex/viento-studio/languages) reported 93.15% JavaScript. A separate local count of all 2,983 tracked `.js`, `.mjs` and `.cjs` blobs at the baseline found 39,988,154 bytes. Of those bytes, 74.56% belonged to `scripts/tests` and `docs/test-results`. The two counts use different populations.

The staged Linux editor's `runtime/` directory contained **10,573,163 bytes of JS out of 15,718,089 bytes** (67.27%). This includes 679,534 JS bytes in `node_modules` and no files from either test directory above. The [manifest check](../../../desktop/runtime-check.mjs) verified all 1,496 resources. The count excludes the desktop shell, native executable, Node executable, toolchains and author projects. It measures uncompressed files on disk. Execution time and memory use require separate measurements.

Applying the same [runtime selection rule](../../../desktop/runtime-files.mjs) to 0.4.7 and the working tree gives this breakdown. The `stagedEditorResources` record in [measurements](measurements.json) identifies the rule, manifest and extensions.

| Editor JS inputs | 0.4.7 bytes | Local bytes | Change |
| --- | ---: | ---: | ---: |
| Engine | 2,748,921 | 2,740,469 | −8,452 |
| Scripts | 2,315,511 | 2,319,470 | +3,959 |
| Web | 4,830,325 | 4,833,690 | +3,365 |
| Total excluding node_modules | 9,894,757 | 9,893,629 | −1,128 |

Within the engine, `engine/studio-core.mjs` went from 195,525 to 175,958 bytes. The bridge shares protocol checks, source edit verification and the composition patch envelope. Each operation still checks its own requested changes. Test JS grew by 83,840 bytes. The repository as a whole gained JavaScript. Language classification rules stayed unchanged.

## Recheck

The final `npm run check -- --app-only` run checked 2,610 JS files, passed the API preflight and reported 12,688 passes, zero failures and 31 skips across 12,719 tests. [Case matching](../../../scripts/tests/remaining.mjs) on the same application source covered all 31 skips with two Bevy cases, 18 window cases and 11 capture cases. The Bevy run also counted nested tests. The 957 focused checks overlap the full run. The Rust core passed 431 tests, formatting and Clippy with warnings denied.

The [run history](failures.json) retains the two template failures with older helper binaries and a separate interrupted run. The final pass used desktop and mobile helpers rebuilt from this checkout. Only the completed run and its three supplements count toward [case coverage](checks.json).

Use the [development setup](../../TESTING.md), a built core and the [local Lese worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool). From the checkout root, with the default Cargo target directory, run

```sh
cargo test --locked --manifest-path crates/viento-studio-core/Cargo.toml
cargo build --locked --manifest-path crates/viento-studio-core/Cargo.toml --bin viento-core
node scripts/build-studio-core.mjs
export VIENTO_STUDIO_CORE_BIN="$PWD/crates/viento-studio-core/target/debug/viento-core"
node --test --test-concurrency=1 scripts/tests/studio-core.test.mjs \
  scripts/tests/scene-model.test.mjs scripts/tests/world-scene-field.test.mjs \
  scripts/tests/build-scene-changes.test.mjs scripts/tests/project-scene-changes.test.mjs \
  scripts/tests/leselang-task-host.test.mjs scripts/tests/editor-workspace.test.mjs
```

Follow the [preview](../../TESTING.md#trace-and-edit-one-instance) and [assembly](../../TESTING.md#review-one-scene-in-a-saved-assembly) visits. The [staged command check](staged-fields.json) compared the CLI and real VM on two projects. The final visits used a 1,496-file runtime with manifest `e84c3166…` and Node 24.20.0. Earlier visits identify their own manifests. SHA-256 values for compressed visits refer to decompressed bytes.

See [test records](checks.json) and [earlier failures](failures.json) for the exact scopes. Test selections overlap. The mobile resource copy carried the same core and bridge. Six template checks used Chrome and a Rust storage helper with substituted system pickers. A staged run cannot establish that an installed editor, Android package or other platform has these changes.
