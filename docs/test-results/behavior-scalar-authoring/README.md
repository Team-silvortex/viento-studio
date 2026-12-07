# Typed first-create behavior parameters — acceptance

Reviewed 2026-12-07 against the post-0.3.3 working tree. This slice adds generic Text/Number/Boolean parameter authoring before the first behavior Save, including for custom TXT scripts without a recognized parameter interface. GUI and Lese share pure lossless edits; ordinary review and `behavior.create` still own publication.

## Verified behavior

- Explicit New/Load → Insert/Remove changes one parameter fragment. Selection alone does not edit source. Equal values preserve original source and review; changed fragments require review again. Unfinished values, duplicate names and invalid complete fragments remain intact.
- Incomplete typed input is local per binding/script. It survives switching binding or language and blocks parent Review, Save, directory refresh and script handoff until inserted or discarded. The discard-all action releases unreachable drafts after deleting a binding. Closing confirms discarding unsaved input. These are in-memory forms, not persistent recovery.
- Source/owner changes, stale or detached controls, IME composition, failed/late callbacks and raw-source ABA cannot silently replace the current fragment. Number tokens and untouched sibling source/BOM/line endings are retained by the pure domain; browser textarea line-ending normalization is recorded separately.
- The two appended Lese operations are `studio.behavior.creation.parameters.set` and `.remove`. Saved-World scope now has **29 operations: 21 reads, six pure edits, two proposals**; all preceding 27 signatures/grants and the independent three-operation task scope remain. The shared creation-context port validates the saved scene against the frozen World. Complete VM String results must fit 4096 UTF-8 bytes; overflow rejects without truncation. No new publisher, author format, runtime protocol, worker/profile or SDK upgrade is introduced.

## Checks and counting

| Check | Result | Evidence |
| --- | --- | --- |
| Shared scalar domain plus existing parameter-source/interface/create-plan cases | 44 passed, zero skipped/failed; includes 15 new cases | [Author receipt](reviews/author-domain.json), [log](logs/domain-related.log.gz) |
| New scalar component, actual parent integration and existing creator/parameter UI | 79 passed, zero skipped/failed; includes 19 new component and six new parent cases | [Author receipt](reviews/author-ui.json), [log](logs/ui-focused.log.gz) |
| Lese related regression, including actual prepared Rust VM/CLI | 175 passed, zero skipped/failed; includes 13 new scalar cases | [Author receipt](reviews/author-lese.json), [log](logs/regression.log.gz) |
| Independent Lese rerun | 13 passed, zero skipped/failed; repeats the new Lese cases above | [Review](reviews/reviewer-lese.json), [log](logs/reviewer-lese-focused.log.gz) |
| Independent actual-parent rerun | Six passed, zero skipped/failed; repeats the six parent cases above | [Review](reviews/reviewer-parent-driver.json), [log](logs/reviewer-parent.log.gz) |
| Independent pure-domain probe | 513 transforms, 34 exact no-ops, 18 rejections, zero getter calls | [Probe results](reviews/domain-probe.json), [review](reviews/reviewer-domain.json), [script](reviews/domain-probe.mjs) |
| Application syntax/contracts/full regression | 10,533 tests: 9,867 passed, 666 conditional skips, zero failed/cancelled; 1,879 JS syntax files and 949 test files | [Application log](logs/app-check.log.gz), [summary](verification.json) |
| Final actual Chrome authoring | Passed; five screenshots, zero page errors, nine real-VM pure calls with exact GUI fragment equality | [Browser receipt](browser/browser.json.gz), [retained author workspace](author-final/workspace.json) |
| Final actual Godot window | Passed; two visits, ten admitted events, 43 generated files checked unchanged, 18 author files unchanged | [Native receipt](native/verification.json), [keyboard samples](native/keyboard.json.gz), [window log](native/window-output.log.gz) |

These phases overlap. Do not add focused, rerun, probe, browser or native counts to the application test total; the probe counts are assertions within an ad hoc program, not test-runner cases. Conditional full-suite skips do not establish execution on skipped platforms or optional carriers.

## Actual author and runtime route

The harness initializes the official blank template layout with zero documents/assets/registrations. It does not automate project-library/native-folder-picker creation. Every subsequent authored document is created through Studio controls and normal Save: one definition, two static scenes, ordinary TXT, input map, assembly, HUD and first behavior declaration — eight registered documents, 18 retained author files.

The TXT is deliberately customized through the ordinary source editor, retaining the existing retry behavior and adding explicit exported `score_goal`, `enabled` and `caption` declarations. Its exact source no longer has recognized starter defaults. The scalar form creates the String/Number/Boolean parameters, including Unicode text, and explicitly removes a temporary parameter. The existing named-reference helper fills the newly created target String from the saved assembly directory. No scene UUID is manually injected into parameter source. `score_goal`, `enabled` and `caption` are typed/exported examples; they do not implement collection gameplay. `state_values_json` remains a script-defined JSON **String**, not a generic nested-object editor.

An unfinished numeric `1e-` stays local through English/Japanese/Chinese at 390 px, blocks parent Save and leaves raw JSON unchanged. Explicit discard releases that local draft. Pure GUI and nine actual Rust VM calls observe the same saved context, write no author data and yield the exact same complete parameter fragment. This is a pure-result comparison, not an independent VM-created author workspace or automated end-to-end publication.

The GUI then reviews and performs exactly one first-behavior apply. Only the behavior source, its registration and the scene's registration/relation change. The first saved declaration already contains the complete parameters; no empty manifest is saved and patched afterward. Ordinary reload retains exact saved content. The editable reference sample and all 41 captured application inputs remain unchanged throughout the final browser run.

The native driver builds the retained final author workspace and runs the unchanged generated project with actual Godot 4.7.2 `viento_audiofix1`, Xvfb/Mesa and XTest Enter/Escape. A separate read-only observer records the initial visit, Enter navigation to Level, explicit state `{health:3, score:0}`, visible `Health: 3`/`Score: 0`, and clean exit. No generated author script/runtime/solver file is patched; the observer is separate test instrumentation. This is two static scenes with retry navigation and initialized HUD, **not** player movement, collection, complete Crystal Courtyard from blank, offline relocation, standalone delivery, installation, Android or sustained-session acceptance.

- [English at 390 px](browser/scalar-en-390.png), [Japanese](browser/scalar-ja-390.png), [Chinese](browser/scalar-zh-CN-390.png)
- [Complete first-Save review](browser/first-parameterized-behavior-reviewed-desktop.png), [ordinary reopen](browser/parameterized-first-save-reopened-desktop.png)
- [Native Level/HUD](native/frames/visit-02-state-0002-frame-000193.png)
- [Independent integration review](reviews/reviewer-integration.json), [earlier attempts and corrections](attempts/README.md)

## Boundaries and preservation

The fixed native operation registry uses 29 of 32 saved-World slots; future growth requires deliberate profile design. No grant was widened and the existing `property.set`/`behavior.create` publishers remain. Generic scalar set/remove do not infer source exports or script semantics, start gameplay, add parameter contracts, or create relations. Authoring a script still requires matching its exports. Existing source-defined nested JSON Strings keep their own helpers/manual editing.

The new helper requires complete parameter-name matches. A pre-existing global validator regex can admit a terminal line break; this slice guards that input locally and leaves the global validator untouched. This is a documented follow-up, not a migration or silent source rewrite.

All 19,673 pre-task files remain present; only 25 explicitly scoped existing paths change, with zero deletions. The baseline hash-map digest and exact changed-path hashes are recorded in [verification](verification.json). Historical evidence, original author/sample data, the preceding feedback report, versions and prepared runtime/toolchain bytes remain intact. The atlas extends existing implementation evidence and adds one bounded workflow without raising maturity scores or changing prior cells/dependencies. No release, commit, push or local installation is performed by this slice.

Evidence is compact: compressed textual logs, one final author workspace, five browser images, two native images and small receipts. No build tree, engine executable, generated project ZIP, duplicate intermediate workspace or new `src-tauri/target` is retained. Earlier driver/fixture failures are recorded separately and excluded from acceptance totals.

## Reproduce

Use the existing prepared core and native Lese worker described by the receipts; this slice did not rebuild or download them. Commands write actual authoring fixtures/evidence only to a fresh temporary directory:

```sh
# Select the previously prepared tools for your machine.
export VIENTO_STUDIO_CORE_BIN=/absolute/path/to/viento-core
export VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker

env -u VIENTO_GODOT_BIN -u VIENTO_BEVY_BIN -u VIENTO_LESELANG_WORKER \
  node scripts/check-project.mjs --app-only

export VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER"
export VIENTO_GODOT_BIN=/absolute/path/to/Godot

VIENTO_CREATE_PARAMETERS_SCALARS=1 \
VIENTO_CREATE_PARAMETERS_OUTPUT=/tmp/viento-scalars-browser-new \
node scripts/tests/scene-behavior-create-parameters-smoke.mjs

xvfb-run -a node scripts/tests/scene-retry-parameters-native-smoke.mjs \
  /tmp/viento-scalars-browser-new/author-final /tmp/viento-scalars-native-new
```

The recorded application run set the prepared core and **test** worker, without enabling optional Godot/Bevy/browser suites through the full runner. The separate actual browser/native phases supplied their own prepared tools. See [parameter authoring](../../SCENE_BEHAVIORS.md#configure-parameters-during-first-creation), [Lese contract](../../LESELANG_CONTROL.md#first-create-generic-scalar-parameters), [architecture](../../ARCHITECTURE.md#generic-first-create-scalar-parameters), [status](../../STATUS.md) and [roadmap](../../ROADMAP.md).
