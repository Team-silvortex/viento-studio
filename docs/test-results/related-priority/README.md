# Prioritizing manual checks

Recorded on 2026-12-27 in a disposable Linux checkout with Node 24.21.0. See the [inputs, selected paths, import and atlas reasons, assertions and digests](checks.json).

Run from the repository root. Remove `--run` for a read-only plan.

```sh
node scripts/tests/related.mjs --focus --run scripts/adapters/node-world-snapshot.mjs scripts/adapters/node-build-capture.mjs engine/scene-draft-request.mjs
node scripts/tests/related.mjs --focus --run engine/editor-control-context.mjs web/modules/app-editor-source-tools.js web/modules/app-scene-source-tools.js
```

| Change | Selected app suites | Assertions passed | Manual checks shown first | All manual checks |
| --- | ---: | ---: | ---: | ---: |
| Snapshot and scene requests | 10 | 128 | 6 | 233 |
| Editor and scene tools | 13 | 135 | 12 | 13 |

The comparison used the same inputs before and after the change. Both the selected test files and the complete manual lists matched exactly. The six priority checks for the snapshot sample cover workload reads, JSON source search, Lese control, scene authoring, project playtest and independent player packaging. The counts describe this graph revision. Run the command again after changing an import or updating the atlas.

The two priority regressions failed against the previous planner. All eight planner and Git input tests passed after the change. The manual lists were inspected separately. No manual check is counted as an assertion or executed by this command. Unmatched inputs and missing evidence still require review. [Normal verification gates](../../TESTING.md) still apply.
