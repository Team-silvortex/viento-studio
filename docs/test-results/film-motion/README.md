# Keyframes and picture transitions

13 December 2026 · 0.3.9 working tree · Linux x86_64 · Chrome 159 · Node 24

[Editing guide](../../FILM_TIMELINE.md#animate-layers-and-transition-between-shots) · [Six-cut workspace](Last%20Train.viento.zip) · [Timeline v5](EP01-C006-timeline.json) · [Keyframe editor](motion-editor-zh-CN.png) · [Preview with bounds](motion-guides.png) · [English keyframes](motion-editor-en-390.png) · [Japanese transitions](motion-transition-ja-390.png)

The [browser run](browser.json.gz) opened [Last Train C005](../film-layers/Last%20Train.viento.zip) in an isolated location. All edits went through the timeline in the episode brief. To inspect the saved cut, open `documents/episodes/platform.json`. C006 retains the original 68 picture frames at 24 fps, four visual layers and three audio sources.

## What changes at each frame

| Sequence frame | Expected picture |
| --- | --- |
| 16 | Title L002 starts with its original box and 95% opacity. |
| 19 | Inset L004 starts moving and growing toward its linear target. |
| 20–26 | Seven-frame dissolve into V001. The previous picture holds source frame 23. |
| 23 | Half dissolve. The base MP4 shows source frame 3 and the inset shows source frame 5. The shot cue, music and ambience are active. |
| 24 | Title reaches its smooth target at 20% left, 1% top and 55% opacity. It holds through frame 27. |
| 25 | Inset reaches 75% width, 56% height and 55% opacity. |
| 28 | Title switches back to its initial box. A five-frame wipe into V003 starts with the outgoing video held at source frame 7. |
| 30 | The wipe reveals half of V003. Frame 33 is the first unblended frame. |

The test also changed the wipe temporarily to a two-frame continuation. The outgoing MP4 decoded at 8/24 and 9/24 seconds. Undo restored the held five-frame wipe.

## What the browser measured

Both source pictures are flat blue. For a visible contrast check, the test temporarily chose a blank middle shot in the editor and sampled screenshot pixels away from lettering. It restored the original MP4 with Undo before saving.

| Picture | Frame | RGB |
| --- | ---: | --- |
| Previous picture | 19 | 134, 203, 253 |
| 1/8 dissolve | 20 | 117, 177, 221 |
| [1/2 dissolve](motion-contrast-23.png) | 23 | 67, 101, 126 |
| 7/8 dissolve | 26 | 17, 26, 32 |
| End of dissolve | 27 | 0, 0, 0 |
| [1/2 wipe](motion-contrast-30.png) | 30 | Left 134, 203, 253 and right 0, 0, 0 |

Forward and reverse seeks matched the expected easing, video offsets and moving guides. Pausing and dragging the playhead kept the sampled frame stable. Web Audio started each of the three sounds once after the drag. Chinese, English and Japanese retained the key selection and displayed 50% at frame 23 in both desktop and 390 px layouts.

## Save and control checks

One guarded save appended C006. Only the episode file changed. The six versions reopened read-only. The exported v5 timeline retained the earlier picture, overlay and audio data. The native importer restored all 20 author files by hash.

The [Film motion console run](motion-console.json.gz) exercised all 17 entries with the Rust worker on another export of the same author files. Reads selected C006 and pure previews proposed C007 in memory. The author hashes matched before and after. The report uses the archive filename and hash in place of the temporary machine path. [Lese usage](../../LESELANG_CONTROL.md#film-motion-scope) describes the two frame origins.

## Repeat

Use the [browser setup](../film-timeline/README.md#repeat) with H.264 and Web Audio support, the native archive helper and the Lese worker.

```sh
node scripts/tests/film-playback-smoke.mjs "$CHROME" --motion
```

The [verification record](verification.json) identifies the measured files, selected source hashes and commands. The [joint regression](tests.tap.gz) passed 1,282 cases across 119 files without skips. The other browser runs cover [episode authoring](episode.json.gz), [picture editing](timeline.json.gz), [cue mixing](mix.json.gz), [audio tracks](tracks.json.gz), [visual layers](layers.json.gz) and the [control console](console.json.gz).

This verifies synthetic inputs in Chrome. It does not establish exact decoded-frame identity on other codecs, physical device latency, an installed build or final movie rendering.
