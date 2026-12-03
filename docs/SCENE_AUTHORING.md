# Scene authoring workflow boundaries

English is the maintained documentation language. The [retained Chinese reference](SCENE_AUTHORING.zh-CN.md) preserves the exact preceding text. This guide describes composition-source editing; use [Scene composition](SCENE_COMPOSITION.md) for author operations and [Project build](PROJECT_BUILD.md) for ordinary Scene2D transactions and execution.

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
