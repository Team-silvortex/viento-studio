# Return to a shared edit in one window

Linux working tree after [0.4.7](../../RELEASE_0.4.7.md) · 1 January 2027 · [Author steps](../../OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed) · [Repeat the checks](../../TESTING.md#review-a-shared-projection-edit)

Two travelers inherit speed 180. Halfway through raising it to 320, the author decides that one traveler should stay at 180. The shared edit can wait in the same window. The scene and projection still need separate saves.

![The scene has an unsaved local speed of 180. The shared draft still shows 320 and waits for a save or undo.](scene-draft.png)

## What changed on disk

In a [Chrome visit](travelers.json) the projection preview listed both travelers. The author selected the second one, checked the scene and instance ID and kept its current value. The preview showed 180 on both sides, with a change from inherited to local.

- **Apply to source draft** left all 14 author files unchanged. Undo restored the original text and enabled return. Redo disabled return again.
- **Save changes** wrote only the scene. On return, the form still held 320. A fresh preview listed only the first traveler for speed. Saving the projection was a separate action.
- **Restore inheritance** in the saved scene preview removed the exception. The resulting scene matched the original bytes. Only the projection differed from the starting file set. Reopening confirmed speed 320.

The same project ran through three separate plans, builds and headless Godot runs. Each row reports horizontal displacement over 0.25 seconds. The middle actor in the file was an unrelated NPC.

| Saved state | First traveler | Second traveler | NPC |
| --- | ---: | ---: | ---: |
| Both inherit 180 | 45 px | 45 px | 0 px |
| Shared 320, second fixed at 180 | 80 px | 45 px | 0 px |
| Both inherit 320 | 80 px | 80 px | 0 px |

Seven observations compared saved World data with the real [LeseLang Rust worker](../../LESELANG_CONTROL.md#recheck-a-shared-change-after-a-local-override). The preview hashes for setting and removing the exception matched the corresponding scene saves. Lese saw the previous saved values while the author was editing the draft. This scope grants reads only.

## Other interruptions

The [browser results](browser.json) distinguish the regular smoke test from three additional scenarios on disposable projects.

| Interruption | Observed result |
| --- | --- |
| Enter, change the local input to 85, preview and press Escape | Focus returned to the original button. The shared form and author files were unchanged. A second visit tested undo followed by a fresh usage request even though the saved revision was unchanged. |
| Undo until the scene is clean and attempt to reload | The browser still warned about unsaved work. Cancelling reload preserved the projection and scene redo. Declining and then confirming **Discard projection draft** left the scene edit undoable. |
| Another edit arrives before applying a local preview | The old handoff stopped. A fresh review kept the shared input. In a later visit the author undid a color change, saved controls in Blocks, resolved a speed conflict and retained an independent health edit. Changing to read mode left a read-only copy of the form. |
| Three scenes reuse the same 48 instance IDs | One key supplied width and speed. Studio declined a speed edit for a width-only use. Two explicit saves for the same instance ID in different scenes changed only those two files. The shared draft stayed at 96 and the affected count went from 108 to 107 to 106. |

The [layout observations](travelers.json) cover picking a row, editing its value, a dirty scene and return after save. Each stage was checked in Chinese at 390 pixels, Japanese at 320 and English at 390 and 1024. All 16 button centers were reachable after scrolling. The long list used a single Tab stop for instance actions. Down Arrow, Home and End moved between them. Tab left the list.

An earlier 320-pixel run timed out while trying to scroll the focused list to its last entry. The list still showed its first row. Nine subsequent observations with event logging and three with the original driver reached the bottom and returned to the top. The [measurements](browser.json) keep the failure as well as the later passes. The original cause is unknown.

## Desktop and access checks

The original [scene inspector entry](../../../scripts/tests/scene-preview-smoke.mjs) still opened the same field editor at 390 pixels. Cancelling left the source intact. An edit to 37.5, undo, redo and a save changed just one occurrence. The next save restored inheritance and the original bytes. Both hashes matched the worker previews. The [inspector result](browser.json) also records a late reply and a projection conflict.

The [staged Linux desktop](desktop.json) imported a disposable copy of *Crystal Courtyard*. The author held 315 in the projection, tried an equal override at 260, undid the change and returned. An external edit saved speed 270 and health 120. The review kept 315 and accepted 120. Reopening verified both values, the scene hash stayed the same and the session lock was released.

The [focused report](checks.json) records 752 passing cases across 43 files, including 29 in the Lese object-actions suite. In simulated permission changes, a local input of 85 stayed readable, a late preview could no longer apply it and a recovery shortcut could not consume the pending return. Those two cases failed before correction. A missing test harness import also caused 139 setup failures in an earlier pass. The corrected run loaded the actual return controller.

## Application checks

The [completed application run](application.json) selected 12,807 cases across 1,127 files. It passed 12,776 and skipped 31 for environment requirements. The [case matcher](../../TESTING.md#track-skipped-application-cases) found a pass for every skipped case on the same source fingerprint. Eighteen needed real window input, eleven needed window capture and two needed offline Rust builds. No selected case remained. The 752 focused cases overlap this run. The interactive checks above are separate.

An earlier full run stopped on a Godot build timeout in the animation ZIP case. The case passed [on its own](checks.json) and again in the complete run with its original timeout. The [two-tab check](../projection-impact/README.md#return-to-an-open-review-after-a-scene-edit) records an earlier revision.

## Limits

Only the full projection form offers the visit. The affected list reads registered, ordinary saved 2D scenes. Recipes, unsaved scene text and 3D scenes are outside it. Instance edits cover speed, color and controls. The editor holds one shared draft in memory. A completed reload, crash or restart ends the session. No unattended handback, installation, release, device test or paid model request was involved.
