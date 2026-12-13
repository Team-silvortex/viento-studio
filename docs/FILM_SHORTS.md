# Make a vertical narrative Short

Choose **Library → New → Film → Production preset → Vertical narrative Shorts**. The standard [Film starter](FILM_WORKFLOW.md) remains available. Shorts adds one structured **Episode brief** to the same eight document types. The defaults are 1080 × 1920 and 30 seconds. Change both for your production. A standalone episode needs no series guide.

To explore a saved example, import [Last Train](test-results/film-shorts/Last%20Train.viento.zip) into an empty location. Open its episode in **Source** mode and choose **Episode brief**. Its two shots and one sound cue show how order and identity work. The tiny clip is a playback test pattern. The [test report](test-results/film-shorts/README.md) records the exact checks.

## Start a new episode

1. Save a screenplay scene with the full dialogue. Create reusable character, prop and location documents as needed. For a series, keep recurring details in the film overview and link it as the series guide. Write only the changes for this episode in the brief.
2. Import images, audio and video in [Media](MEDIA_RESOURCES.md). Keep earlier versions registered under their own IDs. The brief selects saved documents and registered assets. Close and reopen it after adding a file.
3. Create an **Episode brief** document in JSON. In the source editor, open **Episode brief**. Give the episode a title, ID and version. Describe the change the audience should see, select the lead if needed, then fill in the ending.
4. In **Shot list**, add each shot, choose its scene and give it a unique ID. Record what was true before the action, what changes and how the audience sees the result. Add framing, dialogue or subtitles, speaker, location, prop, continuity and visual media as needed. Use the arrows to reorder. The bar jumps to a shot and shows its estimated start. Its width represents planned duration.
5. In **Sound cues**, choose a shot and enter integer milliseconds from its start. For example, a door click at 250–600 ms in `S02` stays there when `S02` moves first. Choose dialogue, music, ambience or Foley. A fade describes intent. Record silence explicitly with **No voice track** or **No background music**. A subtitle can still have a speaker without a recorded voice.
6. In **Asset credits**, check the version, origin and allowed use of each file. Selecting media only establishes a reference. It cannot verify permission to use a work.
7. Choose **Check episode → Apply to source draft**, then **Save** in the editor. An incomplete, structurally valid brief can be saved. Reopen the brief and check again before exporting or recording a review.

The shot ID belongs to the shot. Moving a shot preserves its links. Check the adjacent shots for screen direction, continuity and sound after a move or replacement. For a new cut, retain the previous media, increment the episode version and export a new handoff.

## Share the plan

The check flags duplicate IDs, missing or mismatched references, required shots without actions or results, invalid cue ranges, conflicting sound settings and time over budget. Every shot needs a saved scene and a positive duration. Optional shots count toward the current estimate. Correct the source if the JSON has duplicate keys or does not match the versioned shape.

| Download | Purpose |
| --- | --- |
| [Export storyboard](test-results/film-shorts/EP01-storyboard.md) | Read the numbered shots, dialogue, sound cues and credits in Markdown. |
| [Export edit manifest](test-results/film-shorts/EP01-handoff.json) | Read the episode, registered source IDs, relative paths, revisions and estimated shot intervals in JSON. |
| Full `.viento.zip` archive | Move the author project, source documents, actual media and saved review records together. Restore into a fresh location. |

The two handoff downloads share a fingerprint. They carry no video bytes. Give the editor the source files as well. Ordinary document sharing can include referenced media. Use a full archive to keep the document identities and review history together.

The JSON format is `viento-film-handoff` v1. Array order determines the shot order. `timing.timeline` uses one-based order and contiguous estimated milliseconds. A cue's origin is always its shot start. Choose **Edit timeline** to [turn this plan into an editable picture track](FILM_TIMELINE.md). Select a frame rate, trim, split, reorder or replace clips, then check, apply and save. The timeline has its own export and review identity. The edit manifest stays a plan. In Studio 0.4.0, [render an MP4 on Linux](FILM_TIMELINE.md#render-an-mp4-on-linux) from the latest saved cut, or use an external editor. A completed render can go directly to review. External files enter through Media.

## Review the actual cut

From a completed timeline render, choose **Import for review**. Studio registers the verified movie, reuses an identical available MP4 when possible and opens **Review and delivery** with the movie selected. The asset remains in Media if you leave without recording a decision. If import could not be confirmed, check Media before repeating it. A changed episode, edit or source needs a fresh check and render.

For an external MP4, register it in Media first. Open the saved brief, run **Check episode**, then open **Review and delivery** and select the registered MP4. Use the player if the host supports its codec. Watch once muted on a phone to check cause and effect, spatial continuity and legible subtitles. Listen again to check dialogue, timing, levels and synchronization. Note actual measurements from the export. The episode check does not measure these properties.

Use **Add review record → Check episode → Apply to source draft → Save**. Reopen the saved brief, check again and choose **Review and delivery → Continue to …** for the next stage. This selects the same video. Enter both findings and repeat the recording and save steps. The editor preserves previous receipts. Recording **Published** documents an existing release and never sends the movie anywhere.

| Stage | What to record |
| --- | --- |
| Review candidate | Link the exact export. This can start a new review at any time. |
| Director approved | Record the actual decision with both muted and sound-on findings. |
| Designated master | Identify that same approved file as the master. |
| Publication authorized | Record the separate authorization for the master. |
| Published | Record the existing public HTTPS link. Studio makes no publication request. |

After the candidate, each step requires the immediately preceding stage for the same cut and both viewing notes. The editor appends records. Each carries the episode version, fingerprint, referenced source revisions and MP4 ID and hash. A changed script, shot order, credit, linked source or video can invalidate the current decision. Earlier entries remain in the file. Keep older source archives too. Hashes identify bytes, while editable receipts carry no digital signatures.

## Compare two movies

Open [the seven-cut example](test-results/film-delivery/README.md) in a fresh workspace. In the checked review panel select **Version A** and **Compare with B**. For example, compare the C007 candidate with C006 at 0.960 seconds. The title changes from *LAST TRAIN* to *NEXT STOP*. A newly imported selection can also serve as A before its first receipt. Clear unsaved review inputs to return to the saved version selectors.

- Use **Play together**, **Pause both** and the shared scrubber. Both players seek to the same elapsed time and stop at the shorter duration. This mode uses the browser's video clocks. It does not align individual shots across recuts or promise exact frame locking.
- Start with **Mute both**. Switch **Listen to** between **Audio A** and **Audio B** to check one soundtrack at a time. Choose **Show A only** to inspect a longer tail.
- The selectors identify saved receipts by cut, stage, movie and record number. Selecting an older receipt for comparison leaves the active decision and delivery target unchanged. Unavailable recordings remain in history.

## Deliver a saved master

**Download package** becomes available for the current saved **Designated master** or a later stage in the same review sequence. Reopen the brief and choose **Check episode → Review and delivery** after saving. Finish or clear pending notes first. A new candidate starts a fresh cycle. Missing approvals, changed media and stale source revisions block delivery.

The ZIP contains `movie.mp4`, `manifest.json`, `reviews.json`, `timeline.json` and `SHA256SUMS`. Storyboard-only episodes use `handoff.json` in place of the timeline. Review the contents before sharing. The plan includes the episode text, relative references and credits. The receipts include both viewing notes and any recorded publication link. Only the selected review cycle travels with this package. Keep a separate full `.viento.zip` for the editable project, earlier decisions and source media.

The local editor and CLI can package a registered master without the Linux renderer. The CLI takes the episode registration UUID. Use an existing destination directory outside the project and asset store, with a new filename on a filesystem that supports hard links.

```sh
npm run film:delivery -- --root "/path/to/Last Train" \
  --episode 5b0ee832-c7fe-47ee-87fb-d19225634090 --output "/path/to/exports/EP01-C007.zip"
```

After extracting into an empty directory, run `sha256sum -c SHA256SUMS` there and play the movie. The host checks the movie and referenced media before returning the ZIP. The limits are one active package per service, 256 MiB of movie data and 272 MiB total, including the JSON and archive overhead. [Lese can check the saved decision](LESELANG_CONTROL.md#inspect-reviews-and-delivery) without downloading files.

## Implementation and scope

- The saved document uses `viento-film-episode` v1, with up to 256 shots, 512 cues, 512 credits and 128 review records. The brief uses registered object IDs. A shot's scene is a screenplay document, independent of a game scene.
- The local project service reads a saved snapshot. Opening the form does not stream the media library. Handoff and recording check the referenced files by SHA-256. A changed or unavailable source requires a fresh check. Applying edits returns to the ordinary document save flow.
- The structured editor runs in the local web and desktop editor code. Mobile offers template creation and ordinary source editing. See [Lese film operations](LESELANG_CONTROL.md#film-episode-scope) for saved reads and pure shot, clip and cue mix previews.
- [Rough cutting](FILM_TIMELINE.md) includes [continuous preview with sound cues](FILM_TIMELINE.md#play-across-clips). Studio 0.4.0 adds [volume, mute and fades](FILM_TIMELINE.md#mix-a-sound-cue). Use [independent audio tracks](FILM_TIMELINE.md#place-independent-audio-tracks) to keep a recording fixed in the sequence. Add [timed captions, titles and picture overlays](FILM_TIMELINE.md#add-captions-and-overlays) to the saved cut. Use [keyframes and transitions](FILM_TIMELINE.md#animate-layers-and-transition-between-shots) to animate them and blend shots. Rendering an MP4 leaves the review history unchanged. [The local delivery check](test-results/film-delivery/README.md) covers package integrity. Production mastering and external distribution remain separate work.
