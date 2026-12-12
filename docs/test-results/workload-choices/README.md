# Explicit projection and recipe choices

12 December 2026 · Linux x86_64 · Studio 0.3.5 working tree

[Original audit](../../reports/workload-architecture-2026-12-12.md) · [Before](../workload-architecture/matrix.json) · [After](matrix.json) · [Source hashes and run details](verification.json)

Every new projection starts with an empty subtemplate field. Both creation forms select the document type only when the project has exactly one type. Authors can still choose a screenplay type deliberately. The editor keeps the type and embedded template locked when editing a saved projection.

| Starter | New projection template | Document type in both forms | Recipe review before choosing | After choosing |
| --- | --- | --- | --- | --- |
| Blank | Empty | document | Available with a saved object | Literary fields and recipe review available |
| Game, literature, drama, film, software design | Empty | Empty | Unavailable | Literary fields and recipe review available after selecting document |

The [six-starter test](../../../scripts/tests/workload-architecture-smoke.mjs) used six disposable workspaces. The [dialog probe](../../../scripts/tests/helpers/workload-defaults.mjs) used real controllers with test DOM ports. It checked projection fields and preview availability, then reviewed a 2D recipe locally. It issued no author command from either form. The matrix separates initial values from the fields after selection. All six Lese reads matched the saved revisions with zero proposals. The mixed literature project still supported a Scene2D plan and a separate chapter export.

## Browser checks

The following reports are compressed JSON. Screenshots and disposable browser profiles are omitted. All four checks used Chrome 159 and the HTTP editor.

| Report | Observed result |
| --- | --- |
| [Drama](drama.json.gz) | With export disabled at boot, scene and document were both available. Review waited for a selection. Choosing document produced an unsaved draft. Ordinary Save added the reviewed JSON and one registration. The play text and original registration stayed intact. |
| [New projections](projection.json.gz) | One source produced player, NPC and derived projections through explicit choices. A stale preview could not be applied. The editor rediscovered all three after reload. |
| [Existing projection](edit.json.gz) | Editing kept the template, source, identity, byte order mark and CRLF line endings. A rebuild used the new speed and image. Godot moved the player 80 px instead of 45 px and kept the NPC still. |
| [Blank project recipe](recipe.json.gz) | An explicit game projection led to a recipe, ordinary Save, an independent Scene2D and a Godot headless run. A path conflict kept the draft. The 390 px checks covered Chinese, English and Japanese. |

[Focused tests](regressions.tap.gz) passed 253 of 253 checks across 19 files. Coverage includes identical labels, renamed and unavailable types, language changes, cancellation, stale reviews, permission denial and VM revision conflicts. The mobile storage example ran on the Linux host. No Android device, installed desktop host, Lese draft creation or release acceptance is claimed.

## Repeat

Prepare the Studio core, the pinned native Lese worker, the mobile storage example and the trusted Godot binary. Set `VIENTO_LESELANG_TEST_WORKER`, `VIENTO_MOBILE_STORE_BIN` and `VIENTO_GODOT_BIN` to the corresponding absolute paths. This run compiled the current `src-tauri/examples/mobile-storage.rs` using the [small host test manifest](../film-template/checks/native-wrapper/Cargo.toml) and its lockfile in a temporary directory. Run the following from the repository root.

```sh
node scripts/tests/workload-architecture-smoke.mjs
node scripts/tests/studio-system-smoke.mjs
node scripts/tests/object-projection-smoke.mjs
node scripts/tests/object-projection-edit-smoke.mjs
node scripts/tests/scene-composition-create-smoke.mjs
node --test --test-concurrency=1 --test-reporter=tap \
  scripts/tests/browser-module-graph.test.mjs \
  scripts/tests/object-projection-ui.test.mjs \
  scripts/tests/world-object-projection.test.mjs \
  scripts/tests/scene-composition-create-ui.test.mjs \
  scripts/tests/scene-composition-create.test.mjs \
  scripts/tests/scene-composition-create-layout.test.mjs \
  scripts/tests/scene-composition-create-service.test.mjs \
  scripts/tests/scene-composition-create-system.test.mjs \
  scripts/tests/scene-composition-create-http.test.mjs \
  scripts/tests/scene-composition-create-host.test.mjs \
  scripts/tests/scene-composition-batch-layout-ui.test.mjs \
  scripts/tests/studio-system-ui.test.mjs \
  scripts/tests/project-templates.test.mjs \
  scripts/tests/project-capabilities-ui.test.mjs \
  scripts/tests/i18n-coverage.test.mjs \
  scripts/tests/i18n.test.mjs \
  scripts/tests/i18n-diagnostics.test.mjs \
  scripts/tests/leselang-project-capabilities.test.mjs \
  scripts/tests/leselang-control-manifest.test.mjs
```

Two preliminary projection runs stopped at local process-tree memory limits. The final combined Chrome and Godot runs used four logical CPUs, a single-renderer limit, a 2,176 MiB proportional memory limit and a 4 GiB available-memory floor. Their highest sampled process-tree proportional memory was 1,757.4 MiB. These numbers describe the tests and include the engine. They do not measure idle editor memory.
