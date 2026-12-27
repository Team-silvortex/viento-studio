# LeseLang 0.5.1 in Viento Studio

Verified on Linux x86_64 on 26 December 2026. The [control guide](../../LESELANG_CONTROL.md#diagnose-a-lese-program) covers author use. The [machine record](verification.json) identifies the source, worker, app and test results.

## What changed

The desktop and repository use the [registered 0.5.1 release](https://github.com/Team-silvortex/leselang/blob/7e864cd7b05cdbe26a2fa516f19ab72f2d561539/project/version.json). Its implementation is [8452f423](https://github.com/Team-silvortex/leselang/tree/8452f423459db66140f47a055ff5073d23055693). The source and release registration are separate commits. All 39 shipped JavaScript modules matched the official SDK build. The [manifest](../../../scripts/vendor/leselang/provenance.json) records 45 inputs and the release file separately.

Studio still selects a native Rust worker by revision. Two independent local builds produced the same executable hash. The worker uses protocol 4. Studio requests compiler diagnostics v2 from the matching cache installation. An explicit executable keeps the basic protocol 4 request. The earlier 0.2.3 worker returned the same World summary when selected explicitly. All nine browser steps also passed with this override. The console displayed the SDK version, kept the custom worker revision unknown and reported a generic failure for an invalid operation without inventing a text range. The [historical manifest](provenance-0.2.3.json) preserves the original bytes for the earlier physics observation.

The SDK includes the JavaScript entry for WebAssembly. These checks use the native worker. The desktop package contains neither the worker binary nor a browser Lese VM. This change keeps process execution, operation permissions and approval of writes with the host.

## Author checks

| Entry | Observed behavior |
| --- | --- |
| Command line | The 32-operation World catalog returned a typed summary. The fixture's ten files stayed byte-identical. The unknown operation selected `studio.world.absent` and the type error selected `"bad"` for the integer parameter `offset`. |
| [Control panel](compile-zh.png) | Chrome 159 exercised the World, Film, Film motion and Menu scopes. After Unicode text, the diagnostic selected bytes `[40, 59)` and UTF-16 units `[36, 55)`. A failed compile published no proposal. All three languages fit a 390 px viewport. |
| Proposal review | One explicit application changed the reviewed token from 100 to 125 in the synthetic character document. The byte order mark, CRLF endings and other files survived. A dirty ordinary document blocked the control requests. |
| [Source editor](language-conflict.png) | A verified format suggestion supplied draft text. Passing it as a save ticket failed. A separate review was followed by an external edit. The old ticket failed with `workspace_source_changed`. Both the newer disk bytes and unsaved draft survived. The browser showed the conflict with the comparison action. Godot language access stayed read-only. |
| Game tasks | Short fresh runs of Crystal Courtyard and Sky Crossing used the 0.5.1 worker. `studio.task.playtest` matched the running and finished jobs, all queues drained and 134 author files and 293 frozen files stayed unchanged. The [two 30-minute runs](../project-playtest/README.md) used the preceding worker. The 0.5.1 checks had a 25-second target for each game. |

A separate [five-session check](../../../scripts/tests/project-playtest-limits-smoke.mjs) used the same 0.5.1 worker. One editor cancellation produced an incomplete observation for the same session in Lese. The steady probe completed 300 publications and 4,200 state changes. A same-tick loop reached the event limit, the ordinary finite run reached its state limit and the stalled playtest timed out as expected. The author and frozen inventories remained unchanged. See the [test setup](../../TESTING.md#extended-godot-playtests).

## Local desktop

The first candidate loaded the fixture from the Library and ran `studio.world.summary()` with all ten files unchanged. The Linux WebKitGTK theme painted a light native surface behind light menu labels. The console now draws both select controls with the editor background. Chrome recorded both labels, menu indicators and foreground and surface colors for English, Japanese and Simplified Chinese.

The rebuilt Linux AppImage is a local working-tree build. The Studio version remains 0.4.2. All 1,357 runtime files matched their prepared contents and the packaged application source matched the repository. The previous package and install record were retained together. The revised candidate ran a World summary and switched to Film for a read-only episode query.

The installed desktop entry opened the [compatibility fixture](../../../scripts/tests/fixtures/predecessor/v3.json) from the Library in two isolated sessions. Each used a private display, configuration and application cache with a copy of the verified worker. No worker override was set.

1. The control panel displayed **LeseLang SDK 0.5.1**. For [an unknown operation](installed-compile.png) following `雪🚉`, replacing only the selected name with `studio.world.summary` allowed the same draft to run. The [type mismatch](installed-type.png) selected the whole string literal. Typing `0` in its place [completed the read](installed-repaired.png).
2. With an unsaved control draft, closing the editor produced a [confirmation](installed-prompt.png). **Keep editing** preserved the [original text and selection](installed-resumed.png). Restoring the example allowed the editor and Library to close normally. The two sessions left all ten fixture files unchanged.

The packaged Node 24.20.0 executable matched the installed AppImage byte for byte. Running the packaged CLI without any worker override against the normal local cache reproduced both diagnostic spans from the source CLI on Node 24.21.0. The original summary and both repaired calls returned verified results. Repeating tool preparation reused the installed worker and left its receipt and executable unchanged.

## Checks

[380 focused checks](focused.tap.gz) and [21 additional integration checks](interfaces.tap.gz) passed without skips. They covered all native Lese test files, the World reader, TypeScript, rust-analyzer, clangd, the Godot project HTTP adapter, draft and batch handling, grants, cancellation and the distinction between source ranges and reason-only failures.

The [application regression](application.tap.gz) ran 1,046 test files with the registered worker available for native tests. Of 11,599 tests, 10,928 passed, 671 were skipped and none failed or were cancelled. The count includes overlapping focused tests. Optional checks for Godot, mobile, archives, Bevy and other independent runtimes require their own tooling. The focused Godot probes above ran separately. The application check also verified the API contract, Studio version and syntax of 2,282 JavaScript files.

An earlier concurrent build and application check stopped on a termination signal. That partial run exposed an older observation pointing to a mutable SDK manifest. Retaining the [original bytes](provenance-0.2.3.json) fixed the evidence reference. Only completed runs contribute to the totals.

To repeat the focused checks on Linux, [prepare the worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) and the Studio core. Set `VIENTO_TEST_TYPESCRIPT` to the TypeScript library and `VIENTO_TEST_RUST_ANALYZER` and `VIENTO_TEST_CLANGD` to the respective executables. The two browser probes use Chrome and disposable projects.

```bash
unset VIENTO_LESELANG_WORKER
export VIENTO_LESELANG_TEST_WORKER="$(node --input-type=module -e 'import { getLeselangTool } from "./scripts/lib/leselang-tool.mjs"; const t = await getLeselangTool(); if (!t.available) process.exit(1); console.log(t.executable)')"
export VIENTO_TYPESCRIPT_LIB="$VIENTO_TEST_TYPESCRIPT"
node --test --test-concurrency=1 \
  scripts/tests/*leselang*.test.mjs scripts/tests/*-lese.test.mjs \
  scripts/tests/source-language{,-ports}.test.mjs \
  scripts/tests/godot-source-*.test.mjs scripts/tests/i18n-coverage.test.mjs
node --test --test-concurrency=1 scripts/tests/{source-folder,world-read-services,godot-preview-http}.test.mjs
node scripts/tests/leselang-control-smoke.mjs
node scripts/tests/source-language-smoke.mjs
npm run check -- --app-only
```

The integration checks exercise existing author and task controls. They make no claim about remote deployment, browser VM parity, other desktop platforms or mobile delivery.
