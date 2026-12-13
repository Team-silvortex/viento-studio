# Storyboard to editable timeline

13 December 2026 · 0.3.8 working tree · Linux x86_64 · Chrome 159 · Node 24.21.0

[Editing guide](../../FILM_TIMELINE.md) · [Starting project](../film-shorts/Last%20Train.viento.zip) · [Project with both cuts](Last%20Train.viento.zip) · [Verification and input hashes](verification.json)

The browser imported the previous Shorts fixture into a new location. It used the source editor, the timeline, normal Save and the full archive exporter. Reopening the archive under a third root preserved all 20 author files byte for byte. The saved shot order, script, sound definitions and original review remained intact.

| Version | Source and edit | Timeline in frames at 24 fps | Foley cue |
| --- | --- | --- | --- |
| Original | Two planned shots, three seconds each | 144 frames on generation | Shot-relative milliseconds |
| [C001](EP01-C001-timeline.json) | Fill the placeholder, trim the second shot, split, move, undo and redo | 20 + 72 + 40 = 132 | [20, 30) |
| [C002](EP01-C002-timeline.json) | Replace only the middle clip with eight frames of the registered video | 20 + 8 + 40 = 68 | [20, 28) |

- The new cut linked to C001. Selecting C001 made it read-only. The original review candidate could not approve a later edit. The exported clip arrays matched the versions inside the ZIP.
- Scrubbing to source frame 5 placed the playhead at sequence frame 25. The desktop picture track gave the 20, 8 and 40 frame clips approximately 296, 131 and 573 pixels respectively. The minimum button width keeps very short clips selectable.
- A tentative invalid range could be reset. Rebuilding at 30000/1001 yielded 90 frames for the initial shot. Undo returned to the saved cut.
- The three languages kept the draft and selection at 390 px. [English desktop](timeline-en.png) · [Chinese desktop](timeline.png) · [Narrow view](timeline-zh-CN-390.png)
- The native Rust Lese worker read both totals and previewed a third edit without writing. The full regression set passed 1,194 tests in 110 files, with zero skipped. [Regression log](tests.tap.gz) · [Timeline browser checks](browser.json.gz) · [Original episode workflow](episode.json.gz) · [Lese console](console.json.gz)

The sample uses a color card, a tone and an imported silent 0.4-second MP4. These checks cover single-clip browser seeking and frame calculations. They do not measure exact decoded frame identity, continuous sequence playback, a mixed soundtrack, movie rendering, Android hardware or an installed app. Production film acceptance remains open.

## Repeat

Use the [Shorts test setup](../film-shorts/README.md#repeat-locally) with the current Studio Core, the desktop archive test binary, Chrome with H.264 support and the pinned native Lese worker. Set `CHROME` to the absolute path of the browser executable.

```sh
node --test --test-concurrency=2 scripts/tests/*film*.test.mjs
node scripts/tests/film-timeline-smoke.mjs "$CHROME"
node scripts/tests/film-episode-smoke.mjs "$CHROME"
VIENTO_LESELANG_BROWSER_OUTPUT="$(mktemp -d)" node scripts/tests/leselang-control-smoke.mjs "$CHROME"
```

The timeline check reads the archived starting project in this repository and prints a new output directory. The separate episode driver uses FFmpeg to make fresh fixtures. The exact 110-file command and the SHA-256 digests of the selected inputs and outputs are in `verification.json`.
