# Repository storage and source delivery

Use this guide for a **development checkout**. For player saves, workspaces and backups see [Local storage](LOCAL_DATA_STORAGE.md). For generated game projects see [Project build](PROJECT_BUILD.md).

| What occupies space | Who owns it | What you can do |
| --- | --- | --- |
| Rust compiler targets | Cargo | Preview the `rust` cleanup scope |
| Extracted Node runtime, generated schemas and desktop/mobile staging trees | Platform build | Preview `packaging` after a build. It keeps the current Studio WASM, build receipt and cached runtime download. |
| Historical logs, JSON captures and images | Git and the original evidence record | Leave verified optional attachments in Git and restore them locally when needed |
| Installers and source archives under `dist/` | Release maintainer | Review separately. A historical package may be the only retained copy. |
| Git objects | Repository history | Keep history intact. A smaller worktree does not reduce the bytes in a full clone. |

## Inspect first

From the repository root, stop concurrent builds, Git operations and evidence writers. Run the previews before choosing a change.

```sh
node desktop/clean.mjs --dry-run --scope packaging --json
python3 desktop/evidence-checkout.py
```

`--list` on the second command includes candidate paths. The report counts logical bytes. Filesystem allocation, directory entries and Git metadata affect the actual saving. A preview with a profile already active reports the previously omitted files separately.

## Remove reproducible packaging output

```sh
npm run clean -- --scope packaging
```

This applies the declared staging subset. Use [desktop preparation](../desktop/README.md#source-delivery-and-cleanup) or mobile preparation before the next platform build. The broader default cleanup includes the compiler and offline download caches.

## Keep optional evidence in local Git

```sh
python3 desktop/evidence-checkout.py --apply
```

The [checkout command](../desktop/evidence-checkout.py) uses Git's non-cone sparse checkout for this worktree. Its exact path list does not exclude future filenames by pattern. It compares committed blobs, index entries and working bytes before changing the checkout. Changes under a previously omitted name can stay out of view when switching revisions. Restore the full checkout before changing branches, updating old evidence or running a complete historical audit.

The [shared policy](../desktop/source_evidence.py) selects ordinary tracked files of at least 64 KiB under `docs/test-results/` with simple literal names and `.log`, `.json`, `.png` or `.jpg` extensions. It keeps the atlas and review inputs, local Markdown link targets, topics with a `manifest.json`, author fixture trees, assets, primary verification records, changed files and untracked files. Historical reports can still mention optional attachments in plain text. Restore before following such references or using a test driver that needs the original directory tree.

To bring the attachments back, allow room for the omitted bytes and run

```sh
python3 desktop/evidence-checkout.py --restore
```

The command verifies restored bytes. It refuses to replace another sparse profile. For a Viento-managed profile, Git's own `git sparse-checkout disable` also restores a complete checkout, without the extra verification. Preview again after updating the repository. A local object must be available for each selected attachment. No remote upload, history rewrite or new application permission is involved.

## Choose the source package

```sh
python3 desktop/package-source.py
python3 desktop/package-source.py --lean
```

The default package contains the full evidence tree, including in a managed sparse checkout. The packager reads hidden blobs directly from local Git without expanding the checkout. Every archive is read back against its manifest before publication. A custom sparse profile, a missing selected object or a changed selection blocks packaging. A complete extracted source tree can still be packaged without Git.

The opt-in `_source-lean.tar.gz` uses a separate default filename. It keeps tests, documentation, examples and the same required evidence as the development profile. Its `EVIDENCE_OMISSIONS.json` records a base commit and the Git blob ID, size and SHA-256 for each omitted member. A recipient needs that repository revision or a matching full archive to retrieve those attachments. Use the full package for offline handoff and historical audits. The packager refuses to relabel an extracted lean tree as complete.

Both commands can take an explicit output filename under `dist/`. Keep separate destinations when comparing profiles. These commands package Studio source. Game distribution and author archives use their own contracts.
