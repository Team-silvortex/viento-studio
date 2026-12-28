# Reuse a Lese rule across templates

[Author guide](../../TEMPLATE_RULES.md) · [Function atlas](../../function-atlas.html#workflow=lese-template-rules) · [Source run](template-rules.json) · [Staged desktop run](template-rules-desktop.json) · [Interrupted read](template-rules-retry.json)

**2026-12-28, working tree after 0.4.4.** The same short program produced a review name from a verification subject in YAML and from a story scene in Markdown. The author chose the mapping once per type, granted each preview independently and saved the resulting documents. Closing and reopening restored the saved values with live preview off.

![An unsaved story with a scene named 初雪. The comparison shows 暂定 in the draft and Review · 初雪 as a suggestion.](template-rule-story.png)

## What the author saw

The [browser walkthrough](../../../scripts/tests/leselang-template-rules-smoke.mjs) used an isolated library, the Software design 1.1.0 verification type, a story type and the normal editor controls. Chrome ran the checkout and the staged Linux desktop service separately.

| Step | Observation |
| --- | --- |
| Open settings and Fields with an [empty worker cache](template-rule-unavailable.png) | Both surfaces explained the missing runtime. No program ran. A handwritten expected result survived typing, explicit retry, rule adoption and the eventual save. Only the fixture's cache received the verified worker. |
| Review the [included program](template-rule-picker.png) | The picker showed the subject before the name even though the document listed the name first. Escape restored focus. A blank subject yielded a keep reason. Typing `晨雾` offered `验证 · 晨雾`. Undo restored the old name. A handwritten name suppressed the suggestion. |
| Stage a verified program for the same type | A manually supplied program from the assistant dialog contributed source and selectors. Settings held a draft. No values or active grants traveled with it. |
| [Test unsaved defaults](template-rule-sample.png) | Stopping a trial while its successful response was in transit discarded the result. A separate invalid program highlighted `studio.workload.absent`. Correcting it allowed a new trial. Parse preview and saving performed no VM check. The type saved three declarations. |
| [Remap parameters](template-rule-remap.png) at 390 px | The source parameters were name and subject. The target parameters were review title and scene. Duplicate choices blocked copying. Changing the target invalidated the mapping. The [320 px trial](template-rule-compact.png) left the template unchanged. |
| Create the story | With its own grant, entering `初雪` offered `Review · 初雪`. The original YAML rule kept its earlier mapping. |
| Select the rule in [Japanese at 390 px](template-rule-narrow.png) | Changing the rule cleared the checkbox. A second YAML document had reversed fields, an extra field and a comment. Only the intended name changed. The editor read back three independently saved files and checked exact content. |
| Change the program externally before adoption | The older review expired. No automatic retry or overwrite occurred. A number in a text slot blocked activation before dispatch. |

Each ordinary run recorded **17 local check requests, three explicit document saves, two explicit type saves and zero model requests**. These counts include a stopped check and an intentional compiler error. The two missing-worker inspections and the invalid program account for the three HTTP 422 replies. Neither ordinary run hit a request limit. The Lese visits, field parses, project previews and save requests followed the same order. Background media previews ran independently.

## Starter coverage

The [catalog test](../../../scripts/tests/leselang-template-catalog.test.mjs) exercised the local trial service. A [second pass](template-rules-coverage.json) created seven isolated projects with the native archive tool and called the staged CLI implementation with the same two programs. The short episodes preset inherits the eight film types. Its row counts only the additional JSON episode.

| Starter or extension | Distinct types | One argument | Two arguments |
| --- | ---: | ---: | ---: |
| Blank | 1 | 1 | 0 |
| OC game | 8 | 8 | 8 |
| OC literature | 7 | 7 | 6 |
| OC drama | 6 | 6 | 6 |
| OC film | 8 | 8 | 8 |
| Software design | 5 | 5 | 4 |
| Short episodes | 1 | 1 | 1 |
| **Total** | **36** | **36** | **33** |

Each pass yielded **69 local reviews** across 21 section layouts, 11 text layouts, three YAML layouts and one JSON layout. The blank document, literature chapter and software design document each had a single suitable string field. The mapping check refused a second argument bound to that same field. The episode trial used `title` and `goal` and compared every other byte with its input. The other samples used the first compatible text fields. These checks establish mapping and execution with synthetic values. Only the verification type ships with the naming rule.

The [working title example](../../TEMPLATE_RULES.md#suggest-a-working-title) was checked separately. The staged project service and CLI used [the same program](../../examples/working-title.lese) on a game item, a game ability and a short episode. [Twelve local visits](template-rules-recipe.json) covered two empty inputs, an idea with no title, a handwritten title, and an accepted provisional title. Each review preserved the idea. An existing title always returned a keep note. The proposed text only changed the target field, including in JSON.

## Typing and reopening

In a 1,100 × 825 WebKitGTK view, a review used to push the subject down 123 CSS pixels. Its bottom fell 25 pixels behind the footer. The editor now accounts for the browser's own scroll adjustment and keeps an input under the cursor as the diff opens or closes. An offscreen field stays offscreen when the author has scrolled away.

The [WebKitGTK check](template-rules-webkit.json) used the staged Linux service in an ephemeral WebKitGTK 2.52.6 view on a virtual display. It drove the normal controls with DOM events. The [focused field](template-rule-webkit.png) stayed at 626–666 pixels, with the caret after `港湾`. The test adopted the name, undid it, adopted again and explicitly saved. After reload the rule was off. An independent read compared the exact YAML, type registration and template bytes. The initial index rebuild reordered two keys in `workspace.json` while preserving all values. The editor session left the rebuilt manifest byte-for-byte unchanged.

The Chrome walkthrough used mouse and text input events at 1,100 and 390 pixels wide. It checked both ends of the focused input, the caret range and the vertical position on transitions into and out of review. Movement was at most one CSS pixel.

## Linux desktop walkthrough

The [Tauri window check](template-rules-tauri.json) used the freshly staged executable, sidecar and runtime with their recorded digests. It ran on a private Xvfb display with a fresh library, configuration, cache and session bus. Mouse, keyboard and paste events went to the application windows. The test started from a temporary Software design project in **Recent**. The program closed and relaunched twice.

1. Open the project. Create a verification and write `留意窗边的光影` as the expected result. With an empty Lese cache, grant a preview and enter `雨后`. Check that the local runtime message stays visible. Supply the pinned worker in the temporary profile and choose **Check again**. Adopt the suggested name, undo it, then extend the subject to `雨后的晴空`. Adopt the fresh name, create the document and restart the application.
2. Reopen the saved verification. Both edits and the handwritten expected result were present, with live preview off. In **Project types and templates**, select Component. [Match the verification rule](template-rule-tauri-map.png) by mapping `对象` to `职责` and retaining `名称`. Copy it. Change the ID to `component-name` and adapt the name and literals to Component. A local trial returned `请先填写组件职责`. An independent read before publication found the manifest unchanged.
3. Choose **Save and apply**. Create a component. The [rule picker](template-rule-tauri-grant.png) showed the copied program with a new, unchecked grant. Use Tab, Space and Return to start it. Enter `同步场景字幕` as the purpose and [review the proposed name](template-rule-tauri-review.png). Adopt it and press Ctrl+S. Close both windows, restart and [reopen the component](template-rule-tauri-reopen.png). Both files were independently selectable, with their own saved values.
4. Close the application. Run the staged CLI against both template defaults and both files. Export an archive, import it through the mobile storage CLI, export again and restore it into an empty desktop location. Repeat the four CLI checks. The eight runs with both grants returned the expected keep notes. Eight attempts without the local input grant were refused. The four revisions, programs and results matched across the round trip. Both YAML files, registrations, template files and manifest values matched. The CLI changed no files.

This check caught a native control styling issue. The GTK selector used a light surface under the dialog's pale text. The picker now requests a dark scheme for its selector and checkbox. The browser regression checks both controls and the desktop screenshot shows their actual appearance.

## Recovery and isolation

An earlier desktop run reached the default request limit during a source recheck. The editor treated HTTP 429 as an unconfirmed source version. The [HTTP regression](../../../scripts/tests/field-draft.test.mjs) sets a two-request limit and exercises three independent allowances for parsing, local Lese runs and source reads. Each still returns 429 when spent. A normal save succeeds, a stale version conflicts, and a further write reaches its own limit.

In the [separate browser fault run](template-rules-retry.json), the test deliberately returned one 429 for the final baseline read. [The editor kept the draft](template-rule-limited.png) and withdrew the old action. More typing did not submit another request. Manual retry ran once on the new text. The subsequent genuine ownership conflict still stopped adoption.

The [VM and storage tests](../../../scripts/tests/leselang-template-rules.test.mjs) cover both CLI entry points, grants, cancellation, typed paths, late results, ambiguous selectors, source and registration changes and the package boundary. Two desktop projects were created from one starter. Editing the first left the second alone. A backup went through the mobile storage CLI, received a YAML document, and returned to the desktop reader. The restored rule ran in the pinned VM. The manifest and source bytes survived. Ordinary resource packages excluded rule declarations.

## Verification scope

The [check summary](template-rules-checks.json) ties the application cases, browser receipts, staged runtime and example program to their recorded digests. The application run used a fresh local copy with empty user directories and prepared offline tools. The case groups below overlap.

| Check | Result |
| --- | --- |
| Application checks | 11,611 passed, 687 skipped, 0 failed, 0 cancelled. Version, API contract and syntax checks passed. |
| Files named `leselang-*.test.mjs` | 536 passed across 47 files. All 21 template cases ran. |
| Native desktop tests | 68 passed, 0 failed, 1 ignored. The large migration case requires a separate author library. |
| Adjacent browser checks | Field preview, workload, assistant and desktop assistant workflows passed offline. |

The application runner recorded 601 skips requiring an optional Godot binary. Other skips include optional backends, native captures and cases without a recorded reason. The Rust unit build omitted packaged resources and sidecars. The desktop walkthrough used a separate build with the actual prepared resources and bundled Node.

## Evidence and repeatability

The source fingerprint for the recorded runs is `e6ae3cb03ae7ef027f664ce8653cec318b58aa5e9ec41eeac7f7ad70bf9c0f13`. The desktop receipt independently records the Node and WebAssembly digests and the 1,487-file resource manifest. The check used the bundled Node 24.20.0, a temporary desktop session, Chrome 159 and LeseLang 0.5.1 with Rust worker protocol 4. The WebKitGTK and Tauri checks used the same staged manifest. No installed desktop window, mobile device, model account or existing author's project was used.

Prepare the [pinned local worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool). Use the native archive and storage test binaries for the store round trip. The browser scripts create their own disposable output folders.

```sh
VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker \
VIENTO_TEST_ARCHIVE_BINARY=/absolute/path/to/workspace-archive \
VIENTO_MOBILE_STORE_BIN=/absolute/path/to/mobile-storage \
  node --test scripts/tests/leselang-template-rules.test.mjs \
    scripts/tests/leselang-template-catalog.test.mjs
node scripts/tests/leselang-template-rules-smoke.mjs /usr/bin/google-chrome
VIENTO_TEST_TEMPLATE_LIMIT=1 \
  node scripts/tests/leselang-template-rules-smoke.mjs /usr/bin/google-chrome
```

For the Linux [staging check](../../../scripts/tests/helpers/prepared-editor-runtime.mjs), use a matching prepared tree and its own Node binary. Run the script from the corresponding source checkout.

```sh
prefix=/absolute/path/to/staged/usr
VIENTO_TEST_DESKTOP_RUNTIME="$prefix/lib/Viento Studio/runtime" \
  "$prefix/bin/viento-node" scripts/tests/leselang-template-rules-smoke.mjs /usr/bin/google-chrome
```

The [author guide's CLI example](../../TEMPLATE_RULES.md#inspect-and-test-from-the-cli) returned a keep reason for the starter and `Review · First snow` for the example story. With a fresh empty cache the staged CLI could still list and show the rule. Execution returned `leselang_worker_unavailable`. Repeating the reviewed command with the worker available succeeded. The project file hashes matched before and after.
