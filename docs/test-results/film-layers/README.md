# Captions and compositing verification

13 December 2026 · 0.3.9 working tree · Linux x86_64 · Chrome 159 · Node 24

[Editing guide](../../FILM_TIMELINE.md#add-captions-and-overlays) · [Five-cut workspace](Last%20Train.viento.zip) · [Timeline v4](EP01-C005-timeline.json) · [Layer bounds](layers-guides.png) · [Clean preview](layers-en.png) · [Chinese editor](layers-editor-zh-CN-390.png) · [Japanese preview](layers-ja-390.png)

The [browser run](browser.json.gz) opened [Last Train C004](../film-audio-tracks/Last%20Train.viento.zip) in a fresh location. It created four layers from the timeline in the episode brief. Open `documents/episodes/platform.json` in the five-cut workspace to inspect the result.

## Inspect frame 23

The 1080 × 1920 canvas uses a 24 fps clock. The base MP4 is on source frame 3. These four layers sit above it in back-to-front order. Each end frame is exclusive.

| ID | Content | Sequence frames | Observation |
| --- | --- | --- | --- |
| L002 | Title | 16 to 32 | Gold text at 106 project pixels with a dark backdrop |
| L004 | Inset MP4 | 19 to 27 | Source frame 5, fit inside, 85% opacity |
| L003 | Still image | 18 to 28 | Cropped to fill at 80% opacity, brought in front of L004 |
| L001 | Caption | 18 to 30 | Two lines of literal text, including the angle brackets in `Gate <A>` |

Both source pictures are flat light blue. Turn on **Show layer bounds** to distinguish their edges. In [this separate inspection](layers-placeholder.png) the operator temporarily switched the base to a placeholder and then undid the change. The archive retains the video base. The title and subtitle span both picture changes at 20 and 28. The inset decoder survived the first cut and was released at 27.

## Playback, edits and recovery

- The browser rejected an overlapping caption and accepted a touching interval. Cancel, remove, undo and redo preserved the source until Save. English, Japanese and Chinese retained the selection and the composition at desktop and 390 px widths.
- Dragging a running preview to frame 23 paused both muted video elements at 3/24 and 5/24 seconds. Releasing at frame 12 resumed playback. The two independent audio clips and one shot cue each started once. The browser measured a signal on all three shots.
- One guarded save appended C005. Only the episode file changed. All five cuts reopened read-only. The downloaded timeline matched the saved stack. The native Lese worker reported the same four layer IDs and three sounds. The native archive importer restored all 20 author files with matching hashes.

## Repeat

Use the [browser setup](../film-timeline/README.md#repeat) with H.264 and Web Audio support, the native archive helper and the Lese worker.

```sh
node scripts/tests/film-playback-smoke.mjs "$CHROME" --layers
```

The [verification record](verification.json) lists input hashes, the command and measured files. The [joint regression](tests.tap.gz) passed 1,262 cases across 117 files without skips. Other browser sessions covered [episode authoring](episode.json.gz), [picture edits](timeline.json.gz), [cue mixing](mix.json.gz), [audio tracks](tracks.json.gz) and the [Lese console](console.json.gz).

The evidence covers browser playback and synthetic sources. It does not establish decoded-frame accuracy on every codec, physical device latency, an installed build or final rendering.
