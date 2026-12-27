# Build dialog and test iteration

Linux source snapshots, Node 24.21.0, 2026-12-27. [Checked counts, hashes and timings](checks.json) · [Module guide](../../STUDIO_MODULES.md#build-run-editors).

## Scope

The build controller went from 2,244 to 1,272 lines. The static dialog template, including all 211 IDs, was reconstructed from the separate panels and compared byte for byte. The split keeps the same markup order. A separate test checks that no run editor can import the build dispatcher, a sibling editor or the host transport.

The host and editor use the same position and contact calculations. The host validates the frozen plan and the complete observation. The editor checks the current input, case, scene, visit and exact sample identity. A stale draft or a contradictory verdict hides the result. Incomplete or ambiguous evidence cannot provide a navigation target. One new test initially confused an invalid observation with a contradictory verdict. The final cases check these outcomes independently.

## Observed times

The same 13 files ran in one Node process with the same 211 ordered test titles. All three runs passed without skips.

| State | Elapsed test time |
| --- | ---: |
| Original build dialog | 178.52 s |
| Separate panels and same query implementation | 167.23 s |
| Separate panels and updated dialog queries | 22.91 s |

The harness compiles one predicate per query. A single-result search stops at the first match. Multi-result searches preserve document order. No DOM node or state is cached across queries. The module loader reuses compiled code inside a test process and executes it separately in each dialog context.

- The 215 files using the dialog harness passed 3,615 tests with no skips, using separate test processes and a concurrency of one.
- The focused boundary, scope and physics review group passed 18 tests. Two additional selector tests checked mutation, grouped selection, early exit and isolation.
- [The related-test example](../related-tests/README.md) used a separate process per file and preserved the selected tests and results.

These are local observations under changing system load. They measure developer feedback time. Browser layout, native rendering performance and the installed application require their own checks.

## Repeat

```sh
node --test --test-isolation=none --test-reporter=tap --test-name-pattern=. scripts/tests/project-control-replay-ui.test.mjs \
  scripts/tests/project-physics-case-ui.test.mjs \
  scripts/tests/project-physics-case-documents-ui.test.mjs \
  scripts/tests/runtime-case-documents-ui.test.mjs \
  scripts/tests/runtime-case-ui.test.mjs \
  scripts/tests/runtime-case-report-ui.test.mjs \
  scripts/tests/project-physics-replay-ui.test.mjs \
  scripts/tests/project-physics-replay-documents-ui.test.mjs \
  scripts/tests/runtime-case-suite-ui.test.mjs \
  scripts/tests/scene-control-ui.test.mjs \
  scripts/tests/scene-instance-control-ui.test.mjs \
  scripts/tests/project-build-ui.test.mjs \
  scripts/tests/project-build-tabs.test.mjs
node --test --test-concurrency=1 scripts/tests/project-module-boundaries.test.mjs scripts/tests/project-replay-scope.test.mjs scripts/tests/project-physics2d-replay-case.test.mjs scripts/tests/dialog-selectors.test.mjs
```
