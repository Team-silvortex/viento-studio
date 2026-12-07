# Development output ownership and disk maintenance

Working-tree maintenance on 2026-12-07. This consolidates development cleanup and source-packaging ownership; it does not add a Studio author operation, GUI/Lese grant, runtime schema, native computation, version bump or installed application.

## Architecture

The fixed [26-path declaration](../../../scripts/lib/build-output-layout.json), [pure policy](../../../scripts/lib/build-output-policy.mjs), [Node filesystem adapter](../../../scripts/adapters/node-build-cleanup.mjs) and [compatible CLI](../../../desktop/clean.mjs) have separate responsibilities. The source packager consumes the same declaration plus exactly five archive-only exclusions. Its preceding 31-path exclusion set and other signing/example/staging rules remain equivalent. Archive exclusion never grants deletion authority.

Default cleanup remains all outputs, with the existing relative-path-array export and text output. New rust/prepared/downloads scopes let the caller retain expensive-to-prepare usable artifacts. JSON reports describe a checked plan/result with logical/allocated byte estimates, no static directory-link traversal and inode/device byte deduplication. They do not establish actual recovered space or transactional filesystem exclusion. Selected and every recent workspace, external asset bindings, linked parents, malformed local state and ordinary inspection/apply changes are checked before deletion. Custom external targets and global caches are outside this tool.

## Actual cleanup

| Scope | Observed result | Record |
| --- | --- | --- |
| Repository rust group | Only src-tauri/target existed and was removed; 6,015,197,184 allocated bytes (5.60 GiB) | [Preview](rust-preview.json), [apply](rust-apply.json), [empty follow-up](rust-empty-after.json) |
| Git incremental packing | All 33,460 object IDs and all 14 refs retained; loose storage reduced without history rewriting or unreachable-object pruning | [Packing receipt](git-repack.json) |
| Obsolete task target | /tmp/viento-release-0.3.3/core-target removed, 499,118,080 bytes (476 MiB); surrounding receipts/logs retained | [Cleanup receipt](cleanup-result.json) |

The obsolete task is on tmpfs: its savings are separate from persistent repository storage. The repository went from about **10.09 GiB to 4.44 GiB**, before adding this small record and refreshing the atlas. [Before](disk-before.txt) and [after cleanup](disk-after-cleanup.txt) use du allocated bytes for the same roots. The final results record accounts for finished proof/atlas files. Future Rust compilation must recreate discarded compiler output; the generated WASM/receipt, prepared sidecar/resources/download cache, current native test executable and retained dist deliverables stay available.

Historical proof and old signed/debug installers are not disposable cache. The [distribution audit](distribution-audit.json) found no docs/test-results in desktop/mobile runtime resources; the complete source archive intentionally includes it, and current tests directly consume five historical WASM predecessors. No large replacement source archive or new installer was generated for this maintenance.

## Verification

- [Author checks](author-final.json): 31/31 focused cleanup/storage/archive/version tests; [raw log](focused-final.log). The actual missing-Python probe records one expected skip, zero failures; [log](optional-python-missing.log).
- [Root regression](maintenance-regression.json): 107/107 targeted tests, zero failures/skips, including the maintenance path and unchanged native/WASM source-query, shared World capability HTTP/CLI, module graph/core and actual prepared Rust Lese worker. [Compressed raw log](maintenance-regression.log.gz).
- [After actual cleanup](after-cleanup-contracts.json): 32/32 native/WASM, World capability HTTP/CLI and real Rust Lese checks; [compressed log](after-cleanup-contracts.log.gz). These overlap the 107 tests and are not added to them.
- [Independent code review](review-cleanup.json): seven frozen input hashes, no open findings; six additional disposable [fixture probes](review-cleanup-probe.json) with [source](review-cleanup-probe.mjs). [Independent guide review](review-docs.json): three current guides, 92 local file links valid; the final link audit also checks relevant anchors.
- [Final preservation audit](preservation-final.json) compares the captured working tree, all preceding proof, retained generated products/dist and all Git object/ref identities. It includes both accepted uncommitted native-source-query and project-capability slices. The [final results](results.json) and [inventory](inventory.json) close the record.

The full application suite, Rust build suite, installed Tauri/Android and engine playback were not rerun in this maintenance. Prior test records retain only their own scope. Lese needs no new operation: this is a developer-maintenance command and does not change any author service or existing control contract.

## Observation correction and limits

The initial [disk audit](disk-audit-initial.json) undercounted denied process-reference reads. The corrected [audit and erratum](disk-audit.json) and actual cleanup receipt explicitly record partial current-user coverage: no target use was observed in readable fields, known readable builders were outside this project, and inaccessible fields/other users were not declared inspected. An initial strict complete-visibility assertion stopped before any deletion. These observations are not a process or filesystem lock. Cleanup authority comes from the fixed generated-path ownership, current saved-data protections and explicit maintenance scope, not a claim of complete host visibility.

No repository source, author data, old proof or retained deliverable is deleted. The only filesystem removals are the named generated Cargo targets; Git changes only storage representation while retaining every object and ref.
