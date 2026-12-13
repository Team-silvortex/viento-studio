# Viento Studio 0.4.1

13 December 2026 · Source release

You can now interrupt a slow lookup in a build report, return to your original diagnostic and keep moving through the project. This patch also fixes what the editor shows after a save conflict or an interrupted index refresh.

## Keep your place while editing

- **Open a document.** Edit loads the file and its matching revision before the first keystroke. A late preview cannot replace the draft or unlock a newer request. See [source ownership](ARCHITECTURE.md#opening-an-existing-document).
- **Resolve a conflict.** Choosing **Load latest (discard draft)** replaces the draft with the verified file. Leave the editor and the same text stays visible. Choose **Keep draft** to retain your own edits. If you create a document and the index refresh fails, its entry and content are available immediately. [Retry the refresh](PROJECT_WORKFLOW.md#6-save-and-inspect-the-result) without saving again.
- **Inspect a build.** Press Tab during a pending lookup in the same file. Close the problems list to resume from your selection. F8 and the file buttons check the destination before switching. A direct click on another document still selects it first. [Follow a repair back to its original target](PROJECT_BUILD.md#fix-a-diagnostic-and-review-again).
- **Create an input map from an assembly.** Return to the same member order, entry scene and draft settings. Saving a map registers the map alone. Select it, review the assembly and save that separately. [Try the round trip](PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft).

## Try Night Ferry

[Download the editable project](showcase/night-ferry.viento.zip?raw=true) or use the copy in `docs/showcase/`. Import it into a new folder in the desktop library. [Move the boat, undo and redo](../README.md#move-the-ferry) without installing a game engine. The [English](../README.md) and [Simplified Chinese](zh-CN/README.md) homepages include a short recording, a still image and links to game and film examples.

## Development and verification

[Source navigation](ARCHITECTURE.md#review-repair-and-source-navigation), [build review](test-results/build-review-session/README.md) and [input-map returns](ARCHITECTURE.md#assembly-draft-and-new-input-map-continuation) now separate session decisions from browser controls. These changes leave author file formats, engine protocols and [Lese permissions](LESELANG_CONTROL.md) unchanged.

[Source verification](test-results/release-0.4.1/README.md) · [Platform and installation status](STATUS.md) · [Previous release](RELEASE_0.4.0.md) · [Roadmap](ROADMAP.md)
