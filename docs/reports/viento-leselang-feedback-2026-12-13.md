# Viento Studio feedback on LeseLang

13 December 2026 · [Recorded inputs and results](leselang-usage-feedback-2026-12-13.diagnostics.json)

This summary covers a read-only experiment on the 0.3.8 working tree with worker revision `1122a926b1aa80973dc526dc17180d39ff1fa577`, protocol 4. The test used a synthetic progress review and supplied no storage or write port. Two independent runs returned the same observations.

## Operation discovery

The host accepted separate World, task, object-action and progress catalogs of 32, 8, 2 and 4 declarations respectively. Adding a 33rd entry to the World catalog returned `invalid_operation_array`. The pinned worker's `--describe` identified the registered JavaScript profile. The attempted `--describe-operations` invocation printed usage.

A capability response listing available operations and limits would help the editor choose the correct scope. A mistyped operation and a valid operation from another scope produced the same signature rejection before dispatch.

## Return sizes

Two synthetic diagnostic rows occupied 4,569 UTF-8 bytes together, over the 4,096-byte scalar limit. Separate pages of 2,411 and 2,414 bytes succeeded. A single 4,514-byte row and a 4,400-byte index result still exceeded the budget. A byte-aware page limit and a smaller field selection for oversized records would allow callers to recover without guessing row counts.

## Final verification

The valid recovery query dispatched once and returned a verified result with no proposals. Changing the observed revision during the callback produced a general execution failure. Changing it just before delivery returned `leselang_progress_changed`. Preserve final verification and expose a typed conflict from the earlier stage too. This would let the editor recommend refreshing the source without suggesting another execution after an uncertain result.
