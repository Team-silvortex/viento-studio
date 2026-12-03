# Read the feature atlas

The [generated atlas](FUNCTION_ATLAS.md), [offline interactive view](function-atlas.html), [COO JSON](function-atlas.json) and [dependency graph](function-atlas.mmd) describe reviewed relationships among architecture, function, implementation and maturity. Evidence notes and historical rationales retain their recorded language; this English guide is the maintained entry point.

## Interpret a cell

The model is `T[architecture, function, implementation, maturity] = 0..5 | null`. The four maturity dimensions are implementation, verification, decoupling and delivery. They are ordinal scores for a particular relationship, not a global average, completion percentage or test-coverage metric.

An absent tuple means no reviewed relationship was recorded. Explicit zero is an assessed absence; null is unassessed or inapplicable. Each registered implementation relationship has four cells and evidence-backed reasons. One function may have several implementations with different boundaries.

Dependency edges point from prerequisite to consumer. `requires` describes a current semantic prerequisite; `planned` describes future integration. These are not import edges or a per-function runtime call graph. Workflow steps identify a business path rather than guaranteeing that every action calls every step. Missing `gaps` means the gap review has not been recorded; an explicit empty list does not mean the workflow is complete.

## Source and delivery scope

A source file, a test definition, an executed report, an installed-app acceptance and a standalone game prove different things. Inspect each feature's boundary, delivery status, next step and evidence. A score cannot promote an unreleased feature into an installed application. The [Status](STATUS.md) and [0.5.0 gates](MILESTONE_0.5.0.md) remain authoritative for product claims.

## Maintain the catalogue

Edit `docs/function-atlas.json`, review affected workflow/dependencies/score reasons and preserve prior evidence objects. Regenerate rather than hand-edit generated views:

```sh
node scripts/function-atlas.mjs --write --refresh-sources
node scripts/function-atlas.mjs --check
node --test --test-reporter=tap scripts/tests/function-atlas.test.mjs scripts/tests/function-atlas-view.test.mjs
```

Refreshing source fingerprints does not validate an old score automatically. Pure documentation translation preserves all scores, relationship identities, old evidence objects and historical network hashes. The original b.4.3 feature network remains immutable history.
