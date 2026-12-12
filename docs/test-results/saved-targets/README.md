# Saved selection, reading copies and build replay

Linux x86_64 · 13 December 2026 · working tree after 0.3.6 · [User workflow](../../OBJECT_ACTIONS.md#export-the-selected-document) · [Test arguments and source hashes](verification.json)

## What changed

The World inspector now opens the existing document export dialog for its saved selection. The dialog can prepare HTML or Markdown while another document remains active. The export service checks the four identity fields from the saved object query and verifies each selected source against one World capture. Capture and frozen replay also share one build target resolver.

## Reproduced results

| Scenario | Observation |
| --- | --- |
| [World export in Chrome](browser.json.gz) | With Build disabled, a checkpoint script stayed active while a character exported to HTML and a Scene2D exported to Markdown. The two ZIPs contained the selected original bytes and registrations. The test verified each manifest digest. Cancelling before Start sent no export request. |
| Source changed before Start | An external newline edit caused HTTP 409. Chrome displayed the localized refresh instruction, disabled Start and produced no third download. The fixture edit was the only change to author files. |
| [Six starter projects](matrix.json.gz) | For each starter, a real Rust VM returned the same object action receipt as the World service with zero proposals. The host extracted four fields and prepared both reading formats without a caller-supplied path. Complete project backup also passed. |
| Mixed literature project | Adding a Scene2D invalidated the previous chapter selection. A fresh chapter export succeeded. The Scene2D produced a Markdown copy and a build plan. ID and path produced identical snapshot IDs. Reconstruction from frozen source matched the plan. |
| [Build and replay](build.tap.gz) | 120 passed. Actual Godot and Bevy runs covered single scenes and assemblies. Offline reconstruction used the assembly ID, retained the entry scene and succeeded without the author workspace. |
| [Host and editor](host.tap.gz) | 317 passed and one native archive case skipped initially. This includes path-derived objects, v2/v3 ownership, media, cancellation, Lese grant refusal and stale revisions. |
| [Native archive follow-up](archive.tap.gz) | 32 passed with the temporary Rust archive helper, including the skipped case. The helper used the offline CI build configuration and its temporary target was removed. |
| [Final dialog checks](dialog.tap.gz) | 100 passed, including the new conflict state and restoration of ordinary export choices. |
| [World scene editing](authoring.json.gz) and [mixed project discovery](discovery.json.gz) | 17 and 41 browser checks passed respectively. Selection replacement, three languages and the independent camera workflow remained available. |

The test groups overlap. The browser used 390 CSS pixels for Chinese, English and Japanese layout checks. The host exercised the separate read-only Lese registry. Export still requires an explicit authorized host request. The working tree did not change the snapshot format or reader ZIP schema. New adapter fingerprints can change build identities. These checks cover local source execution. They do not establish installed desktop, mobile or standalone acceptance.

## Run locally

Prepare the Studio core and use Node 24. Set both `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the pinned protocol 4 worker. Use the tool variables below with the test file lists in [verification.json](verification.json). Run each set serially.

```sh
node scripts/tests/workload-architecture-smoke.mjs
node scripts/tests/world-document-export-smoke.mjs /absolute/path/to/chrome
node scripts/tests/scene-authoring-independent-smoke.mjs /absolute/path/to/chrome
node scripts/tests/project-capabilities-smoke.mjs /absolute/path/to/chrome
```

Use `VIENTO_GODOT_BIN` and `VIENTO_BEVY_BIN` for the engine tests. Set `VIENTO_TEST_ARCHIVE_BINARY` to the workspace archive example for native exchange. The compressed evidence includes the test outputs and request summaries. Screenshots, ZIP downloads and engine binaries are excluded.
