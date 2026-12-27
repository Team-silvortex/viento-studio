# Saved-World control boundaries

Local working tree, Linux, Node 24.21.0, LeseLang 0.5.1, 2026-12-27. [Receipts and changed source fingerprints](checks.json) · [Extension guide](../../ARCHITECTURE.md#leselang-controls-studio).

## What changed

The control entry point retained its existing exports. Saved-World operation metadata and scope policy moved into separate portable modules. The host binds domain handlers to a saved view. The session owner still checks grants and revision, controls cancellation and owns proposals. The console now builds a separate draft for each section from translated examples.

The host coordinator went from 816 to 303 lines. The console controller went from 490 to 276. These figures describe the two entry points only. The split also removed an indirect dependency on the transaction writer from the saved assembly reader.

## What was checked

- Compared before and after catalogs across 13 saved-World selections, 17 sets of host dependencies, two availability states and two proposal settings. All 884 serialized catalog records matched, as did the exported data. Catalog checks used a deterministic runtime description and no execution.
- Compared all 12 console sections, titles, defaults, order and 105 entries with the previous UI. All matched. There were 97 distinct example sources. Each entry ran in the actual Rust worker against a recording handler and dispatched the declared operation once. These runs exercise the bridge and arguments. Actual author work requires separate domain tests.
- Ran 39 regression files serially. All 567 tests passed with no skips, including real VM checks, denied capabilities, stale sources, cancellation and work on disposable documents. Six separate form checks covered changes that arrive without ordinary input events. The forms invalidate previous reviews and retain the entered text.
- Rechecked the catalog matrix and examples after the build panel split. They remained equal.

During development the new comparison initially assumed ordinary object prototypes, and the VM harness still referenced an old example lookup. The fixture now compares the public content and loads the real section definitions. The module test also caught the storage import and was rerun after extracting the revision calculation.

## Repeat the contract checks

Prepare the local worker using the [test guide](../../TESTING.md#checking-the-lese-version). Check the counts for skipped worker tests.

```sh
node --test --test-concurrency=1 scripts/tests/leselang-scope-registry.test.mjs scripts/tests/leselang-console-examples.test.mjs scripts/tests/leselang-control-ui.test.mjs scripts/tests/leselang-progress-profile.test.mjs
```

The before and after hashes describe the two local snapshots that were compared. The checked-in contract tests validate the current registry without requiring a previous checkout. No installed build, network service, engine behavior or release was changed by this refactor.
