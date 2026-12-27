# Game progress storage

Source 0.4.3 supports selected player values across [Node-hosted Godot runs](#run-a-godot-project-with-progress). The host enables one slot explicitly. Ordinary runs keep progress disabled.

[Workflow](PROJECT_WORKFLOW.md) · [Roadmap](ROADMAP.md) · [Lese control](LESELANG_CONTROL.md)

Game progress is player-owned data with an explicit identity and compatibility version. Author documents, frozen builds, temporary runtime projects, session observations and cached tools have different owners. Saving progress must not modify or implicitly archive any of them.

Use the [storage CLI](#cli) to inspect a slot or review and apply a replacement directly. A bound GDScript behavior can restore selected values and request a save during play. [Lese](#lese-read-scope) can read the same committed slot under a separate grant. The [Crystal Courtyard example](#continue-crystal-courtyard) offers a game-specific Continue menu. [Sky Crossing](#continue-sky-crossing) uses an optional companion on a saved course. Source 0.3.9 adds [explicit interrupted-save recovery](#recover-an-interrupted-save) on Linux. Full scene restoration and standalone saves remain open.

In the working tree, [Playtest with saves](EDITOR_PROGRESS.md) enables one reviewed Studio slot in the Linux editor. Its data root is separate from the default hosted player root. Both workflows use the same profile, conditional saves and recovery rules.

## Profile and identity

[Draft a profile in the editor](EDITOR_PROGRESS.md#draft-a-profile-in-the-editor) from a verified build or use [the saved-assembly Lese operations](LESELANG_CONTROL.md#draft-a-playtest-profile). Both call [the same planner](../engine/progress-profile-plan.mjs). The portable JSON description contains the allowed fields. A separate review authorizes inspection of a specific local save.

Create a UTF-8 JSON profile with these fields. For a frozen assembly, copy `gameId` from `snapshot.json` at `plan.projectId` and `assemblyId` from `plan.assembly.objectId`.

```json
{
  "format": "viento-game-progress-profile",
  "schemaVersion": 1,
  "gameId": "<stable game UUID>",
  "assemblyId": "<stable assembly UUID>",
  "slotId": "main",
  "contentVersion": 1,
  "keys": ["best_score"]
}
```

The four identity fields are `gameId`, `assemblyId`, `slotId` and `contentVersion`. The selected key list contains 1–32 sorted unique keys. Each key follows the session-state key syntax: 1–64 ASCII characters, beginning with a letter, followed by letters, digits, `.`, `_` or `-`, excluding reserved prototype names. Only declared keys may be stored. Values are booleans, finite numbers with magnitude at most 1,000,000,000, or valid Unicode strings of at most 4096 UTF-8 bytes. Total selected key/value payload is at most 16 KiB and the envelope is at most 64 KiB. Objects, resources and runtime handles are not save values. Game/assembly IDs are lowercase UUID strings; slot IDs are lowercase letter-led slugs of at most 32 characters. `contentVersion` is an integer from 1 to 1,000,000,000.

Use stable IDs rather than a title, filesystem path, snapshot hash, build ID or source revision. A rename or new build must not silently select a different player's save. Choose a new slot to branch intentionally. Change `contentVersion` when the meaning of selected keys changes. A version change is a compatibility decision, not an automatic migration or overwrite request.

The envelope uses `format: "viento-game-progress"`, `schemaVersion: 1`, the four-field identity, a commit UUID, a monotonically increasing generation, sorted `{key, value}` entries and a SHA-256 checksum over the canonical payload. The inspection revision is a separate `sha256:<64 lowercase hex>` digest of the exact file text. The checksum validates the canonical payload; the revision detects exact source-byte changes, including a UTF-8 BOM. Neither authenticates who wrote the save.

The selected-key list is a whitelist, not a persisted full-profile fingerprint. Adding or removing an unused key remains compatible. If an existing entry uses a key absent from the current profile, inspection returns `incompatible`. A change to a key's semantic meaning requires an explicit `contentVersion` increment even when its scalar shape is unchanged. Entries may omit declared keys; an inspected missing value does not synthesize a default. A save proposal is a complete replacement of the selected entries, not a merge patch: omitting a previously saved entry removes it from the next committed envelope.

`best_score` is a suitable first storage item because it is independent of scene-local collection or collision state. A saved `score` alone is not a full checkpoint: it cannot restore consumed crystals, a door's physics state, an active scene, animation progress or an entire World.

## Local ownership and data root

The host resolves `dataRoot/game-progress/<gameId>/<assemblyId>/<slotId>/progress.json`. The sibling `.progress.lock` and unique `.progress-<UUID>.tmp` files belong to the same slot transaction. The default `dataRoot` is the application's persistent data root. On Linux the default application root is `~/.local/share/io.viento.studio`, respecting an absolute `XDG_DATA_HOME`. macOS and Windows use the existing application-storage mapping. A CLI data-root override is an explicit host/user choice; tests use an isolated temporary root. `contentVersion` is checked inside the envelope rather than selecting a new directory, so an incompatible old save is visible instead of being silently treated as missing.

The default progress location is separate from author workspaces, media stores, generated projects, build/session directories and tool caches. Explicit overrides must preserve that separation; the CLI does not derive an author workspace or validate ownership of every user-selected root. Read-only inspection does not create a missing directory, synthesize a default save or repair damaged data. Source-project delivery and author archives do not automatically include player progress. Use the [local transfer workflow](PROGRESS_TRANSFER.md) to move a committed slot between installations. The receiver owns its own commit and recovery evidence.

## Run a Godot project with progress

Build the assembly normally with the current Godot adapter. New project builds from adapter **0.50.0** include `project.progress-port` with its own protocol version **1**. Existing scene and project event protocols stay unchanged. Rebuild older projects to obtain the port. Single-scene builds and Bevy do not provide it.

Godot loads numbers as binary64 values. Its session JSON supports tab, line feed and carriage return among the C0 controls. If a stored string contains any other U+0000–U+001F character, the host refuses the progress run with `game_progress_runtime_text_unsupported`. The host applies the same check to selected strings before publishing a save. Either rejection leaves the slot intact. The storage contract retains its full Unicode range.

Run from the Studio repository with the same Godot tool that built the frozen project. Point `--build` at the directory containing `build.json`, `snapshot.json` and `project/`.

```sh
node scripts/project-build.mjs --command run \
  --build /absolute/build --tool /absolute/godot \
  --interactive --window --timeout-ms 120000 \
  --progress-profile /absolute/profile.json \
  --progress-data-root /absolute/player-data
```

Omit `--window` for a headless interactive session. Omit `--progress-data-root` for the persistent application default. Supply an absolute profile path and keep any explicit data root absolute, normalized and free of symlink ancestors. The host rejects a progress namespace that overlaps the build, session or project build cache. Keep the root outside the author workspace too. A portable frozen build cannot tell the host where the original workspace lived.

Run again with the same profile and data root to load the committed slot, even after moving the frozen build. Omitting both progress flags disables the port. Capture, control replay, runtime cases and suites, smoke runs, planning and building reject progress flags. Trusted Node callers can use `runProjectBuild` with `smoke: false` and `gameProgress: { profile, dataRoot }`, where `profile` is the parsed object and `dataRoot` is optional. The editor's ordinary Run action and launching the generated source in Godot do not supply this host grant.

### Continue Crystal Courtyard

Build the [reference game](../examples/topdown-collect/README.md) and run the command above with `--progress-profile "$PWD/examples/topdown-collect/progress-profile.json"` from the Studio repository root. This [host configuration](../examples/topdown-collect/progress-profile.json) sits next to the sample workspace manifest. It is outside the registered author content and must be supplied separately when handing off the game. After copying or rebuilding, check the game and assembly IDs against the frozen snapshot. Keep player data outside the workspace.

1. Select **New Game**. Play until you have collected a crystal or lost health. Press **S** during play and wait for **Saved** before leaving the level or exiting.
2. Relaunch with the same data root and profile. **Continue** shows the saved crystal count and HP. You restart at the safe spawn with the saved health. Previously collected crystals stay inactive. Their identities determine the score and whether the gate opens.
3. **New Game**, **R** and retrying from a result page reset the live attempt. The existing slot survives until another explicit save succeeds. There is no automatic save on exit.

The [title script](../examples/topdown-collect/documents/scripts/start.txt) and [level controller](../examples/topdown-collect/documents/scripts/controller.txt) require `matches_profile(1, ["collected", "health"])`. The slot stores a comma-separated string of distinct crystal instance IDs, empty for zero crystals, and an integer health value from 1 to 3. Each ID must belong to the three crystals configured on the start binding. If the slot is missing, the game can start and save a fresh attempt. A mismatched profile or invalid game values disable Continue and saving to protect the slot. Protected storage states can block the hosted run before the menu appears.

A conflict or an unconfirmed reply stops further saves from that controller. Inspect the slot with the [CLI](#cli) before reopening the game. An unconfirmed request may already have committed. Do not replay it.

### Continue Sky Crossing

Use the [checkpoint extension](SECOND_2D_GAME.md#add-optional-checkpoint-saves) with the profile downloaded for its assembly. The ordinary six-binding version keeps the checkpoint only during play. The optional companion shares Runner with the saved course. It uses two distinct project actions. The HUD shows the configured keys.

1. Move right until the checkpoint activates. Press **S** (`save_checkpoint`) and wait for **Saved**. Saving before activation or after completion has no effect. A fall and automatic respawn change the live counter. Save again to keep that count.
2. Relaunch with the same profile and data root. Press **C** (`continue_checkpoint`) before reaching the flag to return to the course's configured spawn. You can also play from the start. Starting, closing, retrying and finishing do not replace the slot.
3. If a save conflicts, inspect the current slot. If the result is unconfirmed, [review recovery](#recover-an-interrupted-save) before trying again. A replaced visit cannot submit the pending save a second time or consume the startup snapshot again.

The keys above describe the sample layout. [Repair a missing action](PROJECT_ASSEMBLY.md#repair-a-missing-checkpoint-action) in the saved map and rebuild. Follow the game's prompt on relaunch. In the [repaired example](test-results/input-action-add/README.md), **C** remains a menu key and **A** continues from the checkpoint. The slot profile stays the same. You can also [keep the primary key and add an alternate](PROJECT_ASSEMBLY.md#change-the-keys-on-an-existing-action). The starter displays the first binding. The [alternate-key check](test-results/input-key-bindings/README.md) confirms both **C** and **T** can resume the same saved checkpoint.

The version 1 profile selects exactly `course.<binding-id>.checkpoint` (boolean true) and `course.<binding-id>.deaths` (an integer from 0 through 999,999,999, with absence meaning zero before the first fall). The suggested slot is `course-` followed by the entire binding UUID as a base-36 number. A new binding has a different slot. Health starts according to the character behavior. Position, velocity, animation, the transient revive flag and save receipts stay out of the slot. A mismatched key set or invalid saved value blocks both saving and Continue. A missing grant leaves the original course playable.

[Editor, game window and recovery evidence](test-results/checkpoint-progress/README.md) · [Read the profile plan through Lese](LESELANG_CONTROL.md#plan-a-saved-checkpoint)

### Restore and save from a behavior

Use one bound TXT behavior to manage the selected keys. The example assumes a profile containing only `best_score`. Call `save_best(final_score)` from your own round-end logic, then keep the scene active until a receipt arrives. The function name is local to this example.

```gdscript
extends Node

var project
var progress
var request_id := 0
var can_save := false

func _ready() -> void:
    project = get_meta("viento_project")
    if not has_meta("viento_project_progress"):
        return
    progress = get_meta("viento_project_progress")
    if progress.status() not in ["missing", "ready"]:
        return
    if not progress.has_method("matches_profile") or not progress.matches_profile(1, ["best_score"]):
        return
    var best = project.read_state("best_score")
    if best == null:
        best = progress.read("best_score")
        if best == null:
            best = 0
    if typeof(best) in [TYPE_INT, TYPE_FLOAT]:
        can_save = project.write_state("best_score", best)

func save_best(final_score: int) -> void:
    if not can_save or request_id != 0:
        return
    var best = project.read_state("best_score")
    if typeof(best) not in [TYPE_INT, TYPE_FLOAT] or final_score <= best:
        return
    if project.write_state("best_score", final_score):
        request_id = progress.save()
        if request_id == 0:
            can_save = false
            push_warning("Save request declined")

func _process(_delta: float) -> void:
    if request_id == 0:
        return
    var result: Dictionary = progress.receipt(request_id)
    if result.get("status") == "pending":
        return
    request_id = 0
    if result.get("status") == "saved":
        print("Saved revision ", result["revision"])
    else:
        can_save = false
        push_warning("Check the slot before saving again")
```

The host first checks that the slot is `missing` or `ready`. Protected storage states block startup with progress enabled. Godot loads the snapshot captured by the host at startup before authored behaviors run. A later writer cannot change that snapshot. The session still emits `ready` at state revision zero. The behavior explicitly calls `write_state` so the runtime reader can observe the restore. On a later scene visit the example prefers the live best score, since the startup snapshot stays unchanged after a save.

| Behavior call | What it tells you |
| --- | --- |
| `status()` | Startup status is `disabled`, `missing`, `ready` or `unavailable`. A retired visit also reports `unavailable`. |
| `matches_profile(content_version, keys)` | True for a live port with a missing or ready slot and the exact content version and selected key set. Caller order is immaterial. Duplicate keys, retired visits and missing or malformed host key lists return false. This read-only check grants no write access. |
| `read(key)` | The saved scalar from the startup snapshot, or `null` when unavailable or absent. Check the status before applying defaults. |
| `save()` | A positive request ID means the request started. Zero means the port declined it. The run allows one pending save and at most 64 requests across all behaviors. |
| `receipt(id)` | Only the requesting live port can read its receipt. An empty dictionary indicates no accessible receipt. A `pending` receipt needs another poll. Only `saved` confirms the new storage revision. |

**Each save replaces the entire selected snapshot.** Initialize all selected keys you want to keep. The host captures only selected values present at the requested session revision. An absent key drops out of the next save, and a save at revision zero can publish an empty set. Keys such as a transient `session_only` stay out of storage unless selected. Keep the session state stable until the request is acknowledged. The host rejects stale visits, mismatched bindings and revisions that it cannot observe exactly.

The transport can finish during pause. A callback that remains active during pause can poll the same live port. Ordinary gameplay callbacks such as the example's `_process` resume polling when gameplay resumes. A scene change or exit can retire the behavior before it sees the result. Check `record.progress.initial` and `record.progress.receipts` in the host run result for the initial inspection and terminal host receipts. A successful game process alone cannot confirm a save.

For `rejected`, check the error and inspect the slot. A competing write can invalidate this run's expected revision. For `unknown`, a timeout or a lost reply, the host may have committed the save. Inspect the slot before taking any further action. The port blocks further writes after an unknown result and never resends the request automatically. A successful save advances the revision used for later writes. A new run reads the updated values.

## Review and apply

A write starts with a fresh inspection and a reviewed proposal bound to the exact profile and current storage revision. The proposal contains the complete selected entries to publish; it does not confer permission to change another slot or filesystem location. In-process proposals are bound to the creating store and accepted once; a serialized copy does not carry that private authority. Apply rechecks the same storage state under the host lock. A stale revision is a conflict, even if the earlier proposal was valid.

The host uses an exclusive slot lock shared by cooperating writers, creates private 0600 lock/candidate files, syncs a new bounded candidate beside the committed record and publishes it by rename only after validation and final pre-commit checks. It rechecks physical file/namespace identities and observed external edits; this is not a claim of an adversarial multi-user filesystem sandbox. The host syncs the containing directory and reads back the committed candidate before a normal receipt. It must not truncate the committed file to start a save. An interrupted or malformed candidate is evidence for recovery, not permission to replace the last committed record.

Cancellation before publication has no committed save effect. The final cancellation check and synchronous rename share one publication boundary. Once publication succeeds, a late cancellation through receipt cleanup returns an unknown outcome; it cannot relabel the committed save as unapplied. If the caller loses the response around publication, the result is unknown; inspect the current revision/receipt before deciding whether a new proposal is necessary. Do not blindly resend an old write.

The storage tests establish their tested process-interruption and concurrency boundaries. Atomic replacement and a successful receipt are not claims of power-loss durability on every filesystem or platform.

## Diagnostics and recovery

| Observed state or outcome | Meaning | Required behavior |
| --- | --- | --- |
| Missing | No committed save for this identity | Report absence; keep reads side-effect free |
| `ready` | Exact compatible identity and validated whitelisted values | Expose a detached bounded result and its revision |
| Corrupt | Invalid bytes, malformed envelope, invalid values or exceeded limits | Preserve bytes; reject a normal write |
| Foreign | Envelope belongs to another game, assembly or slot | Preserve it; do not adopt or overwrite it |
| Incompatible | Version or selected-key contract does not match | Report the incompatibility; require an explicit future migration/branch decision |
| `busy` | A lock prevents a normal read or save | Request a recovery review. A live or unverified owner keeps the slot blocked. |
| Interrupted | A pending candidate without a confirmed owning operation remains | Preserve the files. This candidate cannot be applied. |
| Conflict | Committed revision changed since review | Reject the stale apply; inspect and review again |
| Unknown publication | Rename may have succeeded but no normal receipt is confirmed | Reread the exact slot; never replay the dispatched proposal |
| Operation failure | Unsafe path, unreadable storage or unsupported host failure | Return a diagnostic; never fall back to author data or another save |

### Recover an interrupted save

Use this workflow when a local save was interrupted and **Inspect** returns `busy`. Close the game and use the same profile and persistent player data directory as the affected run. Save the review outside the slot, in a private file.

```sh
node scripts/game-progress.mjs --command review-recovery \
  --profile /absolute/profile.json --data-root /absolute/player-data \
  > /absolute/private/recovery.json
```

For a Studio preview slot, [review and confirm in the editor](EDITOR_PROGRESS.md#recover-an-interrupted-playtest-save). The commands here use the selected CLI data root.

Read `review.recoverable`, `reason`, `action`, `commitId`, `generation` and `revision` before deciding. Review alone leaves the slot unchanged. The normal game and storage read stay blocked until recovery completes.

| Decision | What an explicit apply does |
| --- | --- |
| `publish` | The previous revision is unchanged and the complete pending save matches the transaction. Replace the previous file with those exact bytes. |
| `acknowledge` | The exact candidate is already in place. Confirm it and release the verified lock. The file, revision and generation stay unchanged. |
| `recoverable: false` | Stop. The slot may be active, the proof may be incomplete, or no recovery may be needed. Preserve the files. |

Only if you accept the proposed action, use the complete review file once. Inspect the slot again before relaunching.

```sh
node scripts/game-progress.mjs --command apply-recovery \
  --profile /absolute/profile.json --data-root /absolute/player-data \
  --review /absolute/private/recovery.json
node scripts/game-progress.mjs --command inspect \
  --profile /absolute/profile.json --data-root /absolute/player-data
```

A successful receipt has `outcome: "recovered"`. Compare the inspected revision and generation with the review. For an unknown outcome, inspect first. If still blocked, obtain a fresh review. A rename may already have succeeded. Never replay a save to resolve an uncertain reply.

The Node API uses `const review = await store.reviewRecovery({ signal })` followed by `store.applyRecovery({ review, signal })` only after an explicit decision. Apply consumes a local review once. The CLI reconstructs a fresh review and requires an exact match with the supplied document before applying. Cancellation before a change preserves the files. Loss of confirmation after a change reports `unknown`.

This route covers cooperating local Linux hosts with `/usr/bin/flock`. The writer holds the kernel lock on its open descriptor. After syncing the candidate, it records a checksummed transaction bound to the directory, lock, original bytes, candidate and exact profile. Recovery must acquire exclusive ownership and verify the files again. File age and process IDs never decide ownership. Earlier locks, unsealed saves, unrelated pending files, changed profiles and unavailable locking support remain protected. Hosts without this facility can still save normally. Keep private player data on a trusted local filesystem.

## CLI

The CLI uses the same pure profile/envelope service and Node store as other hosts. It accepts an explicit profile and host/user-selected data root, rather than deriving authority from a working directory or output artifact. The commands below are the current source interface, with independent process and failure-path acceptance in this slice.

With absolute profile and entries files prepared, the local CLI sequence is:

```sh
node scripts/game-progress.mjs --command inspect \
  --profile /absolute/profile.json --data-root /absolute/player-data
node scripts/game-progress.mjs --command review \
  --profile /absolute/profile.json --data-root /absolute/player-data \
  --entries /absolute/entries.json --expected-revision missing \
  > /absolute/review.json
node scripts/game-progress.mjs --command apply \
  --profile /absolute/profile.json --data-root /absolute/player-data \
  --review /absolute/review.json
node scripts/game-progress.mjs --command inspect \
  --profile /absolute/profile.json --data-root /absolute/player-data
```

The entries file is an array, for example `[{"key":"best_score","value":3}]`. Use `missing` only when the slot is absent; an existing ready save needs its exact `sha256:…` inspection revision. Omitting `--data-root` uses the application data root. An explicit root must be an absolute normalized physical directory path, with no symlink ancestors.

Inspect returns `{ok:true,snapshot}`; review returns `{ok:true,proposal}` without creating a save. Keep that complete review result for apply. The local CLI is a trusted publication port: apply validates the external JSON, reconstructs a fresh local proposal against current bytes, requires exact agreement with the reviewed data, then invokes the same locked CAS store. The JSON file is not an unforgeable apply token. Successful publication returns `status:"saved"`; an uncertain post-publication result returns `status:"unknown"`, `game_progress_apply_unknown` and a nonzero exit code. Inspect and compare the current revision against `proposal.next.revision` before deciding on a fresh review.

An isolated acceptance run must use a fresh temporary data root. One actual process reviews and applies a save, exits, and a separate process reads the same root. Counterexamples retain the before/after bytes for missing, corrupt, foreign, incompatible, stale-review, concurrent and interrupted storage. This proves the storage boundary; it does not prove a Godot runtime continued gameplay.

## Lese read scope

The independent `game-progress` scope exposes six working-tree operations under `studio.progress.read`. The [Lese guide](LESELANG_CONTROL.md#game-progress-read-scope) shows how to check the exact revision from a Godot save receipt.

| Operation | Result |
| --- | --- |
| `studio.progress.summary()` | Identity, storage status, revision, generation, key count and diagnostics |
| `studio.progress.keys.page(offset)` | A bounded page of keys from a ready save |
| `studio.progress.value.read(key)` | One typed scalar encoded as JSON, or no value if the key is absent from a ready save |
| `studio.progress.recovery.review()` | Read the proposed action, commit identity, generation and candidate digest. No pending values or write authority. |
| `studio.progress.transfer.export_plan()` | Selected names, byte count, source revision and expected transfer digest. No output is created. |
| `studio.progress.transfer.import_plan(transfer_revision)` | Compare the explicitly bound file with this slot. Return an action and the key names affected. |

[Using both plans](LESELANG_CONTROL.md#review-a-progress-transfer) requires a trusted profile. Only the host can select an incoming file.

The Lese scalar limit of 4096 UTF-8 bytes includes the result wrapper and JSON escaping. Some valid stored strings exceed that limit when encoded. The operation rejects oversized results without truncating the value.

The catalog is available through `node scripts/leselang.mjs --scope game-progress --progress-profile /absolute/profile.json --data-root /absolute/player-data --catalog`. Programs use the same arguments with `--source /absolute/program.lese` in place of `--catalog`; `--expected-revision` can pin an exact save revision or `missing`. Every run binds the exact four-field identity and inspection revision; `null` alone means a missing save. A host may explicitly select `busy` or `interrupted` with a null revision for [read-only review](LESELANG_CONTROL.md#read-an-interrupted-save-decision).

A caller needs the explicit read capability and host-provided profile/root binding. The local document service exposes these reads only when trusted startup options supply `gameProgress: {profile, dataRoot?}`; ordinary editor startup has no such binding or grant. The independent CLI supplies its explicit profile/root selection. The CLI accepts an optional transfer for review. A program cannot acquire a filesystem path, choose another store, write a value, apply a proposal, remove a lock or run recovery through a read operation.

The saved-World catalogue and task-read catalogue keep their existing scopes. The six progress reads grant no author or runtime control. Real VM acceptance must include allowed and denied reads, unknown operations, strict arguments and cancellation where supported by the host.

### When both checkpoint shortcuts stop working

Review the assembly's [key changes](PROJECT_ASSEMBLY.md#check-what-a-layout-changes). In Sky Crossing, adding `KeyS` as a secondary key for `pause` interferes with saving even though the save action itself is unchanged. Continuing also becomes unavailable. Follow the build warning to the conflicting key, assign a free key and review the same target again. These checks apply to the recognized checkpoint starter. Changing a layout does not change the slot, profile or stored progress.

## Evidence boundary

[Interrupted-save verification](test-results/game-progress-recovery/README.md) covers both sides of the rename, a fresh hosted game process, the native Lese worker and the limits of the Linux storage tests.

The [storage acceptance record](test-results/game-progress-storage/README.md) and [storage results](test-results/game-progress-storage/verification.json) cover the contract, local store, independent CLI and read control. That run included seventeen CLI calls, seven Rust VM reads and an actual SIGKILL after candidate sync. The ten-file suite passed 140 tests without skips.

The [runtime acceptance record](test-results/game-progress-runtime/README.md) and [runtime results](test-results/game-progress-runtime/verification.json) cover a separate authored Godot fixture, save receipts, relaunch, relocation of the frozen build and independent Lese queries. That original fixture did not exercise recovery or the Crystal Courtyard menu. These runs do not establish a complete World checkpoint, an installed Studio workflow or standalone game storage.

The [Crystal Courtyard run](test-results/topdown-progress/README.md) covers New Game, explicit save, Continue, uncollected and already collected crystals, health, gate restoration, conflict and invalid game values. It exercises the hosted in-game UI on a private Linux display.

See the [portable storage contract](../engine/game-progress.mjs), [runtime selection](../engine/game-progress-runtime.mjs), [Node store](../scripts/adapters/node-game-progress.mjs), [runtime service](../scripts/lib/game-progress-runtime-service.mjs), [Godot port](../scripts/backends/godot4/progress-runtime.gd), [storage CLI](../scripts/game-progress.mjs), [Lese operations](../engine/leselang-progress-control.mjs) and [Lese service](../scripts/lib/leselang-progress-service.mjs).
