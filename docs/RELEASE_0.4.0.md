# Viento Studio 0.4.0

13 December 2026 · Source release

A saved cut can now become a review movie and a recipient package. The [Last Train author archive](test-results/film-delivery/Last%20Train.viento.zip) contains seven cuts, two review movies and five review records. Open a copy, compare C006 and C007, then inspect the [C007 delivery ZIP](test-results/film-delivery/EP01-C007-delivery.zip).

## Edit and render a film

- Adjust [cue volume, mute and fades](FILM_TIMELINE.md#mix-a-sound-cue). Place [independent audio clips](FILM_TIMELINE.md#place-independent-audio-tracks) across shot boundaries.
- Add [subtitles, titles and inset pictures](FILM_TIMELINE.md#add-captions-and-overlays). [Animate a layer](FILM_TIMELINE.md#animate-a-layer) with keyframes and use dissolves or wipes between shots. Saving creates another cut and retains earlier versions.
- [Render the latest saved cut](FILM_TIMELINE.md#render-an-mp4-on-linux) from the local Linux editor or with `npm run film:render`. The renderer needs FFmpeg, FFprobe, Python, Cairo, Pango and appropriate fonts. Rendering leaves review decisions and the source episode unchanged.
- [Return the movie to review](FILM_SHORTS.md#review-the-actual-cut), [compare two versions](FILM_SHORTS.md#compare-two-movies) and explicitly designate a master. [Deliver that master](FILM_SHORTS.md#deliver-a-saved-master) from Studio or with `npm run film:delivery`. Keep a separate author archive for further editing.

The [Film catalog](LESELANG_CONTROL.md#film-episode-scope) exposes 32 Lese operations. The separate [motion catalog](LESELANG_CONTROL.md#film-motion-scope) exposes 22 operations, including eight shared reads. Its render and review queries report the saved state. Authors still choose when to save, render, approve and deliver.

## Edit projects and scene drafts

[Project assembly](ARCHITECTURE.md#project-lifecycle-and-editor-views), [catalog search and presentation](ARCHITECTURE.md#document-directory-and-presentation) and [document creation](ARCHITECTURE.md#document-creation-and-input-modes) have separate responsibilities. New drafts preserve the selected type and reject stale template and field results. Path checks include the implied extension.

[Scene tools](ARCHITECTURE.md#scene-tools-and-the-source-editor) verify the active document and its saved version before returning edits. Switching projects or changing the draft retires pending proposals. The 3D preview can locate an object in source. Applying a layout or transform updates the draft and leaves the normal Save conflict check in place. Returning from a script can restore a retained behavior draft within the same session.

## Verification and limits

See the [0.4.0 checks](test-results/release-0.4.0/README.md), [film delivery walkthrough](test-results/film-delivery/README.md) and [scene handoff checks](test-results/editor-scene/README.md). This is a source milestone. The [local installation](STATUS.md#versions-and-delivery) retains its previous acceptance record. Sustained game play, a standalone game package, installed builds and device validation have separate [acceptance gates](MILESTONE_0.5.0.md#required-exit-gates).

[Previous release](RELEASE_0.3.9.md) · [Roadmap](ROADMAP.md)
