# Choosing a short test loop

Local Linux working tree, Node 24.21.0, 2026-12-27. [Selection record](checks.json) · [Panel recheck](panel-recheck.json) · [Test guide](../../TESTING.md#choose-related-tests).

The test planner reads source references and feature evidence from the function atlas. A shared dialog fixture can make a small UI edit reach hundreds of test files through imports. Focused selection takes explicitly linked tests first and falls back to the nearest importing suites for each remaining input. Use the default wider selection to find indirect effects.

## Reproduce the example

Run from the repository root with the [test dependencies](../../TESTING.md#application-checks) available. Drop `--run` to inspect the plan without executing tests.

```sh
node scripts/tests/related.mjs --focus --run engine/progress-profile-plan.mjs web/modules/leselang-console-input.js web/modules/app-project-progress.js
```

At the recorded atlas revision, seven suites covered the three inputs. All 168 tests passed with no skips. Five smoke entries were reported separately and left to their own workflows. The selection and ordered test titles were identical after the run-panel refactor. The same command reported 87.62 seconds initially and 14.50 seconds on recheck for the test runner. Machine load and test data affect these observations. The list may change as evidence and imports evolve.

Four planner fixtures and a separate 135-test regression checked imports, references, evidence, missing paths and the module graph. An early selection through the shared harness was too broad. Its reach stays visible in the full plan. The tool runs only existing top-level application suites and never executes commands found in documentation or the atlas.

A partial plan cannot establish release readiness. An input with no linked app tests remains visible and makes `--run` fail. A completely empty selection stops before invoking Node's default discovery.


## Limit a large working tree

```sh
node scripts/tests/related.mjs --changed --under engine/project-replay-scope.mjs --under web/modules/app-project-control.js --focus --run
```

In the [recorded checkout](selection.json), the two files selected ten suites. All 164 tests passed. A separate smoke check was listed. The six input and planner tests covered a temporary Git index, literal directory boundaries, staged and unstaged files, ignored paths, a deletion, a new name with whitespace and non-ASCII text, and unchanged index bytes. A first test environment could not start Git. The fixture passed with local child processes available. An empty filtered selection was also exercised on the real checkout. It stopped without starting the test runner.
