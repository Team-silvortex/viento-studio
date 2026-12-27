# Save and continue in the editor

**Two source-editor games passed on Linux x86_64 on 2026-12-27 local time.** Use [Playtest with saves](../../EDITOR_PROGRESS.md) to repeat the workflow. These observations apply to the post-0.4.2 working tree.

The [acceptance driver](../../../scripts/tests/project-progress-preview-smoke.mjs) opened ordinary browser controls in Chrome 159 with the real Node host, the prepared Godot 4.7.2 audiofix1 engine and the Rust LeseLang 0.5.1 worker. It restored the [Sky Crossing checkpoint archive](../checkpoint-progress/Sky-Crossing-Checkpoint.viento.zip) through the desktop archive importer and copied the [Crystal Courtyard example](../../../examples/topdown-collect/README.md). Both ran from separate temporary workspaces, data roots and browser profiles.

## What the user did

The driver selected each assembly under World & objects, compared the selected build action with its native VM result, reviewed the exact saved target, built it and selected the JSON profile in the file input. Choosing a file sent no command. The empty-slot review created no data. Every launch required a separate click.

| Game | Saved before cancellation | Continued after closing and reopening the panel | Ordinary window |
| --- | --- | --- | --- |
| Sky Crossing | [Active checkpoint](crossing-saved.png) | [Runner at X 296, Y approximately 420](crossing-continued.png) | [No checkpoint state](crossing-ordinary.png) |
| Crystal Courtyard | [One crystal, two health](courtyard-saved.png) | [One crystal, two health](courtyard-continued.png) | [No crystals, three health](courtyard-ordinary.png) |

Each game produced four native `studio.task.progress` reads. The first two saw one committed save, first while the game ran and then after cancellation. A successful Continue started with that revision and made no new save. A fourth attempt used an outdated review after a separate test writer committed. The host refused the slot before the game started, reported `game_progress_conflict`, preserved the new revision and accepted a fresh review. The ordinary player root stayed absent throughout.

After each game, the driver checked all durable workspace files, frozen source, manifests and generated project file hashes. It also verified the original example and archive inputs. The local session cache holds gameplay data independently. The retained evidence contains only disposable example values.

## Interface and verification

The panel retained its selection across translations without issuing a second request. [English at 1120 px](crossing-en.png), [Japanese at 390 px](crossing-ja-narrow.png) and [Chinese at 1440 px](crossing-review.png) each had zero measured horizontal overflow. The narrow-window buttons stack. The checks switched the interface language in memory. They do not test native file-picker localization or installed preference persistence.

- [Final evidence](verification.json.gz) includes six launches, two blocked attempts, eight task reads, input sequences, HTTP command names, file hashes and the observed language layouts. The samples use private Xvfb displays, synthetic keys, software rendering and no desktop audio.
- The [initial run](first.json.gz) failed a workspace comparison after the raw example gained its expected v2 compatibility guard. [The recorded difference](history.json) is the only extra file. The corrected driver verifies its exact bytes on first editor startup and compares the full opened workspace after play. The imported game already had the guard and required an exact initial match.
- The [preceding clean run](wide-buttons.json.gz) confirmed both workflows. After seeing awkward Japanese line breaks, the narrow view was adjusted and checked again in the final run.
- The [focused suite](focused.tap.gz) passed 480 tests across 36 files with no skips. The earlier run had one outdated task-count assertion. A second copy of the assertion in the assembly workflow was also updated. The [run history](history.json) separates this failure and the preceding transfer baseline from current gameplay evidence.

These checks cover short local interactive windows. They do not cover a physical display or audio device, GPU performance, an installed candidate, a new desktop package or standalone persistence.

## Reproduce

Prepare the [local engine and worker](../../PROJECT_PLAYTEST.md) and the desktop archive importer used by [checkpoint acceptance](../checkpoint-progress/README.md). Point `VIENTO_GODOT_BIN`, `VIENTO_LESELANG_WORKER` and `VIENTO_TEST_ARCHIVE_BINARY` at their absolute paths. Use Linux with Chrome, Xvfb, X11 input libraries and Python Pillow available. Use a fresh directory.

```sh
case_root="$(mktemp -d /tmp/viento-editor-progress-XXXXXXXX)"
export VIENTO_PREVIEW_EVIDENCE="$case_root/games"
node scripts/tests/project-progress-preview-smoke.mjs
```

The test creates the final directory itself and refuses to reuse it. Use the same source revision and prepared binaries when comparing results. Task IDs, timestamps and new save revisions vary between runs.
