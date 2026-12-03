# Runtime verification cases

[Retained Chinese reference](RUNTIME_CASES.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

A case freezes bounded input and explicit expected positions/states, executes it through a real supported backend and evaluates admitted samples in an engine-independent layer. Execution failure and assertion failure are different results.

## Case contract

viento-runtime-case/schema1 has exactly format/schemaVersion/program/checks. Program uses the existing global/per-instance control schemas. Cases require no-author-behavior frozen plan2 and stable instance UUIDs; old plan1 replay remains its separate entry.

Each of1–128 checks identifies an instance and zero-based stepIndex plus position and/or state. Position has two finite coordinates and finite nonnegative per-axis tolerance; comparison is abs(actual−expected)≤tolerance with no hidden epsilon. State is idle/moving. One check per instance/step may contain both. Unknown targets, steps, duplicate/extra keys, invalid values/prototypes/accessors/cycles/sparse arrays fail.

The existing64-step/eight-second/1,024-input-row/1,024 actor-step budgets remain. CLI JSON is at most256 KiB. Evaluation neither simulates expected movement nor substitutes final frames for missing steps.

## Save author cases

Refresh case catalogue, explicitly load a selected case, edit and save. Selection alone does not replace text. Save as uses a new ordinary document identity/location; As new retains JSON while detaching the old save identity and binding the current scene. A loaded wrapper has exactly format=viento-runtime-case-document, schemaVersion1, sceneObjectId and case. Its256-KiB UTF-8 bytes contain no backend/tool/path/results; document registration owns UUID/type/path.

The wrapper's scene UUID is the sole scene-binding authority. Only direct supported Scene2D declarations qualify. Invalid cases remain author source for repair; there is no automatic UUID cloning or learned expectation update. Unchanged saves preserve loaded BOM/newline/indentation bytes.

Updates use loaded source revision and scene revision; Save as uses the freshly read directory revision. Refresh does not advance a loaded document's save baseline. Source changes/conflicts retain drafts and require explicit reload or intentional Save as. Bevy data project-plan1 may author/run cases for a supported frozen plan2 entry only; it does not test every project member or project input/switch semantics. Draft/save association is isolated by backend/project/build/snapshot/entry.

## Unknown outcomes

In-flight saves block catalogue reload/repeated writes. A disconnect, timeout, missing/invalid receipt, server failure or closing before save resolves marks the outcome unconfirmed. Retain the draft and disable Save/Save as/As new until explicit reload/inspection. Refresh alone is insufficient; even reload cannot prove an earlier server-side write has finished. Inspect target source/identity before another create. There is no implicit idempotency or automatic retry. Explicit4xx rejection preserves the old baseline for reload/Save as.

A frozen/author scene revision mismatch requires explicit save confirmation; equal scene revisions do not prove every dependency is unchanged. Saved cases may remain usable against a same-scene frozen build while author source is offline, but catalogue/save need the author root.

## Run and interpret

Use Edit runtime verification and Run after plan/build. Generating expectations from a complete successful control sample is explicit and replaces current case text; default tolerance is0.0001. It records one observed result, not proof the design is correct. Draft text/caret survives polling/language/reopen.

```sh
npm run project:build -- --command run --build /absolute/frozen-build \
  --backend org.viento.bevy --tool "$VIENTO_BEVY_BIN" --runtime-case /absolute/case.json
```

Use the corresponding Godot build/tool when needed. A file can contain the pure case or author wrapper. Wrapper scene binding is checked before task/session creation without reopening author source. runtime-case is headless-only and mutually exclusive with control-program/window/capture/interactive. HTTP uses pure runtimeCase plus its bound runtimeCaseSceneId; it accepts no arbitrary case path/tool/code.

| Evaluation | Meaning |
| --- | --- |
| passed | Successful engine, complete trace and all expectations met |
| failed | Successful engine/complete trace with a mismatch |
| incomplete | Failed/canceled/timed-out/protocol-incomplete run; sampled facts retained and missing checks unavailable |

An assertion failure may leave execution status succeeded but sets verification failed, ok:false and CLI exit1. Cancel never becomes pass because one final check happened to pass. A cancellation during final record save is persisted as canceled/incomplete until the service's committed result point. Session verification retains frozen definition/hash/evaluation; control separately retains the actual program/hash/samples.

## Migration and trust

Packages derive case→scene and normal definition/asset closure; optional valid scene children can include cases. Selecting only a project assembly does not guarantee inclusion. Omitted direct dependencies become declared target requirements; import validates actual target scenes/instances/relations/fingerprints before publication. Identical UUID content cannot excuse missing dependency declarations. Root mapping preserves source bytes/UUIDs. Complete archives retain malformed author cases; selective packages reject invalid cases.

The pure validator/evaluator checks strict sample continuity and sets but cannot authenticate engine execution alone; complete is a trusted host fact. Images, script assertions, live control and Android engine execution need separate contracts. See [Control](RUNTIME_CONTROL.md), [Suites](RUNTIME_CASE_SUITES.md), [Reports](RUNTIME_CASE_REPORTS.md), [Testing](TESTING.md) and retained original interface/evidence details.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="有限运行验收用例"></a>
<a id="用例与检查"></a>
<a id="工程内保存与迁移"></a>
<a id="运行与结果"></a>
<a id="实现与验收边界"></a>
<a id="有限运行验收用例未发布增量"></a>
<a id="工程内保存与迁移未发布增量"></a>
