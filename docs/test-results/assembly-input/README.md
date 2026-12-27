# Select a keyboard layout in a saved assembly

Linux source editor, 2026-12-27. Two separate copies of the [alternate layout game](../input-map-creation/README.md) started with 86 files. One went through **Project assembly**. The other ran all seven **Assembly input map** examples in the Lese console with the real 0.5.1 Rust worker.

| Step | Form | Lese console | Checked change |
| --- | --- | --- | --- |
| Switch T to R | [Review](form-0.png) | [Review](lese-0.png) | Exactly the old map ID changed |
| Unlink R | [Review](form-1.png) | [Review](lese-1.png) | Assembly v1 with no map. Both files retained |
| Restore T | [Review](form-2.png) | [Review](lese-2.png) | Assembly v2 using the alternate ID again |

Every stage produced identical bytes through both routes. Only `documents/projects/game.json` changed during each operation. The original game was left intact. The final inventories matched the initial inventory across all 86 paths. The form reopened the same target. The console route explicitly reopened the source after each confirmed save and read the restored selection. Its 13 calls include directory, summary, preview, proposal and conflict checks. Every approval sent just the proposal ID.

After preserving both final copies, a separate edit changed R to Y on the proposed target. [Studio refused the stale selection](lese-conflict.png) with a conflict response. The assembly retained the alternate map, the external Y edit survived, and Apply was disabled. [English](unlink-en.png), [Japanese](unlink-ja.png) and [Chinese](unlink-zh-CN.png) checks at 390 pixels kept all review controls inside the dialog with a minimum 44-pixel Apply target.

## Reproduce

Use a disposable `lese-final` from the [creation check](../input-map-creation/README.md) with both maps. Configure the same worker, native Studio core and Chrome. Use a fresh destination under `/tmp` outside the sample.

```sh
work="$(mktemp -d /tmp/viento-assembly-input-XXXXXXXX)"
export VIENTO_ASSEMBLY_INPUT_SOURCE="$VIENTO_CREATE_MAP_OUTPUT/lese-final"
export VIENTO_ASSEMBLY_INPUT_OUTPUT="$work/results"
node scripts/tests/assembly-input-smoke.mjs
```

[Checks](checks.json) include stage-by-stage digests, the conflict outcome and the [compressed browser report](browser.json.gz). The [overlapping regression groups](regression.json) include all 720 field orders with escaped keys, Unicode, a byte order mark and CRLF. The first real worker response omitted its operation scope. The editor would reject that response. The host now derives both the registry and response scope from one declaration. The combined 243 checks also exercise missing or unrelated grants, stale and expired approval, cancellation, edits during publication, malformed replies and unknown outcomes after dispatch.

The assembly editor and its normal document service own the update. This check does not create a build, replace a user installation or grant permission to execute a game. The [prior window runs](../input-map-creation/README.md) cover actual R and T behavior.
