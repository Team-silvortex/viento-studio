# Character recovery and menu order

13 December 2026 · Studio 0.3.8 working tree · Linux x86_64

[Editable Second Chance workspace](Sky%20Crossing%20-%20Second%20Chance.viento.zip) · [Recreate it in Studio](../../SECOND_2D_GAME.md) · [Menu controls](../../PROJECT_MENU.md#configure-character-recovery) · [Lese scope](../../LESELANG_CONTROL.md#menu-edit-scope)

## What changed

The [earlier editor run](../full-blank-platformer/README.md) required copying a course binding ID and editing a JSON array. The repeat started with the empty Blank template. The author selected Runner, added full health and checkpoint return to the Retry draft and inserted the values. The same assembly and button stayed selected. One **Move up** put Try again above Exit.

| State draft | Selected button after moving |
| --- | --- |
| [![Recovery settings](recovery.png)](recovery.png) | [![Button order](button-order.png)](button-order.png) |

## What was checked

- Chrome authored 20 documents and imported three media files. Staging recovery left the parameter text unchanged and locked the order picker. The explicit insert and move matched the native Lese worker on the same saved World. All 21 parameter checks passed.
- The editor exported the ZIP. The desktop archive library restored it at a fresh root. All 48 author files matched. A new editor reviewed the same snapshot and launched the build and both previews. The run retained all 155 tracked build files.
- Before checkpoint activation, Enter returned Runner to x = 120 at 2/2 health. With the checkpoint active, Enter returned Runner to x = 296 at 2/2. The two routes also exercised falling, finishing the course and selecting Exit using Down and Enter.
- In a separate project Chrome reopened the saved menu, edited typed values and moved Retry up and back. The complete menu text matched before review, unrelated bindings retained their bytes, and the ordinary save matched the reviewed source. The summary omits the two sections that contain machine-specific paths.
- A separate Chrome run opened the four-operation menu catalog, loaded an example and switched back to the original World draft without carrying over its previous report. Native VM tests covered discovery, incompatible modes, denied access, stale revisions and the CLI.
- The focused suite passed 995 tests with zero skips. It covers first and existing behavior forms, manual rows, paused menus, reordered source spelling, pending edits, translations, menu playback and delivery.

## Repeat

Use the [native prerequisites](../../TESTING.md). Set the core, Godot and Lese worker paths and supply a Chrome executable and the desktop archive tool. Each browser driver reports its output directory.

```sh
node scripts/tests/from-blank-platformer-smoke.mjs "$CHROME" --second-chance
node scripts/tests/second-chance-replay-smoke.mjs "$CHROME" "$AUTHOR_OUTPUT" "$ARCHIVE_TOOL"
node scripts/tests/scene-behavior-create-menu-smoke.mjs "$CHROME"
node scripts/tests/leselang-control-smoke.mjs "$CHROME"
```

[Authoring](browser.json.gz) · [Existing menu](existing-summary.json.gz) · [Restored sessions](play.json.gz) · [Console](console.json.gz) · [TAP output](tests.tap.gz) · [Test command and SHA-256 digests](verification.json)

The fixture initialized the empty layout. The desktop importer ran outside the library dialog. These checks cover source builds and short Godot sessions. Installed applications, other engines, long sessions and standalone distribution have separate acceptance criteria.
