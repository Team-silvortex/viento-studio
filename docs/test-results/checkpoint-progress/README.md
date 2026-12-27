# Sky Crossing saves between hosted runs

**Passed on 2026-12-27 local time** in the Linux x86_64 source editor after 0.4.2. This extension starts from the [second portable workspace](../portable-author-games/README.md). All author edits, interactive runs and interruptions used disposable copies.

[Import the updated game](Sky-Crossing-Checkpoint.viento.zip) · [Matching launch profile](checkpoint-profile.json) · [Authoring steps](../../SECOND_2D_GAME.md#add-optional-checkpoint-saves) · [Launch guide](../../GAME_PROGRESS.md#continue-sky-crossing)

The archive and profile have shorter names here. Their bytes match the original downloads in [the editor record](editor.json). The restored build's snapshot was `sha256:c16a0cc5ca39b658b93545ed9ffa9013d524e4f7cf2bdf081ec36b631866e7ff`. Other authoring runs create different binding and document identities. Pair the files from the same run.

## Authoring and verification

The [browser driver](../../../scripts/tests/checkpoint-progress-smoke.mjs) opened Studio, created a script and input map, reviewed and saved the existing assembly, linked the script, added a seventh behavior on Runner, downloaded the suggested profile, exported and reopened World review. Each step checked the changed files. The six earlier bindings survived. The reference panel fitted a 390-pixel viewport in English, Chinese and Japanese.

[The reference picker](checkpoint-reference.png) and the Rust LeseLang 0.5.1 VM selected the same saved course. `studio.behavior.checkpoint.plan` reported two missing actions before the input edit and two ready actions afterwards. The profile matched the browser download. Planning never opened a player slot.

The [native driver](../../../scripts/tests/checkpoint-progress-native-smoke.mjs) imported the original and revised archives through the desktop archive library, checked their differences and rebuilt the reviewed assembly. [The game record](verification.json) retains the build and tool identities, input sequence, state, receipts, VM reads and recovery decisions. Its 12 launches used separate Godot 4.7.2 audiofix1 processes.

| Launches | Observation |
| --- | --- |
| first, continue | Save before activation and Ctrl+S had no effect. A held S at the checkpoint saved once. Two attempts to Continue caused one return to X = 296. |
| fall, fresh, reopen | A fall and respawn raised the count to one. The second explicit save survived a new game at X = 120. The next Continue restored the count. |
| finish, conflict | A continued game reached [the finish](complete.png) without saving. A competing writer won the slot. [The old visit](conflict.png) received one rejection and could not overwrite it. |
| publish, acknowledge | A test writer was stopped after syncing the temporary record and separately after syncing the published directory. CLI and VM review agreed without changing the interrupted files. Explicit CLI recovery advanced each generation exactly once. New processes resumed after [publication](publish-restored.png) and [acknowledgement](acknowledge-restored.png). |
| invalid, mismatch, disabled | A fractional fall count, an extra health key in the granted profile and no host grant each produced zero save requests. The original course still played. |

| Continue on a new process | Save again after falling |
| --- | --- |
| ![Continue prompt in the game window](continue-prompt.png) | ![Active checkpoint and one saved fall](saved-fall.png) |

A separate [Crystal Courtyard rerun](crystal-verification.json.gz) used the shared window driver for ten launches and three Rust VM reads, including recovery. The [focused suite](focused.tap.gz) passed 451 tests in 34 files with no skips. It includes real VM denial, cancellation and stale reads, plus a Godot harness with controlled progress replies for remapping, input conflicts, pending, rejected and unknown results. These checks use private X11 displays, synthetic input and silent audio.

## Repeat the check

Use the project Node and Studio core prerequisites, Chrome, the pinned Lese worker, Godot, Python 3 with Pillow, Xvfb, xwininfo, X11 and XTest. Point `VIENTO_TEST_ARCHIVE_BINARY` at the compiled `workspace-archive` example from `src-tauri`. Use absolute tool paths. The two checkpoint drivers create their own output directories under a fresh private parent.

```sh
case_root=$(mktemp -d /tmp/viento-checkpoint-XXXXXXXX)
export VIENTO_GODOT_BIN="$GODOT"
export VIENTO_LESELANG_WORKER="$WORKER"
export VIENTO_LESELANG_TEST_WORKER="$WORKER"
export VIENTO_TEST_ARCHIVE_BINARY="$IMPORTER"
node scripts/tests/checkpoint-progress-smoke.mjs "$CHROME" "$case_root/editor"
node scripts/tests/checkpoint-progress-native-smoke.mjs "$case_root/editor" "$case_root/play"
node scripts/tests/topdown-progress-native-smoke.mjs "$case_root/courtyard" --recovery
```

## Earlier attempts and limits

An earlier editor run exposed a selection reset during assembly loading. The fix preserves the selected assembly while clearing the old profile. Earlier tests also caught obsolete catalog counts and a test syntax error. The focused count above is from a clean rerun. One [partial native attempt](interrupted-run.log.gz) ended with signal 15 under memory pressure during the second recovery path. It contributes no passing launches. After freeing temporary build output, the full run used a new empty directory.

The test interruptions target the disposable storage writer. They do not simulate power loss or prove another filesystem. The progress port still requires a trusted interactive host grant. The standard editor Run, exported Linux player, installed Studio and Bevy have no new save grant. The profile carries a checkpoint and fall count only. Author archives never receive the player slot.
