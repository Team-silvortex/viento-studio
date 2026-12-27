# Compare keyboard layouts and repair a conflicting key

Linux source editor, 2026-12-27. Chrome used the local editor entry point and the Rust Lese 0.5.1 worker. All projects below are disposable copies. [Verification index](checks.json) · [Focused regression](regression.json) · [CLI comparisons](cli.json)

## What changed for the author

Switch layouts in the [assembly editor](../../PROJECT_ASSEMBLY.md#check-what-a-layout-changes) and read the key differences before saving. The [console](../../LESELANG_CONTROL.md#select-or-unlink-an-assembly-input-map) uses the same comparison. A checkpoint action can lose its dedicated key even when its own key list stays unchanged.

| Saved project | Initial switch | Unlink | Restore | Preserved files |
| --- | --- | --- | --- | --- |
| [Crystal Courtyard](courtyard.json.gz) | Restart changes from T to R | Pause and restart become unbound | P and T are back | 86 of 86 |
| [Sky Crossing](checkpoint.json.gz) | Pause also takes S, disabling both checkpoint controls | Three actions become unbound | S and C have dedicated keys again | 55 of 55 |

Each game ran through two copies. In one, the form issued three inspections and three ordinary assembly saves. In the other, nine console examples made 16 calls, including three approved changes and a final conflict. The two routes presented the same text and wrote the same bytes at all three stages. Each completed copy was read back before a later, separate edit to the destination map. Both stale approvals returned 409 and preserved the external text.

The first five read-only programs for each game also ran via the CLI with no proposal grant. All ten returned exactly the console values. [Shared key](form-0.png) · [390 px in English](unlink-en.png) · [日本語](unlink-ja.png) · [中文](unlink-zh-CN.png)

## One warning, two repairs and a later writer

The [repair run](repair.json.gz) links the deliberately shared map before opening Sky Crossing. Plan review succeeded with one warning. The editor and `studio.task.diagnostic` agreed on the warning code, file, source version and exact range at `/actions/2/keys/1`. The selected S belongs to pause. The save action keeps its own S.

- In the original editor, replace the [selected literal](lese-selection.png) with `"KeyT"` and save once with a version check.
- In a second copy, ask the input-map console who uses S, preview a rebind of pause and approve it once. Both paths changed just that source file. **Review target again** selected the same assembly with its new World revision. The follow-up report referenced the preceding job. [The warning cleared](lese-rechecked.png) and `studio.task.diagnostic_changes` reported index 0 resolved.
- In a third copy the test held the real HTTP response after the single approved write had saved T. A separate writer changed T to Y. On receiving the unchanged successful reply the editor kept its old text and the later Y on disk. It closed the stale repair route and reported [a saved edit with a failed refresh](later-retained.png). No second write or plan followed.

## Reproduce

Set `VIENTO_LESELANG_WORKER` and `VIENTO_LESELANG_TEST_WORKER` to the verified 0.5.1 worker. Use the normal local Studio Core and Chrome test setup. Start with the disposable `lese-final` folder from [map creation](../input-map-creation/README.md) and a disposable import of the [checkpoint project](../checkpoint-progress/README.md) under `/tmp`. Use new destinations on each run.

```sh
out=$(mktemp -d /tmp/viento-layout-check.XXXXXXXX)
VIENTO_ASSEMBLY_INPUT_SOURCE="$courtyard" VIENTO_ASSEMBLY_INPUT_OUTPUT="$out/courtyard" \
  node scripts/tests/assembly-input-smoke.mjs
export VIENTO_CHECKPOINT_INPUT_SAMPLE="$out/shared"
VIENTO_CHECKPOINT_INPUT_SOURCE="$crossing" node scripts/tests/checkpoint-input-sample.mjs
VIENTO_ASSEMBLY_INPUT_SCENARIO=checkpoint VIENTO_ASSEMBLY_INPUT_SOURCE="$out/shared" \
  VIENTO_ASSEMBLY_INPUT_OUTPUT="$out/checkpoint" node scripts/tests/assembly-input-smoke.mjs
VIENTO_CHECKPOINT_REPAIR_OUTPUT="$out/repair" node scripts/tests/checkpoint-input-repair-smoke.mjs
```

The sample builder adds two files to a new copy of 53 files. To repeat the CLI check, take the first five programs and their named string inputs from `paths.lese.runs` in either browser report. Use the [assembly-input CLI example](../../LESELANG_CONTROL.md#select-or-unlink-an-assembly-input-map) with the corresponding `editor-final` folder. Compare the returned values, including each row's order, with `result.result.value` in the browser report.

## Failures retained and coverage limits

- The first driver duplicated the page offset already specified in the console program. A second fixture check omitted the workspace identity from the imported project's comparison. The corrected checks preserve it and compare every file. The repair driver also corrected an initially doubled digest prefix.
- The first real Lese repair saved the file but lost the review return. The accepted-source handoff now requires a valid single-use ticket, matching session, unchanged clean editor, exact source text and saved version. Interruption tests cover ownership changes after the read and after digest verification.
- One of 776 checks originally classified a request with identical map and assembly IDs as a version conflict. The corrected test distinguishes malformed identities from revisions that are stale. The full rerun passed.
- This comparison checks supported starter bindings in the saved plan only. The two samples had 15 and 7 other bindings outside that check. Unavailable references remain unknown. The repair run tests authoring and plan review. It makes no claim about an installed candidate, runtime persistence or a new game export.
