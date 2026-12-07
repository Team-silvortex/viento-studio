# 0.3.5 source-release verification

2026-12-07. This record covers the source release prepared from baseline commit `2d329e65acb51a126099b1a409e63422a629dfa2`. It does not certify a new Studio installation or relabel earlier browser/Godot authoring sessions as release reruns. The [release notes](../../RELEASE_0.3.5.md) describe the included functionality.

## Version and scope

The preceding pushed commit was titled `0.3.4` but left every application version carrier at `0.3.3`. This release uses **0.3.5** without rewriting history or reusing that pushed identity. All nine authoritative carriers agree; Android installation code is **1003005**, macOS build version is **1.3.5**, application identity remains `io.viento.studio`, and dependencies are unchanged. The [version audit](version-audit.json) includes exact before/after hashes and field-level checks.

Source now includes multi-body first physics, generic typed behavior/menu state values, explicit assembly/input-map return, native JSON source queries, saved project capability requirements, scoped build-output cleanup and the from-blank moving collection workflow. Lese has 32 saved-World operations (23 reads, 6 pure edits, 3 proposals) plus 3 separately granted host-task reads. Protocol 4, SDK bounds, explicit review/apply, source revisions, cancellation and unknown-result single dispatch remain. No AI chat or enabled Lese WASM runtime is implied.

## Final checks

| Check | Result and scope | Evidence |
| --- | --- | --- |
| Complete versioned application check | Versions, JavaScript syntax, API contracts and all application test files; exact pass/skip/failure counts are in the final result. Real prepared Lese VM and the isolated native core are enabled | [Result](application-result.json), [TAP log](application-check.log.gz), [frozen inputs](application-inputs.json.gz) |
| Offline native Rust core | 425 passed, 0 failed/ignored; same core used for native/WASM parity in the application check | [Result and provenance limits](core-tests-result.json), [Cargo log](core-tests.log.gz) |
| Version carriers | 7 passed, no skipped or failed version cases; these cases also occur in the application suite and are not added to it | [Audit](version-audit.json), [TAP](version-tests.tap), [preflight](version-preflight.json) |
| Packaging boundary | The application suite includes the source-archive regression: a temporary representative application retains actual crates, official examples and both root README languages, excluding local/generated state | [Application result](application-result.json), [source-archive regression](../../../scripts/tests/source-archive.test.mjs) |
| Current documentation and protected history | Local destinations/anchors, retained Chinese references, historical notes, examples and prior evidence checked independently | [Links](doc-links.json), [protected-file result](preservation.json), [scope audit](scope-audit.json) |
| Atlas release refresh | Two release evidence references added to existing packaging/quality owners; all maturity scores, axes, dependencies, workflows and earlier evidence preserved | [Audit](atlas-audit.json), [check](atlas-check.log), [regression](atlas-tests.log) |

The application result is one full release run. Earlier focused/feature regressions, independent Rust checks, real VM invocations and native events are different scopes and are not summed into a feature-coverage number. Conditional skips remain skips, not device/tool acceptance. This release does not run the Tauri/GTK or Android/device matrix locally; CI and later installed-candidate checks keep their own scope.

The core runner built offline with a locked manifest in an isolated `/tmp` target and generated a native test tool. It did not download dependencies or create the desktop target. Its result honestly distinguishes the original runner log from independent post-run hash captures and earlier frozen source/version records; an immediate runner-before snapshot was not recorded. The existing validated WASM cache is retained.

## Preserved development records

The following eight records keep their original source-version dates, raw bytes and actual tested limits:

- [Architecture and disk maintenance](../architecture-disk-maintenance/README.md)
- [Native JSON source queries](../native-json-source-query/README.md)
- [Saved project capabilities](../project-capabilities/README.md)
- [Menu state values](../menu-state-values-authoring/README.md)
- [Assembly/input-map return](../assembly-input-map-return/README.md)
- [Generic typed behavior parameters](../behavior-scalar-authoring/README.md)
- [Original blank collection integration](../from-blank-collect/README.md)
- [Multi-body first physics and final collection route](../scene-physics2d-multibody-creation/README.md)

The last of these records actual Chrome authoring of 13 documents / 28 files, one two-body physics Save affecting three paths, 24 real VM reads/pure calls, and a separately built Godot route with 2 visits, 5 keyboard stages and 22 admitted events. Score increments once and remains unchanged on a second crossing. Those are pre-release development results, not a newly installed 0.3.5 run. The original first-collection record retains its historical Save/Open/append interruption.

The [proof manifest](manifest.json) inventories this release record itself. No executable, engine cache, Cargo target, generated project or source archive is committed with it. The final application/core results retain tool fingerprints, while generated test artifacts remain outside the source tree.

## Delivery boundary

This release commits and pushes source. The last locally accepted Linux installation remains **0.2.0**. Full from-blank gates/damage/outcomes/menu/restart, imported-media closure, persistent progress, sustained play, standalone games, Android/device acceptance, Bevy graphics/physics parity and native ns-nova hosting remain open [milestone gates](../../MILESTONE_0.5.0.md). Source versions, installed versions and author/runtime formats have separate lifecycles.
