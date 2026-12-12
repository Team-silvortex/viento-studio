# Workload audit evidence

[Audit and proposed order](../../reports/workload-architecture-2026-12-12.md) · [Matrix](matrix.json) · [Tool versions, arguments, source digests and attempts](verification.json)

12 December 2026, Linux x86_64, Node 24.21.0, Chrome 159, 0.3.5 working tree based on `66600f4496d755213e25ccc03ca13d3d68dd05d6`. The base commit alone cannot reproduce uncommitted work. Source digests cover selected files at review time.

| Check | What was observed | Boundary |
| --- | --- | --- |
| [Matrix driver](../../../scripts/tests/workload-architecture-smoke.mjs) | Six independent starter fixtures. One ordinary World object per fixture, HTML reading ZIP and author ZIP checked for source and identity, plus one chapter re-export after explicit Scene2D creation. Six real Rust VM summaries agreed with direct queries. | The driver constructs v3 workspaces, exercises preview and apply in temporary directories and removes them on completion. It checks ZIP entries in memory. No installed creation dialog, archive restore or engine execution. |
| [Dialog helper](../../../scripts/tests/helpers/workload-defaults.mjs) | Default projection and recipe choices using the real World and composition catalog. | Test DOM and injected read ports. Review stops before draft handoff. The driver records defaults without requiring a misleading choice to persist. |
| [Project requirements in Chrome](capabilities.json.gz) | 32 checks including a real Lese console read, a dirty drama template, delayed responses, profile changes and three languages at 390 px. | [Browser test](../../../scripts/tests/project-capabilities-smoke.mjs) uses an isolated local server. The delayed-response phase deliberately controls completion order. |
| [Composition in Chrome](composition.json.gz) | Seven recorded steps including a missing representation, future profile, normal drama Save and disabled export while inserting media. | [Browser test](../../../scripts/tests/studio-system-smoke.mjs) uses a separate workspace and a controlled boot override for the export-disabled phase. |
| [Focused test run](regressions.tap.gz) | 220 passed, zero failed, one skipped across 16 test files. | The native mobile storage example was unavailable. No mobile acceptance. The browser, matrix and TAP results remain separate. |

## Repeat

Use the pinned Rust worker recorded in [verification.json](verification.json). Run from the repository root with dependencies and the Studio core prepared. Use fresh temporary output directories.

```sh
export VIENTO_LESELANG_TEST_WORKER="$VIENTO_LESELANG_WORKER"
node scripts/tests/workload-architecture-smoke.mjs
VIENTO_PROJECT_CAPABILITIES_BROWSER_OUTPUT="$(mktemp -d)" node scripts/tests/project-capabilities-smoke.mjs
VIENTO_STUDIO_SYSTEM_OUTPUT="$(mktemp -d)" node scripts/tests/studio-system-smoke.mjs
```

With the worker variable absent, the matrix explicitly reports skipped VM reads. The arguments for the focused tests are under `attempts.base.args`. The completed browser tests used a temporary Chrome launcher with `--renderer-process-limit=1 --in-process-gpu --no-zygote --disable-extensions --disable-background-networking --disable-component-update`. Both drivers accept a browser executable as the first argument. The saved browser JSON includes screenshot references from temporary directories. This compact evidence set retains the measurements and checks, omitting the screenshots and browser profiles.

Four preliminary launches did not complete. Two hit the initial aggregate RSS guard. The single-process browser exited early and its waiting harness was stopped. The next attempt hit a proportional-memory guard. Only the final limited-renderer runs produced the accepted browser records. The final guard sampled the process tree with limits of 1150 MiB proportional memory and 2600 MiB aggregate RSS and stopped if system available memory fell below 2 GiB. These are test-run controls, not Studio performance guarantees.
