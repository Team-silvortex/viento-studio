# Project job output transport

This working-tree slice removes repeated raw log/event bodies from opt-in build status polls and gives the visible build panel an independent, bounded cursor reader. Complete domain observations, catalogs, diagnostics and semantic task results remain on their existing status contract. It also adds three read-only Lese task operations through the same host-owned service.

## Contract and ownership

- The default `GET /api/project-build` response is unchanged. `?raw=0`, also with `refresh=1`, omits only `job.logs` and `job.events` before cloning and adds the explicit output-reference marker.
- `?output=1&jobId=…&logAfter=…&eventAfter=…` reads only the exact current job. Optional `logLimit`/`eventLimit` are bounded; zero disables that stream. Replaced jobs return 404 and future cursors return 409. This read neither discovers tools nor starts or cancels a job.
- Logs retain at most 32,768 UTF-16 code units and events at most 128 records. Cursors are monotonic; dropped prefixes and surrogate-pair alignment appear as explicit gaps. These are lossy display tails, not a replayable event ledger. A suite case reset may evict the tail while totals remain monotonic.
- The serialized portable output DTO, including its metadata, is bounded to 1 MiB. Whole events are returned as a prefix page or fail explicitly; they are never silently truncated. This is not a whole HTTP response bound: the independent exact-boundary probe measured a 1,048,576-byte DTO inside a 1,048,646-byte JSON envelope, adding 70 bytes for that wrapper/request ID, before HTTP headers.
- The GUI keeps one current owner, one active read and bounded local windows. Visible build behavior events load independently; logs load only while raw details are open. Closing the dialog, changing backend/job or switching to preview revokes that consumer. Late receipts cannot populate another owner; failed reads do not fall back to full raw status. Equivalent log/details nodes retain focus and scroll.

The default saved-World Lese scope retains its existing **22 operations and grants**. The separate `host-task` scope exposes `studio.task.current`, `studio.task.summary` and `studio.task.logs` under only `studio.task.read`. Entry and final checks bind job, backend, kind and admitted build/snapshot IDs while permitting live state/output advancement. Task mode captures no World snapshot, creates no proposals, disables event bodies and reads at most 256 UTF-16 log units into a complete JSON scalar of at most 4 KiB. Canceling a read cancels its VM consumer, not the execution job. The graphical Lese dialog remains World-only, and the standalone CLI does not gain cross-process access to a GUI task service.

## Real browser transport workflow

[Final attempt 3](browser/attempt-3/browser.json) passed **52 assertions** in Chrome 158.0.8127.36 with the actual source editor, local HTTP service and real Rust Lese compiler/VM using the unchanged worker carrier protocol 4. The host executable in this transport test is a deterministic fixture that emits admitted protocol-1 frames and gated raw output; it is not Godot.

The ordinary panel performs plan → build → headless run. With raw details closed it requests events with logs disabled, then opens raw details and receives logs. Appended multilingual/HTML-looking text appears literally once, without creating DOM children or executing markup. The same log node remains focused across unchanged polling. The final report records:

| Observation | Recorded result |
| --- | --- |
| Six consecutive full/compact DTO comparisons | Full: **49,807 bytes**; compact: **4,677 bytes** for every pair; all nonraw data exactly equal |
| Three unchanged GUI status polls | `?raw=0`; no logs field and no raw body read |
| Retention after appended output | Log/event gaps explicitly present; bounded retained windows |
| Ordinary Cancel | Pipe drainage displayed; **144 total admitted events**, 128 retained, 16 dropped |
| A held second-run response | Closing/reopening the panel, canceling that run and completing a new plan prevents the old receipt from replacing current output |
| Replaced-job access | Old job output returns 404; stale Lese task admission is refused |
| Independent task inspection | Real Lese summary/log reads share the HTTP-owned job, including while the disposable author root is temporarily offline |
| Preservation | Author tree byte hashes unchanged; recorded production source hashes equal before/after; no browser exceptions |

The byte figures count UTF-8 JSON **data DTOs**, excluding HTTP envelopes, headers and changing domain-observation sizes. They establish avoided repeated raw transfer for this fixture, not a throughput or capacity benchmark.

The inspected final [raw output](browser/attempt-3/raw-output.png) and [live task output](browser/attempt-3/task-live-output.png) screenshots show the scrolled retention counters and literal raw-output panel. Earlier evidence is retained:

- [Attempt 1 report](browser/attempt-1/browser.json), [log](browser-attempt-1.log) and [failure screenshot](browser/attempt-1/failure.png): the test expected 143 events but the correct count was 144. This was fixture arithmetic, not a production failure.
- [Attempt 2 report](browser/attempt-2/browser.json) and [log](browser-attempt-2.log): all 52 assertions passed, but screenshots stayed at the dialog's upper viewport.
- [Attempt 3 report](browser/attempt-3/browser.json) and [log](browser-attempt-3.log): all 52 assertions passed with the intended scrolled raw-output screenshots. Only test-driver assertions/screenshot positioning changed between these attempts; production source hashes remained unchanged.

## Separate actual Godot regression

[Godot browser evidence](godot-regression/browser.json) and [log](godot-regression.log) use the real **Godot 4.7.2.stable.viento_audiofix1_ed1daf0bf** executable, separately from the transport fixture. The ordinary source editor passes plan → build → headless ready/moving/idle/finished; a graphical runtime reaches ready, remains owned across panel close/reopen, and stops through ordinary Cancel. Invalid actor speed reveals its source JSON pointer. A Japanese 390-pixel panel fits, and an unsaved draft blocks execution while preserving its complete text and caret.

Inspect the [English running panel](godot-regression/running-en.png), [Japanese narrow diagnostic panel](godot-regression/diagnostic-narrow-ja.png) and [Japanese draft guard](godot-regression/draft-guard-narrow-ja.png). The narrow screenshots show panel fit/guard presentation; the report records the diagnostic navigation checks. Author files remain unchanged. This source/HTTP regression does not exercise packaged Tauri IPC or Android.

## Focused verification and independent review

| Evidence group | Result | Artifact |
| --- | --- | --- |
| Pure output contract, host retention and HTTP | 37 tests: 34 passed, 3 existing real-Godot environment skips; no new test skipped | [Host summary](host-summary.json), [frozen log](host-frozen.log), [final reviewed log](host-reviewed-final.log) |
| GUI output and existing build/workflow regressions | 111 passed; no failures or skips | [GUI log](ui-final.log) |
| Lese task scope and existing World/control regressions | 116 passed using the real worker; no failures or skips | [Lese summary](lese-summary.json), [log](lese-regression-final.log) |
| Independent GUI review | No findings; 20 focused tests passed | [Review](review-ui.json), [log](review-ui.log) |
| Independent Lese review | No findings; 37 focused tests passed plus throwing-policy/scalar probes | [Review](review-lese.json), [test log](review-lese-tests.log), [shared-host log](review-lese-host.log), [manual probes](review-lese-manual.json) |
| Independent host review | No pending findings; exact-boundary, prefix-page and strict-data probes passed | [Review](review-host.json), [probes](review-host-probes.json), [log](review-host-probes.log) |

These groups overlap and must not be summed into a unique-test total. The independent Lese probes observed zero World reads and author commands; 256 NUL log units produced a complete 2,012-byte UTF-8 JSON scalar. Policy exceptions at admission and after read settlement fail closed without publishing a task report. The host review's earlier scratch-fixture attempts are documented in its report, alongside the resolved distinction between DTO and HTTP-envelope size.

## Regression fixture correction

The first broad application run was deliberately stopped after finding an obsolete refresh URL assertion. Its [stop record](application-stopped.json), [partial log](application-stopped.log.gz) and [input hashes](application-stopped-inputs.json.gz) are retained; it is not a completed application result. The focused [initial correction attempt](query-fixture-initial.log) updated the expected URL but still returned the stale fixture because the helper matched only `?refresh=1`. The helper now parses the `refresh` query parameter, and [all 54 related GUI tests pass](query-fixture-final.log). The actual `?raw=0&refresh=1` service contract was not relaxed.

## Full application regression

The [standard application check](application-result.json) completed successfully: **10,329 tests / 9,629 passed / 700 skipped / zero failures**, using the real Rust Lese worker. Existing optional native/runtime gates remain skipped, rather than accepted as passing. The [compressed raw log](application-check.log.gz) and [input hashes](application-inputs-before.json) preserve the run: **2,456 non-Markdown application inputs** matched before and after. These counts overlap the focused groups. No Rust source changed, and this check does not claim fresh Rust compilation, packaged Tauri/Android or installed-host acceptance.

The [final preservation review](preservation-review-final.json) compares this slice against its immediately preceding dirty working tree: old author assets, schemas, Rust/runtime contracts, versions and proof files remain exact. The original 22-operation declaration block is byte-identical. The functional atlas appends the two new capability chains and five implementations; prior objects, cells and scores remain exact except for the explicitly refreshed source hash snapshot and scope description. The [initial preservation review](preservation-review.json) predates atlas/final documentation work and remains retained.

The [documentation review](review-docs.json), [local link audit](doc-links.json), [atlas check](atlas-check.json), [verification summary](verification.json) and [artifact inventory](inventory.json) record the final boundaries. The [pre-change file hashes](all-before.json.gz), [atlas baseline](atlas-before.json.gz) and [generated-core baseline](generated-before.json) support preservation checks. Only working-tree code/docs are delivered; no release, version bump, commit, push or installation is performed.

## Reproduce

Run from the source checkout using Node **24.21.0**, a prepared executable worker v4 and a fresh empty evidence directory. The transport driver supplies its own controlled executable and needs no Godot installation:

```sh
VIENTO_LESELANG_WORKER=/absolute/path/to/leselang-agent-worker \
VIENTO_JOB_OUTPUT_EVIDENCE=/tmp/viento-job-output-new/browser \
node scripts/tests/project-job-output-smoke.mjs /usr/bin/google-chrome
```

For the separate actual-engine regression, provide the trusted Godot executable and a graphical display:

```sh
VIENTO_GODOT_BIN=/absolute/path/to/Godot \
VIENTO_BUILD_TEST_OUTPUT=/tmp/viento-job-output-new/godot \
node scripts/tests/project-build-smoke.mjs /usr/bin/google-chrome
```

These focused test commands reproduce subsets of the groups above, rather than their full 116/111/37-test totals. Native tests use `VIENTO_LESELANG_TEST_WORKER`, distinct from the browser service's `VIENTO_LESELANG_WORKER`:

```sh
VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker \
node --test --test-concurrency=2 \
  scripts/tests/leselang-task-control.test.mjs \
  scripts/tests/leselang-task-service.test.mjs \
  scripts/tests/leselang-task-host.test.mjs
node --test --test-concurrency=2 \
  scripts/tests/project-job-output.test.mjs \
  scripts/tests/project-build-retention.test.mjs \
  scripts/tests/project-build-http.test.mjs \
  scripts/tests/project-job-output-ui.test.mjs
```

The tests use disposable projects/caches and reject reused evidence directories. Retain failed attempts; do not overwrite existing reports.

## Limits

This is a bounded read/transport ownership change in the current JS/Node host. It does not move these services into native code, replace the host with ns-nova, provide full runtime-observation deltas, or extend task execution/cancellation/author-write authority. No RSS, peak process memory, GPU, native Studio-host, whole-project capacity, Android, installed-application or release claim follows from these results.
