# Field suggestions in the Linux desktop

[Using the editor](../../LESE_HARNESS.md) · [Browser tests](README.md) · [Prepared runtime](portable.md) · [Desktop receipts](desktop.json)

27 December 2026. Three completed runs used the same private Linux x86_64 build of Viento after 0.4.2, its bundled Node v24.20.0 and the local LeseLang 0.5.1 worker. Each started the actual application in a separate virtual display. No provider, user library or installed binary participated.

**One field changed in the save run. The second process read it after restart. Two independent external edits survived the conflict run.** Every completed run exited normally and released the project lock.

| Step | What the author saw | What changed on disk |
| --- | --- | --- |
| Review | The selected field was `生命`. The first action card offered a read. The second showed `100` and dropped that operation. The [verified suggestion](desktop-review.png) showed `100` and `125` side by side. | All ten fixture files matched the archive. |
| Use in draft and preview | The input changed to `125`. Apply became available only after Preview. | No change to any fixture file. |
| Apply and reopen | [Property saved](desktop-saved.png). The same property showed `125` again after the editor window closed and the library reopened it. | Only `documents/characters/traveler.md` changed. Replacing the single `100` token with `125` reproduced the entire file, including the BOM, CRLF and trailing spaces. |
| Restart and take over | A fresh application process read `125`. Cancel cleared read permission. A new suggestion of `150` disappeared when the author typed `137`. Typing `139` after preview disabled Apply. Returning to `125` restored neither the authorization nor the suggestion. | The earlier save stayed intact. |
| Correct a compiler error | With one correction allowed, an unquoted number triggered `argument_type_mismatch`. The next card carried the rejected program and UTF-8 position. A quoted number passed. | No field was written. |
| Change outside the editor | Changing `100` to `109` before **Use in draft** invalidated the suggestion. Refreshing and reselecting read `109`. | Only the external edit remained. |
| Change after preview | The author previewed `134`. After a second edit to `111`, [Apply refused the stale revision](desktop-conflict.png). **Check saved value** reported a mismatch. Declining the discard prompt kept the `134` draft. Explicitly discarding it and refreshing showed `111`. | The separate writer's `111` survived both actions. |

## Repeat with disposable data

1. Prepare the [ten-file fixture](../../LESE_HARNESS.md#reproduce-a-review-from-the-cli) and export a project archive from that copy. Use a private library, a fresh import directory and the standard local worker cache. The test used the desktop archive command and the actual system file pickers.
2. In **World & objects**, search for `traveler.md`, select **旅人** and edit **生命**. Follow the [two-reply example](../../LESE_HARNESS.md#try-a-suggestion) with read permission. Compare the ten files at each step, excluding generated caches and the empty session lock. Close the editor, reopen from the library, quit the application, then open the same entry in another process.
3. On that project, cancel a pending read and inspect the checkbox. Request another suggestion, use `fn main() = studio.draft.replace(value: "150")`, type the two values in the table and finally restore `125`. Verify Apply stays unavailable.
4. Import the original archive again in a second empty library. Enable only correction. Try `fn main() = studio.draft.replace(value: 125)` and then quote the number. For each external edit, replace only the previous three digits in the disposable source while preserving every other byte. Verify the input, disk value and enabled buttons separately.

## Limits and incomplete attempts

The three completed runs exercised the English WebKit window with keyboard input, accessibility actions, private clipboard input and screen captures. They covered manual replies. An offline adapter ran separately in [Chrome](README.md). The fixture has ten author files and a temporary eleventh file for the application lock.

Seven earlier test-driver attempts stopped before the full sequence finished. The driver encountered a disclosure without a usable action, missed a round number and two save announcements, generated an invalid temporary script once, waited on a modal dialog and looked for an input in a collapsed panel. It switched to keyboard activation, read the round from the status control and verified the rendered save message independently. The receipt separates those incomplete attempts. The test never accepted a screenshot as proof of publication. WebKit's accessibility reporting for the save announcement remains unverified.
