# Project lifecycle, module assembly and editor controls

On 13 December 2026 the 0.3.9 working tree passed the [lifecycle checks](../../TESTING.md#mainline-editor-and-lese) on Linux x86_64 with Node 24.21.0 and Chrome 159. See [project lifecycle](../../ARCHITECTURE.md#project-lifecycle-and-editor-views) and [module assembly](../../STUDIO_MODULES.md#view-ports-and-diagnostics).

## Browser workflows

Nine workflows used disposable workspaces. The [browser record](browser-checks.json.gz) retains the driver paths, 98 checks, selected observations and report hashes.

| Workflow | Checks | Observed result |
| --- | ---: | --- |
| Studio startup and module availability | 9 | Starting the same editor again with different feature flags preserved the plan, text, caret and controls. A fresh page with export disabled retained media insertion. |
| Document editor | 12 | Ordinary edits, conflicts, reload and creation preserved the expected source bytes. |
| Saved scene preview | 11 | The preview remained usable with runtime execution disabled. |
| Draft preview | 5 | Unsaved text stayed separate from the baseline and survived a conflicting refresh. |
| Composition preview | 7 | Saved and draft recipe previews retained their separate inputs. |
| Review across files | 29 | Filtered diagnostics and navigation returned to the original report. |
| Repair and recheck | 8 | Four scenes with repeated names reached a clean plan. |
| 3D source navigation | 8 | Stable object selection and exact declaration ranges survived reordering. Stale input prevented a jump. |
| Lese control | 9 | A real Rust worker prepared a proposal. One explicit Apply changed only the expected character file. |

## Regression coverage

The [selected regression suite](tests.tap.gz) passed 2,742 tests in 206 files with no skips. The [156 focused tests](focused.tap.gz) are a subset. The [verification record](verification.json) lists the selected tests, tool hashes and evidence digests. The [input inventory](sources.json.gz) contains 1,012 files checked against the final working tree.

- A delayed capability response cannot restore a revoked grant. Project observers see matching workspace, lookup tables and selection even when a callback starts another refresh.
- A rejected workspace or malformed type list leaves the current index intact. Removing the type of an in-progress draft cannot silently reclassify it.
- The module tests verify startup order, unavailable factories, scoped callbacks and reverse cleanup after a partial mount. A fresh page is still required to retry a failed mount.
- The mobile tests delay startup, interrupt restoration and exercise return to the library before an editor exists. They also cover a cached page, a failed recovery and unavailable storage.
- An initial regression run exposed a copied catalog row that broke conflict reload and tests coupled to the former registration syntax. The editor now retains the accepted row identity. The tests check the callbacks delivered through the actual startup path.

The browser used local HTTP and software WebGL. Mobile startup and desktop close used controlled host fixtures. The mobile storage tests used a local Rust executable. This run did not install a desktop build, run on an Android device, or test module hot reload.
