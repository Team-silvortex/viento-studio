# Independent audio track verification

13 December 2026 · 0.3.9 working tree · Linux x86_64 · Chrome 159 · Node 24

[Edit audio tracks](../../FILM_TIMELINE.md#place-independent-audio-tracks) · [Four-cut workspace](Last%20Train.viento.zip) · [Timeline v3](EP01-C004-timeline.json) · [Overlap](tracks-overlap.png) · [English](tracks-en.png) · [Chinese at 390 px](tracks-zh-CN-390.png)

The [browser run](browser.json.gz) imported [Last Train C003](../film-mix/Last%20Train.viento.zip) in a fresh location. The same short synthetic recording gives each sound an identifiable start offset. C004 keeps the original 68 picture frames at 24 fps.

## Listen at frame 23

| Sound | Sequence frames, exclusive end | Offset into the recording | Linear gain |
| --- | --- | --- | ---: |
| A001 · Music | 16 to 24 | 8/24 s | 0.70 |
| C01 · Shot Foley | 20 to 28 | 3/24 s | 0.50 |
| A002 · Ambience | 22 to 30 | 2/24 s | 0.40 |

Both independent clips use source frames 1 through 8. The music continued across the picture change at frame 20. The ambience continued across the next change at 28. Web Audio started each source once. On seeking to frame 23, the three start offsets matched the native Lese query. All four lane markers matched the sequence position.

## Editor and archive checks

- A zero-length range blocked playback and review. A mouse drag from frame 15 to 16 stayed pending until application. Undo and redo preserved both position and trim. Cancelling a second drag from 22 to 19 restored the original start.
- Removing and undoing the ambient clip restored its selection. Switching between English, Japanese and Chinese retained that clip at 390 px without horizontal overflow.
- Muting Music removed only its recording from the schedule. Reordering pictures moved the shot cue while the independent recordings stayed in place.
- One guarded save appended C004. Only the episode file changed. C001, C002, C003, source shots, cue mix and review data survived. The downloaded timeline matched the saved cut. The native archive importer restored all 20 author files by hash.

## Repeat

Use the [browser setup](../film-timeline/README.md#repeat) with H.264 and Web Audio support, the native archive helper and the Lese worker.

```sh
node scripts/tests/film-playback-smoke.mjs "$CHROME" --tracks
```

The [verification record](verification.json) identifies the selected source hashes, test command and output files. The [joint regression](tests.tap.gz) passed 1,245 cases across 115 files without skips. Other browser sessions covered the [episode editor](episode.json.gz), [picture cuts](timeline.json.gz), [original cue mix](mix.json.gz) and [Lese console](console.json.gz).

The measurements cover browser scheduling and the signal inside the browser. Physical device latency, an installed application and movie rendering remain unverified.
