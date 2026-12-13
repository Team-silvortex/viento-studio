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

The JSON format is `viento-film-handoff` v1. Array order determines the shot order. `timing.timeline` uses one-based order and contiguous estimated milliseconds. A cue's origin is always its shot start. Choose **Edit timeline** to [turn this plan into an editable picture track](FILM_TIMELINE.md). Select a frame rate, trim, split, reorder or replace clips, then check, apply and save. The timeline has its own export and review identity. The edit manifest stays a plan. Render the movie externally for now and register the exported MP4 in Studio.

## Review the actual cut

Open the saved brief, run **Check episode**, then open **Review and delivery** and select the registered MP4. Use the player if the host supports its codec. Watch once muted on a phone to check cause and effect, spatial continuity and legible subtitles. Listen again to check dialogue, timing, levels and synchronization. Note actual measurements from the export. The episode check does not measure these properties.

Use **Add review record**, check again, apply and save. Reopen for each stage.

| Stage | What to record |
| --- | --- |
| Review candidate | Link the exact export. This can start a new review at any time. |
| Director approved | Record the actual decision with both muted and sound-on findings. |
| Designated master | Identify that same approved file as the master. |
| Publication authorized | Record the separate authorization for the master. |
| Published | Record the existing public HTTPS link. Studio makes no publication request. |

After the candidate, each step requires the immediately preceding stage for the same cut and both viewing notes. The editor appends records. Each carries the episode version, fingerprint, referenced source revisions and MP4 ID and hash. A changed script, shot order, credit, linked source or video can invalidate the current decision. Earlier entries remain in the file. Keep older source archives too. A hash cannot recover overwritten bytes, and an editable JSON record is not a signed approval.

## Implementation and scope

- The saved document uses `viento-film-episode` v1, with up to 256 shots, 512 cues, 512 credits and 128 review records. The brief uses registered object IDs. A shot's scene is a screenplay document, independent of a game scene.
- The local project service reads a saved snapshot. Opening the form does not stream the media library. Handoff and recording check the referenced files by SHA-256. A changed or unavailable source requires a fresh check. Applying edits returns to the ordinary document save flow.
- The structured editor runs in the local web and desktop editor code. Mobile offers template creation and ordinary source editing. See [Lese film operations](LESELANG_CONTROL.md#film-episode-scope) for saved reads and pure shot and clip previews.
- [Rough cutting](FILM_TIMELINE.md) includes [continuous preview with sound cues](FILM_TIMELINE.md#play-across-clips). The review player still uses an externally produced video. Mixing and final rendering remain [planned](ROADMAP.md#film-editing-and-rendering).
