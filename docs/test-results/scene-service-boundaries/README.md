# Scene queries and editor control readiness

[Extension guide](../../STUDIO_MODULES.md#source-tools-and-page-actions) · [Related tests](../../TESTING.md#choose-related-tests) · [Previous editor checks](../editor-host-boundaries/README.md)

## Imports and request equivalence

The old scene tool assembly reached the page through the document service and failed to import in Node because it immediately read `location.href`. The [new inspection module](../../../web/modules/app-scene-inspection.js) binds 15 fixed endpoints and uses the existing transport. The general [document service](../../../web/modules/app-doc-service.js) still exports the same names. A separate [message module](../../../web/modules/app-request-labels.js) makes the labels usable before a page exists. Author commands continue to use their existing services.

The same 203 checks across 30 files passed before and after the split. Each of 15 functions received seven fixture inputs. Across all 90 dispatched requests the recorded route, HTTP method, headers, serialized body, 45-second deadline and translated label were byte-identical. The 15 circular objects failed to serialize without reaching the transport. The comparison used a recording adapter. The new module tests also load the real ESM exports and use the normal response decoder with a local transport. They verify the old and new names refer to the same functions.

Two simultaneous editor instances exercised ten independent capability switches. Text, save and focus authority stayed out of the returned scene contexts. Six directory and script return routes were checked individually. The 187-file combined regression passed 2,841 checks before the preview fix.

## Delayed preview while opening Lese

The first assembled browser run timed out waiting for **Run**. A trace in a disposable copy showed a passive preview filling the text surface during the initial catalog read. Only the input replacement counter changed. A second run used Chrome response interception to control arrival order with both actual response bodies intact. It reproduced the timeout. The matching isolated test failed on the changed token.

The [control context](../../../engine/editor-control-context.mjs) now includes the input replacement counter only when editing or creating a draft. Active document, session, project, revision and grants are still observed. The same ordered responses enabled **Run** after one catalog request. Replacing the text in an active edit still revokes a review, even for identical bytes. The control still rejects edits followed by undo, grant loss and navigation.

```sh
node --test --test-concurrency=1 scripts/tests/scene-inspection.test.mjs \
  scripts/tests/scene-source-tools.test.mjs scripts/tests/editor-control-context.test.mjs
node scripts/tests/leselang-control-smoke.mjs /path/to/chrome
```

Use the [editor prerequisites](../../TESTING.md#mainline-editor-and-lese) for the native worker. There are no new Lese operations or game protocols in this split. The browser uses a disposable project.

## Choosing the next checks

For a control or tool edit, start with the changed modules. A worked selection is below.

```sh
node scripts/tests/related.mjs --focus --run \
  engine/editor-control-context.mjs \
  web/modules/app-editor-source-tools.js \
  web/modules/app-scene-source-tools.js
```

With the same three inputs the earlier plan listed 172 test files. Connecting individual modules and fixtures to the tests that exercise them produced 13 files plus 13 independent smoke tests. The first pass caught a physics fixture calling a retired host method. The [fixture](../../../scripts/tests/helpers/editor-physics-fixture.mjs) now follows the page module port. Its targeted source and space regression passed 25 checks. The final focused run passed 135 checks. The [selection guide](../../TESTING.md#choose-related-tests) explains when to broaden it. These counts describe this snapshot. They are not thresholds.

The combined run passed 3,212 checks across 218 files. The 27 browser reports include 26 workflows with 187 named steps and a separate language service report. That report verifies that an external revision invalidates a reviewed save while retaining the unsaved draft. The 13 independent entries in the final selection were exercised separately, including a real worker across starter projects and projections. These groups overlap.

The [check record](checks.json) contains the file lists, TAP summaries, the ordered request comparison, manual entry mapping and workload observations. The [compressed browser index](browser.json.gz) contains step descriptions, selected source hashes where recorded and raw report hashes. It omits local paths, request payloads and screenshot files. Counts and timings describe isolated development copies on Linux. See also [the previous run](../editor-host-boundaries/README.md) for the earlier editor and build groups.
