# Runtime objects and observations

[Retained Chinese reference](RUNTIME_OBJECTS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Build and run → Runtime objects displays admitted identity/state/position samples from an owned Godot or Bevy run. It is a **read-only observation of a verified frozen plan**, not live engine reflection, component RPC or runtime editing.

## Use and ownership

Save drafts, plan/build a supported scene and run it. Filter locally by name, instance UUID or definition UUID. Polling/language changes preserve search/caret; ownership changes clear stale results. Open declaration navigates through frozen provenance and revision guards; dirty/new/busy author editors block that navigation.

Observations belong to job, scene, backend descriptor, build and snapshot. Finished/failed/canceled jobs retain their last valid observation; a missing current engine tool does not erase it. A new service does not adopt disk session history as the current job. Names are author data with display budgets, not translated or rewritten.

## Position is a sample

| Stage | Meaning |
| --- | --- |
| waiting | Frozen identities/provenance known; position/state/sample null, not guessed from author coordinates |
| ready | Initial full sample reported by runtime |
| state event | State changes; old position remains but positionCurrent becomes false |
| control sample | Full actor sample at a continuous zero-based step; optional bounded replay only |
| finished | Valid final full sample; no synthetic finish on cancel/failure/timeout |

positionCurrent means no later admitted state event has invalidated that sample, not a promise of present engine coordinates. Ordinary window runs provide no per-frame position stream. Diagnostics/custom behavior events do not update object positions. Observation sequence advances only on admitted relevant changes; execution status is independent of the last lifecycle phase.

The object view supports up to128 actors independently of the128-line raw-event tail. Losing an old ready log line does not lose known identities. Session records save runtime observations without modifying author files or the original build. Physics2D's bounded step/collision stream is separate and does not silently change this view's position semantics.

## Portable and host contracts

engine/scene-runtime-query.mjs creates an observer from a verified frozen plan and queries by instance/definition. It separates data and validates lifecycle, finite values, complete sets and identity pairing. Provenance comes from the frozen plan, never process output. Old protocol1 uses object identity; instance protocols retain definition/instance pairing. No node paths, entity IDs, device handles or method names cross the interface.

Optional control replay adds stepCount/completedSteps/fixedDelta and positionStep. Later state can stale a control position; finished removes step position and validates complete replay. Observation publication precedes raw event notification so immediate cancellation cannot lose an admitted sample.

Authenticated local POST /api/project-build inspect accepts only action/jobId and optional instanceId/objectId. Filters combine with AND; no match returns an empty actor list. It starts no task, takes no cancel slot, does not reread author files/recheck tools, and serves only this service's current run ownership. Bad inputs return400; wrong/missing job404; not-yet-established observation409; closing service503. No arbitrary path/query/executable fields are accepted.

See [Control replay](RUNTIME_CONTROL.md), [Physics2D](SCENE_PHYSICS2D.md), [Middleware](BACKEND_MIDDLEWARE.md) and [Testing](TESTING.md). Continuous reflection, runtime mutation, cross-service history, embedded views and device/GPU claims need separate implementations/evidence.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="运行对象与只读观察008-源码"></a>
<a id="在工作台查看"></a>
<a id="位置是样本"></a>
<a id="数据与中间层边界"></a>
<a id="本机只读查询"></a>
<a id="验证范围"></a>
