# ADR 0009: Progressive native ownership for Studio

Date: 2026-12-03. Status: **Accepted direction; implementation pending.** This decision verifies no new native, asynchronous, integration or performance capability.

## Context

[ADR 0008](0008-native-nuis-and-bootstrap-runtime.md) records the native target: the Nuis toolchain, ns-nova and yalivia, with a future ns-nova GUI and separately selectable game backends. It remains an unchanged historical record. This decision sets the migration approach without treating its intended integrations as available.

The user directs a gradual move toward engine, backend and native ownership. The user also describes Nuis as closer to Rust than JavaScript. We use that language proximity as a design premise for future implementation choices. It does not establish compatible semantics, an ABI, FFI availability, shared memory, zero-copy transfer or a performance result. Those require separate evidence from actual toolchains and workloads.

Current Rust-backed portable core operations use synchronous WASM calls and can still block the UI thread. The Node host still implements World and build orchestration in JavaScript. Native Lese execution is a separate established path; it does not make those Studio domains native. Moving code between files or wrapping a synchronous call in a promise does not establish asynchronous execution.

## Decision

Move domain state, task lifecycle and resource ownership progressively into reusable backend/native services. Keep the current Web frontend increasingly focused on rendering, interaction and presentation of owned results. Retain normal authoring throughout the transition.

Prefer Rust for new reusable CPU-heavy semantics and host workers when measurements and integration costs justify the choice. A Rust implementation may serve multiple carriers, but its execution location, data transfer and scheduling must be explicit. Existing correct JavaScript remains usable until a measured replacement passes the same contracts.

This is not a blanket rewrite. Native prerequisites must not block the existing 2D authoring milestone. Complete bounded author tasks and remove measured interruptions while preparing reusable boundaries. A future native GUI and a project's selected game runtime remain separate decisions.

## Contracts to preserve

| Boundary | Required continuity |
| --- | --- |
| Author data and identity | Preserve object/resource/binding IDs, source bytes and source offsets, revisions, dependency provenance and diagnostics. Define any offset conversion explicitly rather than changing its unit silently. |
| Author publication | Preserve existing locks, transaction fences, reviewed proposals, explicit apply/save, cancellation and recovery. An unknown outcome must remain unknown until reconciled; never retry a possible write as if it had failed. |
| Studio entry points | GUI, CLI and Lese use the same domain services and command contracts, with their existing grants and review boundaries. Rendering and transport do not confer author authority. |
| Tasks | Preserve task identity, bounded progress/results, cancellation, completion and failure ownership. A cancelled or replaced consumer cannot acquire a late result. |
| Resources | Preserve persistent resource identities separately from transient buffers, generated results and device/session handles. State ownership, lifetime, release, cancellation and provenance at the host boundary. |
| Game execution | Engine adapters and their runtimes retain game behavior and execution semantics. Lese controls Studio authoring; it is not a replacement game runtime. |

JavaScript private brands, DOM identity and HTTP request identity are local implementation checks, not portable authority. Replacement carriers must validate domain context explicitly. Future opaque handles need host/session scope, revisions, lifecycle and expiry/release rules; a copied or serialized identifier must not revive a cancelled task, closed resource or obsolete source context.

Model reusable operations with explicit typed records/enums, stable identity types and typed error outcomes. Current JSON is a transport encoding, not a requirement to reproduce JavaScript object behavior in Nuis. Define and test language mappings when the actual Nuis interfaces are available.

Do not infer portability from a shared implementation language or from successful serialization. Preserve numerical behavior, Unicode handling, source fidelity, ordering and limits at each replaced boundary. Retain source-based diagnostics and distinguish authored source from disposable generated output.

## Staged implementation order

Each stage is a bounded slice with measured acceptance, not a requirement to complete the whole architecture before delivering user work.

| Stage | Scope and evidence required |
| --- | --- |
| 1. Measure | Record UI stalls, snapshot/query time, repeated reads, serialization volume, allocations and cancellation latency for representative saved projects. Establish correctness and responsiveness baselines before choosing work to move. |
| 2. Backend snapshot/query ownership | Reduce duplicate snapshot work and make saved-state ownership explicit. Preserve revision/hash/fence behavior and external-edit detection before extending reuse. This may begin in the existing JavaScript host. |
| 3. Bounded asynchronous pure operations | Move a measured CPU-heavy pure operation behind a worker/native boundary. Bound input, output, queueing and cancellation; verify semantic/source parity and UI responsiveness with the actual carrier. |
| 4. Task and resource transport | Return bounded task summaries and deltas, with explicit resource references where needed. Define stale-consumer rejection and resource release before moving large results away from UI-owned data. |
| 5. Measured native domains | Move further domains only when end-to-end results justify it, including transfer, startup, memory, failure recovery and maintenance cost. Keep all three Studio entry points on the same authority. |
| 6. Future ns-nova carrier | Let a verified native GUI consume the established domains, task and resource boundaries. Validate text/input/focus/accessibility and lifecycle independently from game-backend execution. |

Stages can overlap where dependencies permit. Retain the working carrier until its replacement is accepted; avoid maintaining two independent semantic authorities.

## First slice: snapshot/query ownership

Start with observation and narrowly scoped coalescing of identical **concurrent** read work in the existing backend. Coalesce only requests proven to share the same host/workspace, policy, query inputs and valid snapshot context. Callers retain independent cancellation and result ownership; one caller leaving must not invalidate another live consumer or grant a late result to a replaced one.

Do not reuse a completed result as a persistent cache in this first slice. An active read shared by overlapping callers is different from assuming that a previous read is still current. Introduce longer-lived caching only after its invalidation and correctness rules have separate evidence.

Retain existing content hashing, revision construction, transaction read fences and checks before publication. A workspace path, file length or timestamp alone is not a revision. Detect external changes even when an edit keeps file size and restores timestamps; do not let coalescing bypass the reads/hashes that establish the saved snapshot. Reads crossing a transaction or changing dependency set must obey the existing fence/recheck rules.

Acceptance compares results, revisions, diagnostics and source provenance with the uncoalesced path. Include simultaneous readers, cancellation, recovery/write fences, external content edits with unchanged size/timestamps, dependency changes and workspace/session replacement. Confirm that read optimization performs no author write and cannot turn a stale reviewed proposal into an applicable one.

Record before/after latency, actual duplicate work avoided, peak memory and UI impact. A passing correctness suite alone does not establish a performance improvement. If equivalent concurrent work cannot be identified safely, retain separate reads and use the measurements to choose the next bounded slice.

## Consequences and acceptance boundary

Migration adds explicit ownership and cross-carrier testing work. Worker startup, copying, scheduling and resource cleanup may outweigh a smaller native computation; measure the complete path. Prefer an improvement that is observable in an ordinary author task over a language-only benchmark.

This ADR introduces no method names, RPC surface, plugin ABI, protocol or version bump. Any necessary contract change requires its own concrete review and compatibility evidence. No Nuis/ns-nova integration, native World/build replacement, zero-copy path or new asynchronous core operation is claimed as implemented here.

Report accepted direction, implemented slices and verified capabilities separately in [Status](../STATUS.md) and the [Roadmap](../ROADMAP.md). The existing 2D milestone, author-data protection and explicit review/publication boundaries remain active throughout migration.
