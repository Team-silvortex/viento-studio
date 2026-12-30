# LeseLang 0.5.2 in Viento Studio 0.4.7

30 December 2026 · Linux x86_64 · [Prepare the matching worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) · [Verification record](verification.json)

## Choose a worker

Open **Lese control** to check the bundled SDK version. Studio looks in a separate cache directory for each registered implementation. Preparing 0.5.2 leaves the 0.5.1 worker available to earlier builds. If you set `VIENTO_LESELANG_WORKER`, the override takes precedence. Remove it to use the registered revision.

The [release registration](https://github.com/Team-silvortex/leselang/blob/a39eaab423245a55cec7c47c9a933754d54819f8/project/version.json) points to [18e6d83c](https://github.com/Team-silvortex/leselang/tree/18e6d83c0eacebb96969839f1cd5e781ce6d22a5). That implementation still carries the preceding release index. Building from the named implementation produced all 39 SDK modules. Twelve changed relative to the [previous manifest](provenance-0.5.1.json). The [current manifest](../../../scripts/vendor/leselang/provenance.json) identifies every input and output. The catalog and the four prompts share a [version constant](../../../engine/leselang-version.mjs) with no imports.

Two offline builds produced the same worker. The [isolated receipt](worker-receipt.json) and [local cache receipt](cache-receipt.json) differ only in their preparation times. The [discovery check](discovery.json) found the registered worker without an override and verified reuse. The [worker capabilities](worker-capabilities.json) still declare scalar protocol 4. Studio uses the native operation host and diagnostic format v2 for the registered revision. Importing the SDK's WebAssembly entry does not run a browser VM.

## What an author sees

| Surface | Observed behavior |
| --- | --- |
| [Console](control.json) | After Chinese text and an emoji, the [compiler selection](compile-zh.png) covered `studio.world.absent` at UTF-8 bytes [40, 59) and UTF-16 units [36, 55). An explicit application changed a single value from 100 to 125. The byte order mark, CRLF endings and other files were preserved. An unsaved document blocked the next control attempt. |
| [Staged CLI](cli.json) | The catalog returned 32 World operations. The same submitted text selected the same error. The type error selected `"bad"`. Film reads accepted the current revision and refused a stale one. All ten fixture files were unchanged after every call. The initial default-scope option error is recorded separately. |
| [Source editor](source.json) | A format request made a draft. A later change on disk invalidated the reviewed save. [The draft remained visible](language-conflict.png) with its unsaved indicator. A separate save and undo restored the original bytes. |
| [Assistant](assistant.json) | The pinned worker allowed one pre-dispatch correction in the property example. With the same executable selected manually, the author had to ask again. An incomplete reply produced no automatic retry. The private desktop service used a local fixture and kept its request ceiling across reload. |
| [Field handback](paused-ja.png) | At 320 × 640 the Japanese editor kept Code and Title under author control. The rule resumed on the edited draft. One synthetic request led to 27 local checks and one explicit save across the full visit. Reusing template rules on another document took 18 local checks, two template saves and three document saves without a model request. |

## Browser timing

[Two diagnostic copies](viewport.json) separated a navigation problem from a data change. In 20 of 24 transitions to a narrow window, a [first hit test](walk-field-rule.log.gz) was too early in the resize cycle. In 16 of 20 returns to a wide window, the original Source coordinates no longer reached the button. The [failed comparison](final-template-rules.log.gz) happened before that save. These samples describe one session.

The browser driver now waits for the resized layout to paint and verifies the viewport before measuring a click. The field exercise checks the collapsed sidebar, pause, retained selections and focus. The template exercise checks the previous sidebar choice and waits for the source control before comparing exact text. Each click still has one press and one release. The seven recorded browser runs all passed with this driver.

## Checks

The [focused suite](focused.tap.gz) passed 699 checks in 63 files with the real Rust worker available. It included grant denial, cancellation, revision conflicts, language services and source preservation. A [prompt mismatch](prompt-red.tap.gz) was [corrected](prompt-green.tap.gz). The [two module boundary failures](boundaries-red.tap.gz) led to a [check that the shared version has no dependencies](boundaries-green.tap.gz). The subsequent browser timing changes affected three test files only. The [numbered application report](../release-0.4.7/README.md#drafts-and-lese) identifies the final inputs.

To reproduce, use the [SDK build instructions](../../../scripts/vendor/leselang/README.md#reproduce-the-package) and [native preparation guide](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool). Use an isolated home with its own versioned worker. Configure `VIENTO_TEST_TYPESCRIPT`, `VIENTO_TEST_RUST_ANALYZER`, `VIENTO_TEST_CLANGD`, `VIENTO_TEST_ARCHIVE_BINARY` and `VIENTO_MOBILE_STORE_BIN` for the optional integrations. The verification record lists the exact test files.

```bash
unset VIENTO_LESELANG_WORKER
export VIENTO_LESELANG_TEST_WORKER="$(node --input-type=module -e 'import { getLeselangTool } from "./scripts/lib/leselang-tool.mjs"; const tool = await getLeselangTool(); if (!tool.available) process.exit(1); console.log(tool.executable)')"
export VIENTO_TYPESCRIPT_LIB="$VIENTO_TEST_TYPESCRIPT"
node --test --test-concurrency=1 \
  scripts/tests/*leselang*.test.mjs scripts/tests/*-lese.test.mjs \
  scripts/tests/{desktop-assistant,game-progress-host,godot-preview-http,i18n-coverage}.test.mjs \
  scripts/tests/{project-progress-recovery,project-progress-transfer,source-folder}.test.mjs \
  scripts/tests/{source-language,source-language-ports,world-property-readability,world-read-services}.test.mjs \
  scripts/tests/godot-source-*.test.mjs
node scripts/tests/leselang-control-smoke.mjs /path/to/chrome
node scripts/tests/source-language-smoke.mjs /path/to/chrome
for visit in assistant assistant-desktop workload field-rule template-rules; do
  node "scripts/tests/leselang-$visit-smoke.mjs" /path/to/chrome
done
VIENTO_HARNESS_DRIVER=pinned node scripts/tests/leselang-harness-smoke.mjs /path/to/chrome
VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER" VIENTO_HARNESS_DRIVER=unversioned \
  node scripts/tests/leselang-harness-smoke.mjs /path/to/chrome
```

The staged source test used the prepared desktop sidecar and `VIENTO_TEST_DESKTOP_RUNTIME`. The plain command above uses the checkout. No paid model, system menu upgrade, mobile installation or cross-project acceptance is claimed.
