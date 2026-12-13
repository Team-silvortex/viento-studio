# Cue mix verification

13 December 2026 · 0.3.9 working tree · Linux x86_64 · Chrome 159 · Node 24

[Mix a sound cue](../../FILM_TIMELINE.md#mix-a-sound-cue) · [Three-cut workspace](Last%20Train.viento.zip) · [C003 timeline](EP01-C003-timeline.json) · [Desktop](mix-en.png) · [Chinese at 390 px](mix-zh-CN-390.png)

The [editor run](browser.json.gz) started from the [two-cut archive](../film-timeline/Last%20Train.viento.zip). It used the real editor, browser media, Web Audio, the native Lese worker and the desktop archive helper. The original archive retained its hash.

| Action | Observed result |
| --- | --- |
| Set fades to 100 and 301 ms | The 400 ms cue rejected the pair. Playback, changing versions, checking and export were disabled until correction or cancellation. |
| Mute the cue | No source started. Samples at the master stayed silent. Undo restored the original settings. |
| Set 50% volume and 100/150 ms fades | English, Japanese and Chinese retained the draft at 390 px. Undo, redo and cancelling a reset restored the expected numbers. |
| Go to cue | The monitor paused at sequence frame 20 and source frame 0. |
| Play through the short middle clip | The master peak changed from 0.12498 to 0.06249. The gain rose from zero to 0.5 at 100 ms, held until 250 ms, then fell to about 0.22222 at the picture cut. |
| Resume at frame 25 | The recording resumed at 5/24 seconds with 125 ms left in the clip. Its gain started at 0.5 and continued through the same fade out. |
| Check, apply and save | One guarded save changed only the episode. C003 names C002 as parent. The earlier cuts, plan, review and original cue remain intact. All three history entries opened read-only. |
| Export and import | The exported timeline and Lese summary agreed with the saved settings. Restoring the full workspace in a fresh directory recovered all 20 author files by hash. |

The level check measures the signal after the browser's master gain using a synthetic recording. The schedule check records native gain and buffer calls. These checks do not measure physical output, a final mixdown, frame-accurate decoding, Android or an installed desktop application.

## Repeat

Use the [two-cut setup](../film-timeline/README.md#repeat) with a browser that supports H.264 and Web Audio. The command runs the original playback checks before creating a third cut in a temporary workspace.

```sh
node scripts/tests/film-playback-smoke.mjs "$CHROME" --mix
```

The [test log](tests.tap.gz) records 1,228 passing cases across 113 files, with no failures or skips. The [episode](episode.json.gz), [timeline](timeline.json.gz) and [Lese console](console.json.gz) checks ran separately. The [verification record](verification.json) lists the selected source and evidence hashes and the test command.
