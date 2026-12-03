# Shared scene-preview image ownership

This scoped working-tree check verifies that the existing Scene2D preview and layout editors share decoded image resources through an explicit ownership port. It does not establish the complete from-blank game milestone or a native Studio host.

The producer owns one decoded image set. A temporary handoff lease keeps its pixels alive while the host obtains source and opens a child; each child acquires its own lease before asynchronous preparation. Leases bind the exact preview, snapshot, scene and source revision. The last owner retires the pool and resets each distinct canvas's dimensions. Releasing a lease is idempotent; a released handle cannot revive the pool. The three layout consumers retain their existing source/session checks, mutable drafts, histories and save boundaries.

## Focused regression and review

The [focused result](focused-result.json) records **285/285 passed, zero skipped** across 19 files with the real Rust Lese worker configured. It includes the new owner/browser/producer tests, existing four-entry UI, animation/preview service and HTTP cases, plus unchanged Lese/menu/control and saved-World read contracts. The unchanged [raw log](focused-final.tap) uses Node's spec reporter despite its `.tap` suffix; the first summary extractor expected TAP markers and failed after the completed test runner. Only report extraction was repaired, without rerunning or replacing the log.

The [resource tests](resources.log) pass 26/26, [producer tests](producer-reviewed.log) 61/61 and [consumer tests](layout-consumers-reviewed.log) 116/116. These overlapping sets are not additional coverage totals. They check exact provenance, shallow Map isolation, last-reference disposal, duplicate ownership, bounds, close/reopen/stale async openings and renderer failure cleanup. The [initial focused fixture failures](earlier-attempts/focused-initial.log) are retained: six old recipe-preview fixtures omitted the real service's snapshot field, and five new tests used a nonexistent public close method. Fixtures now match real service provenance and tests use existing close buttons; no production admission was weakened.

The [initial complete application result](earlier-attempts/application-initial-result.json) reports 10,277 tests: 9,544 passed, 33 failed and 700 skipped. All 33 failures came from seven additional historical recipe-preview fixtures missing the real service's snapshot identity, so the new exact ownership admission correctly rejected them before controls were drawn. Each fixture now adds its existing hash as `snapshotId`, matching the real service response. No producer, harness or provenance gate was weakened. The [fixture correction summary](recipe-preview-fixtures-summary.json) maps all 33 failure names to the [57/57 passing rerun](recipe-preview-fixtures.log); the full initial [log](earlier-attempts/application-initial.log.gz) and [input hashes](earlier-attempts/application-initial-inputs.json) remain exact. A separate final full check is required below; the targeted rerun does not replace it.

The [original review](review.json) identified three cleanup failures: a throwing then getter, a renderer exception during parent replacement, and a renderer clear failure during child teardown. All are fixed with guarded/finally cleanup. The original review preserves the initial failure observations and pre-fix source hashes; independent scratch drivers and their post-fix results are retained. The scratch rerun wrote to its original output names, so the packaged un-suffixed and `-final` scratch JSON pairs are duplicate post-fix observations, not preserved pre-fix runs. The [final review](review-final.json) closes all three with frozen source hashes. The reviewer authored the new owner modules and did not claim to independently review those modules; it independently reviewed the producer/consumer integration and failures.

The [initial resource audit](audits/audit-resource.json) explains the direct-harness 4096² reference. The independent [transport audit](audits/audit-transport.json) remains a future summary/delta task; it is not completed by image leases.

## Actual browser result

The [accepted Chrome record](browser/attempt-5/browser.json) reports **107 assertions passed**, zero uncaught browser errors, and matching before/after hashes for the nine recorded production/driver files. The browser was **Chrome/158.0.8127.36**, launched headless with GPU disabled against the real local HTTP editor. The [run log](browser-attempt-5.log) records the command outcome.

The fixture contains one deterministic **4096 × 4096 PNG**, encoded as 72,595 bytes. All actors use the existing legal **2048 × 2048** size, so the actual preview decodes **2048 × 2048 = 4,194,304 pixels**. Every actor is white, which bypasses the renderer's separate tint cache. Test-only instrumentation distinguishes HTML image decoding, full-size canvas-to-canvas resource copies, and image drawing into named renderer canvases; required renderer draws are not counted as resource copies.

| Actual entry path | Extra full-size resource copies | Live decoded images with parent and child open |
| --- | ---: | ---: |
| Saved Scene2D preview → saved layout | 0 | 1 |
| Current dirty source preview → source layout | 0 | 1 |
| Saved composition → single-instance layout | 0 | 1 |
| Saved composition → batch layout | 0 | 1 |

A test-only replay of the historical clone loop on the same real decoded canvas makes **one 4,194,304-pixel copy**, then immediately resets the copy's dimensions. At four bytes per RGBA pixel this is **16 MiB of logical pixel storage per avoided copy**. It is a reference operation, not a run of the whole previous application. The independent historical direct-harness probe uses a synthetic **4096 × 4096** drawable: one 16,777,216-pixel copy, or **64 MiB by the same arithmetic**. That larger harness result is not the decoded size exercised by this Chrome fixture. Neither number is an RSS, GPU-memory or allocator measurement.

The browser also verifies ownership rather than merely counting calls:

- Refreshing the real parent while a saved-layout child is open temporarily creates a replacement decoded image. The child retains the old image; closing the parent releases its replacement. A subsequent child zoom draws from the original canvas identity. Closing that final child resets the old canvas's dimensions.
- Dirty source enters layout, reviews a coordinate-only patch, applies it to the editor's in-memory text, and uses ordinary editor Save. Exact author-file hashes remain unchanged before Save. That single Save changes only the declared scene source, to the reviewed content and position `[2075, 2048]`; assets, registrations and the composition remain exact.
- Single-instance and batch composition layout open and cancel without changing author source. Three further saved-preview/layout open-close cycles finish with zero live decoded resource canvases. All resource canvases retained by the test probe have dimensions zero at the end.

The existing preview may intentionally retain one hidden dirty-source snapshot for a close/edit/reopen continuation; that is not described as immediate session cleanup. Replacement or teardown still belongs to its existing owner. Zero dimensions verify the explicit disposal operation, not when the browser returns memory to the operating system.

## Visual inspection

All four accepted screenshots were opened and inspected. They show the decoded green fixture image in the expected editor, with the relevant layout or source-preview controls visible:

- [Saved layout](browser/attempt-5/saved-layout-shared-image.png)
- [Source layout applied to memory](browser/attempt-5/source-layout-applied-memory.png)
- [Composition single-instance layout](browser/attempt-5/composition-single-shared-image.png)
- [Composition batch layout](browser/attempt-5/composition-batch-shared-image.png)

Screenshots supplement the source, identity, draw and file-hash assertions; they do not establish performance or save correctness alone.

## Preserved attempts

Earlier records are retained without replacement:

| Attempt | Outcome and correction |
| --- | --- |
| [1](browser/attempt-1/browser.json) · [log](browser-attempt-1.log) | Fixture admission rejected an actor size of 4096 before Chrome started. The fixture was corrected to the existing 2048 actor-size limit; production limits were not raised. |
| [2](browser/attempt-2/browser.json) · [log](browser-attempt-2.log) | An experimental sprite-animation fixture was rejected during animation admission, before Chrome started. It was removed from this resource-ownership check; no production animation behavior was changed. |
| [3](browser/attempt-3/browser.json) · [log](browser-attempt-3.log) | Chrome passed the saved-layout sharing and parent-refresh checks, then the driver asserted cleanup before the asynchronous parent close event finished. The retained failure capture shows the replacement already cleared. The driver now waits for the close lifecycle; this was a driver-timing correction. |
| [4](browser/attempt-4/browser.json) · [log](browser-attempt-4.log) | First successful run: all 107 assertions passed. Preserved unchanged. |
| [5](browser/attempt-5/browser.json) · [log](browser-attempt-5.log) | Final accepted run after correcting only the driver comment to distinguish natural PNG pixels from resampled preview targets; all 107 assertions passed, with exact current source hashes. |

The first two attempts contain disposable fixture-preparation writes only. The actual accepted author interaction makes exactly one author write, through ordinary Save. Preview POSTs and preview-resource DELETEs manage observations; they are not author publication. No world-write command is dispatched by the accepted browser interaction.

## Control and compatibility boundaries

This changes ownership of opaque in-process drawables, not Studio's semantic or authoring capability. The port contains no author-write, file, engine-execution or generic-RPC authority. Old direct callers without the new port retain their independently owned canvas-copy behavior through the browser adapter; an explicitly supplied invalid, stale or mismatched lease fails instead of falling back to copying. This check therefore claims zero extra resource copies for the four recorded ordinary entry paths, not every canvas operation in Studio.

GUI source editing, reviewed application and ordinary Save keep their established contracts. Source-worker inspection/patching remains asynchronous; mutable layout/history remains with its current owner. This slice does not change author formats, runtime protocols, workspace format or the Lese runtime. The existing **22 Lese operation signatures and grants remain unchanged**. Lese controls saved author data; direct GUI layout manipulation and build/job control remain unmapped rather than being implied by this resource port. CLI and real native-VM regressions are recorded separately from the browser proof.

## Full application regression

The [standard application check](application-result.json) completed successfully: **10,277 tests / 9,577 passed / 700 skipped / zero failures**, with the real Lese compiler/VM worker configured. Optional native/runtime checks remain skipped by their existing gates; they are not accepted as passing. This slice changes no Rust source, so no fresh standalone Rust compilation or installed-host acceptance is claimed. The [compressed raw log](application-check.log.gz) and [input hashes](application-inputs-before.json) preserve the run: **2,448 non-Markdown application inputs** were exact before/after. Counts overlap focused tests and previous evidence and must not be summed.

The [preservation record](preservation.json) compares this task against its immediately preceding dirty working tree, rather than treating earlier uncommitted work as this task's changes. Prior proof, versions, author assets and schema/protocol contracts remain unchanged. The [documentation audit](doc-links.json), [atlas check](atlas-check.json), [verification summary](verification.json) and [artifact inventory](inventory.json) record the final evidence boundaries. Only working-tree source/docs are delivered; no new version, commit, push or installation is performed.

## Reproduce

Use the recorded source tree and a prepared Studio core, Node 24 and the local Chrome executable. Choose a new, empty output directory; the driver refuses to overwrite evidence:

```sh
VIENTO_IMAGE_RESOURCES_OUTPUT=/tmp/viento-image-resources-recheck \
  /home/chiharukiryu/.local/share/nodejs/node-v24.21.0-linux-x64/bin/node \
  scripts/tests/scene-preview-image-resources-smoke.mjs /usr/bin/google-chrome
```

The [driver](../../../scripts/tests/scene-preview-image-resources-smoke.mjs) creates an isolated registered workspace, imports the deterministic PNG, starts the real HTTP editor and Chrome, records browser interactions and source hashes, and removes only its disposable fixture/processes during cleanup. Existing project author data and the installed application are not modified.

This is a bounded resource-lifetime and copy-count acceptance. It makes no claim about total process memory, GPU use, hardware acceleration, native GUI/Nuis/ns-nova execution, packaged Tauri/Android, sustained play, project capacity, standalone delivery or the complete game-authoring milestone.
