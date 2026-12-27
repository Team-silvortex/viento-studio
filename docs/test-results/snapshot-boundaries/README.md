# Snapshot ownership and cold host checks

[Extension guide](../../ARCHITECTURE.md#snapshot-and-capture-ownership) · [Check selection](../../TESTING.md#choose-related-tests) · [Machine-readable results](checks.json)

## Dependency changes

The original build reader imported the World query host. Via object actions that host could load the execution registry, whose adapters imported file helpers from the build reader. Following literal dynamic imports as well as static imports and re-exports showed one mutually dependent group of **63 files**. The updated graph has no such group.

The scan covered repository-local JavaScript in `engine`, `web`, `scripts`, `desktop` and `mobile`, with the [test selector's exclusions](../../../scripts/tests/related.mjs). Of 2,486 final files, 1,002 were outside the test tree. Edges into external packages, computed names, standalone scripts outside those roots and other languages are outside this comparison. The [boundary tests](../../../scripts/tests/snapshot-boundaries.test.mjs) check the specific paths that caused the coupling.

## Actual startup

Each row was imported in a separate Node v24.21.0 process on Linux. A synchronous module load hook observed distinct local module URLs during import, including the entry. It passed every request to the normal loader. Core readiness was read after detaching the observer. The middle column isolates the effect of moving 29 read-only consumers to the World snapshot reader.

| Imported entry | Before | After World split | After capture split | Core ready after final import |
| --- | ---: | ---: | ---: | --- |
| Build snapshot | 121 | 112 | 11 | No |
| Godot audio | 130 | 121 | 52 | No |
| Godot adapter | 208 | 199 | 164 | No |
| Bevy adapter | 142 | 133 | 71 | No |
| Bevy Rust adapter | 128 | 119 | 34 | No |
| Execution registry | 215 | 206 | 174 | No |
| Tool lookup | 216 | 207 | 175 | No |
| World query entry | 47 | 48 | 48 | No |
| Scene audio directory | 52 | 37 | 37 | Yes |

The World query entry keeps the previous exports and adds a separate reader. The audio directory uses a native validator. A valid build still needs the planning code. These are counts of modules loaded for an individual import. They do not measure wall time, memory savings or the total startup cost of the desktop app.

The first attempt redirected imports inside the generators. Two tests detected changed historical Godot fingerprints. That variant was discarded. All files in `scripts/backends` were then compared with their original bytes. The same 32 suites gave 217 passes and 16 environment-dependent skips on each side of the split. The 84-file run below includes those suites with local engines enabled.

## Behavioral checks

- The six example directories containing a workspace were copied once. World, CLI, projection, action, location and stale-revision observations were repeated against those copies. All 140 result digests matched before the change, after the World split and after the command and restoration fixes. The same 201 tests across 15 files also passed before and after the World split.
- Four deterministic tests reproduced late changes to the caller's scene or draft on the earlier code. The [updated draft checks](../../../scripts/tests/scene-draft-preview.test.mjs) require matching content and revision during a delayed digest, capture after validation, a queued draft and a queued saved preview. The 70-file editor and service run passed 756 checks.
- Removing implicit initialization exposed three World commands that had depended on unrelated file imports to load the core. Their [creation and recovery run](checks.json) passed 183 checks after the host change. The [CLI regression](../../../scripts/tests/world-declaration-cli.test.mjs) starts a fresh process for each call. Preview leaves the files untouched, apply preserves the exact input text, reopening finds the expected revision and replaying a stale request cannot change it.
- The cold reader initially rejected all three valid retained plans. [Reopen checks](../../../scripts/tests/helpers/reopen-build.mjs) now exercise actual captured audio, animation and game plans with a minimal build record, after removing the disposable author directory. They verify backend mismatch handling and plan equality. The combined CLI and boundary run passed all 14 checks.
- The 84-file run passed **834 checks** with no skips, using real local Godot, Bevy, the Rust toolchain and LeseLang 0.5.1. These groups overlap. Do not add their counts.

The first application run used a disk-backed temporary directory. Nine interrupted-writer tests rejected it. They passed under a private `/tmp` directory. A separate reduced copy exposed 104 failures. Of these, 22 were missing historical or distribution inputs, 11 coincided with the temporary storage quota and 71 exercised native creation and recovery. The interruption fixture now creates its own disposable root under `/tmp` even when large test data live elsewhere. Its writer still checks the canonical path. Use the full checkout for the application gate.

```sh
node --test --test-concurrency=1 scripts/tests/snapshot-boundaries.test.mjs \
  scripts/tests/world-declaration-cli.test.mjs scripts/tests/scene-draft-preview.test.mjs
node scripts/tests/related.mjs --focus scripts/adapters/node-world-snapshot.mjs \
  scripts/adapters/node-build-capture.mjs engine/scene-draft-request.mjs
```

Run from the repository root with the [usual application prerequisites](../../TESTING.md). The cold probes use temporary copies of checked-in examples and a fresh Node process. No installed-program migration or release was performed.
