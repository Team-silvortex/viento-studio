# Case-member reports

[Retained Chinese reference](RUNTIME_CASE_REPORTS.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Every executed suite member gets an independent report. Open a completed member's details even while later members run, then explicitly download its JSON. Opening/closing details never downloads, reruns or changes expectations/drafts/caret. Unrun/queued/running members do not yet have reports. UI step numbers are one-based; stored stepIndex is zero-based.

## Format and evaluation

viento-runtime-case-report/schema1 has exactly format/schemaVersion/context/executionStatus/targets/definition/samples/evaluation. Context records frozen scene relative path/UUID, build/snapshot/backend, suite/member UUID and **captured raw-source** revisions, plus session UUID or null. Renaming author source later does not rewrite historical context; formatting a definition cannot recreate its raw-source hash.

Targets contain stable instance/object pairs. Pure validation recomputes every check and requires exact evaluation agreement, returning separated deeply frozen data. It accepts no filesystem/DOM/engine handles. The size limit is2 MiB compact UTF-8 JSON including the trailing newline; existing64-step/128-instance/1,024 actor-step/128-check limits remain. Unknown fields, invalid numbers/Unicode, accessors/prototypes/cycles/sparse arrays fail.

Pure consistency does not certify actual engine execution or original author bytes. The current owned host task and pinned file establish provenance; there is no external report import, cross-job history adoption or recovery facility.

## Failure semantics

Successful execution yields passed or failed assertions. Failed/canceled/timed-out execution yields incomplete with admitted prefix samples/check facts. A member failing before session creation has no samples and sessionId:null. Unrun members have no report. Steps alone cannot reconstruct complete event/sample interleaving and are not a synthetic runtime replay.

If report persistence fails, runtime_report_write stops queued members while preserving committed execution/check/sample facts. A batch can therefore fail even if completed members' checks passed; final summary cannot hide a disk error.

## Host and permissions

The host writes member-<UUID>.json in its own suite cache with0600 permissions, exclusive temporary creation and atomic non-overwriting publication. Read rejects linked/replaced/oversized/invalid UTF-8 or inconsistent files, then verifies raw hash, full context and canonical definition hash. Absolute paths/pins stay host-internal.

Authenticated local suite-report accepts only action/jobId/documentId for the **current service's current suite task**. It takes no execution slot and does not recheck tools/open current author source/frozen build, so captured reports remain readable if source/build is later offline. A new owning job or service invalidates old API access. Shutdown drains active reads and rejects late results; it does not scan/adopt previous cache.

Reports do not enter complete author archives or selective packages. Explicit downloads can be saved independently; CLI suite receipts identify their cache directory. See [Suites](RUNTIME_CASE_SUITES.md), [Cases](RUNTIME_CASES.md), [Testing](TESTING.md) and original scoped reports in the retained reference.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="批次成员详情与报告导出"></a>
<a id="操作"></a>
<a id="报告内容与通用层"></a>
<a id="终态与失败"></a>
<a id="宿主缓存和权限"></a>
<a id="验证"></a>
