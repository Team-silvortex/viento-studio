# Editor inspection and HTTP boundaries

Measured on Linux x64 with Node 24.21.0 on 2026-12-27. [Machine-readable results](checks.json) include input revisions, overlapping test groups, per-port outcomes and selected browser input hashes. The [implementation guide](../../ARCHITECTURE.md#editor-inspection-and-http-dispatch) maps each change to its owner.

## Reads through the assembled document service

The [repeatable profile](../../../scripts/tests/editor-inspection-profile.mjs) uses an isolated copy of [scene-behaviors](../../../examples/scene-behaviors). It counts the actual snapshot function with a local inspector session, normalized against two independent calls. The measured batch includes all 16 inspection ports and one World query. Each run starts with a fresh process.

| Scenario | Before shared binding | After shared binding |
| --- | ---: | ---: |
| 17 sequential requests | 17 | 17 |
| Three concurrent batches, captures per batch | 15, 15, 15 | 1, 1, 1 |
| First batch after an external scene edit | 15 | 1 |

The sample produces 12 successful responses and five expected 422 diagnostics in each state. All 17 serialized result hashes match across implementations before the edit. All 17 match again for the edited state. The World revision changes on the edit. Capability and initial author fingerprints agree. Two additional invocations of the checked-in profile from different directories reproduced the final output. The [unit test](../../../scripts/tests/editor-inspection-host.test.mjs) also exercises the trusted control bindings directly, including failed reads and retry.

Counts describe work performed in this sample. They do not predict latency or guarantee that every scheduler will overlap the same requests. The host holds no completed snapshot for later reads. Publication, replay and build checks have separate owners.

## Dependency footprint

Local modules reachable through static imports, including the entry, measured with the [dependency walker](../../../scripts/tests/helpers/module-boundaries.mjs). The JSON includes the wider traversal with deferred imports.

| Entry | Before | After |
| --- | ---: | ---: |
| HTTP router | 89 | 60 |
| World projection | 48 | 31 |
| Shared Studio read host | 111 | 108 |
| Lese CLI | 265 | 260 |
| Assembled document service | 494 | 495 |
| Existing server facade | 24 | 26 |

The complete service still assembles the editor. The facade forwards transport exports. The reduction is concentrated in the router, query entry and CLI. These counts measure neither packaged bytes nor launch time.

## Regression coverage

- The same 18 inspection cases passed before and after the declaration change. The route table rejects duplicates and malformed registrations. Method, body, origin and unavailable-service cases retain the existing diagnostics.
- Two film failures reproduced missing trace IDs on success and failure. Three transport failures covered frozen payloads, ID leakage across requests and a router loading workspace dependencies. The corresponding reruns passed 30 and 37 checks. The response layer leaves shared domain data intact.
- The 21-file route group passed 165 checks, the 62-file host group 669, the 38-file handler group 406 and the 64-file transport group 614. These groups overlap. The nine-file [focused command](../../TESTING.md#check-editor-inspection-changes) passed all 56 cases. Initial reduced copies lacked historical fixtures. Those runs were repeated with the required files and the CLI import contract in place.
- The workload check and 13 Chrome workflows passed. The reports listed 77 screenshots and 797 source references across workflows, each reference checked against its tested copy. Ten reports selected the router and included the inspection handlers. Nine selected the service and included host composition. A reference can occur in multiple reports. The [input helper](../../../scripts/tests/helpers/editor-host-inputs.mjs) expands selected host entries and leaves each workflow's original list intact.
- The HTTP and host changes add no VM operations, author data migration or installation. Functional browser coverage uses disposable projects. The source reports do not certify a physical display, hardware audio, an installed release or every consumer of the server.
