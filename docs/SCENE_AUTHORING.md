# Scene authoring workflow boundaries

English is the maintained documentation language. The [retained Chinese reference](SCENE_AUTHORING.zh-CN.md) preserves the exact preceding text. This guide describes composition-source editing and the source-layout handoff; use [Scene composition](SCENE_COMPOSITION.md) for author operations and [Project build](PROJECT_BUILD.md) for ordinary Scene2D transactions and execution.

Nine independent composition editors share an authoring layer: instance properties, single-instance position, batch positions, shared fragment fields, one placement's offset, fragment actor structure, whole-placement management, organizational groups, and fragment definitions. Definition management includes renaming with synchronized placement references through its optional Rust capability. Each editor retains its own inputs, selection, approval, and local history.

<a id="职责与连接"></a>
## Responsibilities and connections

```mermaid
flowchart LR
  Views[Independent editors] --> Workflow[Authoring workflow]
  Workflow --> Candidate[Candidate receipt validation]
  Workflow --> Source[Source draft interface]
  Adapter[Browser adapter] --> Workflow
  Adapter --> Review[Full preview service]
  Adapter --> Catalog[Object and image catalogs]
  Source --> Save[Ordinary editor save]
  Parent[Window and navigation host] --> Adapter
```

| Layer | Module | Responsibility |
| --- | --- | --- |
| Composition semantics and patches | Rust core and `scene-composition-*.mjs` | Strict expansion, stable identities, source-preserving patches, proposal checks |
| Candidate validation | `engine/scene-authoring-candidate.mjs` | Candidate content digest, provenance, and operation-specific targets; no files or services |
| Authoring workflow | `engine/scene-authoring-workflow.mjs` | Capabilities, source capture, asynchronous ownership, review and apply receipts through injected ports |
| Browser adapter | `web/modules/app-scene-authoring.js` | Connects nine editors to HTTP preview, temporary-preview release, catalogs, and hashing |
| Window host | `web/modules/app-project-build.js` | Current document/window state and post-apply navigation |
| Source editor | `web/modules/app-runtime.js` | Final source and save-baseline check; applies memory drafts; ordinary save owns persistence |

Candidate and workflow layers import no DOM, Node filesystem, HTTP service, engine adapter, or concrete form. Editors do not import one another. This separation does not make ordinary scene transactions, engine tasks, or the entire source editor one unified workflow.

<a id="接口与状态"></a>
## Interfaces and state

`createSceneAuthoringWorkflow(options)` creates one independent entry. Its fixed `kind` is `instance`, `positions`, `fragment`, `placement`, `structure`, `placements`, `groups`, or `definitions`. Properties and single-position editors share instance patch semantics while keeping separate workflows and receipts. `placement` changes one existing offset; `placements` adds, duplicates, or removes whole placements. Unknown kinds fail initialization and validation instead of falling back to instance editing.

`groups` edits names, parents, actor assignments, and empty-group membership, validating complete organization semantics. `definitions` adds, duplicates, renames, or removes unreferenced fragment definitions; validation checks all ordered instances, organization, and regenerated contribution sources without allocating new effective instance targets.

The host injects window/source state, the entry's core capability, source reading, optional catalogs, candidate preview/release, hashing, draft application, and success notification. The workflow owns no process, build result, or backend-project handle. An editor receives `editable`, `creating`, `busy`, `compositionSourceWritable`, `sceneDraftPath`, `sceneDraftToken`, and its own capability flags; it cannot inspect sibling capabilities or backend state.

`open`, `validateDraft`, and `applySourceDraft` recheck window session, document, logical path, and caller ownership after every asynchronous boundary. Review uses a detached proposal; a proposal changed during validation is rejected. Temporary previews are released even after becoming stale; release failure cannot approve a candidate.

`sourceApplied` accepts only the same entry's recorded successful receipt, original proposal, and window session. Application legitimately advances the draft token, so success navigation must not require its obsolete value. New windows, document switches, closure, and receipt replay cannot navigate. The host decides whether to close and focus the source editor; the pure workflow never manipulates the page.

<a id="保留的作者边界"></a>
## Source and save boundaries

A complete candidate first passes the preview service's definitions, projection, effective image, and source checks, then its pure patch validation. Application changes only the current source draft. The main editor retains its cache, save baseline, external-conflict checks, and unsaved author input.

Structural edits may remove the selected actor or edit unplaced fragments. Unplaced fragments validate declarations and registered dependencies, not nonexistent rendered instances. Adding or copying an unplaced definition checks base registrations; its first placement validates effective projections and actual images. Removing earlier unused definitions rechecks the shifted source paths. Group validation checks real names, parents, and ordered membership in addition to IDs and contribution sources.

Undo, review, and capability ownership remain per editor. There is no unified cross-editor undo, multi-file authoring transaction, or automatic save in this layer. Interaction changes should use the source, review, apply, and navigation interfaces, with separate keyboard, focus, layout, and device tests. A different renderer gains no additional save or execution permissions.

## Asynchronous source-layout handoff

The working-tree source-layout path uses the existing strict Rust source rules through a real Web Worker. Its operations are limited to source inspection and coordinate patching. Mutable geometry, selection/history and layout save state retain their existing main-thread Rust/WASM and view ownership; composition editors and broader scene/build semantics are not moved by this change.

1. Preview the current unsaved Scene2D source, retaining its source path, exact source revision and saved baseline.
2. Open draft layout. The async source port inspects that captured source before accepting its instance order and preview geometry.
3. Adjust positions locally, then review the complete candidate. Patch preparation uses the same async port and retains unrelated source bytes.
4. Apply to the text draft. The host recomputes the patch through the port and rechecks editor/document/source mode, owner, revisions and epochs after asynchronous preparation before one memory replacement.
5. Use ordinary Save to persist. The editor retains its original baseline, cached saved text and external-conflict checks until then; layout apply alone writes no author file.

One source task can run at a time, with no queue or synchronous fallback. Cancel/timeout terminates its worker and a later request can recreate it. Closing/replacing the layout session aborts its pending work; source edits, observed ABA and late receipts cannot acquire the old owner. Source-mode pending checks can be cancelled without losing the source editor's text. Operational worker failure retains local geometry and any still-valid, unchanged full-text review, so the author can retry or return to ordinary source editing/Save.

The browser shares a bounded cache of the same WASM bytes, but the worker has a separate instance/memory and temporary copies still cost memory. This is an execution boundary for two pure operations, not an increase to authoring limits or a claim that the complete GUI/core is asynchronous or native. It adds no Lese operation or grant. See [architecture](ARCHITECTURE.md#asynchronous-source-worker) and [scoped evidence](test-results/scene-source-worker/README.md).

## Preview image handoffs

Saved and unsaved Scene2D layout, single-instance recipe layout and batch recipe layout share the exact preview's decoded images through independent resource leases. Opening an editor no longer needs another full copy of every image. Preview, temporary opening handoff and child editor each retain their own reference; asynchronous editors retain before source preparation begins. All leases bind the preview and snapshot IDs, scene identity and source revision.

Refreshing or releasing the parent preview leaves a child's pixels available until that child closes. Cancelled, stale, failed or replaced openings release their references, and the last consumer clears the underlying browser canvases. Renderer cleanup errors cannot prevent resource release. Selection, local geometry/history, source checks, explicit review, draft application and ordinary Save keep their existing owners; sharing an image grants no authoring permission.

This is reuse within one captured preview, not a cross-snapshot image cache. Browser decoding/resampling and per-view tint caches remain unchanged, and the source worker still handles only its existing source operations. Legacy direct callers with bare image Maps keep independent copies; a supplied invalid or released resource port is rejected. See [resource ownership](ARCHITECTURE.md#scene-preview-image-ownership) and [scoped evidence](test-results/scene-preview-image-resources/README.md).

<a id="工作流拆分的历史验证范围"></a>
## Verification scope

The [workflow separation record](test-results/scene-authoring-workflow/results.json) contains targeted interfaces, application regression, six-entry browser checks, desktop/mobile preparation copies, and independent review. It does not prove a new installer or Android-device editing. Placement structure, groups, and definitions retain their own records rather than revising the earlier six-entry conditions:

- [Whole-placement editing](test-results/scene-composition-placement-structure/results.json)
- [Organizational group authoring](test-results/scene-composition-group-authoring/results.json)
- [Fragment definition authoring](test-results/scene-composition-definition-authoring/results.json)

Existing source hosts, failed attempts, and historical fingerprints retain their recorded execution scope. See [Testing](TESTING.md) for the broader validation policy.

## Legacy inbound links

These compatibility anchors retain existing links; the maintained operations are described above.

<a id="场景创作的工作流边界"></a>

## Additional historical references

These retained references describe their original execution conditions; they do not extend current support.

- [Reference 1](SCENE_COMPOSITION.md#重命名片段定义)
