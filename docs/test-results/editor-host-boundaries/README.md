# Editor mode, tool and control boundaries

[Architecture](../../ARCHITECTURE.md#editor-modes-activity-and-source-identity) · [How to add a tool](../../STUDIO_MODULES.md#source-tools-and-page-actions) · [Reproduction](../../TESTING.md#editor-boundaries-and-source-receipts)

On 2026-12-27 we checked two intermediate working trees with Node 24.21.0 and Chrome 159. The first separated mode selection, shortcut dispatch and save feedback. The second connected the live editor session to the Lese context and separated source tools from scene tools. The page coordinator went from 1,530 to 1,293 lines. These are source-level observations. The [next check](../scene-service-boundaries/README.md) covers the subsequent inspection module split and the initial preview race.

## Observations

| Question | Result |
| --- | --- |
| Can a delayed capability reply override Browse? | In the old bound handler a pending Edit selected Edit after a later Browse choice. The revised handler kept Browse and retained the grant. The actual browser disabled Edit during discovery. It kept Browse during the probe and allowed a fresh Edit click afterwards. |
| What happens after an edit and undo? | Previously the same local review identity could survive. The revised host rejects that review, retains the clean text and permits a fresh catalog request. A repaint keeps its identity. A direct unreported textarea change blocks dispatch. |
| Can a busy host hide another writer? | Checked 10,240 activity combinations. The owner can exclude its own lock. Other reads and writers remain visible. |
| Do the text tools still work? | History, indentation, position, search and diagnostics share one surface. Its ports expose no save function. Browser checks retained exact text, three refused stale writes, two creation writes and no writes during diagnostic navigation. |
| Does the language service protect external changes? | The browser rejected a stale save and retained the unsaved draft. It also covered undo, cancellation, a missing worker and read-only Godot access. |
| Does the build still identify the correct game? | Real Godot inspection, sample display and per-instance replay checked the declared capability, generated build ID, preflight snapshot and running session. The replay used the 0.50.0 adapter and protocol 4 for this fixture. |

## Regression scope

The same 369 checks passed before and after the first split. The initial integration ran 2,769 checks. The second ran 2,778 checks across 175 files, including every suite selected by the earlier broad editor harness. A separate run of all 33 Lese files passed 426 checks with the native 0.5.1 worker configured. Another 52 files referencing the build service passed 320 checks with local engine tools. These sets overlap. None skipped a test.

[Measurements and test names](checks.json) include the original failed runs. Two tests exposed early capture of callbacks. Seven still assigned the old private editor variables. Those tests now enter through page setup and inject the observed leaf tools. Four subsequent failures reported disk quota errors. The full repeat used a fresh short private directory on disk. The physical replay driver initially pinned a retired adapter, then confused the job directory, build ID and snapshot. The corrected comparison kept independent identity checks. Failed settings writes and a browser startup timeout are recorded separately.

[Browser records](browser.json.gz) include the two form runs, studio assembly, control console, language service and three physics workflows. Screenshot filenames refer to the private runs. The archive contains reports, without the images, executable caches or game builds. It makes no claim about an installed release, audio hardware or a GPU.
