# Independent game-progress storage acceptance

Accepted **2026-12-07**, **0.3.5 working tree** based on `66600f4496d755213e25ccc03ca13d3d68dd05d6`. This is the first storage/control slice. **The game cross-launch progress/recovery gate remains open**: no generated-game Continue port, startup restore, graphical checkpoint control or executable recovery is implemented.

[Usage and storage contract](../../GAME_PROGRESS.md) · [Machine-readable result](verification.json) · [Raw workflow receipt](workflow.json.gz) · [Focused tests](focused-tests.tap)

## Executed scope

| Observation | Result |
| --- | --- |
| Related unit, boundary, service and HTTP contracts | **140 tests pass**, zero failure/cancellation/skip; ten actual test files and their hashes are listed in `verification.json` |
| Independent CLI processes | **17 calls**, including distinct inspect/review/apply/inspect processes, seven VM program processes, catalogue discovery and deliberate stale-revision failures |
| Actual native Lese worker | **7 verified reads**, each with one effect and no proposal: summary, key page, number/empty string/false/Unicode values and missing value |
| Persistent-store identity | Stable game/assembly UUIDs, explicit `main` slot, content version 1 and selected-key whitelist; generation 1 survives process exit |
| Filesystem publication | Progress outside author and build cache; exact byte SHA-256 revision, checksum, fresh commit UUID, `0600` file, exclusive cooperating-writer lock, file/directory sync, atomic rename and verified readback |
| Revision counterexamples | Old review cannot replay after saving; adding a UTF-8 BOM changes the byte revision and invalidates the old VM pin |
| Lost acknowledgement | An injected post-publication failure returns `unknown`; reread finds the exact committed revision, and the consumed proposal cannot dispatch again |
| Actual process interruption | A child is killed with **SIGKILL after candidate sync**. Its lock and temporary candidate remain byte-exact; read reports `busy`, recovery review says unavailable, and recovery application is rejected |
| Existing inputs | All **84 files** of the earlier GUI-authored game remain unchanged; all eleven asserted implementation/driver inputs match before, after and current bytes |

The profile's assembly UUID is explicitly selected from the retained earlier GUI author project. This establishes a useful real identity input; it does **not** mean that game reads the saved values. The storage workflow uses the [ordinary local CLI](../../../scripts/game-progress.mjs), [protected Node adapter](../../../scripts/adapters/node-game-progress.mjs), [pure contract](../../../engine/game-progress.mjs) and [independent Lese scope](../../../engine/leselang-progress-control.mjs). The actual progress data reside beneath an isolated temporary `XDG_DATA_HOME/io.viento.studio/game-progress/…` root, not in the repository or source project. Removing a private copy of the tested generated-source ZIP cache does not remove the saved progress. The original retained ZIP and author closure are preserved.

The focused tests additionally exercise corrupt/duplicate/invalid UTF-8 and over-budget files; valid foreign identity and incompatible content/keys; zero/false/empty/Unicode distinctions; concurrent independent writers; links and replaced file/namespace/lock ownership; timed cancellation before publication and during final receipt cleanup; single dispatch and unknown outcomes. They include actual native VM permission loss, cancellation, cross-scope refusal, non-ready reads, exact snapshot/revision checks and complete 4 KiB result admission. Tests are not added to the standalone workflow's VM/process counts or earlier application totals.

## Control and recovery boundaries

The saved-World registry stays at **32 operations (23 read / 6 pure / 3 propose)**. The existing three host-task reads remain independent. The new **three `game-progress` reads** require the separate `studio.progress.read` capability and a trusted single-profile/root binding. CLI input cannot mix World root/proposal options into this scope; HTTP catalogue queries accept only the exact identity union, never paths. `expectedRevision: null` means a confirmed missing slot and does not authorize an arbitrary damaged or locked save. Summary can diagnose non-ready data; keys and values require `ready`. Oversized JSON is refused whole, never truncated.

Ordinary document hosts grant no progress observation by default. An explicitly configured `options.gameProgress = {profile, dataRoot}` binds one store; a different slot identity is rejected before disk discovery. That factory binding and router argument/authentication boundaries are covered by the focused tests. The separate CLI and VM workflow is the actual process acceptance; no browser progress UI is claimed.

An unknown lock is not treated as stale based on age or PID. Orphan candidates and unknown owners are preserved. `reviewRecovery` only diagnoses; `applyRecovery` reports unavailable. A thrown test fault runs normal cleanup and is **not** a process-crash test; the dedicated SIGKILL case deliberately bypasses cleanup. Both types are recorded separately.

The default store is separate from author data and caches. A trusted explicit data-root override must select an appropriate physical external directory; the store does not infer the ownership of every arbitrary user-selected root. File/ancestor checks and locks protect against observed interference and cooperating writers, rather than an adversarial filesystem sandbox. No universal power-loss durability, Windows/macOS installation or physical-device result is asserted.

## Reproduce

Use a fresh `/tmp` output root and the already prepared pinned native worker. Nothing downloads or installs a toolchain:

```sh
VIENTO_LESELANG_WORKER=/absolute/path/to/pinned/leselang-agent-worker \
  node scripts/tests/game-progress-workflow-smoke.mjs /tmp/new-progress-acceptance
```

The accepted worker is `1122a926b1aa80973dc526dc17180d39ff1fa577`, SHA-256 `0608f20447730b932db2385640dad0aa768ee7f65c61c09dd62410210c757587`, carrier protocol **4**. The raw receipt records Node identity, all process arguments/stdout/stderr, complete VM reports, input hashes, file revisions and orphan-file hashes. [profile.json](profile.json) retains the exact synthetic accepted profile. The input game still resides in the preceding [full from-blank package](../full-blank-topdown/README.md); it is not copied again here.

The ten-file focused run uses the same cached executable through both `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER`; see the exact file list in `verification.json`. No whole-application, Godot or installed-candidate rerun is claimed. A first positive workflow run preceded the final late-cancellation fix; only the final `workflow-final2` receipt is accepted and retained, with no counts combined across runs.

## Retention and next step

This package retains one compressed raw workflow, a compact aggregate, TAP, input profile, independent review and checksum manifest. It does not copy player-data directories, crash residues, builds, old author files, caches, engine tools or worker binaries into the repository. The raw receipt records their precise identities and observations; `manifest.json` checks the retained package and excludes itself.

Next connect an opt-in game progress port and stable runtime data-root mapping. Loaded values must enter a new session through explicitly admitted semantics; old visit IDs, state revisions, event histories and runtime budgets must not be restored wholesale. Then implement an explicit safe recovery workflow and prove the actual game exit/relaunch behavior. Storage success alone cannot close that [contextual gate](../../FUNCTION_ATLAS_REVIEW.md).
