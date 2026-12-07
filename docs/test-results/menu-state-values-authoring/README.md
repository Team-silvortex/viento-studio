# Typed menu state overrides: scoped acceptance

This working-tree increment removes manual nested JSON editing for scene-mode
`retry` and `restart` state overrides. Both first behavior creation and the
existing behavior editor offer explicit button selection/loading, typed scalar
rows, local removal/clear, and an explicit fill action. Boolean `false`, number
`0`, empty text and Unicode text are real values; no defaults are inferred.
Fill rechecks saved provenance and updates the local parameters only. Changed
parameters need fresh review and ordinary Save; equal values preserve source and
the existing review. Clearing rows removes this button's configured overrides,
not current game keys or persistent saves.

The shared pure domain retains the existing 16-key, 4096-neutral-byte overlay,
8192-byte menu and ordinary String budgets. Decoded menu source changes only at
the selected `values` token; the enclosing parameter fragment changes only its
`items_json` String token. GUI and Lese use the same transform. The new pure
`studio.behavior.creation.menu.set_values` returns the complete parameter string
within the existing 4 KiB result budget, without a proposal or author write.
The saved-World scope is now 27 operations (21 read, 4 pure, 2 propose); its
preceding 26 signatures, separate 3 task reads and both publishers are preserved.

## Verification

| Check | Result and retained evidence |
| --- | --- |
| Shared domain | 57/57 related tests, including 12 new groups; [author](domain-author.json), [independent review](review-domain.json) and 6 independent boundary probes |
| GUI | 53/53 checks across shared rows and two real parent controllers; [independent review](review-ui.json), 5 independent probes; direct logs distinguish these from file-level reporter counts |
| Real Rust Lese VM | 11 new groups and 156/156 related regression checks; [author](lese-author.json), [independent review](review-lese.json), 4 independent VM probes; these counts overlap |
| Actual Chrome authoring | One successful attempt; [browser report](browser/browser.json); first-create then existing-editor change, saved reopen, cancel/no-op/source preservation, three locales at 390 px, and twin real-VM authoring with identical complete parameters |
| Actual Godot, GUI author | [Original and relocated ZIP](native-gui/verification.json), each with 5 observed scene visits and 21 parsed events |
| Actual Godot, Lese author | [Original and relocated ZIP](native-lese/verification.json), each with the same 5 visits and 21 events |
| Full application | **9773 passed**, 666 opt-in tool/device cases skipped, zero failures/cancellations; [receipt](app-check.json), compressed full log; syntax and API preflight passed |
| English guides | [Independent content review](review-docs.json); one source-preservation wording clarification resolved |
| Preservation and graph | [Baseline audit](preservation.json), [atlas audit](atlas-audit.json) and [artifact hashes](inventory.json) |

The browser starts with the harness-initialized official blank layout, one
generic document type and zero authored documents/assets. Actual controls create
the definition, three scenes, two official TXT scripts, assembly and all three
behavior documents. It first saves `health: 3`, then the existing editor changes
it to `health: 5`. A pre-behavior twin uses actual Rust VM pure fills and the
existing reviewed single-dispatch `behavior.create` publisher, obtaining the
same final parameters. Final author workspaces are retained under
`browser/author-final/` and `browser/lese/author-final/`.
The pure Lese result is compared with the complete GUI parameter object; the
existing reviewed publisher then receives that GUI-reviewed full declaration.
This is not an independently serialized all-Lese authoring claim.

All four actual engine windows use XTest mouse/Tab/Enter in Xvfb/Mesa. The
keyboard retry reaches the selected game scene and observes exactly
`score: 0`, `health: 5`, `door_open: false`, and
`chapter: "Reopened · 再開 · 继续 🎮"`. Each relocated run hides the original
author/build paths first. The read-only observer never calls gameplay ports.
Generated runtime and author hashes remain exact. ZIP hashes and verification
are retained in receipts; redundant build ZIPs and other frame images are not
copied into this proof.
The general application run leaves opt-in Godot/native archive/mobile/Bevy gates
disabled; its skipped cases are recorded by reason. The four focused menu engine
runs above provide the actual Godot checks for this increment, not all skipped
engine scenarios. Original receipt log names map to compact retained artifacts
in [artifact-map.json](artifact-map.json).

## Reproduce

Use Node 24, the prepared native core and actual Lese worker. The existing
`scripts/tests/scene-behavior-create-menu-smoke.mjs` accepts a new empty
`VIENTO_CREATE_MENU_OUTPUT` beneath `/tmp`. Supply `VIENTO_STUDIO_CORE_BIN` and
`VIENTO_LESELANG_WORKER`. Then run
`scripts/tests/menu-target-authoring-native-smoke.mjs` with that browser folder
and a new empty output folder under `xvfb-run`, supplying `VIENTO_GODOT_BIN`.
Repeat for the browser folder's `lese/` subfolder to verify the twin. The retained
`browser/` and `browser/lese/` folders also match the native driver input layout;
use a fresh `/tmp` output folder when replaying these exact author fixtures. The test
receipts identify the pinned Godot executable and input hashes. The full check
uses `VIENTO_LESELANG_TEST_WORKER` and `node scripts/check-project.mjs --app-only`.

## Boundaries and disk use

This is one menu authoring slice, not the complete Crystal Courtyard blank-game
gate. Desktop-library creation, native folder pickers, installed Tauri/Android,
Bevy execution, persistent saves and a standalone game binary remain separate
acceptance. `restart` is covered by domain/VM/GUI tests; the four actual engine
windows exercise `retry`. No runtime protocol, author schema, VM carrier,
Rust source, templates, sample assets, installed application or release version
changes in this increment. The prior native source-query, capability and disk
maintenance work remains in the working tree.

Evidence reuses the existing browser/native drivers, retained core/worker and
engine tool. Only two small author fixtures, five browser screenshots, four
retry frames, receipts and compressed logs are retained here. Historical proofs
stay untouched. One initial Lese negative fixture tried to modify frozen trusted
data; it was repaired to detach that fixture, without a production change.
Author-report “pending review” fields describe their earlier frozen handoff;
the later independent reports record the completed reviews with no open issues.
