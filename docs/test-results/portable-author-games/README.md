# Moving two editable games

**Passed on Linux x86_64, 2026-12-13.** The source editor was a working tree based on [0.4.1](../../RELEASE_0.4.1.md). Both games came from earlier Blank authoring runs. These downloads are the actual editor exports used for this check.

| Editable project | Author files | Registered media | Scenes | Imported and rebuilt |
| --- | ---: | ---: | ---: | --- |
| [Crystal Courtyard](Full%20from%20blank%20Crystal%20Courtyard.viento.zip?raw=true) | 84 | 9 | 4 | Same assembly, entry scene and snapshot |
| [Sky Crossing – Second Chance](Sky%20Crossing%20-%20Second%20Chance.viento.zip?raw=true) | 48 | 3 | 2 | Same assembly, entry scene and snapshot |

In the desktop Library choose **Import project archive** and select the intact ZIP. To inspect the level sequence, open **World & objects**, choose the project assembly and review its build plan. [Moving a project](../../EXPORT.md#complete-author-archives) explains what to do after an interrupted write.

## What the editor did

1. Copy the [first game's saved sources](../full-blank-topdown/README.md) and restore the [second game's prior archive](../menu-recovery-order/README.md) into disposable workspaces. Compare every author file with its recorded SHA-256.
2. Edit and save `documents/scripts/menu.txt`, open another document and reopen the script. After an external edit, keep the local draft, then load the other writer's version. Both stale saves returned 409 and preserved the other version. A normal guarded save restored the exact original text.
3. Cancel at export submission. Remove a registered recording, restore it, then change just its last byte. Neither failed attempt offered a download or left a staged ZIP. The editor identified the affected media. Restore the original bytes.
4. Stop a test writer after it creates a source but before it finishes registration. Export blocks. **Go to World & objects** reads the current state and leaves the interrupted transaction pending. Only **Recover unfinished commit** rolls it back. Check all original files before starting a fresh export.
5. Download the complete archive in Chrome and move the original directory aside. The desktop Rust importer rejects a truncated copy without leaving a project. Import the intact ZIP twice into one parent, editing the first copy before importing the second. Verify distinct roots, the untouched local edit, the compatibility marker and all original file hashes.
6. Start another editor with a fresh cache, review the same saved assembly and generate the Godot project. The native Lese worker reads the same saved identity, archive option and review target on each side. It checks both plans and the restored build through task summaries. The editor initiates the actions.

## Evidence and limits

[Run results and artifact digests](results.json) · [Source fingerprints and commands](verification.json) · [Focused regression output](tests.tap.gz) · [Reproduce the check](../../TESTING.md#native-archives-and-storage)

This run used the desktop archive command from the [0.4.1 checks](../release-0.4.1/night-ferry.json) outside the Library picker. The check covers editable projects on Linux and a fresh build. Neither project contains font files. Standalone font packaging, player progress, long sessions, installed Studio, Android and power loss require separate checks. This run did not launch the generated games.
