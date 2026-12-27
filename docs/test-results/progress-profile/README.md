# Playtest profile drafting

Linux source editor, Node 24.21.0, Chrome, Rust LeseLang 0.5.1 and the local Godot 4.7.2 audio-fix build. Captured on 2026-12-27. [Editor guide](../../EDITOR_PROGRESS.md#draft-a-profile-in-the-editor) · [Typed control](../../LESELANG_CONTROL.md#draft-a-playtest-profile) · [Checks and source fingerprints](checks.json) · [Original browser and task receipts](original.json.gz).

## Author workflow

The browser opened disposable copies of Sky Crossing and Crystal Courtyard, chose an assembly, built it and drafted a save profile. Each game produced the same profile through the form, a saved-assembly Lese query and the reference JSON. Duplicate fields blocked review. Selecting the JSON covered the full profile. English at 1,120 pixels, Japanese at 390 pixels and Simplified Chinese at 1,440 pixels had no recorded horizontal overflow.

For each game the test saved a checkpoint or collected state, cancelled the running game after the receipt, continued the saved state and launched an ordinary session. A separately changed slot rejected an old review with `game_progress_conflict`. Those expected cancellations and stale results remain visible in the eight task receipts. There were six game launches. The harness kept user projects and their save locations separate.

## Checks

Eight profile tests ran with the actual worker, including catalog availability, bad fields, cancellation, stale snapshots, a changed assembly and the CLI. The first attempt found a type mismatch with integer values from the VM. The host now checks the supported range before conversion and the planner validates the content version. All eight checks passed on rerun. The separate regression group passed 267 tests without skips.

The shared planner produces an ordinary profile description. Creating or selecting the description cannot authorize a game launch or edit a save. File import, slot inspection, transfer, recovery and game execution retain their own checks. This evidence covers local source builds and disposable fixtures.

## Repeat

Prepare the worker, archive helper, browser and Godot as described in [Testing](../../TESTING.md). Use fresh private evidence and save directories.

```sh
node --test scripts/tests/leselang-progress-profile.test.mjs
VIENTO_PREVIEW_PROFILE=1 VIENTO_PREVIEW_EVIDENCE="$work/profile" node scripts/tests/project-progress-preview-smoke.mjs
```
