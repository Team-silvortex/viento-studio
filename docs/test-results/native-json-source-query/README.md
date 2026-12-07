# Bounded native JSON source-location domain

This working-tree slice adds a shared Rust domain for exact-source JSON Pointer lookup, a revision-bound saved World query, and one read-only Lese operation. Normal saved build diagnostics consume the same document-batched range adapter. The GUI keeps source display/selection and ordinary Save; no author format, runtime protocol, writer or workspace migration changes.

The starting tree was clean at Git `2d329e65acb51a126099b1a409e63422a629dfa2` (commit subject `0.3.4`). Actual `VERSION` and package manifests still identify **0.3.3**; this task changes neither them nor the installed application. The commit subject is not treated as a new manifest version.

## Domain and authority

- Rust `jsonSource.locate` admits **128 KiB UTF-8**, **64 queries**, **1,024 UTF-16 Pointer units**, depth **64** and **100,000** value nodes. The existing core ABI retains its independent 1 MiB JSON-message bound. A source batch returns locations or null in request order; invalid syntax, decoded duplicate keys, bad requests and budget violations produce no partial receipt.
- Pointer segments cross the ABI as decoded UTF-16 unit arrays. Escaped lone-surrogate keys remain addressable without requiring a non-scalar Rust String. Literal isolated surrogates in the source string fail explicitly. BOM, CRLF, CJK, emoji and large numeric lexemes retain original token offsets; source numbers are not interpreted or rewritten.
- Native `viento-core` and release WASM use the same implementation. Pure request/receipt validation, synchronous carrier and saved-source binding are separate modules with no circular imports. The additive probe preserves ABI 1 and older core domains. No filesystem, renderer, job authority or persistent source cache enters the Rust operation.
- `object.locate` captures the same content-hashed, transaction-fenced World as ordinary queries and returns World/object/source identity and revisions plus `location`. A missing child may yield its nearest existing container with `exact:false`; it is never presented as an exact leaf. Non-JSON, missing, ambiguous, oversized source and unavailable capability fail explicitly.
- HTTP, World CLI and `studio.object.source_location` share that service. The new operation uses `studio.world.read`, complete JSON within 4 KiB and entry/callback/final revision checks. The preceding 22 operation signatures/grants and both publishers remain intact; the independent three-operation task scope and native Lese worker/profile are unchanged.
- Saved plan/backend range enrichment groups requests by document and uses pages of 32. Larger source/Pointers, invalid Pointer representations or an older core without the capability select the existing generic JS compatibility path before native admission. Native carrier failure is observable and is not retried through JS. Invalid/ambiguous JSON has no navigable native range. Generic 8 Mi UTF-16 parsing, other semantic consumers and dirty-source/recipe preview retain their existing paths.

This is synchronous domain reuse. It introduces no interruptible native worker, full native World/build service, Nuis/ns-nova host, author write or generic RPC.

## Actual author and control workflow

The final [Chrome attempt 3](browser/attempt-3/browser.json) passes **63 assertions**, zero browser errors, with **17 source hashes** exact before/after. It uses the actual local HTTP editor, World CLI, real Rust Lese VM and Lese CLI against a disposable registered scene project:

1. Saved JSON includes BOM/CRLF, Chinese/Japanese, emoji, escaped Pointer keys and a large integer token. HTTP, CLI and real VM return equal ranges and complete provenance; original source bytes stay unchanged.
2. The ordinary build panel plans an invalid actor speed, receives the native-derived diagnostic range, and opens its source through the ordinary diagnostic link. Textarea CRLF normalization is accounted for; the actual selection is exactly the intended string token and preserves emoji offsets.
3. Stale expected World revision and malformed Pointer HTTP requests are refused. After navigation the editor remains clean, with no proposal or author Save dispatched. Existing empty media capability-preview POSTs are distinguished from writes. Equal-byte external edits and unsupported-source cases are covered separately by the focused host/VM tests below.

The accepted screenshots [Plan diagnostic](browser/attempt-3/plan-source-diagnostic.png) and [exact token selection](browser/attempt-3/exact-original-token-selection.png) were visually inspected. Screenshots supplement the range, selected-text and complete author-tree hash assertions.

Earlier attempts remain immutable. [Attempt 1](browser/attempt-1/browser.json) reached 60 assertions, then its test-only POST classifier incorrectly treated the existing empty `/api/assets/insert` capability preview as an author write. The driver now recognizes that exact read-only preview; production admission was unchanged. [Attempt 2](browser/attempt-2/browser.json) passed 63 assertions before the later Lese validation correction. Attempt 3 reran against the final corrected source. [Acceptance summary](acceptance/summary.json) records these boundaries and source hashes.

## Independent input-admission correction

Independent review found a real new defect in Lese's initial Pointer regular expression: overlapping nested repetition allowed a malformed slash prefix to cause exponential host backtracking. The [isolated probe](acceptance/review-pointer-pattern.log) observed roughly 6.6 ms at 18 slashes, 454 ms at 24 and a hard timeout above 1.5 seconds at 30; these are defect reproductions, not general performance benchmarks.

The validator now uses a linear prefix/escape scan, an explicit 1,024-unit bound, and strict `end > start` receipt validation. A real VM regression supplies a 1,002-unit malformed Pointer through a host process that its parent can terminate after 10 seconds. This detects a host event-loop hang independently of VM Fuel or a same-thread timeout. The [independent final probe](acceptance/review-malformed-vm-final.log), [final review](acceptance/review-host-final.json) and [42/42 final focused tests](lese-source-contract-final.log) close the finding. Root also identified and closed the zero-length receipt gap; authoring permissions and publishers did not change.

The initially started [application run was stopped](application-stopped.json) for this correction. Its [partial log](application-stopped.log.gz) and [inputs](application-stopped-inputs.json.gz) remain preserved and are not a completed application result. The final complete run is recorded separately below.

## Native, host and control verification

| Group | Actual result | Evidence |
| --- | --- | --- |
| Full Rust core, native target | **425 passed**, zero failed/skipped: 376 unit and 49 integration tests | [Core receipt](core-final.json), [raw log](core-all-final.log) |
| Node strict bridge, real WASM and actual native binary | **13/13 passed**, zero skipped | [Log](core-node-final.log) |
| Host/CLI/World/build/UI regression | **120 tests: 118 passed, 2 existing actual-Godot environment skips** | [Log](host-focused-final.log) |
| New Lese plus existing declaration/task contracts, final source | **42/42 passed**, zero skipped, with actual VM | [Author receipt](lese-author.json), [log](lese-source-contract-final.log) |
| Broader Lese regression after linear fix, before final range/length tightening | **133/133 passed**, zero skipped; separate final focused/full records cover the last tightening | [Stage log](lese-regression-linear-final.log), [receipt](lese-author.json) |
| Independent core review | **308 assertions**, 89 source cases, 630 lookups and 101 native requests; no open findings | [Review](review-core.json), [probes](review-core-probes.json), [script](review-core-probes.mjs) |
| Independent host/source review | No actionable findings; **32 related tests passed** | [Review](review-host.json), [log](review-host-core-regression.log) |

These groups overlap and must not be summed. The first Node core run failed one predecessor-geometry fixture that omitted its required actor size; [initial log](core-node-initial.log) is retained and only that fixture was corrected. Earlier Lese import/setup and pre-fix validation records remain alongside their final counterparts.

The separate [actual Godot regression](godot-regression/browser.json), using the unchanged existing driver, passes plan → build → headless ready/moving/idle/finished, graphical ready → panel close/reopen → ordinary Cancel, Japanese 390-pixel diagnostics/source navigation and dirty-source execution guard. Author files remain unchanged. Wayland fallback succeeds after unavailable X11; its AMD Radeon 680M/Mesa renderer line records device identity, not a GPU benchmark. [Raw engine/browser log](acceptance/godot-regression.log) and screenshots preserve the actual run. This is source/HTTP acceptance, not installed Tauri or Android.

## Measured bridge cost

The [twelve-case profile](profile/attempt-1/profile.json) first checks exact result equivalence for sources of 1,258 / 7,399 / 64,753 / 130,276 UTF-8 bytes (fixture targets 2/8/64/128 KiB) and 1/16/64 queries. On this local Node 24.21.0/Ryzen 7 7735H environment, **warm WASM end-to-end was slower in all twelve cases**, with observed mean ratios approximately **1.51–19.56×** generic JS. The comparison includes fresh JS parse/index per batch, and strict admission, JSON encoding, memory copies, Rust scanning, decoding and receipt validation for WASM.

Native persistent-process and first-response measurements include pipe/JSON/scheduling/startup costs and used a **debug core binary**; WASM is release-built. Five cold WASM and native process samples are reported separately. [Profile notes](acceptance/profile-notes.json) state that this is a local, generated, sequential-in-driver profile, not an isolated-machine, release-native, whole-project, frame-time, memory or capacity benchmark. No speedup follows from sharing Rust semantics. The evidence is retained to guide later boundary optimization rather than replacing every working parser.

## Full application regression and preservation

The final [standard application check](application-result.json) completed successfully: **10,362 tests / 9,696 passed / 666 skipped / zero failures**, with the actual newly built native Studio core and native Rust Lese worker configured. Existing optional engine/platform gates remain skipped, not accepted as passes. The [compressed raw log](application-check.log.gz) and [inputs](application-inputs-before.json) preserve the run; **2,466 non-Markdown application inputs** were identical before/after. Counts overlap all focused groups above and are not added to them.

The [initial completed application run](application-initial-result.json) reported **10,362 tests / 9,695 passed / 666 skipped / one failure**. Its old isolated loader fixture copied the real loader but omitted its new pure contract dependency, so module import failed before the missing/corrupted-WASM scenarios could run. The [independent fixture review](acceptance/review-core-fixture.json) verifies that one added copy fixes the dependency without changing production error handling or any original assertion. The [35/35 loader/core/query regression](loader-fixture-final.log) then passed, including both actual failure scenarios, before the final full rerun above. The [initial raw log](application-initial.log.gz) and [initial input hashes](application-initial-inputs.json.gz) retain this failed result; they are not counted as a pass.

The [final preservation audit](preservation-final.json) compares against the clean starting HEAD. Previous proof files, author examples/assets, schemas, version/dependency manifests, native Lese carrier and publishers remain exact; only the declared new Rust domain, bridge, query/diagnostic/Lese consumers, tests and maintained guides change. Generated WASM/build metadata intentionally change with the Rust source and match the [core receipt](core-final.json) and [generated build manifest](generated-core-build.json). No compiled native binary is copied into this proof or the author project.

The atlas appends two functions, five implementations/bindings and twenty cells without editing previous objects or maturity scores. The [append review](atlas-append-review.json), [final atlas check](atlas-check-final.json), [documentation review](review-docs.json), [local link audit](doc-links.json), [verification](verification.json) and [inventory](inventory.json) record these boundaries. The documentation review predates this final results-only addition; the final link/hash checks cover the completed proof. [Starting file hashes](baseline.json.gz) and [atlas baseline](atlas-before.json.gz) remain available. No product version bump, commit, push or installation is performed.

## Reproduce

Use a fresh temporary target/evidence directory and existing cached dependencies:

```sh
CARGO_TARGET_DIR=/tmp/viento-source-query-new/core-target \
  cargo test --offline --locked --manifest-path crates/viento-studio-core/Cargo.toml
VIENTO_CORE_TARGET_DIR=/tmp/viento-source-query-new/core-target node scripts/build-studio-core.mjs
CARGO_TARGET_DIR=/tmp/viento-source-query-new/core-target \
  cargo build --offline --locked --manifest-path crates/viento-studio-core/Cargo.toml --bin viento-core
VIENTO_STUDIO_CORE_BIN=/tmp/viento-source-query-new/core-target/debug/viento-core \
  node --test scripts/tests/json-source-query.test.mjs scripts/tests/world-source-query.test.mjs
VIENTO_LESELANG_TEST_WORKER=/absolute/leselang-agent-worker \
  node --test scripts/tests/leselang-source-location.test.mjs
```

The first command tests the core; the explicit WASM preparation updates ignored bundled artifacts, without changing author projects. Actual Chrome/control and profile drivers require the recorded environment variables documented in their source; choose fresh empty evidence directories so earlier results cannot be replaced. The profile does not assert a timing threshold. All author workspaces and engine jobs are disposable.
