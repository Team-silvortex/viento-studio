# Scene authoring with Build disabled

Linux x86_64 · 12 December 2026 · working tree after 0.3.6 · [Instructions](../../OBJECT_ACTIONS.md#scene-authoring-without-build) · [Verification and source digests](verification.json)

## What the editor did

The local editor served a copied Scene2D project with `VIENTO_DISABLE_PROJECT_BUILD=1`. Chrome showed no Build entry. The **World & objects** view opened the new scene dialog and all seven editors for a saved Scene2D. The controls fit a 390 CSS pixel viewport in Chinese, English and Japanese. Cancelling the new scene, scene edit, behavior, audio, animation, physics and HUD forms left all author files unchanged.

The camera preview also left the files unchanged. Explicit creation wrote the reviewed source, registered it and added one reference to the scene. A second confirmed save changed only the camera document. Reopening the form showed the new value. Two native Lese reads matched the full HTTP receipts before and after editing with zero proposals. Chrome made zero requests to `/api/project-build`. See the [17 checks and author fingerprints](browser.json.gz).

With Build enabled, three [script return cases](verification.json) covered a successful return and real Godot signal, cancellation, and refusal after the scene changed. Restoring the exact source allowed a retry. Script continuation remains a Build workflow.

## Checks and corrections

| Check | Result |
| --- | --- |
| [Focused regression run](regressions.tap.gz) | 829 passed across 66 files. One native archive case needed a separate helper. |
| [Native archive follow-up](archive.tap.gz) | 5 passed, including the skipped blank project, scene and complete restore case. |
| [World and shared editor checks](world.tap.gz) | 61 passed after checking the workspace reference and project ID during World refresh. |
| [Settings and dialogs](settings.tap.gz) | 45 passed after fixing rapid close and reopen. |
| [Six starter projects](matrix.json.gz) | Saved selections and real Lese reads agreed, with no proposals. |
| [Mixed project in Chrome](mixed.json.gz) | A text scene and playable Scene2D exposed different actions. Late reads could not replace the selection. Author files stayed unchanged. |

These selections overlap. The first mixed-project browser rerun timed out after a rapid settings reopen. An isolated test reproduced a delayed native close event clearing the new capability reader. The settings dialog now ignores that event while open. The corrected browser run and regression are included here.

## Reproduce

Use Node 24, a prepared Studio core and the pinned protocol 4 worker in `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER`. Provide Chrome as the last argument of the browser scripts. Run sequentially. For the script return test set `VIENTO_GODOT_BIN` to a compatible Godot executable. The verification file records the focused test arguments and offline archive helper build. Set `VIENTO_TEST_ARCHIVE_BINARY` to that helper for the archive follow-up.

```sh
node scripts/tests/scene-authoring-independent-smoke.mjs /absolute/path/to/chrome
node scripts/tests/project-capabilities-smoke.mjs /absolute/path/to/chrome
node scripts/tests/workload-architecture-smoke.mjs
node scripts/tests/scene-script-return-authoring-smoke.mjs /absolute/path/to/chrome
```

The disabled-Build browser run checked a complete camera save and reopen. The other six scene tools were opened and cancelled. HTTP tests separately cover camera and HUD updates, local access, stale saves and waiting for a pending write at shutdown. These checks cover the local source editor. Installed desktop, mobile and standalone delivery remain unverified in this run. Browser reports retain screenshot names for traceability. Screenshots and temporary builds are excluded.
