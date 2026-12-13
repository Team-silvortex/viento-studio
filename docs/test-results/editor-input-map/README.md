# Input maps and assembly drafts

13 December 2026 · Linux x86_64 · 0.4.0 working tree based on `cd3e0e4a`

[Author workflow](../../PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft) · [Implementation](../../ARCHITECTURE.md#assembly-draft-and-new-input-map-continuation) · [Reproduction](../../TESTING.md#mainline-editor-and-lese)

## From the editor to a relocated project

The [Chrome run](browser.json.gz) used the official blank template in a disposable directory. The harness created the empty workspace. All 11 documents were authored through Studio. The map chooser was checked at 390 pixels in English, Japanese and Simplified Chinese.

| Step | Observation |
| --- | --- |
| Cancel and return | An empty assembly could return with zero registrations. A three-scene draft kept its title, location, type, order, entry, selected member and original mapping choice. |
| Save the input map | Only `documents/input/pause-and-restart.json` and its registration changed. Return kept the active source and saved revision. |
| Choose the map | Returning retired the prior review. The new map required an explicit selection. Asking for a second map opened Create even with the saved map in the editor. Cancelling preserved the selection. |
| Review and save the assembly | The author separately saved `documents/projects/trial.json`. The ID matched the selected map. The entry and ordered members matched the original draft. |
| Inspect saved source | The Rust Lese worker located the exact `/actions` range on the saved map with its matching revision. The local return workflow adds no Lese write permission. |

The [Godot record](godot.json.gz) covers the generated project and the verified ZIP after relocation with the original paths unavailable. Both runs observed press and release for P (`pause`) and R (`restart_game`) and completed five menu visits. These checks verify action delivery. An independent keyboard regression checked that D and J moved only their respective characters.

## Failure paths and scope

The [focused tests](focused.tap.gz) passed 172 cases. They cover failed document saves, a change of source during return, temporary loss of permission, changed build targets, overlapping requests, delayed focus, and attempts to reuse an Edit approval for Create. A failed return retains the form for another explicit attempt. A restored form consumes the return ticket once.

The [broader run](tests.tap.gz) passed 4,249 cases across 340 files, with zero skips. It includes the focused suite. The [verification record](verification.json) identifies the tools, test commands and evidence hashes. The [source inventory](sources.json.gz) records 889 checked files. These results use Chrome, Xvfb, Mesa and simulated system input. They do not cover installed Studio builds, Android devices, physical hardware input or recovery after restarting Studio.
