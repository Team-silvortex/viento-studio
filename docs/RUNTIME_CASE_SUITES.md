# Ordered runtime case suites

[Retained Chinese reference](RUNTIME_CASE_SUITES.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

A suite runs saved cases for one scene in a declared order. Each case uses the existing actual-backend input/trace/evaluation path. Suite source owns only scene/member identity/order, not results or a second runtime protocol.

## Author and run

Refresh suites/cases, select members in order and explicitly save a new ordinary JSON document. Unselect/reselect moves a member to the end. Load explicitly replaces a dirty selection only after confirmation; As new retains members while detaching the old identity. Unchanged load/save/Save as preserves source bytes. Pending/unknown saves retain normal [case](RUNTIME_CASES.md) protection and require explicit inspection/reload, never automatic repeated creation.

A Bevy data project may run the same suite on its supported frozen plan2 entry. Binding is to scene UUID rather than one assembly; other members/scenes/input switching are not covered. Backend/project/build/snapshot/entry isolate drafts. Updates use loaded scene revision, Save as the refreshed one; mismatch/uncomparable frozen-author revisions need confirmation.

viento-runtime-case-suite/schema1 has exactly format/schemaVersion/sceneObjectId/documentIds. UUIDs identify registered JSON case wrappers for one scene; source determines order. No nested/self/duplicate/scene-as-member entries, generated identity cloning, parallel members or automatic expectation updates.

| Budget | Limit |
| --- | --- |
| Suite UTF-8 source | 16 KiB |
| Members | 1–16 |
| Frozen actors × total steps | 4,096 |
| Combined checks | 1,024 |
| Individual case | Existing64-step/eight-second/128-check budgets |
| Batch deadline | 120 seconds, with existing per-engine-stage30-second limits |

All source/dependencies/targets/joint budgets are validated before task creation. Unsupported plan/behavior/recipe/foreign-scene cases fail before running. Deadlines are host-owned, not HTTP-adjustable.

## Capture and results

Host captures suite and all member source bytes/revisions once. Later author changes/offline state do not change that run; a new run captures again. Each member revalidates frozen build/snapshot/files/tool; a replacement stops remaining members. Cancellation waits for process cleanup before releasing the one execution slot.

Complete engine+passed checks continues; complete engine+failed checks also continues. Process/protocol/timeout/incomplete/cancel stops remaining members as not run. Execution and acceptance statuses remain separate. A late cancel cannot rewrite an already committed final member. Complete summary requires every member to reach passed/failed; incomplete and not-run are separately counted.

The independent suite receipt stores build/snapshot/backend, captured revisions/order, per-member session/counts and is atomically saved under build-cache suites/<UUID>/suite.json. It is not author data. Each executed member also gets its own [report](RUNTIME_CASE_REPORTS.md). Last-member object observations must not be interpreted as all members' playback.

## CLI, API and portability

```sh
node scripts/project-build.mjs --command run --root /absolute/workspace \
  --build /absolute/frozen-build --runtime-suite documents/runtime-suites/group.json
```

runtime-suite accepts registered UUID or workspace-relative source, requires author root/frozen build and excludes runtime-case/control/window/capture/interactive. It is not an arbitrary external queue. Complete assertion failure returns nonzero CLI acceptance status even when execution succeeded.

HTTP suite-list/load/save use ordinary author revisions/authentication. suite-run requires owned build, saved suite UUID and expected revision; project mode additionally binds snapshot/entry. Tools/output paths/budgets remain trusted host state. Portable lightweight suite contracts stay separate from author CST/YAML dependencies; the GUI presents progress rather than scheduling engines.

Selective packages derive suite→cases→scene→definitions/assets, deduplicating shared dependencies. Optional scene children may include suites; selecting only project assembly does not guarantee them. Package reads validate available scene/member structure immediately, even when declared requirement content is deferred; target import fills only declared dependencies and rechecks joint budgets/current bytes before commit. Complete author archives retain unfinished source. See [Cases](RUNTIME_CASES.md), [Packages](RESOURCE_PACKAGES.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="有序运行验收组"></a>
<a id="已完成成员详情"></a>
<a id="工作台使用"></a>
<a id="作者格式与预算"></a>
<a id="执行与结果"></a>
<a id="cli-与中间层"></a>
<a id="资源包与完整迁移"></a>
<a id="验证范围"></a>
<a id="有序运行验收组未发布"></a>
<a id="已完成成员详情未发布增量"></a>
