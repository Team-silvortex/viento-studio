# LeseLang 0.5.3 in Viento Studio 0.4.8

1 January 2027 · Linux x86_64 · [Release notes](../../RELEASE_0.4.8.md) · [Worker setup](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool)

## Choosing the right revision

The [registration](https://github.com/Team-silvortex/leselang/blob/6c95868683adb6801d395b7c00cdc4ba7758d003/project/version.json) points to [implementation 4bf946f7](https://github.com/Team-silvortex/leselang/tree/4bf946f7304e55247e1cd7b174502834cfd5a697). The implementation still carries the previous release index. Its package checks passed with `--candidate 0.5.3`. The [SDK manifest](../../../scripts/vendor/leselang/provenance.json) records the separate [registration bytes](registration.json), 45 build inputs and 39 JavaScript outputs. Eight output files changed from 0.5.2.

The [isolated build](worker-receipt.json) and [versioned cache build](cache-receipt.json) produced the same Rust worker bytes. Studio found the new revision without an override and reused it on the next preparation. The [worker capabilities](worker-capabilities.json) agree with 0.5.2 on scalar protocol 4. The adapter keeps one call per process.

## What the author sees

| Surface | Observation |
| --- | --- |
| [Control panel](control.json) | The [SDK label and error selection](compile-zh.png) show 0.5.3 and `studio.world.absent`. After Chinese text and an emoji, the highlighted range spans UTF-8 bytes [40, 59) and UTF-16 units [36, 55). One explicit application changed 100 to 125, preserving the UTF-8 signature, CRLF and all other files. A dirty document blocked another run. |
| [Source editor](source.json) | A later disk edit invalidated the reviewed save. The format draft remained visible. Undo and save restored the original bytes in a separate edit. |
| [Assistant and author review](assistant.json) | A dropped response led to an explicit read. Replay, takeover and cancellation used local fixtures. A live field rule used one synthetic reply, 27 local checks and one explicit save. Reusing template rules took 18 local checks and no model request. |
| [CLI](checkout-cli.json) | Both 0.5.2 and 0.5.3 hosts returned the same saved summary with either worker. The new catalog reported 32 default operations and seven separate object reads. A stale revision stopped the object query. All ten fixture files remained unchanged after each call. |

The cross-version comparison covers one saved summary. The old host came from Studio 0.4.7. Mixed pairs used an explicit executable. The new host requested compiler locations only for its registered worker. A manual selection of the same binary returned a generic diagnostic. The [staged CLI](staged-cli.json) repeated all 12 checks. Its [source editor](staged-source.json) also refused a stale save and kept the format draft. The runtime manifest matched the [desktop build](../release-0.4.8/runtime.json) before and after the visit. No external model service was contacted.

## Checks

All [720 focused cases](focused.tap.gz) passed across 63 files, including language services, permissions, source conflicts and cancellation. [Without a worker](without-worker.tap.gz), 52 passed and 53 skipped. Each skipped case [matched a pass](checks.json) in the focused run on the same inputs. An earlier interrupted run stopped after 304 passes and contributed no results to these totals.

[Rebuild the SDK](../../../scripts/vendor/leselang/README.md#reproduce-the-package) and [prepare the worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) from the same revision. For the following Linux checks use a disposable profile with the registered worker, local TypeScript, rust-analyzer, clangd and Chrome. The [tool settings](../../TESTING.md#checking-the-lese-version) distinguish the test selector from the runtime override.

```bash
unset VIENTO_LESELANG_WORKER
export VIENTO_LESELANG_TEST_WORKER="$(node --input-type=module -e 'import { getLeselangTool } from "./scripts/lib/leselang-tool.mjs"; const t = await getLeselangTool(); if (!t.available) process.exit(1); console.log(t.executable)')"
export VIENTO_TYPESCRIPT_LIB="$VIENTO_TEST_TYPESCRIPT"
node --test --test-concurrency=1 \
  scripts/tests/*leselang*.test.mjs scripts/tests/*-lese.test.mjs \
  scripts/tests/{desktop-assistant,game-progress-host,godot-preview-http,i18n-coverage}.test.mjs \
  scripts/tests/{project-progress-recovery,project-progress-transfer,source-folder}.test.mjs \
  scripts/tests/{source-language,source-language-ports,world-property-readability,world-read-services}.test.mjs \
  scripts/tests/godot-source-*.test.mjs
node scripts/tests/leselang-control-smoke.mjs /path/to/chrome
VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER" node scripts/tests/source-language-smoke.mjs /path/to/chrome
for visit in assistant assistant-desktop workload field-rule template-rules; do
  node "scripts/tests/leselang-$visit-smoke.mjs" /path/to/chrome
done
VIENTO_HARNESS_DRIVER=pinned node scripts/tests/leselang-harness-smoke.mjs /path/to/chrome
VIENTO_LESELANG_WORKER="$VIENTO_LESELANG_TEST_WORKER" VIENTO_HARNESS_DRIVER=unversioned node scripts/tests/leselang-harness-smoke.mjs /path/to/chrome
VIENTO_HARNESS_DRIVER=pinned VIENTO_HARNESS_LOST_REPLY=1 node scripts/tests/leselang-harness-smoke.mjs /path/to/chrome
```

The [named parameter test](../../../scripts/tests/leselang-service.test.mjs) passes four strings in a different order from their declaration. Each string uses 4,096 UTF-8 bytes. Changing the caller's copy immediately after submission left the original Unicode caption intact. No Studio operation was dispatched and no file changed.

See [the Studio verification record](../release-0.4.8/README.md) for the host and application checks. The browser desktop fixture uses a private HTTP session. It does not certify a system installation.
