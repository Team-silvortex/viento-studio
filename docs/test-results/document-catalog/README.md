# Document directory and presentation

On 13 December 2026 the 0.3.9 working tree passed the [editor checks](../../TESTING.md#mainline-editor-and-lese) on Linux x86_64 with Node 24.21.0 and Chrome 159. See the [architecture guide](../../ARCHITECTURE.md#document-directory-and-presentation) for the boundaries between the catalog, directory, document view and historical presentation.

## Editor checks

The [catalog driver](../../../scripts/tests/document-catalog-smoke.mjs) opened disposable projects through the HTTP editor. It checked seven outcomes.

| Case | Observed result |
| --- | --- |
| Flat historical catalog | The authored skill appeared once. |
| Project-defined hero | The project label and prose appeared without historical attributes, skills or metrics. |
| Project-defined item | The Props tab contained the independent item. Its price stayed a normal field. |
| Authored layout | A search for text nested in a structured field found the correct document and displayed its value. |
| Child content | A mixed-case search found the owner through a child paragraph. A single declared link supported both directions of navigation. |
| Empty results | Typing a query with no hits and clearing it preserved the dirty source, selection offsets 3 through 8 and active row. |
| File integrity | The catalog driver observed zero POST requests, unchanged source bytes and no uncaught error. |

The [browser record](browser-checks.json.gz) covers 105 checks across ten workflows. The other nine covered editor saves and conflicts, three scene previews, cross-file review, repair and recheck, Studio startup, 3D navigation and Lese control. The Rust worker workflow issued one confirmed Apply in its own test project. Only the intended character file changed.

## Regression checks

The [regression run](tests.tap.gz) passed 2,776 tests across 210 files with no failures, cancellations or skips. The [268 focused checks](focused.tap.gz) are a subset. A controlled directory of 241 documents exercised batch cancellation and late callbacks. Other cases covered removed tabs, one-sided links, repeated lines of dialogue, source redraws, permission denial, cancellation and stale revisions.

The [verification record](verification.json) includes the command and evidence digests. The [inventory](sources.json.gz) records 1,031 input hashes. These checks used representative historical data. They did not exercise the complete original asset collection, an installed desktop application or an Android device.
