# From the timeline to a local MP4

On 13 December 2026 the local Linux editor rendered the latest saved cut of [Last Train](../film-motion/Last%20Train.viento.zip). [Play the downloaded MP4](EP01-C006.mp4) or [open the timeline guide](../../FILM_TIMELINE.md#render-an-mp4-on-linux). This synthetic fixture uses a plain blue background and a short tone to expose timing changes. It contains no production footage.

## What the editor did

1. The desktop archive helper restored C001 through C006. The editor refused to start a job on any historical selection, on pending fields and on a checked but unsaved edit.
2. Starting the job paused playback. Cancelling restored editing and exposed no download. The Rust Lese worker reported cancellation for that job.
3. The next run finished all 68 frames. The download, Lese digest and independent CLI export agreed on all 65,370 bytes. The CLI compared 21 files including the local workspace index before and after the run.
4. Clearing the temporary result revoked access. Reopening preserved all six cuts and all 20 tracked author files. The editor issued no save. Chinese, English and Japanese controls fit the desktop and 390 px layouts.

[Progress](render-running.png) · [Ready to download](render-zh-CN.png) · [English narrow view](render-en-390.png) · [Japanese narrow view](render-ja-390.png)

## Decoded output

| Check | Observation |
| --- | --- |
| Video | 1080 × 1920 H.264, 24 fps, 68 decoded frames, 2.833333 seconds. |
| Sound | Stereo AAC at 48 kHz, 2.833 seconds. The decoded channels contained the expected signal on frames 16–29. The peak rose from 0.062 at frame 18 to 0.084 at frame 22 during overlap. |
| Title | Present on frames 16–31. At a measurement width of 216 pixels, the center moved from 107.5 to 129, held through frame 27 and returned at 28. |
| Caption | Both lines of literal text appeared on frames 18–29. No guides or progress controls were burned in. |
| Transitions | The two C006 sources share nearly the same blue. A second codec test used red, blue and green at 24000/1001 fps to verify dissolve ratios, the wipe direction and the independently timed inset. |
| Mix | A constant reference signal checked source trims, subframe gains, the short recording tail and the overlapping cue before AAC encoding. A muted run produced silent PCM. |

The measurements use zero-based frames. See [decoded samples](measurements.json), the [codec tests](../../../scripts/tests/film-render.test.mjs) and [the measurement code](../../../scripts/tests/helpers/film-render-measure.mjs).

## Repeat and inspect

Follow [the test setup](../../TESTING.md) and [the local tool requirements](../../FILM_TIMELINE.md#prepare-the-local-editor). Run from the repository root.

```sh
VIENTO_TEST_FILM_RENDER=1 node --test scripts/tests/film-render*.test.mjs
node scripts/tests/film-playback-smoke.mjs /opt/google/chrome/chrome --render
node scripts/tests/helpers/film-render-measure.mjs docs/test-results/film-render/EP01-C006.mp4
```

[Verification record](verification.json) contains hashes, CLI output with the local path omitted, the test invocation and counts. [Browser](browser.json.gz), [two-cut playback](playback.json.gz), [motion regression](motion.json.gz), [Lese console](console.json.gz) and [test log](tests.tap.gz) are gzip-compressed records.

This run covers the local service on Linux x86_64 in Chrome. Font metrics can vary by host. Installed desktop packages, physical devices, long production edits, final mastering and publishing were outside this check. The result was not registered as a review candidate.
