# Catalog recovery and recent errors

On 13 December 2026 the 0.3.9 working tree passed the [editor checks](../../TESTING.md#mainline-editor-and-lese) on Linux x86_64 with Node 24.21.0 and Chrome 159. See the [architecture guide](../../ARCHITECTURE.md#catalog-retry-and-recent-errors) for the ownership of requests and display state.

## Reproducing the retry

The [browser driver](../../../scripts/tests/editor-diagnostics-smoke.mjs) opened a disposable project and supplied controlled responses to the first four index requests. Before the fix the fifth request lacked the cache-busting parameter. After the fix only the fifth request had it, and the project server returned the real document.

| Step | Requests | Observed result |
| --- | --- | --- |
| Open the editor | 1 and 2 | The primary and fallback URLs returned HTTP 503. The panel showed the last request ID and offered Retry. |
| Switch to English | None | The heading, loading failure and retry control changed language. |
| Use Retry | 3 and 4 | Both reads returned HTTP 429. The interface retained the nine-second retry hint and offered Clear cache and retry. |
| Filter the first error and switch to Japanese | None | The selected group, retry action and delay survived. Clearing the filter restored both groups. |
| Use Clear cache and retry | 5 | The primary URL included `_cacheBust`. Switching language while the request was pending kept the loading view. |
| Clear recent errors after recovery | None | The panel closed. The document stayed selected and its source remained byte-identical. |

There were no author writes or uncaught exceptions in this workflow. The [browser record](browser-checks.json.gz) captures the five requests and 112 checks across 11 workflows. Separate workflows covered directory search, editor conflicts, previews, build review, startup, 3D navigation and one confirmed Lese Apply through the Rust worker.

## Regression checks

The [regression run](tests.tap.gz) passed 2,833 tests across 220 files with no failures, cancellations or skips. The [363 focused checks](focused.tap.gz) are a subset. These covered request deadlines, editor language changes, a duplicate retry during loading, aging out a selected group, complete replacement of request metadata, project switches and snapshot isolation.

The [verification record](verification.json) includes the command and evidence digests. The [inventory](sources.json.gz) records 1,047 input hashes. Failure responses were staged in Chrome. This run did not exercise an installed desktop application or an Android device.
