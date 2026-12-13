# Film module and workflow checks

13 December 2026 · Studio 0.3.9 working tree · Linux x86_64 · Node 24.21.0 · Chrome 159

The editor, Lese and CLI agreed on the saved master. Delivery reproduced the previous recipient ZIP with all renderer imports blocked. An independent render produced the same 64-frame MP4 as the movie in that ZIP.

## What was exercised

| Check | Result |
| --- | --- |
| [Module boundaries](../../../scripts/tests/film-module-boundary.test.mjs) | Endpoint metadata loaded without a domain model. The jobs module could load without FFmpeg, and the ZIP command could load without the jobs module. |
| [Editor decisions](../../../scripts/tests/film-editor.test.mjs) | A stale World, changed episode or changed asset invalidated the action. Applying an edit produced a draft. A saved master was required for delivery. |
| [File output](../../../scripts/tests/film-output.test.mjs) | Both commands refused destinations inside a project or bound asset store, preserved existing files and reported cancellation as JSON. |
| [Browser workflow](delivery.json.gz) | Nine authoring and playback runs recorded 78 checks in total. C006 and C007 played with a shared clock. Switching audio preserved position. The shorter movie stopped both monitors. Three languages fit the narrow window. |
| [Review and restoration](lese-restore.json) | Five guarded saves recorded two candidates and the approval sequence. The restored project recovered seven cuts, five receipts, both movies and all 24 author files. The CLI and browser agreed on receipt history, comparison and delivery eligibility. |
| [Control console](console.json.gz) | The real Rust worker and browser exercised Film and Film motion catalogs, including 32 and 22 entries respectively. The console used a separate test project. Nonempty film reads ran against the restored episode. |
| [Compatibility replay](isolation.json) | A separate restore of the [previous author archive](../film-delivery/Last%20Train.viento.zip) kept all 25 files in its restored directory unchanged. Delivery matched the [original ZIP](../film-delivery/EP01-C007-delivery.zip) byte for byte. |

## Reproduce

Run the [film workflow checks](../../TESTING.md) with the local Linux rendering tools, native archive helper and Rust Lese worker. The [verification record](verification.json) includes the complete argument list, stream measurements and input hashes. [All 1,400 tests in 138 selected files](tests.tap.gz) passed with no skips. The editor runs cover [episode creation](episode.json.gz), [two saved cuts](timeline.json.gz), [playback](playback.json.gz), [mixing](mix.json.gz), [audio tracks](tracks.json.gz), [layers](layers.json.gz), [motion](motion.json.gz), [movie output](render.json.gz) and [return to review](delivery.json.gz).

To replay the existing master, restore the previous author archive to a temporary project. Set `PROJECT` to its root and `OUT` to a fresh directory outside the project and asset store. These commands use the saved example episode.

```sh
EPISODE=5b0ee832-c7fe-47ee-87fb-d19225634090
VIENTO_DISABLE_FILM_RENDER=1 node scripts/film-delivery.mjs \
  --root "$PROJECT" --episode "$EPISODE" --output "$OUT/check.zip"
cmp "$OUT/check.zip" docs/test-results/film-delivery/EP01-C007-delivery.zip
node scripts/film-render.mjs --root "$PROJECT" --episode "$EPISODE" --output "$OUT/new.mp4"
unzip -p "$OUT/check.zip" movie.mp4 | cmp - "$OUT/new.mp4"
```

The recorded isolation run additionally used a Node 24 module resolution hook that rejected every path containing `/film-render` during delivery. The static dependency tests run without that hook. Byte identity was observed with this host's encoder and synthetic media. Other codecs, production-length footage, installed desktop builds and mobile clients remain unverified. No upload, external publication or real approval occurred.
