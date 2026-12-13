# Return two movies to review and deliver one master

On 13 December 2026 the local Linux editor opened the [six-cut fixture](../film-motion/Last%20Train.viento.zip) and created two different review movies. The example uses a flat background, captions and a short tone. The decisions below are test data. No public release or external upload took place.

| Artifact | Contents |
| --- | --- |
| [Recipient ZIP](EP01-C007-delivery.zip) | C007 movie, timeline, delivery manifest, three C007 decisions and checksums. Extract into an empty directory, run `sha256sum -c SHA256SUMS` and play `movie.mp4`. |
| [Editable author archive](Last%20Train.viento.zip) | Seven saved cuts, both movies, five receipts, registered sources and templates. Import into a fresh location to keep editing or compare the movies. |
| [Verification record](verification.json) | Input and evidence hashes, CLI and decoded stream results, complete regression invocation and counts. |

## What passed

1. **Return the movie.** In the [completed timeline](return-movie.png), **Import for review** added one verified MP4 and one registration. The episode remained unchanged until an explicit record, check, apply and save.
2. **Make a second cut.** Changing the first shot's out point from 24 to 20 and the title from *LAST TRAIN* to *NEXT STOP* created C007. Both renders used 1080 × 1920, 24 fps and stereo AAC. C006 had 68 frames and C007 had 64.
3. **Compare.** At [0.960 seconds](compare-zh-CN.png) the titles differed. Both movies played and paused together. Listening switched between A and B. Both stopped at the shorter end, 2.666667 seconds. Chinese, English and Japanese fit the desktop and narrow layouts. See [English](compare-en-390.png) and [Japanese](compare-ja-390.png).
4. **Review.** The editor saved the C007 candidate and director approval. The native Lese worker still reported delivery unavailable. Saving the [designated master](master-en.png) made it eligible. Lese listed five records and identified distinct movies and edits for receipt indices 1 and 2.
5. **Deliver.** All four checksums passed. The local CLI produced the same ZIP from the restored project and refused a second export to the occupied path. The extracted MP4 decoded independently. Only the current three receipts traveled with the delivery. A separate full restore matched all 24 author files. Five guarded saves required no forced overwrite.

## Interrupted downloads

A separate test started the desktop backend with a disposable project and held a large delivery response open. The desktop owner requested shutdown while the ZIP was still staged. The service exited successfully, removed the temporary directory and preserved the episode revision. This exercises the backend process. An installed desktop client was not launched.

## Reproduce

Use the [editor and native tool setup](../../TESTING.md) and [local Linux render tools](../../FILM_TIMELINE.md#prepare-the-local-editor). The browser test starts with C006 and makes its own disposable C007. The commands for a recipient package use [the restored seven-cut archive](../../FILM_SHORTS.md#deliver-a-saved-master).

```sh
node --test scripts/tests/film-delivery*.test.mjs
node scripts/tests/film-playback-smoke.mjs /opt/google/chrome/chrome --delivery
```

Compressed records include the [editor run](browser.json.gz), [Lese console](console.json.gz), [console without render jobs](console-no-render.json.gz), [episode](episode.json.gz), [timeline](timeline.json.gz), [render](render.json.gz) and [regression log](tests.tap.gz). Each new import gets a fresh media UUID. Compare package bytes for the same saved project.

On the restored project, the [Lese CLI results](lese-restore.json) agreed with the fresh editor queries on all five receipts, the pair and the master. The comparison omits the local World identifier and revision. The 25 files in that restored directory, including its local workspace index, were unchanged by the CLI reads and exports.

The checks used Chrome on one Linux host and synthetic footage. The shared playback controls synchronize by elapsed time. Neither frame-accurate decoder lock nor physical display or speaker latency was measured. Installed packages, real device layouts, production approval and external distribution remain unverified.
