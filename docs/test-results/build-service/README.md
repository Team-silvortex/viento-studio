# Build request and task read split

Local working tree, Linux, Node 24.21.0 and the native LeseLang 0.5.1 worker, 2026-12-27. [Module guide](../../ARCHITECTURE.md#build-command-and-task-read-ownership) · [Measured results, compared inputs and source versions](checks.json).

## Checks

The host coordinator went from 823 to 621 lines. The host still owns the live job, locks, tool checks, start and cancel, progress claims and shutdown. The action contract, run validation, document routing and detached task views now have distinct tests.

- The same six files ran 93 tests before the split and 93 after it. The ordered top-level titles matched. The group covers the build host, retention, replay and Lese task access.
- The previous field table and the new contract produced the same result for 756 probes. There were 26 supported actions plus one unknown action. Each saw the bare action, each of 26 additional field names separately and one unknown field. The comparison covered field admission and diagnostics. Valid saved selections and combinations were tested separately.
- A 21-test group covered the new request and read modules, dependency direction and output paging. A reference poll reads neither log nor event contents. Comparing plans reads a single owner snapshot. Every read method rejects a closed host.
- All 320 tests in the expanded 32-file run passed with no skips, including real Lese task reads, cancellation, original source protection, assembly storage, runtime case suites and report ownership. The initial read fixture used the name `output` where the typed interface accepts `logs`. The fixture now checks both the accepted request and the rejected name.

## Repeat the focused checks

```sh
node --test --test-concurrency=1 scripts/tests/project-build-reads.test.mjs scripts/tests/project-build-request.test.mjs scripts/tests/project-module-boundaries.test.mjs scripts/tests/project-job-output.test.mjs
node --test --test-concurrency=1 scripts/tests/project-build-service.test.mjs \
  scripts/tests/leselang-task-control.test.mjs \
  scripts/tests/leselang-task-host.test.mjs \
  scripts/tests/leselang-task-service.test.mjs \
  scripts/tests/project-build-retention.test.mjs \
  scripts/tests/project-control-replay-service.test.mjs
```

Use the worker environment in [Testing](../../TESTING.md#checking-the-lese-version). Treat skipped worker tests as missing evidence. These local results do not establish native engine, device or installed-package coverage.
