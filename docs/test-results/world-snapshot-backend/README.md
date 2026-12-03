# Host-owned concurrent saved-World reads

2026-12-03, post-0.3.3 working tree. This is the first implemented slice of [progressive backend/native ownership](../../adr/0009-progressive-native-studio.md). It remains a Node service; no Rust World rewrite, asynchronous WASM operation, Nuis/ns-nova carrier or installed-host capacity is established.

## Implemented boundary

One trusted `createStudioWorldReadServices` group supplies ordinary World queries, first-behavior creation context and member-reference inspection in the document host and Lese CLI. Equivalent captures that are still active share a detached, deeply frozen observation. The reader binds root/capture policy per host, re-resolves the host path on every invocation and validates its canonical target before publishing. Settled results and failures leave no cache entry. Consumer cancellation stays local; it never cancels another reader's I/O or permits a late author write.

The original full content hashing, inventory/registration consistency checks, source provenance and transaction fences remain in `readWorldSnapshot`. Equal-size external edits with restored timestamps, active/finished transactions and changed availability remain visible. Commands, builds, later reads and other domain services keep their existing independent boundaries.

Lese overlaps creation/member inspection, observes both failures and retains creation-error precedence. Its frozen World, entry/final rechecks, twenty-two typed operations/grants, two proposal publishers and explicit apply are unchanged. No module capability, author format, protocol, adapter or product version changes.

## Actual verification

- [Domain checks](domain.log): twenty passed, including detached immutability, active-only sharing, failure retry, independent factories, cancellation ownership, canonical-root retargeting, real v1/v2/v3 reads, equal-size/timestamp edits, fences and availability refresh.
- [Integration checks](integration.log): eight passed, zero skips; six use the actual Rust VM/CLI. Ordinary concurrent World/context/member inspection performs **one** physical capture. A one-directory native menu run performs **three** rather than **four**: entry, one shared domain capture and final verification. The CLI retains its independent expected-revision read. Cancellation/disposal, error precedence and final external-edit rejection are covered.
- [Focused surrounding regression](focused.tap): 162 passed, zero skips/failures, covering existing HTTP/auth, World commands/transactions, ordinary creation, menu/reference and native Lese contracts. These overlapping test totals must not be summed into coverage.
- [Bounded read profile](read-profile.json) and [exact driver](profile-driver.mjs): six alternating-order pairs after explicit warm-up, on a copied legal sample with 105 unchanged author files. Three concurrent read ports used eighteen captures unshared versus six shared. Observed median task time was about **126.8 ms → 76.3 ms**. This small shared-development-host observation has no controlled CPU/OS-cache isolation, cold-storage or capacity guarantee. Raw phase memory values and process-wide maximum RSS are retained, without attributing them to a per-mode peak.
- [Chrome authoring/native VM comparison](browser/browser.json): the unchanged pilot creates ten documents from the initialized official blank template, configures three menus before their first save, checks cancellation/review/source preservation, and renders English/Japanese/Chinese at 390 px. The VM twin copies GUI-authored pre-behavior state; it is not an independent second blank-game task.
- [GUI native regression](native-gui/verification.json) and [VM native regression](native-lese/verification.json): four original/offline ZIP windows each complete five visits, five stages, seventeen events and five screenshots. Each retains twenty-two author files, fifty-seven generated files and nine runtime/driver sources. Offline execution makes original roots unavailable; the standard generated-project ZIP still requires Godot. The unchanged driver uses actual Godot 4.7.2 under isolated Linux Xvfb/Mesa/XTest.
- [Independent source review](review.json) finds no actionable issue, pins eighteen inputs and reconstructs this slice's exact preceding source delta. Full application, local documentation, atlas and final preservation results are indexed in [verification](verification.json).

[Full application regression](application-result.json): **10,121 tests, 9,421 passed, 700 explicitly skipped**, zero failures/cancellations. All 2,433 guarded application inputs stayed exact. [Compressed raw log](application-check.log.gz) and [input manifest](application-inputs-before.json) are retained.

## Preparation and limits

The [initial domain attempt](earlier-attempts/domain-initial.log) retained nineteen passes and one failure: its synthetic capture was released before the second asynchronous realpath resolved, so the reader correctly started a fresh capture. A deterministic canonical-resolution barrier fixed the test only. Final domain output remains separate; raw test output is not reconstructed.

This is a bounded backend-ownership/read-reduction slice. It does not establish persistent caching, complete game-from-blank acceptance, large-scene responsiveness, physical input/GPU, Android, a new installed application or standalone game delivery. Current Rust/WASM still runs synchronously. [Current ownership](../../WORLD_PROJECTION.md#backend-saved-read-ownership) and [next steps](../../ROADMAP.md#progressive-backendnative-sequence) distinguish implementation from planned native work.

[Preservation](preservation.json), [local guide links](doc-links.json), [atlas check](atlas-check.json) and the [file inventory](inventory.json) retain scoped results. The inventory excludes itself. Earlier author content, retained translations, historical decisions and previous evidence remain unchanged; new working-tree evidence does not promote old atlas scores.
