# Cut a Shorts storyboard

Start with [a saved episode](FILM_SHORTS.md) in the local editor, or import [Last Train with two saved cuts](test-results/film-timeline/Last%20Train.viento.zip) into a fresh location. For the sample, open `documents/episodes/platform.json`. Choose **Source → Episode brief → Edit timeline**. The editor checks the saved plan before opening the timeline. To turn an existing cut into a video, see [Render an MP4 on Linux](#render-an-mp4-on-linux).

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

## Mix a sound cue

Open **Edit timeline → Mix audio**. The panel appears when a shot has a registered audio recording. Start with [Last Train, three cuts](test-results/film-mix/Last%20Train.viento.zip). Open `documents/episodes/platform.json` and select **C003** to inspect the example or **Current cut** to edit it.

1. Select a sound cue by shot, cue ID and recording. Each cue has its own mix, even if two cues share the same recording. **Go to cue** pauses at the first sequence frame that overlaps it. If every fragment was trimmed away, the button stays disabled.
2. Enter a whole percentage from 0 to 200 and fade lengths in whole milliseconds. The dashed line shows the recorded level at 100%. The curve shows the intended volume over the full cue. Raising several overlapping sounds can cause clipping. **Mute cue** silences only this cue and keeps its settings. The player's **Mute** button affects only the listening session.
3. Choose **Apply mix** to stage a change, then play or seek to hear it. Both fades together must fit within the cue. **Cancel changes** discards the fields. **Reset mix** fills in the original level, unchecks mute and clears both fades. Apply the reset to remove the override. Undo and redo also work for mix changes.
4. Choose **Check episode**, **Apply to source draft**, then save the document. Reopen it to export the current timeline or compare earlier versions. Changes require a fresh review. Rebuilding from the storyboard starts with the original sound settings.

In the sample, `C01` lasts 400 ms. The picture in C002 and C003 keeps only the first 8/24 seconds. C003 lowers the volume to 50% with a 100 ms fade in and a 150 ms fade out. The fade out starts 250 ms into the cue. The picture cut interrupts it at about 22% of the recorded level. Splitting or trimming never restarts a fade. Text in the storyboard's fade field remains a production note. See the [audio measurements and archive check](test-results/film-mix/README.md).

## Place independent audio tracks

Use **Audio tracks** for a recording that should keep its time when shots move. A [sound cue](#mix-a-sound-cue) follows a particular shot instead. Both play together. The [four-cut workspace](test-results/film-audio-tracks/Last%20Train.viento.zip) demonstrates the difference.

1. Import audio in Media, save the episode and open **Episode brief → Edit timeline**. Generate the picture track first if necessary.
2. Position the playhead. Choose **Audio tracks → Add audio clip**, a recording and one of **Dialogue**, **Music**, **Ambience** or **Foley**. The episode's voice and music settings apply to the corresponding tracks. The initial range covers up to one second of the picture. Check it against the recording.
3. Set **Start frame on timeline** or use **Start at playhead**. **In frame** and **Out frame (exclusive)** select the part of the recording to use. All three fields use the picture sequence's frame rate. A recording can continue through a picture cut, overlap another clip or play several times with different settings.
4. Set volume and fades, then choose **Apply audio clip**. Independent fades start and end at the trimmed recording boundaries. The total fade length must fit the clip. Select a block or use the clip list to edit it again. Drag a block horizontally to change its start frame. Release to review the position, then apply or cancel. Use the numeric field for exact placement on long timelines.
5. **Go to clip start** pauses on the clip's first frame. Use **Mute clip** to isolate one recording or **Mute track** to silence a lane. Track mute and removal are undoable timeline edits. The player's **Mute** button remains temporary.
6. Choose **Check episode → Apply to source draft** and save in the source editor. Reopen to compare cuts or export. Each applied timeline draft adds one version. Rebuilding from the storyboard starts a fresh picture sequence without independent clips.

The four lanes use the same scale. Overlaps within a lane stack vertically. The striped area beyond the picture end stays in the project and export. Playback stops at the picture end, so extending the picture can reveal a previously clipped tail. A short recording leaves silence after its last sample and triggers a warning during preview.

**Try frame 23 in C004.** Music A001 crosses the cut at frame 20. Ambience A002 crosses the cut at 28. Both play over shot cue C01. Moving the middle picture changes where C01 plays while A001 and A002 retain their sequence positions. [See the overlap and measurements](test-results/film-audio-tracks/README.md).

## Add captions and overlays

Open the [five-cut workspace](test-results/film-layers/Last%20Train.viento.zip) or create a picture track in a saved episode. To try the example, open `documents/episodes/platform.json`, then **Source → Episode brief → Edit timeline**. Keep the current cut selected for editing. Seek to frame 23 and toggle **Show layer bounds** to see where each layer sits, even when two pictures look alike. The outlines and IDs belong to the monitor only.

1. Open **Captions and compositing**. Move the playhead to the desired first frame. Choose **Add caption**, **Add text**, **Add image** or **Add video**. Enter a start and an exclusive end. A caption from 18 to 30 appears on frames 18 through 29. Another can begin at 30.
2. Use a caption for subtitles and a text overlay for a title or label. Type literal text, including line breaks. Set the font size in project pixels, the color and an optional dark backdrop. Text wraps in the box and clips at its edges. Check long lines in the monitor. Shot dialogue stays in the storyboard until you create a caption.
3. For a picture, choose registered media. **Fit inside** preserves the whole picture. **Crop to fill** fills the box from its center. A video starts at the selected source frame and continues across shot changes. Its built-in sound is muted. Use an [audio track](#place-independent-audio-tracks) for sound.
4. Set left, top, width, height and opacity as whole percentages. The box must fit inside the episode canvas. To split the screen equally, make both pictures 50% wide and 100% high, set both tops to 0%, then use left positions of 0% and 50%.
5. Choose **Apply layer** to preview the change. Select a block or use **Caption or overlay** to edit it again. Use **Go to layer start**, **Bring forward**, **Send backward** or **Remove layer**. The upper block appears in front. The single caption lane stays above every overlay.
6. Finish or cancel any open fields before switching tools. Undo and redo affect the working cut. Choose **Check episode → Apply to source draft**, then **Save** in the source editor to append a version.

Layers follow the sequence clock when picture clips move or split. The picture end limits playback. Extending it reveals any retained tails. Each cut accepts up to 512 layers within the source size limit. At a given frame the monitor supports one caption plus eight overlays, including up to three overlay videos. Text accepts up to 1,024 UTF-16 code units. The font size range is 1–2,048 project pixels.

[See the four layers and three sounds together at frame 23](test-results/film-layers/README.md).

## Animate layers and transition between shots

Try [Last Train with six saved cuts](test-results/film-motion/Last%20Train.viento.zip). Open `documents/episodes/platform.json` and choose **Source → Episode brief → Edit timeline → Keyframes and transitions**. Compare C005 and C006 at frame 23. In C006, the title and inset video move while the base picture dissolves. **Show layer bounds** follows the changing rectangles.

### Animate a layer

1. Add a [caption, title, image or video](#add-captions-and-overlays) first. Select it in **Keyframes and transitions**. The highlighted strip marks its time range.
2. Seek to a frame inside the layer and choose **Sample at playhead** to fill in the current position, size and opacity. Sampling rounds to whole percentages. You can also enter the absolute **Timeline frame** directly. The layer's end frame is excluded.
3. Set the rectangle and opacity. **Linear interpolation** moves at a constant rate. **Ease in and out** starts and ends slowly. **Hold, then switch** preserves the previous values until the chosen frame. The easing applies on the way *into* this keyframe.
4. Choose **Add keyframe** or **Update keyframe**. A diamond marks each saved point in the working cut. Choose a diamond to inspect it. Editing a different frame adds a point there and keeps the original. Use **Remove keyframe** to delete the old point.
5. Preview in both directions. The first segment starts with the layer's initial values unless a keyframe overrides them at offset zero. After the last keyframe, the layer holds its final values. Video playback follows the source clock even while the rectangle is held.

Keys move with their layer. Remove keys outside a shorter range before shortening the layer. Removing the layer also removes its keys. Undo restores them together. Up to 256 keys fit on a layer and 4,096 in a cut, subject to the episode size limit. Text box dimensions affect wrapping and clipping. Font size stays in project pixels.

### Blend two picture clips

Select the **Incoming clip**. Choose **Dissolve** for a gradual blend or **Wipe** for a reveal from left to right. Enter a duration of 1 to 600 frames within that clip. For the outgoing picture, choose one of the following options.

- **Freeze last frame** holds the last included frame of the previous clip.
- **Play past out point** reads additional frames starting at the previous clip's exclusive out point. Check the original recording for sufficient footage. The monitor warns when it runs short.

Choose **Apply transition** to inspect the midpoint. **Go to cut** locates the first blended frame. **Remove transition** restores a hard cut. A transition follows the incoming clip when reordered. Remove or shorten it before an edit that would place the clip first or leave too few frames. Overlays stay above both pictures. The sequence length, shot cues and independent audio timings stay fixed.

**Check episode → Apply to source draft → Save** appends a new version. [See the frame measurements and restored six-cut workspace](test-results/film-motion/README.md).

## Compare versions without losing a cut

**Cut version** shows saved versions in read-only mode. Choose **Current cut** or **Timeline draft** to resume editing. The first saved edit is `C001`. A later edit appends `C002` and names `C001` as its parent. Undo history lasts for the open session. Saved versions travel with the episode and its full project archive.

In [the example](test-results/film-timeline/README.md), compare [C001](test-results/film-timeline/EP01-C001-timeline.json) and [C002](test-results/film-timeline/EP01-C002-timeline.json). The first and last clips match. The middle clip changes from a 72-frame still to eight frames of video. The sequence contracts from 132 to 68 frames. A Foley cue originally at frames 20–29 now covers frames 20–27.

- Editing the sequence leaves the original shot order and author estimates intact. A new cut always needs its own review candidate. Existing MP4 review records remain in the episode.
- Changes to the saved plan, script or referenced sources can make a cut stale. Resolve plan errors, reopen the saved episode and choose **Rebuild from storyboard** to start again. This also changes the time base when you select a different frame rate. Confirm the rebuild to replace the working draft. Earlier saved cuts remain available.
- Clip media are pinned by asset ID and SHA-256. Keep old media registered and retain the project archives. Replacing bytes in place can make an earlier edit impossible to reconstruct. When only a cut-specific asset has changed, reselect the media explicitly.
- The picture track lists sound hints intersecting the selected source range. A split can divide a hint across both clips. A move carries its range with it. A trim can remove it from the sequence. Check the omitted count and IDs in the export. The original cue remains in the plan.

## Render an MP4 on Linux

Studio 0.4.0 can render the **latest saved cut** in the local Linux editor or from the command line. **Export current timeline** still downloads a JSON handoff. **Render MP4** creates a movie. Neither changes the episode, appends a cut, imports a video into Media or approves it for delivery.

### Prepare the local editor

Use the [local editing service](GETTING_STARTED.md#open-an-existing-workspace-in-a-browser) on Linux (x64 or arm64). The host needs `/usr/bin/ffmpeg` with the `libx264` and AAC encoders, `/usr/bin/ffprobe`, and `/usr/bin/python3` with Cairo and Pango. The relevant Debian packages include `python3-gi`, `python3-gi-cairo`, `python3-cairo` and `gir1.2-pango-1.0`. Install system fonts that cover your captions. Restart the local service after installing tools. Studio installs no tools or fonts. This renderer is unavailable on Windows and mobile.

1. Import the [six-cut Last Train workspace](test-results/film-motion/Last%20Train.viento.zip) into a fresh location. Open `documents/episodes/platform.json`, then **Source → Episode brief → Edit timeline**. Leave **Cut version** on **Current cut**. Selecting C006 from the history list opens a read-only comparison, even when that version is the latest.
2. For your own edit, finish any open fields, then **Check episode → Apply to source draft → Save**. Reopen the timeline. A pending edit, a historical selection or a stale source prevents rendering. If **Render MP4** is missing, check the local tools. Open the editor at its local address, usually `127.0.0.1`. Starting the service with `VIENTO_DISABLE_FILM_RENDER=1` hides this option.
3. Choose **Render MP4**. The editor pauses preview and shows the job ID and completed frame count. Use **Cancel render** to stop and discard partial output. Wait for the file to be ready even after the counter reaches the last frame. A new attempt starts from the beginning.
4. Choose **Import for review** to register the result and open [Review and delivery](FILM_SHORTS.md#review-the-actual-cut) with that MP4 selected. To keep a separate file, use **Download MP4** first. The editor checks the byte count and SHA-256 before offering the file. Save it under a new name. Choosing **Clear temporary video** or leaving the timeline releases the service copy. The service retains up to two completed movies. Results expire after 15 minutes and can be removed earlier to make room for another job. Download promptly, especially when sharing the service with another tab.
5. Watch the result muted and with sound. [Compare two versions](FILM_SHORTS.md#compare-two-movies), then [record and deliver the chosen master](FILM_SHORTS.md#deliver-a-saved-master). An MP4 produced outside Studio can enter the same process through Media.

**Check the example.** C006 has 68 frames at 24 fps, about 2.83 seconds. At frame 23 the title and inset are moving, the dissolve is halfway through and three sounds overlap. At frame 30 the wipe is halfway through. Both base pictures use similar blue test imagery. See the [frame guide](test-results/film-motion/README.md) and [render checks](test-results/film-render/README.md).

### Render from the command line

Run from the repository root with [Studio Core prepared](GETTING_STARTED.md#open-an-existing-workspace-in-a-browser). Use the restored workspace directory and an existing output directory outside both the project and its asset store. The example uses the episode object's registered UUID in Last Train. For another project, obtain that ID from the episode's registration in `metadata/documents` or the Lese **List episodes** example.

```sh
npm run film:render -- --root "/path/to/Last Train" \
  --episode 5b0ee832-c7fe-47ee-87fb-d19225634090 \
  --output "/path/to/exports/last-train-C006.mp4"
```

Use an unused `.mp4` name on a filesystem that supports hard links. The command refuses to replace an existing file. Press Ctrl+C to cancel. The final JSON report identifies the cut and includes the output size and SHA-256 on success. On a source conflict, reopen the episode, check its references and render again. The service checks the World, episode, cut and registered media before encoding and again before making the movie available.

### What the renderer accepts

| Item | Current behavior |
| --- | --- |
| Output | H.264 (`yuv420p`) in MP4 at the episode's dimensions and the cut's rational frame rate, with stereo AAC at 48 kHz. |
| Picture | PNG, JPEG and static WebP. Use opaque MP4, MOV or WebM video with square pixels and no rotation. SVG and GIF are unsupported. Source pictures and videos can be up to 8,192 pixels on each side and 16,777,216 pixels per frame. Check that each video covers its source range, including extra frames for **Play past out point**. A clip deliberately left without media shows a black card with a shot label. |
| Layers | The renderer samples saved keyframes, transitions and layer order. Pango draws captions and titles as literal text. Fonts, wrapping, scaling and decoded frames can differ from the browser. Inspect the actual MP4. |
| Sound | Only recorded cues and independent audio clips enter the mix. Camera and overlay video audio stay muted. The renderer applies the saved levels, mutes and fades at the same offsets as preview. The player’s temporary **Mute** setting has no effect. A short recording leaves silence at its tail. Peaks over full scale clip, so lower overlapping levels if needed. |
| Limits per job | Up to 120 seconds. Width and height must both be even and at most 4,096 pixels, with at most 8,294,400 pixels per frame. Up to 128 referenced assets totaling 512 MiB, 512 scheduled audio intervals totaling 1,200 seconds, and an MP4 smaller than 256 MiB. One job runs at a time per service. The renderer has a 15-minute time limit. |

## What the file contains

The optional `cuts` array is added to a `viento-film-episode` v1 document on the first applied edit. Opening a project does not rewrite it. The last entry is active. The structured editor appends a version per applied timeline draft, up to 128 versions and 512 clips per version, subject to the episode source size limit. A hand-edited JSON file has no protected history. Keep a full archive before changing it manually.

The original `viento-film-handoff` v1 continues to describe the storyboard in milliseconds. **Export current timeline** downloads `viento-film-timeline` with the saved cut, source plan and references, frame ranges, projected cues and a separate review fingerprint. Without independent audio, visual layers or transitions, a cut uses v1 by default and v2 when it has cue overrides. Its `cut.mix` entries identify the cue and store `gainPercent`, `muted`, `fadeInMs` and `fadeOutMs`. Apply linear amplitude changes from the original cue start, including the recording offset of each retained interval. Unlisted cues use 100% volume with no mute or fades. Media bytes live in the workspace. Use a full `.viento.zip` for transfer.

A cut with independent audio and no visual layers or transitions exports v3. The optional `cut.audioTracks` stores populated lanes with their mute states and up to 512 clips in total. Each clip has a cut-local ID, registered audio ID and revision, sequence start, source range, level, mute and fades. `audioProjection.clips` also reports `endFrame`, the number of frames inside the picture (`durationFrames`), and the exclusive `playedSourceOut`. The mix follows the full trimmed range even when a picture ends early. Older cuts retain their export format and review fingerprints.

A cut with static captions or overlays and no transitions exports v4. The optional `cut.layers` array stores the authored stack back to front. `layerProjection` gives the episode canvas dimensions, placement and font units, stack order, sequence origin and video mute rule. Its `clips` keep the authored ranges and report `durationFrames` within the picture, including zero for hidden layers. Video entries also report the exclusive `playedSourceOut`. Overlay media are pinned by ID and revision and travel with a full project archive. Mix and audio projections still accompany the cut when present.

A cut with keyframes or transitions exports v5. The optional `cut.keyframes` and `cut.transitions` hold the editing data. `motionProjection` adds absolute keyframe positions, transition ranges and the starting source frame of each outgoing picture. For smooth easing, normalized progress `t` becomes `t² × (3 − 2t)`. The incoming picture's share of a dissolve, or the visible fraction of a wipe, is `(index + 1) / (durationFrames + 1)` for zero-based transition frame `index`. A one-frame blend shows a 50% mix. All earlier export versions remain readable with unchanged fingerprints.

The sequence uses a single rational time base. Studio rounds cumulative shot boundaries and guarantees at least one frame per shot when generating. It never rounds an edited range back to milliseconds. Source offsets use this same time base. They denote time in the file and do not count encoded frames of a variable-rate video. Cue ranges round outward to cover the intended sound and intersect each clip's half-open range.

The single-clip inspector warns about a source range longer than the loaded video. The sequence monitor seeks and plays native browser media. It cannot guarantee exact decoded-frame identity or measure speaker and display latency. [Lese film controls](LESELANG_CONTROL.md#film-episode-scope) can inspect saved frames, cue offsets, audio placements and visual layers. [Film motion](LESELANG_CONTROL.md#film-motion-scope) reads animated positions and transition progress without moving the playhead. Its [render queries](LESELANG_CONTROL.md#inspect-a-render-plan-or-job) can compare the latest saved plan with a local job.
