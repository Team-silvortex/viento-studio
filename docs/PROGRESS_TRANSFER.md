# Move a player's progress between local installations

Use a **progress transfer** to carry one committed slot to another host with the same game, assembly, slot, content version and selected keys. Either host can keep playing independently. A transfer is a copy. Nothing deletes or redirects the original.

In the Linux source editor or a matching [desktop build](test-results/desktop-progress/README.md), [move a playtest save between editors](EDITOR_PROGRESS.md#move-a-playtest-save-between-editors) without opening a terminal. The editor uses its own preview directory. The CLI below takes an explicit local data root. Both paths use the same portable file.

| File | Who chooses it | What travels |
| --- | --- | --- |
| `.viento.zip` | Author | The editable workspace and its resources |
| Generated project or [Linux player](LINUX_PLAYER.md) | Author | Game code and packaged assets |
| [Profile](GAME_PROGRESS.md#profile-and-identity) | Host operator | The allowed identity and keys for this run |
| `.viento-progress.json` | Player | One selected set of values with the profile, source revision, generation and checksum |
| Import review | Recipient | A local CLI review can include both sets of values. Keep it private. The editor holds its temporary decision in memory and displays field names. Refresh after any change. |

This workflow uses a trusted local filesystem. Use separate private directories outside workspaces, builds, session folders and `game-progress/`. The profile and transfer contain plaintext. Verify the file digest against the sender's receipt and choose the receiver's profile independently. The checksum detects changed content. It cannot identify the sender. Only use files you trust.

## Export a ready slot

Close the game and [resolve any interrupted save](GAME_PROGRESS.md#recover-an-interrupted-save) first. The examples assume a private existing handoff directory. Replace the paths with absolute paths. `--data-root` is the parent of `game-progress`, the same directory given to the [hosted run](GAME_PROGRESS.md#run-a-godot-project-with-progress). On Linux use a private file creation mask for the review.

```sh
umask 077
profile=/absolute/profile.json
sender=/absolute/player-A
receiver=/absolute/player-B
file=/absolute/private/level.viento-progress.json
review=/absolute/private/import-review.json

node scripts/game-progress.mjs --command inspect --profile "$profile" --data-root "$sender"
```

Copy the exact `snapshot.revision` from a **ready** result. Choose a new filename. Existing files win if a second process creates the file first.

```sh
node scripts/game-progress.mjs --command export --profile "$profile" --data-root "$sender" \
  --expected-revision 'sha256:REPLACE_WITH_64_HEX_DIGITS' --output "$file"
```

Keep `summary.transferRevision` with your receipt. Export checks the slot again before publishing. If the result is `unknown`, inspect the named file and compare its SHA-256 before doing anything else. Copy the file unchanged to the recipient. Its filename can change. Do not reformat it.

## Review before importing

On the recipient, set the variables to local paths. Use a fresh review filename. The review is bound to this destination, this profile and this exact file. It carries no host permission.

```sh
node scripts/game-progress.mjs --command review-import --profile "$profile" \
  --data-root "$receiver" --transfer "$file" > "$review"
```

Read `review.previous`, `review.incoming` and `review.plan`. Compare `transferRevision` to the sender's receipt and look for removed keys. A replacement uses the complete incoming set. A key omitted by the sender will no longer exist in the destination.

| Action | Next step |
| --- | --- |
| `create` | This slot is empty. Apply to start local generation 1. |
| `unchanged` | Continue playing. Applying the no-op makes no new generation. |
| `replace` | Back up the recipient's slot first. If you want the incoming set instead, confirm the exact destination revision below. |
| `blocked` | Inspect the local slot. Check for a live writer, damage, an incompatible record, an interrupted save or a generation limit. No replacement is allowed. |

For **create**, use the ordinary apply command.

```sh
node scripts/game-progress.mjs --command apply-import --profile "$profile" --data-root "$receiver" \
  --transfer "$file" --review "$review"
```

Only for **replace**, read the destination's `review.plan.targetRevision` and provide the complete value. The sender's generation does not decide which copy is newer. Replacement advances the destination's generation by one.

```sh
node scripts/game-progress.mjs --command apply-import --profile "$profile" --data-root "$receiver" \
  --transfer "$file" --review "$review" --replace-revision 'sha256:DESTINATION_DIGEST'
```

Inspect the destination, compare the committed revision with `review.nextRevision` after a write, then [relaunch with its profile](GAME_PROGRESS.md#run-a-godot-project-with-progress). If the file, grant, destination or existing revision changed, stop and review again. If a write returned `unknown`, inspect the slot and use [recovery](GAME_PROGRESS.md#recover-an-interrupted-save) if needed. Never replay an uncertain request.

## Ownership and compatibility

- The sending host owns its immutable save observation. Export creates a new private file using a same-directory link. A filesystem without no-clobber hard links cannot publish through this implementation.
- The recipient checks canonical UTF-8 JSON, a single trailing newline, the complete selected-key list and the source's checksum. Every accepted field must fit the [progress schema](GAME_PROGRESS.md#profile-and-identity). A different game, assembly, slot, content version or key list needs a separate author decision. There is no automatic upgrade.
- The receiving host validates local storage and constructs a fresh proposal. The ordinary lock, last source check, rename, receipt and recovery logic apply. A source path, original commit ID, pending journal and runtime state never migrate. These checks assume cooperating local writers.
- Each game still validates its own values when it loads them. A valid storage envelope cannot prove a character or item still exists. If the game rejects a slot, retain the source and inspect the profile.
- The Linux standalone player continues to use session-only state. Its executable directory, the author's project and the Studio preview are separate ownership domains. No startup scan or implicit migration occurs.

[Read the same plans from Lese](LESELANG_CONTROL.md#review-a-progress-transfer) · [Two-game verification](test-results/progress-transfer/README.md)
