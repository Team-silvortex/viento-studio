# Testing and evidence

[Retained Chinese reference](TESTING.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

The [0.4.8 verification record](test-results/release-0.4.8/README.md) separates checks on the numbered source from [earlier single-window results](test-results/projection-return/README.md). The [0.4.7 verification record](test-results/release-0.4.7/README.md) distinguishes checks on the numbered source from the [earlier play sessions](test-results/assembly-review-inputs/README.md#extended-play-on-the-current-temporary-desktop).

Select checks by the changed contract. Tests, browser interaction, engine execution, native host windows, standalone output and devices establish separate scopes. Record failures, skips and missing tools honestly; do not infer installed-app support from source tests.

## Choose the scope

| Change | Required checks |
| --- | --- |
| Documentation only | Local paths/anchors/routes, actual commands/versions/claims, retained references and protected historical bytes |
| Domain/parser/editor/templates/translations | Relevant rule/source/controller tests; real browser for input/layout changes |
| Rust/WASM | Rust tests/build and native/WASM equivalence for affected rules/receipts/fidelity |
| Registrations/transactions/migration/archives | Fault injection, conflicts, interruption/recovery and real cross-language round trips |
| Backend/task/runtime contract | Frozen inputs, actual trusted tool, compatibility, cancel/timeout/diagnostics/process cleanup and browser workflow |
| Desktop/installers | Resource preparation, native checks and actual candidate binary/window |
| Android | Mobile resources/storage plus independent emulator/device/ABI/signature/WebView verification |

## Check import direction

When moving shared code, changing an entry point or adding a module, run these checks first.

```sh
node --test --test-concurrency=1 scripts/tests/browser-module-graph.test.mjs \
  scripts/tests/desktop-runtime-files.test.mjs scripts/tests/mobile-platform.test.mjs
```

The browser check starts at `web/app.js`. The desktop check follows the [packaged inputs](../desktop/runtime-files.mjs), reports an example cycle with filenames and checks the [layer boundaries](ARCHITECTURE.md#keep-the-editor-independent-of-the-host). Both use the [same syntax reader](../scripts/tests/helpers/source-references.mjs) as related-test discovery. The mobile tests distinguish the library's initial imports from the editor's complete dependencies. Set `VIENTO_MOBILE_STORE_BIN` for the native storage case. A computed path or a worker chosen at runtime still needs a workflow check.

## Check snapshot and host changes

Use a full checkout for the application gate. Film, version compatibility and review tests read tracked samples. A copy containing only the editor sources cannot verify those contracts. Large media or export runs can use a private disk-backed `TMPDIR`. On Linux the interruption fixture keeps disposable writer data under a canonical `/tmp` root. Keyboard and screenshot probes also need their documented local paths.

```sh
node --test --test-concurrency=1 scripts/tests/snapshot-boundaries.test.mjs \
  scripts/tests/world-declaration-cli.test.mjs scripts/tests/scene-draft-preview.test.mjs
```

[Snapshot ownership](ARCHITECTURE.md#snapshot-and-capture-ownership) explains the host boundaries. The [checks](test-results/snapshot-boundaries/README.md) exercise an unloaded core, delayed draft changes, independent command processes and reopening a retained plan. [Capture inputs](../scripts/tests/helpers/build-snapshot-sources.mjs) are shared by the browser receipts, including deferred modules. Use static import edges for startup questions only. Keep the default traversal for full dependency rules.

## Check editor inspection changes

Run these from the repository root. The first command shows the priority suites for a change. The next command checks route registration, errors, request IDs, host isolation, in-flight reads and selected browser inputs.

```sh
node scripts/tests/related.mjs --focus --summary scripts/lib/editor-inspection-host.mjs scripts/lib/scene-inspection-http.mjs
node --test --test-concurrency=1 --test-reporter=tap \
  scripts/tests/http-route-table.test.mjs \
  scripts/tests/scene-inspection-http.test.mjs \
  scripts/tests/http-feature-contracts.test.mjs \
  scripts/tests/http-response.test.mjs \
  scripts/tests/film-http-trace.test.mjs \
  scripts/tests/editor-inspection-host.test.mjs \
  scripts/tests/world-snapshot-reader.test.mjs \
  scripts/tests/editor-host-inputs.test.mjs \
  scripts/tests/browser-module-inputs.test.mjs
node scripts/tests/editor-inspection-profile.mjs
```

The [profile](../scripts/tests/editor-inspection-profile.mjs) uses a fresh process with Node inspector support. It copies the scene-behaviors example, calibrates call counts on two reads, compares serial and concurrent results, appends a newline in the copy and requires a new revision. It prints JSON and removes the copy. Compare `serialCaptures`, `overlapped`, `revisionChangeCaptures` and per-port status and hashes on the same inputs and runtime. The inspector counts depend on scheduling. The [host test](../scripts/tests/editor-inspection-host.test.mjs) enforces the shared read contract directly.

Use [editorHostInputs](../scripts/tests/helpers/editor-host-inputs.mjs) for a smoke report that already selects a server entry. The helper follows registered HTTP modules and adds the corresponding host inputs. Keep the domain-specific files and assets in the workflow. [Recorded checks and limits](test-results/host-inspection-boundaries/README.md) include the separate browser runs.

## Choose related tests

Use the repository root. These commands plan a short debugging loop without updating project data or the atlas.

```sh
node scripts/tests/related.mjs --focus web/modules/app-project-control.js
node scripts/tests/related.mjs --changed --focus --summary
node scripts/tests/related.mjs --changed --under web/modules/app-project-control.js --under engine/project-replay-scope.mjs --focus
node scripts/tests/related.mjs --changed --json
node scripts/tests/related.mjs --focus --run engine/progress-profile-plan.mjs
```

- [Source discovery](../scripts/tests/helpers/app-test-source.mjs) skips generated resources and their temporary staging directories. It uses the same [build output list](../scripts/lib/build-output-layout.json) as the optional case reports. Preparing an editor beside the sources should leave the plan unchanged.
- Explicit paths can include a deleted file. `--changed` adds staged, unstaged and non-ignored untracked paths. The default lists reachable suites with the import or fixture chain and any atlas bindings.
- Use repeatable `--under` arguments with `--changed` to select exact files or directories. Paths are literal. A directory includes descendants, excluding similarly named siblings. A deleted path and both names of a rename remain eligible. Additional explicit file arguments are always included.
- `--summary` prints counts for inputs, selected suites, separate smoke tests, unmatched paths and missing references. Omit it for the detailed reasons or use `--json` for a machine-readable plan.
- `--focus` prioritizes direct references and atlas citations separately for app suites and manual smoke checks. For each input with no direct hit in a category, it keeps all nearest matches in that category. A manual check alone never counts as app test coverage.
- Omit `--focus` to see the full lists. With `--json`, `manual` always contains every matching smoke path. `manualFocus` lists priorities, with paths and reasons in `changes[].manualFocus`. See the [snapshot and editor comparison](test-results/related-priority/README.md).
- `--run` executes only existing top-level Node application test files, one file at a time. An empty selection fails before test discovery. A mixed selection runs the matched tests and fails if any input lacks coverage. `--json` is for inspection and cannot be combined with execution.
- Review unmatched files, stale atlas references and the separate smoke list. Dynamic paths, generated code, Rust changes and live editor workflows need their own checks. Keep all standard gates, including real Lese and native runs where required.

See [a measured selection](test-results/related-tests/README.md), [the dialog regression](test-results/build-panels/README.md) and [a worked editor selection](test-results/scene-service-boundaries/README.md#choosing-the-next-checks). Use [the architecture map](ARCHITECTURE.md#leselang-controls-studio) and [panel owners](STUDIO_MODULES.md#build-run-editors) to locate a change before expanding coverage.

## Track skipped application cases

The [recorded full run](test-results/architecture-verification/README.md#check-the-current-application-result) includes the baseline and all supplemental reports. You can replay the matching step without any engine tools.

Use this when a green run still needs a local toolchain. [Related tests](../scripts/tests/related.mjs) and the full application gate share the [same runner](../scripts/tests/helpers/run-app-tests.mjs). With Node 24, `--case-report FILE` keeps TAP on standard output and records individual results in a **new** file. Leave it out for the usual workflow.

For a short example, use a built native core at `VIENTO_STUDIO_CORE_BIN` and start without the animation-specific override.

```sh
reports=$(mktemp -d)
node scripts/tests/related.mjs --focus --run --case-report "$reports/base.json" \
  scripts/tests/animation-state-branches-core.test.mjs
node scripts/tests/remaining.mjs "$reports/base.json"
VIENTO_ANIMATION_STATE_BRANCHES_CORE_NATIVE="$VIENTO_STUDIO_CORE_BIN" \
  node scripts/tests/related.mjs --focus --run --case-report "$reports/native.json" \
  scripts/tests/animation-state-branches-core.test.mjs
node scripts/tests/remaining.mjs --require-complete "$reports/base.json" "$reports/native.json"
```

For the entire application, use `npm run check -- --app-only --case-report "$reports/app.json"`. To run a specific set of files with its required environment, use the same [reporter](../scripts/tests/helpers/case-reporter.mjs) directly.

```sh
VIENTO_TEST_REPORT_FILE="$reports/extra.json" node --test --test-concurrency=1 \
  --test-reporter=./scripts/tests/helpers/case-reporter.mjs scripts/tests/animation-state-branches-core.test.mjs
node scripts/tests/remaining.mjs --summary "$reports/app.json" "$reports/extra.json"
```

- Put the baseline first and supply any additional reports on the same command line. The default output groups remaining cases by file and reason. `--json` also shows their declaration, line, column, parent and title. `--require-complete` exits unsuccessfully while any baseline skips remain. The [comparison](../scripts/tests/remaining.mjs) only reads reports.
- The [matcher](../scripts/tests/helpers/case-report.mjs) checks both the test entry and its declaration. If a loop repeats an identical case, only the best pass count from one run counts toward those occurrences. Reusing the same report cannot fill a gap.
- Failed, incomplete or TODO runs provide no accepted result. Keep the TAP logs for diagnosis. A changed [code fingerprint](../scripts/tests/helpers/app-test-source.mjs) requires a new baseline. The fingerprint covers local code and selected manifests. It excludes generated output, installed binaries and most fixtures. Keep the tool versions and any separate engine, UI or device evidence with the run.
- A zero remainder applies only to the specified baseline. It cannot establish that a focused run covered every suite, or that an engine actually ran with the intended settings. Keep these local files outside the checkout. They contain test names and skip messages.

## Application checks

The [working-tree regression record](test-results/working-tree-verification/README.md) separates application totals from optional runs and shows how repeated test titles are matched. It includes the failure history and the exact inputs for each supplemental group.

From the repository root with tested Node.js 24 and stable Rust:

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run core:test
npm run check -- --app-only
```

For a shallow clone, run `node scripts/prepare-atlas-review.mjs` from the repository root before the application tests. The application and desktop workflows do this automatically. The helper fetches missing `source-inspection` commits from `origin` at depth one. It leaves the current branch and checked-out files unchanged. The review itself runs offline and still checks the exact SHA-256 of each reference. Reported and executed evidence must match the current files.

The checker prepares the shared core, validates versions/syntax/API contracts and runs tests at concurrency two, forwarding TAP/progress/errors and failure exit status. CI application checks have a thirty-minute job budget. npm test runs application tests after core preparation; it is not the full host/device test matrix.

app-only skips personal-workspace template/index alignment. Only when intentionally checking a selected isolated author project use rebuild and full check. Never select personal works merely to reduce skips. Missing Godot/native helpers/Python conditions produce explicit skipped tests, not passes.

Use stable machine-readable TAP for targeted work:

```sh
node --test --test-concurrency=2 --test-reporter=tap scripts/tests/version.test.mjs scripts/tests/source-archive.test.mjs
```

## Film Shorts

Follow the [Shorts verification record](test-results/film-shorts/README.md) to repeat the preset selector, episode authoring, Lese and archive checks. The test creates its own PNG, WAV and short MP4 input and verifies the restored files. The MP4 in this fixture comes from an external encoder. Run the separate rendering checks below for Studio output.

For a [rough cut and version recovery check](test-results/film-timeline/README.md), run `node scripts/tests/film-timeline-smoke.mjs "$CHROME"` against the saved Shorts fixture. This checks actual source seeking, trims, splitting, moves, undo and redo, two saved versions, cue ranges, Lese and a second archive restore.

For [continuous preview](test-results/film-playback/README.md) run `node scripts/tests/film-playback-smoke.mjs "$CHROME"`. It opens the two-cut workspace, samples real browser audio and checks that playback, Lese frame inspection and reopening preserve the author files.

For [cue mixing](test-results/film-mix/README.md), run `node scripts/tests/film-playback-smoke.mjs "$CHROME" --mix`. This repeats the two-cut preview, measures the master signal after a volume change, checks the scheduled fades and exports and restores a third version.

For [independent audio](test-results/film-audio-tracks/README.md), run `node scripts/tests/film-playback-smoke.mjs "$CHROME" --tracks`. It starts from the saved three-cut example, drags and trims audio, checks overlap, mute and cross-shot seeking, then saves, exports and restores C004.

For [captions and compositing](test-results/film-layers/README.md), run `node scripts/tests/film-playback-smoke.mjs "$CHROME" --layers`. It uses C004 to author C005, checks both video clocks, visual order, bounds, subtitle timing and the three active sounds, then compares the saved edit with Lese, the v4 handoff and the restored archive.

For [keyframes and transitions](test-results/film-motion/README.md), run `node scripts/tests/film-playback-smoke.mjs "$CHROME" --motion`. It starts with C005, inspects forward and reverse motion, compares real screenshot pixels during both transitions, tests frozen and continuing video, and checks timing against the native Lese worker, the v5 handoff and restored C006.

For [local MP4 output](test-results/film-render/README.md), prepare the [Linux rendering tools](FILM_TIMELINE.md#prepare-the-local-editor) and Studio Core. The browser test also requires `VIENTO_TEST_ARCHIVE_BINARY` and `VIENTO_LESELANG_WORKER`. Set them to absolute paths to the [desktop archive tool](test-results/film-shorts/README.md#repeat-locally) and [native worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool). Run these checks from the repository root.

```sh
node --test scripts/tests/film-render-service.test.mjs scripts/tests/film-render-ui.test.mjs
VIENTO_TEST_FILM_RENDER=1 node --test scripts/tests/film-render.test.mjs
node scripts/tests/film-playback-smoke.mjs /opt/google/chrome/chrome --render
node --test scripts/tests/film-delivery*.test.mjs
node scripts/tests/film-playback-smoke.mjs /opt/google/chrome/chrome --delivery
```

For [film module boundaries](test-results/film-architecture/README.md), run the following without a renderer. These tests walk the import graph, resolve editor actions against changed inputs and check output publication and cancellation.

```sh
node --test scripts/tests/film-module-boundary.test.mjs scripts/tests/film-editor.test.mjs scripts/tests/film-output.test.mjs
```

The [delivery check](test-results/film-delivery/README.md) restores C006, returns two renders to review, compares them, records a master and checks both the recipient ZIP and a restored author archive. All edits happen in a disposable copy.

The service tests use a substitute encoder for cancellation, conflicts, cleanup and file preservation. The opt-in command exercises the real renderer. In the browser, use the synthetic C006 workspace to check progress, cancellation, download and Lese plan and status reads. Compare the downloaded MP4 with the saved cut for frame count, dimensions, frame rate and audio timing. Confirm that earlier cuts and registered sources remain unchanged. Record skipped checks separately. This example cannot establish phone readability, display latency or production mastering quality.

## Mainline editor and Lese

### Lese field harness

For changes to live preview or rule ownership, [pause and return a draft](test-results/field-rule-handback/README.md#reproduce). Check the pending, checking and result phases at 390 px, including caret, focus, visibility and unrounded position. The named template case has a separate prepared-service variant.

[Run the focused tests and browser variants](test-results/lese-harness/README.md#reproduce) and [try the offline CLI](LESE_HARNESS.md#reproduce-a-review-from-the-cli). Use normal worker discovery for compiler feedback. Select the executable explicitly for the separate check that an unversioned worker cannot authorize repair. Confirm that late replies, stale selections and incomplete streams cannot populate the field. A dropped save response must allow a fresh read without another write. [Repeat the paste checks](test-results/lese-harness/limits.md) for both exact and oversized UTF-8 inputs. Check the complete text and whether the author can edit it after a refusal.

For changes to draft controls, field previews or undo, use the [author workflow check](test-results/lese-harness/authoring.md#reproduce). It records the commands sent by the visible editor. Require a fresh confirmation after preview, exact source restoration, retained typing after a lost response and refusal after an external edit that leaves all field values unchanged.

### Editor boundaries and source receipts

For a small edit, begin with these focused checks.

```sh
node --test --test-concurrency=1 scripts/tests/editor-mode.test.mjs \
  scripts/tests/editor-control-context.test.mjs scripts/tests/source-location-ui.test.mjs \
  scripts/tests/source-position-host.test.mjs scripts/tests/source-search-host.test.mjs \
  scripts/tests/browser-module-inputs.test.mjs
```

For changes to the assembled UI, use an isolated workspace with the prepared tools described below. Run the drivers individually so a failure remains attributable.

```sh
node scripts/tests/editor-workflow-smoke.mjs /path/to/chrome
node scripts/tests/editor-creation-smoke.mjs /path/to/chrome
node scripts/tests/editor-diagnostics-smoke.mjs /path/to/chrome
node scripts/tests/studio-system-smoke.mjs /path/to/chrome
node scripts/tests/leselang-control-smoke.mjs /path/to/chrome
```

The [browser source helper](../scripts/tests/helpers/browser-module-inputs.mjs) records selected composition roots and their direct module imports using the same syntax reader as the boundary checks. Each workflow can add assets, fixtures, adapters or deeper domain files. Keep these selections explicit and update them when responsibility moves. The hashes identify selected inputs. Prepared desktop resources have a separate complete manifest.

If the temporary filesystem reports a quota error, retry with a new short private `TMPDIR` on storage with sufficient headroom. Chrome also needs room for its local socket name. Preserve earlier reports and compare the full test counts. See [the staged editor results](test-results/editor-host-boundaries/README.md) and [the scene query and Lese regression](test-results/scene-service-boundaries/README.md).

### Checking the Lese version

When reviewing a Studio release or changing its Lese integration, compare `project_version` and `source_revision` in the upstream [release index](https://github.com/Team-silvortex/leselang/blob/HEAD/project/version.json) with `projectVersion` and `sourceRevision` in the [bundled manifest](../scripts/vendor/leselang/provenance.json). A protocol number alone cannot identify the release. This is a maintainer check. Studio does not poll upstream or update tools on launch.

For an upgrade, keep the release registration and implementation revisions distinct. [Build the SDK](../scripts/vendor/leselang/README.md#reproduce-the-package) and [prepare the worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) from the same implementation. Run the [native, source and browser checks](test-results/leselang-0.5.3/README.md#checks). For installed acceptance, verify the installed menu entry with no worker override, then test a custom executable separately. A staged Linux prefix covers the candidate files only. Preserve the exact earlier manifest if a historical observation references it.

### Assembly and input map

For the [assembly and input-map round trip](test-results/editor-input-map/README.md), configure the Rust Studio core and Lese worker first. The browser test initializes a temporary blank project. Use the resulting project directly for the Godot check on Linux with Xvfb.

```sh
node --test --test-concurrency=2 scripts/tests/assembly-input-map-*.test.mjs \
  scripts/tests/project-input-map-{host,ui}.test.mjs scripts/tests/project-assembly-ui.test.mjs \
  scripts/tests/leselang-assembly-input-map-return.test.mjs
out=$(mktemp -d /tmp/viento-input-map.XXXXXXXX)
VIENTO_CREATE_MENU_INPUT_RETURN=1 VIENTO_CREATE_MENU_OUTPUT="$out/editor" \
  node scripts/tests/scene-behavior-create-menu-smoke.mjs /path/to/chrome
VIENTO_GODOT_BIN=/path/to/godot xvfb-run -a -s '-screen 0 1580x900x24' \
  node scripts/tests/menu-target-authoring-native-smoke.mjs "$out/editor" "$out/native"
```

Check that the first cancellation keeps the original assembly. After saving the new document, return and choose it explicitly. Compare the selected document ID with the saved assembly and the Lese source location for `/actions`. Both engine runs should observe presses and releases of P and R.

For [opening an existing document](test-results/editor-source/README.md), use Node and Chrome.

```sh
node --test scripts/tests/editor-source-lifecycle.test.mjs scripts/tests/editor-read-host.test.mjs \
  scripts/tests/editor-runtime.test.mjs scripts/tests/editor-index-refresh.test.mjs
node scripts/tests/editor-workflow-smoke.mjs /path/to/chrome
```

The browser driver supplies an older response for one preview in a temporary project. The **Edit** button reads the real file. Check the text, revision and clean state at the first focus event. Continue through the save conflicts, reload and reopen. The controlled tests hold the earlier read open while replacing the directory row and starting a second read.

For [interrupted source navigation](test-results/editor-navigation/README.md), run these checks with the local core, Rust Lese worker and Chrome.

```sh
node --test scripts/tests/editor-navigation.test.mjs scripts/tests/source-location-ui.test.mjs \
  scripts/tests/build-repair-ui.test.mjs scripts/tests/editor-source-lifecycle.test.mjs scripts/tests/editor-index-refresh.test.mjs
node scripts/tests/world-build-cross-source-smoke.mjs
node scripts/tests/world-build-repair-cycle-smoke.mjs
```

Hold the response for a second lookup of the same field. Tab must unlock the problem row while the reply is still pending. Check the original selection and diagnostic after returning, then open the previous file. The controlled tests also delay a draft digest and a cross-file read. The editor workflow checks the reloaded text after exiting and reopening.

For [scene tools and the source editor](test-results/editor-scene/README.md), start with the local Rust core and Chrome. Set `VIENTO_GODOT_BIN` to the absolute path of Godot for the final command.

```sh
node --test --test-concurrency=2 scripts/tests/editor-scene-*.test.mjs \
  scripts/tests/scene-source-layout-host.test.mjs scripts/tests/scene-composition-*-host.test.mjs \
  scripts/tests/scene3d-*-source-host.test.mjs scripts/tests/scene3d-system-ports.test.mjs \
  scripts/tests/scene-existing-script-return-runtime.test.mjs scripts/tests/scene-script-return-save-wiring.test.mjs
(
  unset VIENTO_GODOT_BIN VIENTO_BEVY_BIN VIENTO_EXECUTION_BACKEND VIENTO_BEVY_RUST_CARGO
  node scripts/tests/scene-source-layout-smoke.mjs
  node scripts/tests/scene-composition-overrides-smoke.mjs
  node scripts/tests/scene3d-transform-smoke.mjs
)
node scripts/tests/scene-existing-script-return-smoke.mjs
```

The browser drivers create disposable projects. The first three checks run without backend overrides. After applying an edit, compare the in-memory draft with the reviewed text and ensure the file stays unchanged until **Save**. Change the file externally before a second save and confirm the ordinary conflict prompt protects those bytes. For a behavior script, also check cancellation, a failed save and returning to the original selection.

For [document creation and input modes](test-results/editor-creation/README.md), run

```sh
node --test --test-concurrency=2 scripts/tests/editor-creation*.test.mjs \
  scripts/tests/editor-templates.test.mjs scripts/tests/editor-session.test.mjs \
  scripts/tests/editor-fields.test.mjs scripts/tests/editor-runtime.test.mjs
node scripts/tests/editor-creation-smoke.mjs
```

For the [working-tree draft continuity checks](test-results/editor-draft-continuity/README.md), also run `editor-workflow-smoke.mjs` and `document-catalog-smoke.mjs` in `scripts/tests/`. Keep the browser reports from each run. Compare the displayed text, the editor's unsaved marker, the file bytes, the version used for the next save and the view after reopening. A matching screen alone cannot establish that a line ending or a comment survived.

Run `node --test scripts/tests/editor-text-history.test.mjs scripts/tests/source-history.test.mjs` for refused, interrupted and delayed edits. The [history helper](../scripts/tests/helpers/editor-creation-history.mjs) exercises browser editing in the creation smoke. Use the keyboard to return to an earlier sentence and then redo each step. Compare the file before Save, after one Save and after reopening. The browser check uses simulated composition.

Check history on each target webview. In a disposable empty document, type a paragraph and two line breaks, undo, open a second empty file and redo. Both files and the new draft should still be empty. Repeat with identical template bodies. On one open document save two separate edits, undo twice and redo twice. Check the text and unsaved marker at every step. The file should still contain the second save. Reopen it and verify that Undo cannot replay the earlier session.

When changing the editor layout, test both sides of the media preview breakpoint after the image loads. With a long diagnostic open, use the keyboard to filter, clear the filter and clear the history. Verify the selected document remains reachable by pointer. For creation recovery, distinguish an identical pending draft, a renamed or edited draft and a name already in use. In-memory startup cases do not establish device acceptance.

The browser driver opens a temporary copy of the scene behavior example. Start **New** from a script, switch to the character template and try an invalid path with the keyboard shortcut and the toolbar. Edit a field, decline the next type change and check the path and source. Save, reload, edit paragraphs and fields and save again. Verify a single registration, the expected revision on the second write and exact preservation of untouched bytes. The controlled tests also delay template and field reads through a catalog refresh or a change of target.

For [catalog retries and recent errors](test-results/editor-diagnostics/README.md), run

```sh
node --test --test-concurrency=2 scripts/tests/editor-request-errors.test.mjs \
  scripts/tests/editor-diagnostics.test.mjs scripts/tests/editor-language.test.mjs \
  scripts/tests/request-lifecycle.test.mjs scripts/tests/doc-read-cancellation.test.mjs
node scripts/tests/editor-diagnostics-smoke.mjs
```

The browser driver supplies two rounds of failed catalog reads. The last retry reaches the local server. Check that only this retry has `_cacheBust`, that switching languages does not add a request and that clearing the panel keeps the selected document.

For [directory search and document presentation](test-results/document-catalog/README.md), run

```sh
node --test --test-concurrency=2 scripts/tests/document-catalog.test.mjs \
  scripts/tests/document-directory.test.mjs scripts/tests/editor-filtering.test.mjs \
  scripts/tests/viento-presentation.test.mjs scripts/tests/structured-render.test.mjs
node scripts/tests/document-catalog-smoke.mjs
```

The browser opens a flat historical catalog and a typed project in disposable workspaces. It checks custom types, nested fields, child navigation and a dirty draft across an empty search. The directory tests also deliver a cancelled frame after a new query and verify that the list and counts stay current.

For [document recovery, save and preview](test-results/document-coordination/README.md), run

```sh
node --test --test-concurrency=2 scripts/tests/editor-session.test.mjs \
  scripts/tests/editor-save.test.mjs scripts/tests/editor-index-refresh.test.mjs \
  scripts/tests/source-location-ui.test.mjs scripts/tests/scene-draft-preview-ui.test.mjs
node scripts/tests/editor-workflow-smoke.mjs
node scripts/tests/scene-draft-preview-smoke.mjs
node scripts/tests/scene-composition-preview-smoke.mjs
```

The controlled tests delay reads and supply malformed replies. They check that a draft keeps its original write revision, that discard returns to the last verified read and that superseded catalogs and diagnostics cannot publish. The browser runs exercise normal editing, conflicts, creation and both preview inputs on disposable files.

For [project startup, module assembly and editor views](test-results/lifecycle-architecture/README.md), run

```sh
node --test --test-concurrency=2 scripts/tests/editor-lifecycle.test.mjs \
  scripts/tests/editor-view.test.mjs scripts/tests/studio-modules-composition.test.mjs \
  scripts/tests/mobile-editor-startup.test.mjs scripts/tests/desktop-close.test.mjs
node scripts/tests/studio-system-smoke.mjs
```

The browser driver reopens the startup entry with conflicting flags after editing a drama scene. It checks the original module plan, unsaved text, selection and controller count before exercising ordinary Save. The mobile fixture delays startup and restoration separately. It checks the recovery record after early return, failure, page disposal and a cached page resuming.

For [source navigation and cancellation](test-results/navigation-architecture/README.md), run the following from the repository root.

```sh
node --test --test-concurrency=2 scripts/tests/editor-navigation.test.mjs \
  scripts/tests/editor-read-host.test.mjs scripts/tests/editor-source-ports.test.mjs \
  scripts/tests/doc-read-cancellation.test.mjs scripts/tests/source-location-ui.test.mjs \
  scripts/tests/scene3d-navigation-source-host.test.mjs scripts/tests/leselang-control-ui.test.mjs
node scripts/tests/world-build-cross-source-smoke.mjs
node scripts/tests/world-build-repair-cycle-smoke.mjs
node scripts/tests/scene3d-navigation-smoke.mjs
```

The controlled reads deliberately finish out of order. Check both the signal sent to the old read and the document, selection, status and cache after it settles. The browser checks cover real navigation through the editor and return to the reviewed build. Set `VIENTO_LESELANG_WORKER` to the absolute path of the [native worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) to exercise the console separately with `node scripts/tests/leselang-control-smoke.mjs`.

For [session, save and workspace checks](test-results/editor-architecture/README.md), run

```sh
node --test scripts/tests/editor-session.test.mjs scripts/tests/editor-save.test.mjs \
  scripts/tests/editor-workspace.test.mjs scripts/tests/leselang-control-session.test.mjs
node scripts/tests/editor-workflow-smoke.mjs
```

The browser driver uses Node 24 and Chrome. Set `VIENTO_CHROME_BIN` or pass the browser path as the first argument. The driver edits a disposable copy of the scene behavior example. It checks the file tree, actual requests, cancelled actions, conflicts, reload, and creation from the filename field. It prints the temporary report directory on exit. The scene, draft and composition preview drivers explicitly isolate their engine settings so an engine-enabled parent process can also check the editor-only path.

The [scene and project checks](test-results/project-architecture/README.md) cover preview ownership, assembly editing, generated-project management and read-only task observation. For a focused run from the repository root, use

```sh
node --test scripts/tests/project-module-boundaries.test.mjs \
  scripts/tests/scene-preview-model.test.mjs scripts/tests/scene3d-registry.test.mjs \
  scripts/tests/scene3d-canvas-probes.test.mjs \
  scripts/tests/project-assembly-editor.test.mjs scripts/tests/project-build-observations.test.mjs \
  scripts/tests/project-build-artifacts.test.mjs
```

The 3D browser drivers compare each initialized module and planned capability with the registered Studio catalog. Keep tool-specific checks for selection, source fidelity and rendering even when the catalog changes.

For [Sky Crossing](test-results/from-blank-platformer/README.md), run `from-blank-platformer-smoke.mjs` with Chrome and the native Lese worker. Pass its output directory to `from-blank-platformer-native-smoke.mjs`. Add `--window` to check the moving platform in an isolated X display. Verify source hashes, exact collider paths and repeatable replay samples before comparing the two captured frames.

For [character health](test-results/character-health/README.md), run `character-health-smoke.mjs` with Chrome and then with `--proposal`, its output directory and the Rust archive tool. Pass the original browser output and tool to `character-health-native-smoke.mjs`. Add `--window` to check sensor entry, HUD pixels, audio and animation commands, retry before and after activation, menu exit and completion after a fall. Only the health binding is authored from the motion workspace in the browser. The native test composes the integration project from saved files before export.

For the [full platformer](test-results/full-blank-platformer/README.md) with [named recovery and button ordering](test-results/menu-recovery-order/README.md), add `--second-chance` after the Chrome path in `from-blank-platformer-smoke.mjs`. Pass the resulting directory to `second-chance-replay-smoke.mjs` after the Chrome path and before the archive tool. The latter restores the downloaded ZIP, opens another editor and drives both previews on a private display. It checks the author files, workspace marker and build inventory separately from the indexes that Studio creates on first open.

For the [course loop](test-results/platformer-course/README.md), use the three `platformer-course-*.mjs` drivers. The editor starts from the retained motion workspace. A separate native worker proposal and a desktop archive import each verify the saved behavior. Use the project smoke for the second destination scene. The finite physics replay targets a single scene.

Follow the [interrupted-save and relaunch checks](test-results/game-progress-recovery/README.md) for the Linux CLI, native Lese reads and windowed Continue. Use disposable slots for both sides of the rename. Verify unchanged author and frozen inputs.

For [Build and source session checks](test-results/build-review-session/README.md), run `build-review-session.test.mjs`, `build-repair-ui.test.mjs`, `project-build-ui.test.mjs` and `project-module-boundaries.test.mjs` from `scripts/tests/` with `node --test`. Interrupt each lookup, repeat a review against unchanged bytes and refresh after cancellation. Check that only the live attempt can update the source status or move focus. The browser drivers and native prerequisites are listed in the acceptance record.

Run [the four-scene repair cycle](test-results/game-progress-recovery/README.md#four-scene-repair-cycle) with a protocol 4 worker. Distinguish repeated filenames by full document path and follow each saved change back to the same assembly until no issue remains.

For [continuation after a saved repair](test-results/build-diagnostic-continuation/README.md), run `world-build-repair-smoke.mjs` with `--mixed` and `world-build-cross-source-smoke.mjs`. Check that F8 opens the surviving color issue even when a new size issue comes first. In the assembly, check the still-invalid speed field, the cleared file and the absence of a recommendation without a save. The dialog tests cover input during a pending review. The native task tests use the same selection rule with VM reads.

For [source editor file steps](test-results/build-diagnostic-editor-files/README.md), run `world-build-cross-source-smoke.mjs`. Check both directions in **All files** and with one file selected. Confirm that a single matching issue in each file still permits file navigation. Verify the exact selection, F8 order, returned file filter and original row focus. Exercise a dirty draft, a save and an external edit. The 390 px checks include an actual pointer click and three languages.

For [matching file navigation](test-results/build-diagnostic-file-steps/README.md), run `world-build-cross-source-smoke.mjs`. The test pauses the initial index request and checks that World opens only after the project is ready. Start at **All files**, walk both directions, compare the indices with the native reads, then check the F8 destination and focus after returning. Repair the selected file and use **Next file** to reach the other match with the same filters.

For [opening a file count](test-results/build-diagnostic-counts/README.md), start the two-file case with a search and filters that match nothing. Follow the remaining count in each file and restore the first selection. In the mixed case use `--mixed`, check both groups against `studio.task.source_diagnostic_indices` with all severities, press F8 and return to the original report row. Verify focus and both controls at 390 px in all three languages. No count action should submit another plan or save.

For [changes by file](test-results/build-diagnostic-files/README.md), compare the expanded table and `studio.task.diagnostic_sources` across the two-file and mixed-problem browser cases. Check that file selection retains the other filters. A resolved-only file should reveal read-only history. A clean plan keeps its counts without any file navigation. Exercise the service with multiple pages, Unicode paths, duplicate occurrences, missing locations and a replaced task.

For the [source file filter](test-results/build-diagnostic-source/README.md), run `world-build-cross-source-smoke.mjs` with a prepared protocol 4 worker. In a two-member assembly, check the same field in both files with `studio.task.source_diagnostic_indices`. Verify original row numbers, selection retention, a zero count after repairing one file and access to the remaining member through **Clear filters**. The host tests repeat the read while the author directory is offline.

For [returning to the same report](test-results/build-diagnostic-return/README.md), run `world-build-cross-source-smoke.mjs`. Open and close the list in quick succession, narrow the search to zero matches and widen it again. Check focus, source selection and the F8 order. Edit a sibling scene externally while keeping the original task. Both the host’s refreshed selection check and the original Lese World request must reject reuse. Verify that no additional plan or save was submitted.

For [diagnostic rechecks](test-results/build-diagnostic-recheck/README.md), run the mixed-problem and two-file browser cases with the native Lese worker. Verify that the filter values survive a comparable report while its indices come from the new task. Exercise the zero-match state, clear action, stale job and changed destination before checking generation separately.

First-create parameter/name/audio/animation helpers have separate pure/source/UI/transport tests. Existing script-return and draft navigation require exact source/binding fidelity, stale source rejection, cancel/one-use context, new review and explicit save. A new UI draft path does not grant a new Lese domain operation.

```sh
node --test --test-reporter=tap scripts/tests/scene-behavior-create-animation.test.mjs scripts/tests/scene-behavior-create-animation-ui.test.mjs scripts/tests/scene-behavior-create-animation-transport.test.mjs scripts/tests/leselang-control-ui.test.mjs
VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker \
  node --test --test-reporter=tap scripts/tests/leselang-control.test.mjs scripts/tests/leselang-service.test.mjs scripts/tests/leselang-http.test.mjs
```

The native worker enables the real Rust VM/CLI path. Verify zero-write read/preview, permission denial, exact String tokens, UUID distinctions, explicit single apply, repeated-ID denial and unknown outcomes after dispatch. Pure/controller tests alone cannot establish VM execution.

[Crystal Courtyard combined-flow evidence](test-results/topdown-game-flow/README.md) includes actual author GUI, real Lese, original Godot window and standard-ZIP relocated offline execution. Its broad suite and separate native routes are recorded independently; do not add overlapping targeted/native tests to its total. The original [gameplay report](test-results/topdown-collect/README.md) remains historical.

## Shared core

```sh
npm run core:test
npm run core:build
cargo build --locked --manifest-path crates/viento-studio-core/Cargo.toml --bin viento-core
VIENTO_STUDIO_CORE_BIN="$PWD/crates/viento-studio-core/target/debug/viento-core" \
  node --test --test-reporter=tap scripts/tests/studio-core*.test.mjs
```

For custom CARGO_TARGET_DIR use its actual binary path. Check accepted/rejected boundaries, optional old capabilities, byte fidelity and provenance receipts, not only result shapes. Rust unit counts and application counts are separate.

## Godot and backend verification

```sh
VIENTO_GODOT_BIN=/absolute/path/to/Godot \
  node --test --test-reporter=tap scripts/tests/project-build.test.mjs scripts/tests/project-build-service.test.mjs scripts/tests/project-build-http.test.mjs scripts/tests/build-runtime-protocol.test.mjs
```

For [player transfers](PROGRESS_TRANSFER.md), use [the round-trip driver](test-results/progress-transfer/README.md#repeat-the-check). It starts with real gameplay and a relocated assembly. Verify a stale review, explicit replacement, an unchanged import and both recovery decisions before accepting the transfer.

For player checkpoints, run the [Crystal Courtyard window test](test-results/topdown-progress/README.md) in addition to the [port fixture](test-results/game-progress-runtime/README.md). The former drives an ordinary game window on a private display. The latter checks pause and build relocation independently. Also [run Sky Crossing from Studio through native recovery](test-results/checkpoint-progress/README.md#repeat-the-check). Compare the downloaded profile with the Rust VM result, verify both interrupted phases and recheck the first game after changes to shared test or storage code.

Record exact tool version and binary digest, saved dependencies, generated inventory/runtime identity, old readers, diagnostics and cleanup. Tool changes require a new explicit build; never edit frozen manifests to bypass provenance. Actual Godot import phases are required for direct generated-project tests.

Feature files use descriptive names under scripts/tests/: scene-physics2d-*, scene-animation-*, scene-audio-*, project-*. Browser smoke drivers are separate .mjs entry points, generally accepting a Chrome path and feature-specific environment/output options. Read their actual arguments before running; full original command lists remain in [the retained test reference](TESTING.zh-CN.md). Always select a new evidence directory rather than overwrite an old report.

Xvfb/Mesa and XTest or other injected input must be labeled as such. Headless success is not rendered-window, physical-keyboard, hardware-GPU or speaker evidence. Audio acknowledgement verifies its declared backend state, not device output.

### Godot project window output

On Linux, set `VIENTO_GODOT_BIN`, `VIENTO_STUDIO_CORE_BIN`, `VIENTO_LESELANG_WORKER` and `CHROME` to the prepared executables. The [window probe](../scripts/tests/project-window-output-smoke.mjs) changes the title script only in a temporary copy of Crystal Courtyard. It selects the assembly in World, reviews and builds it, then opens the window from the editor. It checks the session, GUI and native Lese log against the same final marker. See [results and limits](test-results/project-window-output/README.md).

```sh
node --test scripts/tests/project-window-output.test.mjs
LIBGL_ALWAYS_SOFTWARE=1 XDG_SESSION_TYPE=x11 xvfb-run -a -s '-screen 0 1280x960x24 -nolisten tcp' \
  node scripts/tests/project-window-output-smoke.mjs "$CHROME"
```

### Standalone Linux games

[Prepare the kit](LINUX_PLAYER.md#prepare-the-author-host). Set `VIENTO_GODOT_BIN`, `VIENTO_LESELANG_WORKER` and the Chrome path as for the playtests below. The Linux isolation helper uses bubblewrap, Xvfb, Mesa software rendering, a Debian x86_64 library layout, Python 3, X11 input and capture tools, and unzip. Run the two games sequentially.

```sh
export VIENTO_LESELANG_TEST_WORKER="$VIENTO_LESELANG_WORKER"
node scripts/prepare-linux-player.mjs --check
node --test --test-concurrency=1 scripts/tests/standalone-player.test.mjs \
  scripts/tests/backend-project-delivery-ui.test.mjs scripts/tests/leselang-task-service.test.mjs
node --test-reporter=tap scripts/tests/linux-player-cli-smoke.mjs
VIENTO_PLAYER_GAME=courtyard node scripts/tests/linux-player-smoke.mjs "$CHROME"
VIENTO_PLAYER_GAME=crossing node scripts/tests/linux-player-smoke.mjs "$CHROME"
```

The [acceptance record](test-results/linux-player/README.md) distinguishes publication races, live editor cancellation, host shutdown and a clean launch. Each browser test retains its verified ZIP, screenshots and `result.json` in a new temporary folder. Inspect the files and remove these test outputs when finished. The drivers deliberately damage temporary copies of the cached archive and extracted font after a verified download. The author archive stays intact.

### Extended Godot playtests

The [two-game check](test-results/project-playtest/README.md) starts at the World assembly, builds each verified portable archive and uses the editor's **Extended playtest** action. Run on Linux with the prepared browser, Studio core, Godot and Lese protocol 4 worker described above. Also install `unzip`, Python 3 with Pillow, Xvfb, X11 and XTest. Each game creates a separate display and uses synthetic keyboard input. Allow just over an hour when running both in sequence.

```sh
export LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=llvmpipe LP_NUM_THREADS=2
export VIENTO_LESELANG_TEST_WORKER="$VIENTO_LESELANG_WORKER"
node --test --test-concurrency=1 scripts/tests/project-playtest.test.mjs \
  scripts/tests/project-build-ui.test.mjs scripts/tests/leselang-task-service.test.mjs
VIENTO_PLAYTEST_GAME=courtyard node scripts/tests/project-playtest-smoke.mjs "$CHROME"
VIENTO_PLAYTEST_GAME=crossing node scripts/tests/project-playtest-smoke.mjs "$CHROME"
xvfb-run -a -s '-screen 0 1440x1000x24 -nolisten tcp' \
  node scripts/tests/project-playtest-limits-smoke.mjs "$CHROME"
VIENTO_XVFB_TEST=1 xvfb-run -a node --test --test-name-pattern='extended playtest' \
  scripts/tests/project-animation-state-entry-trigger-godot.test.mjs
```

The default per-game target is 1,800 seconds on both clocks. Set `VIENTO_PLAYTEST_SECONDS=30` for a wiring check only. The driver prints a temporary evidence directory with screenshots and `result.json`. It checks build and author file hashes, task identity, Lese agreement, pending work and sample retention. Examine the per-minute memory readings as well as the final totals. A fast synthetic reader test cannot satisfy this gate.

The limits probe runs on a disposable copy with a modified menu script. It tests host cancellation, work spaced over time, a same-tick callback loop, finite preview limits and a lost heartbeat. The separate animation probe exercises completion and entry identity. Keep both probes distinct from the unmodified reference games.

### Trace and edit one instance

Run the [field and handoff checks](test-results/native-scene-review/README.md) with Chrome, Node 24 and the [pinned Rust worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool). The preview uses an isolated project and needs no game runtime.

```sh
node --test --test-concurrency=1 scripts/tests/scene-model.test.mjs \
  scripts/tests/world-scene-field.test.mjs scripts/tests/leselang-object-actions.test.mjs \
  scripts/tests/editor-scene-field.test.mjs scripts/tests/scene-field-editor-ui.test.mjs
VIENTO_SCENE_PREVIEW_OUTPUT="$(mktemp -d)" node scripts/tests/scene-preview-smoke.mjs /path/to/chrome
```

Three instances start with the same speed. Follow the local override on the second one, type 125 and save. Check that the other two still show 0 and that only the selected scene changed. Width and height point to separate source tokens. The image links distinguish an empty projection value, a local clear and an unspecified field.

With `VIENTO_LESELANG_TEST_WORKER` set, the browser compares the saved preview, World HTTP and native Lese for eight fields on each instance before and after the save. A read during typing must still see 0. The old revision must fail after saving. Without this variable the same editor visit omits the VM checks. To check prepared files, set `VIENTO_TEST_DESKTOP_RUNTIME` and run the browser script with the [matching sidecar](#staged-linux-build-and-run).

The same browser visit exercises the [instance editor](OBJECT_ACTIONS.md#edit-one-instance) at 390 pixels. Change only the projection on disk, cancel a delayed confirmation, then apply a speed change. Confirm that Undo and Redo affect the draft, save it, remove the override and save again. Compare the initial and final scene bytes. With the worker enabled, compare both saved hashes with the VM predictions. [Evidence and limits](test-results/scene-field-edit/README.md).

The first save holds back the index response until the author reopens the saved scene. During the wait all three field actions, **Edit scene** and the layout action must be disabled. On completion, verify all five return on the same preview without replacing the selected field button.

To repeat the [extended color and controls visit](test-results/scene-field-edit/more-fields.json) manually, use the same three travelers at 320 pixels. On the third, set the color to `#7F80A090` and movement to arrow keys. Restore `#ffffff` and no built-in movement. On the first, set `#123456` and arrow keys, then restore inheritance for color and controls separately. For each field compare the [predicted hash](LESELANG_CONTROL.md#preview-one-instance-edit), undo and redo the draft, save and reopen. Check the source against the starting text after each group of four saves.

For the Linux desktop check, use the [staged Linux setup](#staged-linux-build-and-run) with the prepared editor, matching sidecar and Godot host.

```sh
"$sidecar" scripts/tests/desktop-scene-field-smoke.mjs
```

This imports a copy of *Sky Crossing* into a temporary Library. In the scene preview, change Runner’s speed from 220 to 237.5. Read both values in the dialog and compare the entire source after Apply, Undo and Redo. The saved file should change only after **Save changes**. Reopen the field, cancel, then check the assembly plan and build. Compare each scene in the frozen snapshot and generated Godot project with the saved files. This desktop check ends before play.

For a separate [movement comparison](test-results/scene-field-edit/README.md#does-the-character-move-differently), keep one unedited disposable copy of the archive and one with the saved change. Compare their author files, excluding the index cache and empty session lock. Only the speed in `documents/scenes/crossing.json` should differ. The [archive inventory](test-results/portable-author-games/results.json) identifies the `crossing` assembly as `b7c3de5e-fffd-4946-a019-18b7871d0b69`. Set `assemblyId` to that ID. For each `copy`, choose a fresh `out` directory outside the workspace and run the following commands from the repository. The last command needs a display.

```sh
node scripts/project-build.mjs --command build --root "$copy" --target "$assemblyId" --output "$out" --godot "$VIENTO_GODOT_BIN"
node scripts/project-build.mjs --command run --build "$out" --godot "$VIENTO_GODOT_BIN"
node scripts/project-build.mjs --command run --build "$out" --godot "$VIENTO_GODOT_BIN" --window --capture
```

Check that the edited snapshot matches the desktop build. Match Runner by instance ID and verify the source revision on the final actor. This project holds Right for 15 of 30 steps at 60 Hz. Starting at x = 120, expect x = 175 and x = 179.375 respectively, within 0.001 pixels. Compare the four other final positions and inspect both frames. The fixed input covers the first half-second only.

### Review a shared projection edit

Use a local Godot 4 executable, a Chrome binary, the configured [Lese Rust worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) and a new output path. Confirm the worker tests run instead of skipping. For the last command use the [isolated Linux sidecar setup](#staged-linux-build-and-run).

```sh
node --test --test-concurrency=1 scripts/tests/world-projection-uses.test.mjs \
  scripts/tests/editor-scene-field.test.mjs scripts/tests/editor-projection-return.test.mjs \
  scripts/tests/scene-field-editor-ui.test.mjs \
  scripts/tests/object-projection-ui.test.mjs scripts/tests/leselang-object-actions.test.mjs
VIENTO_PROJECTION_EDIT_OUTPUT="$(mktemp -d)/visit" \
  node scripts/tests/object-projection-edit-smoke.mjs "$CHROME"
"$sidecar" scripts/tests/desktop-projection-impact-smoke.mjs
```

In Chrome, preview a shared speed. Cancel the instance visit once, then pin the inherited value and undo it in the source editor. Expect an unchanged project, retained projection inputs and a fresh query after returning. Continue through the competing save, choose one value from each version by keyboard and confirm the raw source, property undo, reload and Godot motion. The separate desktop check imports *Crystal Courtyard* into a temporary Library. Check the return after undo, the competing edit, a saved speed of 315, the other editor's health of 120, a committed receipt and a released session lock.

For the [one-window save case](test-results/projection-return/README.md), use two instances that inherit speed 180. Preview 320 for both. Keep one at 180, undo, redo and save just the scene. Return to the shared draft, check that only the other traveler follows speed, then save the projection. Compare a fresh build with the baseline and with a third build after restoring inheritance. Check that the last scene matches the initial bytes. This extra visit and the long-list example are separate from the two smoke scripts.

Use the [scene preview visit](#trace-and-edit-one-instance) to compare the saved usage directory with the Rust VM before editing, during a draft, after saving an override and after restoring inheritance. Keep a malformed candidate so the directory must signal incomplete coverage. [Evidence and limits](test-results/projection-impact/README.md) distinguish these visits.

For the [two-tab check](test-results/projection-impact/README.md#return-to-an-open-review-after-a-scene-edit), open two editor tabs on one disposable project served by the same local server. Give two instances of one player projection the inherited speed 180. In the first tab, preview a shared speed of 320 and check that both IDs appear. In the second, apply and save 180 as a local value for just one instance. Return to the first tab and try the old save. Expect a conflict, no file change and 320 still in the form. Reload the project from the form, preview again and check that only the other ID appears. After saving, rebuild and compare both displacements. Restore inheritance, save and verify the original scene bytes. This is an additional check outside the listed smoke scripts.

### Review one scene in a saved assembly

For a first check of a saved assembly, use these seven suites on Linux. Set `VIENTO_LESELANG_TEST_WORKER` to the absolute path of the pinned native worker. This selection covers scene membership, input changes, editor handoff, the save observer, task reads and the Godot script checker. Look for zero skips. The fake child processes in the checker tests exercise process handling. Real engine and desktop checks follow separately.

```sh
node --test --test-concurrency=1 \
  scripts/tests/build-scene-changes.test.mjs \
  scripts/tests/project-scene-changes.test.mjs \
  scripts/tests/project-scene-review-ui.test.mjs \
  scripts/tests/ordinary-editor-save.test.mjs \
  scripts/tests/leselang-task-service.test.mjs \
  scripts/tests/leselang-task-host.test.mjs \
  scripts/tests/godot4-script-check.test.mjs
```

[The measured selection](test-results/assembly-review-inputs/README.md#regression-counts) used the same case reporter as the application check. When a change spans multiple areas, the browser, read-only evidence review and independent fixtures can proceed in parallel. Give each run its own output directory. [Reconcile supplemental reports](#track-skipped-application-cases) only for the same source digest. A short run cannot close the release gate.

Use the [host-task setup](LESELANG_CONTROL.md#host-task-read-scope) with the pinned native Lese worker. The following [browser check](test-results/assembly-review-inputs/README.md) creates its own disposable project. It needs Chrome and loopback access. The test disables generation and checks both the UI and real VM responses.

```sh
export VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER"
node scripts/tests/world-scene-changes-smoke.mjs /path/to/chrome
```

The [extended visit](test-results/native-scene-review/README.md) makes twelve plan requests and two explicit saves. Moving the assembly and moving one member have different labels. A member move alone must leave actor data and scene settings unchanged. Compare the browser and native VM responses. Check the comparison heading and the changed member’s button in three languages at 390 px. Open a member by keyboard, return to the original assembly, then open the moved member and save at its new path. The old path must stay absent. If another writer edits a shared input or replaces a file during lookup, the old shortcut must leave the selected editor intact.

To reproduce the archived browser check, use the [staged Linux setup](#staged-linux-build-and-run). Set `VIENTO_TEST_DESKTOP_RUNTIME` to the prepared runtime and `VIENTO_LESELANG_WORKER` to the absolute path of the pinned Rust worker. Then run `"$sidecar" scripts/tests/world-scene-changes-smoke.mjs /path/to/chrome` from the source checkout. The host verifies the prepared files before use.

For the native check, use the private [Linux setup](#staged-linux-build-and-run) with the staged sidecar, Godot host and `VIENTO_TEST_DESKTOP_RUNTIME` set. The script imports a new copy of *Sky Crossing* through the Library and verifies its first snapshot. It moves the second scene and its registration, opens it from the review and repeats the visit after moving it back. The original snapshot and every author file must match again. It then edits that scene, checks the dirty state and saves. Only that scene may differ from the imported copy. Reopening here means selecting the source again from the new review in the same session.

```sh
"$sidecar" scripts/tests/desktop-scene-review-smoke.mjs
"$sidecar" scripts/tests/desktop-scene-review-smoke.mjs --play
```

Each invocation starts from a fresh copy. The second one checks the same saved plan once more, builds it and starts a window preview. It observes the health bar and Runner in the game window before each movement. The arrow keys take Runner through the spikes twice. The driver records full health, half health and the edited retry screen, then exits with Escape. It checks these three observations against the runtime health events. Inspect `edited-scene.png` for the Runner to the right of the menu. The test also matches the actor at (840, 115) in the saved scene, snapshot, generated data and final runtime receipt. The screenshot matters here. A smaller move to (512, 115) left the actor hidden behind the menu even with the expected coordinates in the receipt.

### Staged Linux Build and run

Use the [Linux staging command](../desktop/README.md#stage-a-linux-editor-without-installing-it) with a matching executable, runtime and Node sidecar. Linux needs Xvfb, GTK accessibility, XTest, a private D-Bus session, Python 3 with PyGObject and Pillow, xwininfo and xclip. Each driver verifies staged files, opens a new library on an isolated display, imports one reference copy and checks that the project lock was released. Do not point the test at a personal project. Use a writable private temporary directory with space for builds.

```sh
set -eu
export VIENTO_TEST_DESKTOP_RUNTIME="$prefix/lib/Viento Studio/runtime"
sidecar="$prefix/bin/viento-node"
export PULSE_SERVER=unix:/nonexistent
for game in crossing courtyard
do
  for source in file inline
  do
    VIENTO_PLAYER_GAME="$game" VIENTO_TEST_PROFILE_SOURCE="$source" \
      "$sidecar" scripts/tests/desktop-progress-smoke.mjs
  done
  for phase in after-temp-sync after-publish
  do
    VIENTO_PLAYER_GAME="$game" VIENTO_TEST_PROGRESS_PHASE="$phase" \
      "$sidecar" scripts/tests/desktop-recovery-smoke.mjs
  done
  VIENTO_PLAYTEST_GAME="$game" VIENTO_PLAYTEST_SECONDS=30 \
    "$sidecar" scripts/tests/desktop-playtest-smoke.mjs
  VIENTO_PLAYER_GAME="$game" "$sidecar" scripts/tests/desktop-player-smoke.mjs
done
```

The file path and **Set up here** must agree on the target and reviewed transfer. The latter also rejects duplicate keys and compares the complete selected JSON on the private clipboard. [Recovery](test-results/desktop-recovery/README.md) interrupts only a disposable writer, defers the decision, rechecks and compares a saved launch with ordinary preview. The [timed desktop check](test-results/desktop-playtest/README.md) defaults to 1,800 seconds on each clock. Replace 30 with 1800 for both games to verify a sustained run. A successful short check cannot substitute for a long run or an installed build.

For recovery, the [fixture window reader](../scripts/tests/helpers/desktop_reference_window.py) checks the supplied 960 × 540 games on the isolated display. Wait for the opening level or focused menu before the single Continue key. Check the on-screen actor and health bar against both the loaded and ordinary session records. A mapped window alone is too early. These cues depend on the supplied artwork, camera and HUD.

For extended play, the Python test observer reads uncached accessibility controls and services the private desktop between key sequences. Studio and the game receive their original environment. If the observer loses the panel, keep the failed result. A screenshot or a running receipt cannot replace the elapsed and game clocks, visit counters or pause check.

Keep failed runs and their receipts separate from retries. An unfinished host, a terminal failure or a missing game window invalidates a run. The evidence directories may contain local paths, slot data and screenshots. Review and minimize them before sharing.

### Compare source editors with a staged build

Run the three browser checks below first with the checkout using the instructions in each section. Keep `VIENTO_TEST_DESKTOP_RUNTIME` unset for that pass. Then [stage a Linux editor](../desktop/README.md#stage-a-linux-editor-without-installing-it) from the same checkout. With the resulting `sidecar` and `VIENTO_TEST_DESKTOP_RUNTIME` in the current shell, set the absolute TypeScript, Lese worker and Godot paths described below and repeat.

```sh
export VIENTO_TYPESCRIPT_LIB="$VIENTO_TEST_TYPESCRIPT"
export VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER"
env -u VIENTO_GODOT_BIN "$sidecar" scripts/tests/source-folder-smoke.mjs /usr/bin/google-chrome
"$sidecar" scripts/tests/source-language-smoke.mjs /usr/bin/google-chrome
xvfb-run -a "$sidecar" scripts/tests/godot-preview-smoke.mjs /usr/bin/google-chrome
```

Only the drivers and disposable projects come from the checkout on the second pass. The sidecar loads the selected service and its assets from the staged tree. A failed package check stops the test. Each final JSON record must have the same `preparedEditor` receipt as the stage command's `runtime` field. Compare the remaining results with the checkout on the same tools. Check stale suggestions, unsaved drafts, undo and the diagnostic jump into a second file. The temporary Godot project uses its silent audio driver. This run checks the editor and engine window, leaving audio output and installation for separate tests.

## Source folders

Use Linux, Node.js 24, `/proc` and `flock`. The [fixture](../scripts/tests/helpers/source-folder.mjs) creates a temporary directory. The VM and [browser test](../scripts/tests/source-folder-smoke.mjs) use a local Lese protocol 4 worker. A graphical Godot session is only needed for the separate preview check below.

For a renderer-only check run `node scripts/tests/source-text-input-smoke.mjs /usr/bin/google-chrome`. It opens the text pane and reader with synthetic files, including two versions with identical visible text. Check that the format difference survives editing and switching tabs, that the close controls remain reachable and that review issues no write. Type a query one key at a time. Close Find and check the second occurrence in the copy event. Drag over the text, change to Edit and verify the selection and the visible end before the next key. In the [two-hit Find in files fixture](../scripts/tests/helpers/source-text-ownership.mjs) press Enter in the replacement field after excluding the first result. Confirm that only the second stays checked. See [draft continuity](test-results/editor-draft-continuity/README.md) for the separate folder and desktop coverage limits.

The [source draft checks](test-results/source-draft-roundtrip/README.md) cover manual edits, CLI replacements and real Lese proposals. The language browser test below also drops a save response and one receipt response in the temporary page. It verifies the original edit ID and counts writes.

The folder test includes [disk comparison](test-results/source-disk-comparison/README.md) after a Lese replacement. It moves file indices, changes a file twice, retries failed reads, checks which files were replaced and restores the exact external version. The language test cancels a comparison before verifying the outstanding save receipt.

The same [folder run](test-results/source-workspace-sweep/README.md) interrupts a disposable two-file save, blocks a conflicting restore and drops one recovery reply. Its [navigation checks](../scripts/tests/helpers/source-navigation.mjs) compare repeated occurrences across Find, Edit and F4, click a 4,100-line text file and hold a verified Lese proposal across a tab switch. At the 32-tab limit, verify that a new line suggestion sends no VM request.

```sh
export VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker
node --test --test-concurrency=2 scripts/tests/source-folder.test.mjs \
  scripts/tests/desktop-library.test.mjs scripts/tests/desktop-close.test.mjs \
  scripts/tests/project-module-boundaries.test.mjs
export VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER"
env -u VIENTO_GODOT_BIN node scripts/tests/source-folder-smoke.mjs /usr/bin/google-chrome
```

For a desktop pass, follow [the two-file change](SOURCE_WORKSPACE.md#try-a-two-file-change) in a disposable folder. Cancel closing with dirty drafts, verify both files are unchanged, review each path, confirm and compare the exact bytes. Closing should return to the Library without adding a recent project. See [observations and limits](test-results/source-workspace/README.md).

## Source language services

Use Node.js 24 on Linux. The portable contracts, CLI, temporary standard I/O server, lifecycle and access policy tests run without additional language tools. Set any available absolute test paths to enable the corresponding real tools. Use the existing Lese protocol 4 worker for the VM and browser passes. Optional tool checks report skips when no test path is provided.

For a [focused pipe check](test-results/language-stdio/README.md), run `node --test --test-isolation=none scripts/tests/source-language-ports.test.mjs`. This keeps the test reporter in the parent process and still starts a separate language server. Expect nine passing checks plus one for each configured tool. The broader folder suite below also needs permission to listen on loopback.

```sh
export VIENTO_TEST_TYPESCRIPT=/opt/typescript/lib/typescript.js
export VIENTO_TEST_RUST_ANALYZER=/opt/tools/rust-analyzer
export VIENTO_TEST_CLANGD=/opt/llvm/bin/clangd
export VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker
node --test --test-concurrency=2 scripts/tests/source-language*.test.mjs \
  scripts/tests/source-folder.test.mjs scripts/tests/project-module-boundaries.test.mjs

VIENTO_TYPESCRIPT_LIB="$VIENTO_TEST_TYPESCRIPT" VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER" \
  node scripts/tests/source-language-smoke.mjs /usr/bin/google-chrome
```

For a desktop pass, launch the Linux debug app with the same `VIENTO_TYPESCRIPT_LIB`. From **Open source folder**, select two files where an imported function returns the wrong type. Inspect the error with **Ctrl+Shift+M**, click the row and press **F12** on the call. Verify the selection in the other tab, preview formatting and confirm that disk content is unchanged. See [instructions and limits](LANGUAGE_SERVICES.md) and the [scoped report](test-results/language-services/README.md).

## Existing Godot projects

The [preview guide](GODOT_PROJECT_PREVIEW.md) describes launch, edit and trust boundaries. Tests create a disposable project and use a simulated executable for process checks on Linux. Saving uses `/usr/bin/flock` and `/proc`. Enable the Rust worker for task inspection and source proposals.

```sh
export VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker
node --test --test-concurrency=2 scripts/tests/godot-preview*.test.mjs \
  scripts/tests/godot-source-*.test.mjs scripts/tests/desktop-close.test.mjs
export VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER"
export VIENTO_GODOT_BIN=/absolute/path/to/Godot
xvfb-run -a node scripts/tests/godot-preview-smoke.mjs /usr/bin/google-chrome
```

Use a working audio session and a Godot 4 editor. The browser check rejects a stale launch, repairs a parse error and follows a runtime error to a second script. It exercises a verified Lese line repair, undo, reload, live errors and an external conflict. A second pass breaks two scripts, leaves an identical comment untouched and uses both a Lese proposal and a manual selection. It checks draft search, single and batch review, rerun output and exact undo by fingerprint.

The [workspace tests](../scripts/tests/godot-source-workspace.test.mjs) also inject a failed rename, interrupt the writer in a child process and check recovery after an external edit. The [verification record](test-results/godot-project-preview/README.md) separates these checks from native file selection.

## Bevy channels

```sh
CARGO_TARGET_DIR=/tmp/viento-bevy-verification-target \
  cargo test --manifest-path crates/viento-bevy-runtime/Cargo.toml --locked --offline -j2
VIENTO_BEVY_BIN=/absolute/path/to/viento-bevy-runtime VIENTO_GODOT_BIN=/absolute/path/to/Godot \
  node --test --test-reporter=tap scripts/tests/bevy-adapter.test.mjs scripts/tests/bevy-workflow.test.mjs
node --test --test-reporter=tap scripts/tests/bevy-rust-adapter.test.mjs scripts/tests/bevy-rust-project.test.mjs scripts/tests/bevy-rust-fixed-step.test.mjs
```

Offline commands require a populated dependency cache. Data runner and Rust author source project are different channels. Record actual Cargo/runtime participation and capability denial; neither proves graphics/audio/physics/GPU parity. See [Bevy](BEVY_BACKEND.md).

## Native archives and storage

```sh
npm run desktop:prepare
npm run desktop:test -- --locked
cargo build --manifest-path src-tauri/Cargo.toml --locked --example workspace-archive --example mobile-storage
export VIENTO_TEST_ARCHIVE_BINARY="$PWD/src-tauri/target/debug/examples/workspace-archive"
VIENTO_MOBILE_STORE_BIN="$PWD/src-tauri/target/debug/examples/mobile-storage" \
npm run check -- --app-only
```

Adjust paths for custom Cargo output. Helpers call actual Rust archive/private-storage code; they do not enter the APK. Check source/BOM/newlines, UUID/ownership/types/templates/media, corruption, concurrent changes and cleanup. Rust unit tests alone do not enable the application suite's missing-binary round trips.

Run the [two-game migration check](test-results/portable-author-games/README.md) with the native core, Lese worker and Godot configured as above. Use absolute paths for Chrome and the archive tool.

```sh
node scripts/tests/portable-author-games-smoke.mjs "$CHROME" "$VIENTO_TEST_ARCHIVE_BINARY"
```

The driver works on temporary copies. It stops a test writer between source creation and registration, exercises recovery in the editor and imports the browser downloads with the desktop archive tool. The printed directory contains the ZIPs, screenshots and `results.json`.

## Linux native windows

Use tauri-driver, matching WebKitWebDriver, isolated display/session, xdotool and suitable ffmpeg media generation. The independent native-library path additionally uses xclip/xprop. Supply the actual executable/AppImage as the optional third argument; native-library requires an explicitly unpacked AppRun for AppImage use.

```sh
python3 desktop/tests/native-smoke.py /path/to/tauri-driver /path/to/WebKitWebDriver /path/to/Viento-Studio.AppImage
python3 desktop/tests/native-library.py /path/to/tauri-driver /path/to/WebKitWebDriver /path/to/viento-studio
```

Tests isolate workspaces/settings/cache/clipboard. Preserve screenshots using VIENTO_TEST_SCREENSHOT_DIR. Optional switches cover language, generic creation, editor export, 2D and animation trials; actual semantics/compatibility are documented in the retained reference and driver source. VIENTO_EXPECT_APP_VERSION/BUILD_VERSION must describe the target binary, not the newer source version. TMPDIR can place scratch on a suitable disk. Real pickers/overwrite/close/media/keyboard acceptance must use native windows, not Blob transport or DOM assertions.

## Android

Use an isolated emulator or dedicated phone. Import desktop archive → edit/save/reopen → interrupted-draft recovery → same-signature upgrade preserving data → export/desktop restore and byte comparison. Also test IME/keyboard occlusion/languages/cancel/corrupt/duplicate archive/retry.

Record product/install number, signing type, ABI, APK digest, OS/WebView/device. Browser-to-Rust storage tests substitute IPC only. Unsupported scene/build/media facilities are implementation gaps, not merely untested device support. See [Mobile](../mobile/README.md).

### Check the mobile library in a browser

Build the [mobile storage helper](../mobile/README.md#verification-and-cleanup) and run from a disposable checkout. Use a new output directory. Keep the desktop picker translations and mobile resources in sync with the same sources.

```sh
npm run desktop:prepare
npm run mobile:prepare
export VIENTO_MOBILE_STORE_BIN=/absolute/path/to/mobile-storage
export VIENTO_TEMPLATE_TEST_OUTPUT="$(mktemp -d)"
node scripts/tests/project-templates-smoke.mjs /usr/bin/google-chrome
```

Open `browser.json` in the output directory. The `mobileLibraryModules` list comes from the browser before entering the first project. It includes the test bridge. The list should contain the library and no editor, Node host or YAML parser. The same session then opens and saves projects through the Rust storage helper. The browser driver manages its own library and replaces the Tauri connection. Keep the device checks above separate.

## Documentation and atlas

[Documentation policy](DOCUMENTATION.md) defines English canonical guides, retained Chinese references and immutable evidence. Validate local links, old heading anchors, typed atlas routes and current commands. Original external links are not called verified unless fetched. Review affected atlas semantics before refreshing sources:

```sh
node scripts/function-atlas.mjs --write --refresh-sources
node scripts/function-atlas.mjs --check
node scripts/function-atlas-release.mjs --check
node --test --test-reporter=tap scripts/tests/function-atlas*.test.mjs
```

After an atlas edit, inspect the changes and update the review pin using the [maintenance guide](FEATURE_ATLAS.md#maintain-the-records). Check the generated review and follow its links in a disposable Chrome profile. The browser test uses local files and writes no result into the repository.

```sh
node scripts/function-atlas-review.mjs --check
node scripts/tests/function-atlas-review-smoke.mjs /usr/bin/google-chrome
```

Translation does not raise scores or rewrite evidence. Preserve original history/network hashes and retain exact pre-conversion references.

## Source storage regression

Use a full checkout for historical audits. A [development checkout](DEVELOPMENT_STORAGE.md) can leave optional screenshots, traces and logs in Git. The following tests use isolated fixtures and cover cleanup ownership, sparse checkout and restoration, and complete versus lean source packages.

```sh
node --test --test-concurrency=1 scripts/tests/evidence-checkout.test.mjs scripts/tests/build-cleanup-policy.test.mjs scripts/tests/build-cleanup.test.mjs scripts/tests/source-archive.test.mjs scripts/tests/version.test.mjs
```

## Evidence and outstanding gates

Keep baseline, source hashes, commands/exit status, pass/fail/skip counts, tool versions, environment and limits. Save initial failures separately from repaired reruns. Check full data and file-change scope, not screenshots alone. Never overwrite existing reports to represent a newer run.

From-blank whole-game creation, cross-launch saves, sustained play, standalone games/fonts and installed-candidate acceptance remain separate gates. Windows/macOS native hosts, physical Android devices, large/disk-full projects and real GPU/device paths require their own evidence. Unimplemented LSP/ns-nova/embedded viewport/compute must first be built, not relabeled as testing debt.

Stop processes before cleanup, preserve deliverables, then inspect npm run clean -- --dry-run. Do not remove user work, existing emulators, global SDK/tool caches or historical proof. Original detailed command families and report links remain in the retained reference and [history](history/README.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="验证指南"></a>
<a id="最近的功能证据"></a>
<a id="选择验证范围"></a>
<a id="应用检查"></a>
<a id="首次行为的参数与引用配置"></a>
<a id="首次动画选择与-lese-控制"></a>
<a id="共享-rust-核心"></a>
<a id="二维角色移动碰撞事件"></a>
<a id="二维静态单向平台"></a>
<a id="二维角色运动事件"></a>
<a id="二维角色重力与跳跃"></a>
<a id="二维物理运行观察"></a>
<a id="二维物理空间编辑"></a>
<a id="角色碰撞响应"></a>
<a id="构建与运行"></a>
<a id="bevy-第二后端"></a>
<a id="原生代码及跨语言往返"></a>
<a id="linux-原生界面"></a>
<a id="android-设备工作流"></a>
<a id="功能图谱与证据核对"></a>
<a id="仍需验证"></a>
<a id="证据与清理"></a>
<a id="专题验证入口"></a>
<a id="配方与场景创作"></a>
<a id="系统装配"></a>
<a id="布局实例与来源"></a>
<a id="执行中间层与行为"></a>
<a id="运行观察与验收"></a>
<a id="组装与声音"></a>
<a id="动画"></a>
<a id="旧源码发布检查"></a>
<a id="整份配方放置管理"></a>
<a id="独立场景创作流程与宿主接口"></a>
<a id="场景片段组合实验"></a>
<a id="已保存与未保存配方预览"></a>
<a id="单实例局部覆盖与普通保存"></a>
<a id="恢复继承与混合补丁"></a>
<a id="配方单实例画布与原文草稿"></a>
<a id="配方多实例批次画布与原文草稿"></a>
<a id="共享片段字段与普通保存"></a>
<a id="共享声明恢复与原子设置删除"></a>
<a id="放置偏移与全成员原文审批"></a>
<a id="共享片段演员结构与普通保存"></a>
<a id="系统装配与模板需求"></a>
<a id="rust-源码检查与坐标补丁"></a>
<a id="场景原文草稿布局回写"></a>
<a id="场景原文草稿预览"></a>
<a id="嵌套场景分组"></a>
<a id="独立场景实例"></a>
<a id="场景来源模型与原文定位"></a>
<a id="oc-子模板与投影"></a>
<a id="既有场景编辑"></a>
<a id="场景预览"></a>
<a id="场景布局编辑"></a>
<a id="场景多选与批量布局"></a>
<a id="场景实例行为"></a>
<a id="执行后端中间层"></a>
<a id="显式工具身份检查"></a>
<a id="成员详情与报告导出未发布"></a>
<a id="有序验收组工作流未发布"></a>
<a id="工程验收文档工作流未发布"></a>
<a id="运行验收用例未发布"></a>
<a id="有限控制回放"></a>
<a id="运行对象观察"></a>
<a id="首次场景声音创建013-后工作树"></a>
<a id="项目组装工作树验证"></a>
<a id="项目内场景切换验证"></a>
<a id="动画控制器运行记录回看"></a>
<a id="动画共享状态条件"></a>
<a id="动画组合条件"></a>
<a id="009-源码发布检查"></a>
<a id="008-源码发布检查"></a>
