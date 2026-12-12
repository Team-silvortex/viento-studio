"""Shared policy for optional historical attachments in a Studio source tree."""

import hashlib
import json
import os
from pathlib import Path
import posixpath
import re
import subprocess
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
EVIDENCE = "docs/test-results/"
MIN_SIZE = 64 * 1024
# Bound Git's pack mappings even when the original project history spans GiB.
# Only these child processes receive the settings.
GIT = ["git", "-c", "core.packedGitWindowSize=16m", "-c", "core.packedGitLimit=64m"]
# Only literal paths. No wildcard, case folding, filter pointers or executable inputs.
ATTACHMENT = re.compile(r"docs/test-results/[A-Za-z0-9_./-]+\.(?:png|jpg|json|log)")
HEADER = "# Viento Studio optional evidence v1\n/*\n"


def git(*args, data=None):
    return subprocess.check_output([*GIT, *args], cwd=ROOT, input=data,
                                   env={**os.environ, "GIT_NO_LAZY_FETCH": "1"})


def git_root():
    if any(key in os.environ for key in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR")):
        raise ValueError("Use the repository's own worktree and index.")
    if not (ROOT / ".git").exists() or Path(os.fsdecode(git("rev-parse", "--show-toplevel").rstrip(b"\n"))).resolve() != ROOT:
        raise ValueError("Run this command in a Git checkout of Viento Studio.")


def rules(paths):
    return HEADER + "".join(f"!/{path}\n" for path in sorted(paths))


def managed_paths():
    """Refuse to overwrite other checkout profiles, even when disabled."""
    git_root()
    active = git("config", "--bool", "--default", "false", "core.sparseCheckout").strip() == b"true"
    target = ROOT / os.fsdecode(git("rev-parse", "--git-path", "info/sparse-checkout").strip())
    if target.is_symlink():
        raise ValueError("Linked sparse rules cannot be managed.")
    if not active and not target.exists():
        return set()
    content = target.read_text(encoding="utf-8")
    paths = {line[2:] for line in content.splitlines()[2:]}
    if not paths or content != rules(paths) or any(not ATTACHMENT.fullmatch(p) for p in paths):
        raise ValueError("An independent sparse checkout is configured. Its rules will be preserved.")
    return paths if active else set()


def protected_paths():
    atlas = json.loads((ROOT / "docs/function-atlas.json").read_text(encoding="utf-8"))
    review = json.loads((ROOT / "docs/function-atlas-review.json").read_text(encoding="utf-8"))
    keep = set(atlas["sourceSnapshot"])
    keep.update(ref["path"] for item in review["observations"] for ref in item["refs"])
    # Include uncommitted guide edits and links in the historical reports themselves.
    link = re.compile(r"""(?:\]\(\s*<?|^\s*\[[^\]]+\]:\s*<?|(?:src|href)=["'])([^#?\s)>"']+)""", re.M)
    for folder in ("docs", "desktop", "mobile", "examples", ".github", "scripts", "crates", "src-tauri"):
        keep.update(markdown_targets((ROOT / folder).rglob("*.md"), link))
    keep.update(markdown_targets(ROOT.glob("*.md"), link))
    return keep


def markdown_targets(files, link):
    for doc in files:
        if doc.is_symlink() or not doc.is_file():
            continue
        parent = doc.parent.relative_to(ROOT).as_posix()
        for uri in link.findall(doc.read_text(encoding="utf-8", errors="replace")):
            path = unquote(uri)
            yield posixpath.normpath(posixpath.join(parent, path)).lstrip("/")


def index_state():
    indexed, skipped = {}, set()
    for record in git("ls-files", "-v", "--stage", "-z").split(b"\0"):
        if not record:
            continue
        header, name = record.split(b"\t", 1)
        flag, mode, oid, stage = header.decode("ascii").split()
        relative = os.fsdecode(name)
        if stage != "0":
            raise ValueError("Finish resolving the Git index before selecting evidence.")
        if flag.upper() == "S":
            skipped.add(relative)
        if relative.startswith(EVIDENCE) and mode == "100644" and flag in {"S", "H"}:
            indexed[relative] = oid
    return indexed, skipped


def is_attachment(path):
    parts = path.split("/")
    return (ATTACHMENT.fullmatch(path) and len(parts) >= 4
            and not any(p in {"", ".", "..", "author", "assets"} or p.startswith("author-") for p in parts)
            and parts[-1] not in {"manifest.json", "verification.json", "preservation.json", "results.json"})


def matches(content, oid):
    digest = hashlib.new("sha1" if len(oid) == 40 else "sha256")
    digest.update(f"blob {len(content)}\0".encode("ascii"))
    digest.update(content)
    return digest.hexdigest() == oid


def read_blobs(entries):
    """Read local objects one by one. Validate type, length and Git object identity."""
    if not entries:
        return
    with subprocess.Popen([*GIT, "cat-file", "--batch"], cwd=ROOT, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, env={**os.environ, "GIT_NO_LAZY_FETCH": "1"}) as proc:
        for path, (oid, size) in entries.items():
            proc.stdin.write(oid.encode("ascii") + b"\n")
            proc.stdin.flush()
            if proc.stdout.readline() != f"{oid} blob {size}\n".encode("ascii"):
                raise ValueError(f"Local evidence is unavailable for {path}")
            data = proc.stdout.read(size)
            if len(data) != size or proc.stdout.read(1) != b"\n" or not matches(data, oid):
                raise ValueError(f"Local evidence differs for {path}")
            yield path, data
        proc.stdin.close()
        if proc.wait() != 0:
            raise ValueError("Git could not finish reading the evidence.")


def inventory(select=False):
    """Return the revision, absent tracked attachments and optional clean files."""
    managed = managed_paths()
    indexed, skipped = index_state()
    if not skipped.issubset(managed):
        raise ValueError("Unmanaged skip-worktree entries exist. Restore the full checkout first.")
    revision = git("rev-parse", "--verify", "HEAD").decode().strip()
    protected = protected_paths() if select else set()
    mandatory = {p.relative_to(ROOT).parts[2] for p in (ROOT / EVIDENCE).rglob("manifest.json")}
    missing, optional = {}, {}
    for record in git("ls-tree", "-r", "-l", "-z", revision, "--", EVIDENCE).split(b"\0"):
        if not record:
            continue
        header, name = record.split(b"\t", 1)
        mode, kind, oid, count = header.decode("ascii").split()
        path = os.fsdecode(name)
        local = ROOT / path
        absent = path in skipped
        if not absent and indexed.get(path) == oid and not os.path.lexists(local):
            raise ValueError(f"Tracked evidence is missing outside the checkout profile: {path}")
        if absent and (not is_attachment(path) or indexed.get(path) != oid or os.path.lexists(local)):
            raise ValueError(f"Restore this changed evidence before proceeding: {path}")
        if absent:
            missing[path] = (oid, int(count))
        if (not select or mode != "100644" or kind != "blob" or int(count) < MIN_SIZE
                or not is_attachment(path) or path in protected or path.split("/")[2] in mandatory
                or indexed.get(path) != oid):
            continue
        if not absent:
            if (local.is_symlink() or not local.is_file() or local.resolve() != local
                    or local.stat().st_size != int(count) or not matches(local.read_bytes(), oid)):
                continue
        optional[path] = (oid, int(count))
    if set(missing) != skipped:
        raise ValueError("Unresolved sparse paths. Restore the full checkout first.")
    return revision, missing, optional
