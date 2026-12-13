# Film timeline playback verification

13 December 2026 · 0.3.8 working tree · Linux x86_64 · Chrome 159 · Node 24.21.0

[Play a cut](../../FILM_TIMELINE.md#play-across-clips) · [Import both versions](../film-timeline/Last%20Train.viento.zip) · [Browser record](browser.json.gz) · [Checksums](verification.json)

Chrome opened the original two-cut project in a temporary directory through the library's native archive code. The test used **Source → Episode brief → Edit timeline** and the actual transport controls. It paused, sought across both boundaries, resumed from inside a cue, replayed, muted, dragged during playback and returned to the source frame. Both cuts remained readable after leaving and reopening the editor. The archive and all 20 author files retained their hashes. Playback issued no saves or game builds.

| Observed at 24 fps | C001 · earlier cut | C002 · current cut |
| --- | --- | --- |
| Sequence | 132 frames ending at 131 | 68 frames ending at 67 |
| Clip at frame 25 | Still, source frame 5 | Muted H.264 video, source frame 5 |
| Full-pass registered tone | 400 ms | 333.33 ms, ending at the next cut |
| Remaining tone at frame 25 | 191.67 ms in the saved query | 125 ms in the saved query and the browser audio schedule |

The native Web Audio node started at an offset of 5/24 seconds after the seek in C002. A browser analyser connected after the master gain detected the tone during both unmuted passages and silence during the muted one. The test observed the browser clock, source start parameters, sampled signal and playhead transitions. It did not measure physical audio output, decoder accuracy on every frame or end-to-end hardware latency. Display callbacks can skip frames under load.

The registered clip and tone are synthetic. The read-only Lese worker agreed on shot identity, cue offset, remaining duration and the exclusive end boundary. All observed audio contexts closed. No finished video, production-media acceptance, installed package or device result is claimed.

[Desktop](playhead.png) · [English interface](playhead-en.png) · [Chinese at 390 px](playhead-zh-CN-390.png)

## Repeat

Use the [previous setup](../film-timeline/README.md#repeat) and a browser with Web Audio and H.264 decoding. The test prints a fresh output directory. Its observation hooks pass calls to the native audio implementation.

```sh
node --test --test-concurrency=2 scripts/tests/*film*.test.mjs
node scripts/tests/film-playback-smoke.mjs "$CHROME"
```

The separate [timeline authoring](timeline.json.gz), [episode workflow](episode.json.gz) and [Lese console](console.json.gz) checks also passed. The [joint regression log](tests.tap.gz) covers 1,211 tests in 112 files with zero skipped. The exact command and selected source hashes are in the verification record.
