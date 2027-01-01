# Viento Studio 0.4.8

1 January 2027 · Source release

You can now change the default speed of a whole cast and let one traveler keep walking at the old pace. Studio shows which saved instances would change and holds your shared draft while you edit the exception in the same window.

## Keep one traveler at 180

1. Start with two travelers who share a movement speed of 180. In **World & objects**, select their projection, open **Edit projection settings**, enter 320 and choose **Preview change**.
2. Find the second traveler by scene and instance ID. Choose **Edit Speed for this instance only**, leave the value at 180 and preview it. The number stays the same. Its source changes from the shared projection to this instance.
3. Choose **Apply to source draft**. You can undo the edit or choose **Save changes** to write just the scene.
4. Choose **Return to projection review**. Studio checks the saved project again. After saving the exception, only the first traveler should still follow the speed change. After undoing it, expect both. Review and save the shared setting separately, then rebuild.

[Follow the complete example](OBJECT_PROJECTIONS.md#keep-one-instance-at-its-current-speed) or [restore inheritance](OBJECT_ACTIONS.md#edit-one-instance) later. The window holds one shared draft in memory. Save it before reloading or closing. If another editor saved first, [compare the conflicting fields](OBJECT_PROJECTIONS.md#when-another-editor-saves-first) and preview your choices again.

## Find the value that drives the scene

- In **Scene preview**, choose [**View field source**](WORLD_PROJECTION.md#trace-a-saved-scene-field) to tell an inherited value from a local one. Width and height lead to their own source locations even when both numbers are equal.
- You can edit speed, color and controls on an individual instance in a saved ordinary Scene2D file up to 128 KiB. The [shared usage list](OBJECT_PROJECTIONS.md#review-a-shared-change) covers registered, saved, ordinary 2D scenes. A partial list counts only confirmed matches. Unsaved text, composition recipes and 3D scenes are outside that search.
- When a scene moves, [compare the saved assembly plans](PROJECT_BUILD.md#compare-saved-scenes) to distinguish a path change from a content edit. Open the current member and return to the same assembly for another review.

## Check saved work through Lese

The separate [object-actions scope](LESELANG_CONTROL.md#object-action-read-scope) now has seven reads. With `studio.world.read`, a caller can list saved instances, locate a field, find uses of a shared setting and preview a local value or a return to inheritance. [Read again after each save](LESELANG_CONTROL.md#recheck-a-shared-change-after-a-local-override) using the new revision. These reads cannot see the private draft, apply it or save either file. The default World catalog retains its 32 operations.

### Prepare LeseLang 0.5.3

Studio bundles the 0.5.3 JavaScript SDK. For local execution, [prepare the matching Rust worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) from implementation `4bf946f7`. Earlier workers keep their own cache directories. If you set `VIENTO_LESELANG_WORKER`, Studio uses that executable and leaves its version unconfirmed.

Existing programs and grants keep their meaning. Studio uses protocol 4 and launches a fresh worker for each call. The [compatibility checks](test-results/leselang-0.5.3/README.md) cover the registered worker and a manual selection separately.

[Release verification](test-results/release-0.4.8/README.md) · [Movement comparison](test-results/release-0.4.8/README.md#keep-one-traveler-at-180) · [Installation status](STATUS.md#versions-and-delivery) · [Previous release](RELEASE_0.4.7.md)
