# Application and native regression record

Linux working tree, 2026-12-27. The application run used the local development checkout after the saved-key changes and animation test corrections. The optional groups ran on disposable copies during development. The core, application and optional groups were separate invocations. No installed application or individual release commit is certified by this record.

| Scope | Result |
| --- | --- |
| Application | 1,072 test files. 11,900 cases, 11,225 passed, 675 conditional skips. No failures, cancellations or pending tests. |
| Version, syntax and API | 0.4.2 version agreement, 2,396 JavaScript files and the API preflight passed. |
| Rust core | 425 passed, none ignored. |
| Optional checks | 675 skipped cases matched successful executions across 666 distinct titles. |
| Native groups | 14 groups used 222 distinct test files. 2,850 passes include repeated cases and tests already counted by the application. |

The [run ledger](checks.json) lists each group, files, counts, earlier failures and SHA-256 digests of the local raw logs. It also includes hashes of the seven missing captures and the local tools at review time. The review-time hashes do not pin every earlier invocation. The [optional check index](optional-matches.json.gz) maps each title to the groups that actually ran it. The matcher removes TAP ordinals and the skip directive. If three different tests have the same title, a single group must have at least three passing rows for that exact title. Rerunning a single case in three groups cannot fill that requirement. This comparison checks reported titles and counts. It cannot establish identical revisions across the different groups.

## What changed after failures

- The first language-server group could not start rust-analyzer. The repeat used the local VS Code distribution and passed the real symbol, diagnostic and cross-file navigation case.
- A native animation test used an artificial request count that produced an invalid request. The [corrected scripts](../input-map-creation/README.md) consume the real request budget and check the rejection. The window group passed 58/58.
- The first animation state group reported three failures. The rolling display kept only 38 of 78 event observations and 64 of 66 commands. The tests now compare the complete ordered event stream and the complete submitted commands, including adjacent limit cases. A source round trip expected protocol 9 after generating a protocol 10 state controller. The new check asserts the actual initial, event and completion origins both before relocation and after restoring the ZIP.
- A targeted repeat also exposed two errors in those assertions. The protocol 7 test now reads its supported event ledger. The source test checks the current adapter descriptor (0.50.0). All 146 state checks then passed. Production animation limits, the rolling window and old fixtures stayed unchanged.
- The main physics group left seven screen captures unconfigured. A separate run requested exactly the seven missing images on a private display. Each case passed and each output was present.

## Reproduce

Use the [test setup](../../TESTING.md) and Node 24.21.0 on Linux. Run `npm run core:test` and `npm run check -- --app-only` with private test paths. For the application pass the pinned native Lese 0.5.1 test worker was available, and engine-specific checks were conditional. Additional groups used a verified Godot 4.7.2 build with the audio shutdown fix, the Bevy hosts, the native core, offline Rust dependencies, temporary language workspaces and opt-in media tools. Only the prerequisites relevant to a given group are required.

With the corresponding environment present, take the paths from one group in `checks.json` and invoke `node --test --test-concurrency=1 --test-reporter=tap` with those paths. The capture repeat also uses `--test-name-pattern="window capture"`. Give every requested capture a separate writable output. Use disposable homes, private displays, loopback and an isolated sound configuration. Do not point a test at an author library.

This record covers the application and the listed opt-in groups. Desktop UI, game-session durations, portable artifacts, real hardware and installation are assessed independently. The [desktop rehearsal](../prepared-editor/README.md) records its own environment and limits.
