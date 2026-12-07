# Assembly → new input map → explicit return

This working-tree increment keeps a local assembly draft while another editor
prepares a new input map. Title, path/type, ordered scenes, selected member,
entry and old map choice survive cancellation or ordinary map Save. The map
form explicitly opens in create mode even when the main source is another map.
The assembly resumes after a fresh catalog and source-owner check, with its old
review revoked. It does not select the new map or save the assembly automatically.
The user still chooses the map, reviews the whole assembly and saves separately.

Each form owns its draft. The composition root passes only narrow navigation
ports. The document host still owns ordinary draft application/Save; the existing
assembly service owns assembly publication. No Save observer, new writer,
persisted continuation, author schema, runtime protocol or engine capability was
added. Closed held forms retain their dirty marker for the existing app-close
warning. These are single in-memory continuations, not reload recovery.

## Acceptance

| Check | Result |
| --- | --- |
| Final focused GUI/host/build/system | 101/101 passed; [log](final-focused.log.gz), including the six new actual build-controller cases |
| Assembly parent | 33/33 plus four independent boundary probes; [review](review-assembly.json), [type fix](assembly-type-fix.json) |
| Input-map view | 13/13; [author](input-map-author.json), [independent review](review-input-vm-docs.json) |
| Actual Lese VM/control | Six new cases: one static contract plus five real Rust VM cases; related regression 67/67, zero skips; [author](lese-author.json) |
| Actual runtime/composition ports | [Independent wiring review](review-root-wiring.json): 76 related checks, 14 build checks and 22 host assertions; these overlap focused/full cases |
| Final actual Chrome | [Browser receipt](browser/browser.json): complete empty-project cancel/return, dirty three-scene assembly, ordinary new-map Save, explicit selection, second create from a saved-map source, reopen and real Lese `/actions` read |
| Actual Godot | [Original and relocated delivery](native/verification.json): each has five scene visits and 21 events; physical P/R each activate and release the saved custom action in the read-only observer |
| General application | 9814 passed, 666 opt-in tool/device cases skipped, zero failures; [receipt](app-check.json) and compressed full log |
| Independent integration | [Current sources, author bytes, VM and engine receipts](review-integration.json) |
| Preservation/atlas | [Preservation](preservation.json), [atlas](atlas-audit.json), [artifact hashes](inventory.json) |

The final Chrome run uses the official blank layout initialized by the harness,
with one generic document type, zero authored documents/assets and no prepared
gameplay source. It first opens an assembly before any scene exists, cancels
input-map creation and returns without writing. Actual controls then create a
definition, three static scenes, two official TXT scripts, one input map, one
assembly and three behavior documents: 11 registered documents, zero assets.
The assembly draft preserves all fields while `pause → KeyP` and
`restart_game → KeyR` are created, reviewed, applied to the normal source buffer
and saved normally. Returning leaves the old map choice empty. Only explicit
selection and a new assembly review authorize its independent Save. The saved
map is then the main source; another create/cancel round proves create mode is
explicit and the chosen map/draft still survive. English/Japanese/Chinese at
390 px retain the map draft without horizontal overflow.

The real Rust VM reads the new saved map's UUID, source SHA and exact `/actions`
range. Production Lese/domain modules are byte-identical to the pre-task dirty
baseline: 27 saved-World signatures, three task reads, grants and both existing
publishers remain. Input-map/assembly publication still has no dedicated Lese
mapping. A GUI continuation does not imply an automated complete author task.

The actual Godot window receives XTest P/R presses and releases in Xvfb/Mesa;
read-only `Input.is_action_pressed` observation proves those custom mappings are
loaded. This does **not** test the gameplay pause/restart controllers. Existing
menu mouse/Tab/Enter navigation and retry values also pass. The original author
and build paths are renamed away before the delivered project is run again.
The observer never calls gameplay ports, mutates author/runtime files or advances
the game clock. ZIP verification/hashes and all frame hashes stay in the receipt;
only one retry frame per path is retained to avoid duplicate artifacts.

## Fixes found during review

The first ordinary browser/native task passed before independent boundary
review; its compact pre-fix receipts remain here. It did not exercise these two
failures. Both are fixed and covered by final focused tests and current reviews:

- A new assembly with no selected build target could be suspended but never
  returned. The build owner now permits an empty target while still rejecting
  disappearance of a nonempty selected target. Final Chrome also covers the
  zero-scene case.
- Changing only a loaded assembly registration's document type kept its source
  SHA unchanged, so resume could display the old locked type and later get an
  unconfirmed save. The parent now preserves type in cached rows and compares it
  with the fresh catalog before restoring.

One documentation sentence was corrected to describe an accepted source draft,
not a Save acknowledgement. An initial coordinator test fixture omitted the
refresh notification after closing its fake picker; fixing that fixture made
the intended discard/dispose checks execute. The initial log is retained.
The first general application run crossed the build-port fix and reported one
failure against its older unconditional optional-port shape (9,807 passed,
666 skipped). The unchanged strict port assertion passes on the final code;
[independent rerun](full-regression-fix.json) confirms the cause. A second full
application run started after all source fixes and the new test file, and its
final result is the acceptance result above. Both full logs are retained;
the rerun's referenced log is retained as `full-regression-fix.log.gz`.

## Reproduce and limits

Use Node 24 and retained prepared native core/Lese worker. Run
`scripts/tests/scene-behavior-create-menu-smoke.mjs` with
`VIENTO_CREATE_MENU_INPUT_RETURN=1`, a new empty `VIENTO_CREATE_MENU_OUTPUT`
beneath `/tmp`, `VIENTO_STUDIO_CORE_BIN` and `VIENTO_LESELANG_WORKER`. The final
retained `browser/` has the existing native driver's required `author-final/`
layout; pass it and a new `/tmp` output folder to
`scripts/tests/menu-target-authoring-native-smoke.mjs` under `xvfb-run`, with
`VIENTO_GODOT_BIN`. The engine and worker digests are recorded in the receipts.
For the general check set `VIENTO_LESELANG_TEST_WORKER`; its opt-in native/tool
skips are recorded by reason, separate from these two actual menu/input windows.

This remains a static three-scene authoring slice, not the complete Crystal
Courtyard gameplay gate, installed Tauri/Android, Bevy, native GUI performance,
persistent progress or standalone game distribution. Native cache builds were
not repeated. Historical proof/source/assets/templates and the previous native,
capability, maintenance and typed-menu work remain preserved.
