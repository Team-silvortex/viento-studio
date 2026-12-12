# Viento Studio 0.3.6

12 December 2026 · Source release

This release gives authors explicit control over how to use a saved object across project types. It also adds opt-in player saves to hosted Godot projects and documents a complete 2D authoring workflow from the Blank starter.

## Choose how to use an object

**Create projection** now starts with an empty subtemplate field. Choose a literary, theatrical or game interpretation, or reuse an existing projection. Editing a saved projection keeps its source, identity and embedded template.

Both projection and 2D recipe creation select a document type automatically only when the project has exactly one. If multiple types share a display name, the picker shows their IDs. In a drama or film project you can keep **Scene** for screenplay text and choose **Document** for a JSON recipe. Review the JSON and choose **Create recipe draft** to open it in the editor. Ordinary **Save** registers the recipe.

[Projection guide](OBJECT_PROJECTIONS.md) · [Scene recipes](SCENE_COMPOSITION.md) · [Six-starter checks and browser results](test-results/workload-choices/README.md)

## Build a complete 2D project from Blank

The [first-game tutorial](FIRST_2D_GAME.md) joins definitions, projections, four scenes, physics, camera, HUD, audio, animation and behaviors. The recorded editor session saved 32 documents and nine assets through Studio. The native Godot checks exercised collection, a locked gate, victory, damage, failure, pause and retry. They repeated the route after relocating the generated project ZIP. The recipient still needs Godot.

The [authoring and runtime evidence](test-results/full-blank-topdown/README.md) identifies reused public scripts and media, the window observer and the 89 Lese worker runs against the saved project.

## Save selected player progress

Godot adapter **0.50.0** adds a hosted progress interface for project builds. Rebuild older projects to use it. Single-scene builds and Bevy do not provide this interface. Supply a progress profile when launching through the CLI to grant access to a specific slot and set of keys. The host stores those values outside the author workspace and generated build. Without a grant the game has no access to the slot.

In the [Crystal Courtyard reference project](GAME_PROGRESS.md#continue-crystal-courtyard), press **S** during play and wait for **Saved**. Relaunch with the same profile and choose **Continue** to restore collected crystals and health at a safe spawn. The game derives score and gate state from those values. **New Game** and retry leave the previous save intact until the next explicit save. A competing save stops publication. Interrupted writes can be diagnosed, and recovery remains open.

The separate [Lese progress scope](GAME_PROGRESS.md#lese-read-scope) offers three read-only operations for slot status, key pages and typed values. The 32 saved-World operations and three task reads keep their existing scopes. Lese cannot publish or repair player saves.

[Storage checks](test-results/game-progress-storage/README.md) · [Hosted Godot checks](test-results/game-progress-runtime/README.md) · [Checkpoint and conflict checks](test-results/topdown-progress/README.md)

## Maintain the repository and review evidence

- [Development storage](DEVELOPMENT_STORAGE.md) explains how to preview and reversibly omit optional historical attachments from a local checkout. Source packages include full evidence by default. The optional lean archive records omitted files and their hashes.
- The [function atlas review](FUNCTION_ATLAS_REVIEW.md) records the workload, host, backend and evidence behind each acceptance decision. Earlier scores and measurements retain their original scope.

## Verification and remaining work

[Release verification](test-results/release-0.3.6/README.md) records checks for the versioned source. The development reports above retain their original 0.3.5 working-tree dates and inputs. This release does not update an installed application.

Interrupted-save recovery, sustained sessions, the second reference game, standalone distribution and installed-candidate testing remain on the [roadmap](ROADMAP.md) and [0.5.0 acceptance list](MILESTONE_0.5.0.md).
