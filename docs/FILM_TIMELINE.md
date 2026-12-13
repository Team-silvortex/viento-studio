# Cut a Shorts storyboard

Start with [a saved episode](FILM_SHORTS.md) in the local editor, or import [Last Train with two saved cuts](test-results/film-timeline/Last%20Train.viento.zip) into a fresh location. For the sample, open `documents/episodes/platform.json`. Choose **Source → Episode brief → Edit timeline**. The editor checks the saved plan before opening the timeline.

## Make a first cut

1. Choose **New timeline frame rate**. Use the intended output time base. The default is 24 fps. Studio also offers 25, 30, 50, 60 and the rational rates 24000/1001, 30000/1001 and 60000/1001.
2. Choose **Create from storyboard**. Each shot starts as one clip with the planned media or a placeholder card. The picture track shows the shot ID, start and duration. Narrow clips have a minimum click target. The numeric labels are authoritative.
3. Select a clip on the track or in **Select clip**. Choose a registered image, video or placeholder under **Clip media**. Replacement retains that clip's frame range. Check the new file's length.
4. Drag the slider or type a **Source frame** to inspect a picture. The position readout shows its frame in the sequence. Use **Set in** and **Set last frame**, or enter **In frame** and **Out frame (exclusive)** directly. Choose **Apply trim** or **Reset trim** before moving on.
5. Use **Split here** at an interior frame. Both parts keep the original shot ID. Select either part and use **Move earlier** or **Move later**. The other clips close up automatically. **Undo** and **Redo** work in the open timeline.
6. Choose **Check episode → Apply to source draft**. Inspect and **Save** in the source editor. Check and Apply leave the file untouched until that save. Reopen the timeline to continue or **Export current timeline**.

A clip with in frame 4 and out frame 24 uses frames 4 through 23. It contributes 20 frames. Choosing 23 as the last frame sets the out frame to 24. If a second clip starts at sequence frame 20 with source in frame 0, source frame 5 appears at sequence frame 25.

## Play across clips

Open **Edit timeline** and choose **Play** under the picture track. The amber line marks the current position inside a clip. The slider below it covers the whole cut. The editor shows the shot ID, clip ID, local source frame and sequence frame. The two time displays show elapsed and total time.

- Use **Pause** to hold the picture. Drag the timeline slider across a cut to inspect either side. Releasing the slider resumes a playing preview and leaves a paused preview paused. The last frame stays visible at the end. Choose **Replay** to start at zero.
- Use **Mute** to review the picture alone. **Unmute** returns to the current position. Preview uses registered sound cues. Video tracks remain muted to avoid playing a second copy of the sound. Unrecorded dialogue, missing audio and the text describing a fade do not produce sound.
- Choose **Back to this clip** to return to the inspector at the displayed source frame. Finish or reset tentative trim fields before playing. Changes to the working cut reset the transport. The playhead, mute state and current selection stay out of the author document.
- Choose a saved **Cut version** to preview it read-only. Switching versions, leaving the timeline or closing the brief stops the prior player. If the plan or clip references are stale, fix them before starting another preview.

**Try the [two-version sample](test-results/film-timeline/Last%20Train.viento.zip).** In C002, seek to sequence frame 25. The middle video starts at frame 20. Its source frame is now 5. Resuming starts the tone 5/24 seconds into its recording and stops at the cut at frame 28. In C001, frame 25 is a still image with the same recording. The tone runs until its own 400 ms end because the clip is longer. See the [browser observations](test-results/film-playback/README.md).

### What the preview measures

The player uses the cut's rational time base. It intersects the actual millisecond cue interval with each source range before scheduling sound. This preserves partial-frame onsets and the correct recording offset after a split or trim. The exported whole-frame cue spans describe coverage for editing. The browser uses the audio clock while sound is active and a monotonic picture clock when audio is unavailable. Slow display updates may skip frames to preserve elapsed time.

Only the current picture and its neighbor are prepared for sequence playback. The local audio adapter checks registered SHA-256 values before decoding. It looks ahead two seconds, accepts encoded audio up to 12 MiB per file, retains up to 12 decoded buffers totaling at most 64 MiB, and limits scheduled and pending sources to 64. Browser decoding may use additional temporary memory. Late sounds join at the elapsed offset. Unavailable, unsupported or over-budget audio can be skipped with a warning. Retain the full project and check demanding media on the intended playback device.

## Compare versions without losing a cut

**Cut version** shows saved versions in read-only mode. Choose **Current cut** or **Timeline draft** to resume editing. The first saved edit is `C001`. A later edit appends `C002` and names `C001` as its parent. Undo history lasts for the open session. Saved versions travel with the episode and its full project archive.

In [the example](test-results/film-timeline/README.md), compare [C001](test-results/film-timeline/EP01-C001-timeline.json) and [C002](test-results/film-timeline/EP01-C002-timeline.json). The first and last clips match. The middle clip changes from a 72-frame still to eight frames of video. The sequence contracts from 132 to 68 frames. A Foley cue originally at frames 20–29 now covers frames 20–27.

- Editing the sequence leaves the original shot order and author estimates intact. A new cut always needs its own review candidate. Existing MP4 review records remain in the episode.
- Changes to the saved plan, script or referenced sources can make a cut stale. Resolve plan errors, reopen the saved episode and choose **Rebuild from storyboard** to start again. This also changes the time base when you select a different frame rate. Confirm the rebuild to replace the working draft. Earlier saved cuts remain available.
- Clip media are pinned by asset ID and SHA-256. Keep old media registered and retain the project archives. Replacing bytes in place can make an earlier edit impossible to reconstruct. When only a cut-specific asset has changed, reselect the media explicitly.
- The picture track lists sound hints intersecting the selected source range. A split can divide a hint across both clips. A move carries its range with it. A trim can remove it from the sequence. Check the omitted count and IDs in the export. The original cue remains in the plan.

## What the file contains

The optional `cuts` array is added to a `viento-film-episode` v1 document on the first applied edit. Opening a project does not rewrite it. The last entry is active. The structured editor appends a version per applied timeline draft, up to 128 versions and 512 clips per version, subject to the episode source size limit. A hand-edited JSON file has no protected history. Keep a full archive before changing it manually.

The original `viento-film-handoff` v1 continues to describe the storyboard in milliseconds. **Export current timeline** downloads `viento-film-timeline` v1 with the saved cut, source plan and references, frame ranges, projected cues and a separate review fingerprint. Media bytes live in the workspace. Use a full `.viento.zip` for transfer.

The sequence uses a single rational time base. Studio rounds cumulative shot boundaries and guarantees at least one frame per shot when generating. It never rounds an edited range back to milliseconds. Source offsets use this same time base. They denote time in the file and do not count encoded frames of a variable-rate video. Cue ranges round outward to cover the intended sound and intersect each clip's half-open range.

The single-clip inspector warns about a source range longer than the loaded video. The sequence monitor seeks and plays native browser media. It cannot guarantee exact decoded-frame identity or measure speaker and display latency. Independent multitrack mixing and movie rendering remain [planned](ROADMAP.md#film-editing-and-rendering). [Lese film controls](LESELANG_CONTROL.md#film-episode-scope) can inspect saved frames and cue offsets without moving the playhead.
