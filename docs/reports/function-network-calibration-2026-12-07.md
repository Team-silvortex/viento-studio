# Viento function-network recalibration

2026-12-07 · Source baseline **0.3.5**, commit `66600f4496d755213e25ccc03ca13d3d68dd05d6`.

The network now distinguishes **implementation relationships, contextual observations and acceptance gates**. The original tensor is retained as historical reviewed observations; a small versioned review layer makes backend, host, workload, control surface, artifact, source revision and acceptance scope explicit. This corrects interpretation without rewriting old scores or claiming that the full system was retested.

[Reading guide](../FEATURE_ATLAS.md) · [Generated review](../FUNCTION_ATLAS_REVIEW.md) · [Offline explorer](../function-atlas-review.html) · [Maintained JSON](../function-atlas-review.json) · [Tooling verification](../test-results/function-atlas-context-review/README.md)

## Inventory and assessment scope

| Item | Recorded count | Interpretation |
| --- | ---: | --- |
| Architectures / functions / implementation units | 11 / 221 / 668 | Reviewed local catalogue, not all possible future workloads |
| Implementation relationships / score cells | 883 / 3,532 | Four ordinal dimensions per existing relation; no score average |
| Semantic dependencies / business workflows | 701 / 191 | Neither static imports nor an exhaustive execution trace |
| Evidence entries / distinct referenced files | 4,212 / 3,307 | Reusing a source for different claims is valid; these are not independent-run counts |
| Workflows without a gap review / with an explicit empty gap list | 73 / 91 | Both remain independent of a completion claim |
| New contexts / observations / acceptance gates | 13 / 12 / 16 | Bounded mainline review; all omitted scopes remain unreviewed |

Seven local gates retain reported acceptance in their own scope, seven remain open and two are unreviewed. Those numbers do not form a progress percentage. No installed-artifact, joint-system or field category is newly accepted. Source-inspection supplies only design/implementation evidence; D/I/R/A/X/F are distinct classes, not a ladder.

## Corrections made

| Earlier ambiguity | Current interpretation |
| --- | --- |
| A feature's release label and a historical delivery score can appear inconsistent | Nine source-included features are separately tied to 0.3.5 by an implementation observation at the exact baseline commit. The source-membership inspection pins 61 unchanged source/release files. It does not promote delivery or relabel older runs. Other preserved low delivery scores remain historical observations. |
| Godot reference-game acceptance can resemble proof of a game created from blank | Reference playback and the moving one-collectible author task use separate contexts. Full creation remains open. |
| Bevy data export and Bevy Rust execution can share a broad backend label | The finite providers have separate contexts, observations and gates; neither proves graphics/physics parity. |
| Rust, WASM or a worker may be read as a native host or measured acceleration | Bounded domain conformance is separate. Existing profile limits remain; no Studio-wide native/GPU or speed claim is made. |
| A Lese operation catalogue may resemble full automation | The 32 saved-World operations and three separate task reads retain their actual grants, proposals and transaction ownership. Joint-contract review is unreviewed. |
| A source digest can resemble proof of current behavior | Exact reference bytes, original observation date/revision, reported versus executed provenance, scope and limitations are distinct fields. Hash validation cannot judge report adequacy. |

## Mainline consequence

The only currently eligible next gate in this declared plan is **complete first-game creation from blank**. Build the real top-down flow mainly in Studio, including movement, collision, collection, a gate, damage, outcomes, menus and restart; save/reopen and run it without fixing generated source externally. The existing moving collectible/HUD pilot is a prerequisite, not completion of this task.

The following gates preserve the [0.5.0](../MILESTONE_0.5.0.md) sequence: progress across launches, the platformer, sustained play, complete author-project relocation/rebuild, standalone Linux games and current installed-candidate acceptance. No new release schedule or product completion claim follows from the review. Task eligibility never substitutes for current execution permission, host grants or explicit author review/apply.

## Space and implementation boundaries

The [team design, section 20](https://chatgpt.com/space/page_f50918e58ea8819183fbebdc4a4d3bb1) proposes a federation of local facts and cross-project contracts. This review adopts that separation locally: the repository owns detailed cells, while candidate collaboration edges link bounded outcomes. E02 records the existing limited Lese consumption and a still-unreviewed joint gate; E09 remains Nuis/ns-nova research. Their presence does not approve a shared runtime or freeze an interchange API.

The [Viento acceptance Page](https://chatgpt.com/space/page_ce5fc56204cc8191a16303eaaf912788) now carries the dated recalibration, mainline gate and preserved source/installed boundary. Its existing blocks were retained. The team-wide draft and other projects' facts were not rewritten.

This change affects repository review tools and documentation. App commands, Lese catalogue/grants, author formats and runtime protocols are unchanged. The preserved source baseline and all 3,532 scores remain byte-for-byte; the last recorded local Linux installation remains 0.2.0. New files remain in the working tree, without a commit or push.

## Verification

All **68** new/original atlas tests passed. Real Chrome checks passed the offline filters, provider isolation, gate links/deep links, desktop and 390px fit; screenshots were inspected. Both generators' checks passed, and 17,089 prior proof/atlas files retained their exact bytes. The final local documentation check passed 130 documents / 1,959 links, including the new report and proof record. These results validate the review tooling, not a fresh application, engine, VM, installation or device run. Space content was read back; its visual rendering was not inspected.
