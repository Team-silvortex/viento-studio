# Opening and reloading editor sources

13 December 2026 · Linux x86_64 · 0.4.0 working tree based on `cd3e0e4a`

See [ownership and input order](../../ARCHITECTURE.md#opening-an-existing-document) and [test commands](../../TESTING.md#mainline-editor-and-lese).

## What changed

| Case | Result |
| --- | --- |
| Directory row replaced at the same path | Edit becomes available while the former read is still pending. A late result cannot change the new revision or unlock a later Edit. |
| First focus after a stale preview | The real file and its matching revision are already installed. An edit made during focus survives with the correct recovery baseline. |
| Missing revision | The catalog timestamp grants no authority to save. An empty file with a real revision remains valid. |
| Conflicting save | Only the still-current draft can accept a reload. Cancelling that read releases the waiting editor without forcing a write. |
| Confirmed save followed by a failed rebuild | A later conflict reload updates the temporary saved text as well as the editor. Closing the editor shows the latest accepted bytes. |

Four cases failed on the original tree before the fix. The [controlled tests](../../../scripts/tests/editor-source-lifecycle.test.mjs) exercise delayed replies and focus event handlers. Cancellation retires the editor's interest in a read. It cannot prove the transport has stopped.

## Editor and automation

The [Chrome driver](../../../scripts/tests/editor-workflow-smoke.mjs) supplied one older preview in a disposable project. The real Edit request returned the current script. On the original tree, the first focus showed the old text marked dirty beside the new revision. The updated editor showed the correct script marked clean. The rest of the run used the local service, including three conflict responses and no forced saves. Author checks covered byte order marks, CRLF, creation and reopening.

The [browser record](browser-checks.json.gz) covers 144 checks in 16 workflows, including build diagnostics across files, 2D and 3D edits, script return and one confirmed Lese Apply through the Rust worker. The [regression run](tests.tap.gz) passed 3,722 tests across 291 files with zero skips, including grant denial, cancellation and stale revisions. The [389 focused tests](focused.tap.gz) overlap that run.

The [verification record](verification.json) links tool hashes, test commands and evidence digests. The [source inventory](sources.json.gz) tracks inputs checked after execution. These results cover local source workflows. Installed desktop builds, mobile devices and hardware GPU performance were outside this run.
