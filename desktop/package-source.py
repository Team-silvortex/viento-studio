#!/usr/bin/env python3
"""Export application source and official examples, without local works or builds."""
import argparse
import hashlib
import io
import json
import os
import re
from pathlib import Path
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parent.parent
INPUTS = [".gitattributes", ".gitignore", ".github", "LICENSE", "README.md", "README.zh-CN.md", "VERSION", "favicon.ico",
          "package.json", "package-lock.json", "engine", "web", "scripts", "mobile",
          "desktop", "src-tauri", "schemas", "docs", "crates/viento-studio-core", "crates/viento-bevy-runtime",
          "examples/scene2d", "examples/scene-composition", "examples/scene-behaviors", "examples/scene-audio", "examples/scene-animation", "examples/bevy-headless", "examples/scene3d", "examples/topdown-collect"]
def load_generated_outputs(file):
    declaration = json.loads(file.read_text())
    if (not isinstance(declaration, dict) or set(declaration) != {"format", "schemaVersion", "outputs"}
            or declaration["format"] != "viento-build-output-layout"
            or type(declaration["schemaVersion"]) is not int or declaration["schemaVersion"] != 1
            or not isinstance(declaration["outputs"], list) or not 1 <= len(declaration["outputs"]) <= 128):
        raise ValueError("Invalid fixed build-output layout")
    paths = set()
    for item in declaration["outputs"]:
        if (not isinstance(item, dict) or set(item) != {"path", "scope"}
                or item["scope"] not in {"rust", "prepared", "downloads"}
                or not isinstance(item["path"], str) or len(item["path"]) > 256
                or not all(re.fullmatch(r"[a-zA-Z0-9_.-]+", part) and part not in {".", ".."}
                           for part in item["path"].split("/"))
                or item["path"] in paths
                or any(item["path"].startswith(old + "/") or old.startswith(item["path"] + "/") for old in paths)):
            raise ValueError("Invalid fixed build-output layout")
        paths.add(item["path"])
    return paths


# Shared declarations exclude only fixed application outputs. Packaging has
# additional local/signing exclusions; these never grant cleanup authority.
GENERATED = load_generated_outputs(ROOT / "scripts/lib/build-output-layout.json") | {
    "web/data", "src-tauri/gen/android/.idea", "src-tauri/gen/android/local.properties",
    "src-tauri/gen/android/key.properties", "src-tauri/gen/android/keystore.properties",
}


def source_files(directory):
    relative = directory.relative_to(ROOT).as_posix()
    if relative.startswith("examples/"):
        parts = directory.relative_to(ROOT).parts
        if ".viento" in parts:
            state = parts[parts.index(".viento") + 1:]
            # Keep the canonical predecessor rejection marker, never local
            # bindings, generated snapshots, builds, or execution sessions.
            if state and state != ("workspace.json",):
                return
        if directory.name in {".godot", ".import", ".mono", "node_modules", "viento.config.json",
                              "export.cfg", "export_credentials.cfg"}:
            return
    if relative.startswith("src-tauri/gen/android/") and (
            directory.name in {".gradle", ".kotlin", ".idea", ".tauri", ".cxx", ".externalNativeBuild", "build", "captures"}
            or directory.suffix.lower() in {".jks", ".keystore", ".p12"}):
        return
    if (relative in GENERATED or directory.name.startswith(("._", ".resources-", ".dist-"))
            or directory.name in {"__pycache__", ".DS_Store"} or directory.suffix == ".pyc"):
        return
    if directory.is_symlink():
        raise ValueError(f"Source package does not follow symlinks: {relative}")
    if directory.is_dir():
        for child in sorted(directory.iterdir()):
            yield from source_files(child)
    elif directory.is_file():
        yield directory
    else:
        raise ValueError(f"Missing or unsupported source file: {relative}")


def parse_release_version(version):
    beta = re.fullmatch(r"b\.([0-9])\.([0-9])", version)
    if beta:
        return f"0.{beta[1]}.{beta[2]}"
    if re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", version):
        return version
    raise ValueError("VERSION must use a numeric release such as 0.0.1 (no leading zeros), or a historical b.X.Y version")


def add_bytes(archive, name, content, mode=0o644):
    info = tarfile.TarInfo(name)
    info.size = len(content)
    info.mode = mode
    archive.addfile(info, io.BytesIO(content))
    return {"size": len(content), "sha256": hashlib.sha256(content).hexdigest()}


def encoded(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()


def verify_archive(file, name, manifest, from_git, omissions):
    # Walk the tar stream once. Looking up thousands of members repeatedly by
    # name scans the member list and can also force a second decompression.
    with tarfile.open(file, mode="r|gz") as archive:
        expected = iter([*manifest, "SOURCE_MANIFEST.json"])
        for member in archive:
            relative = next(expected, None)
            if relative is None or not member.isfile() or member.name != f"{name}/{relative}":
                raise ValueError(f"Unexpected source member: {member.name}")
            content = archive.extractfile(member).read()
            if relative == "SOURCE_MANIFEST.json":
                valid = content == encoded(manifest)
            else:
                entry = manifest[relative]
                valid = len(content) == entry["size"] and hashlib.sha256(content).hexdigest() == entry["sha256"]
                if relative == "EVIDENCE_OMISSIONS.json":
                    valid = valid and content == encoded(omissions)
                elif relative not in from_git:
                    valid = valid and content == (ROOT / relative).read_bytes()
            if not valid:
                raise ValueError(f"Source verification failed: {relative}")
        if next(expected, None) is not None:
            raise ValueError("Incomplete source archive")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lean", action="store_true", help="Omit verified optional historical evidence with a recovery index")
    parser.add_argument("output", nargs="?", type=Path, metavar="OUTPUT.tar.gz")
    args = parser.parse_args()
    version = (ROOT / "VERSION").read_text().strip()
    if json.loads((ROOT / "package.json").read_text())["version"] != parse_release_version(version):
        raise ValueError("Application build version does not match VERSION")
    if (ROOT / "EVIDENCE_OMISSIONS.json").exists():
        raise ValueError("Repackage from a complete source archive or a Git checkout, not an extracted lean archive.")
    name = f"Viento-Studio_{version}_source" + ("-lean" if args.lean else "")
    destination = (args.output or ROOT / "dist/current" / f"{name}.tar.gz").resolve()
    if not destination.is_relative_to(ROOT / "dist") or not destination.name.endswith(".tar.gz"):
        raise ValueError("Source archive must be a .tar.gz file under dist/")

    # Plain source distributions have no Git dependency. A Git checkout must
    # account for every omitted path, even when packaging a full archive.
    has_git = (ROOT / ".git").exists()
    from_git, omitted, omissions = {}, {}, None
    if has_git or args.lean:
        sys.dont_write_bytecode = True
        import source_evidence as evidence
        revision, hidden, omitted = evidence.inventory(select=args.lean)
        from_git = {k: v for k, v in hidden.items() if k not in omitted}
        if args.lean:
            omissions = {"schemaVersion": 1, "baseCommit": revision, "files": {}}
            for relative, content in evidence.read_blobs(omitted):
                omissions["files"][relative] = {"blob": omitted[relative][0], "size": len(content),
                                                 "sha256": hashlib.sha256(content).hexdigest()}
    files = sorted(p for entry in INPUTS for p in source_files(ROOT / entry))
    destination.parent.mkdir(parents=True, exist_ok=True)
    manifest = {}
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=destination.parent, prefix=".source-", delete=False) as output:
            temporary = Path(output.name)
            with tarfile.open(fileobj=output, mode="w:gz", format=tarfile.PAX_FORMAT) as archive:
                for file in files:
                    relative = file.relative_to(ROOT).as_posix()
                    if relative in omitted:
                        continue
                    if relative in from_git:
                        raise ValueError(f"Checkout changed during packaging: {relative}")
                    mode = 0o755 if file.stat().st_mode & 0o111 else 0o644
                    manifest[relative] = add_bytes(archive, f"{name}/{relative}", file.read_bytes(), mode)
                if from_git:
                    for relative, content in evidence.read_blobs(from_git):
                        manifest[relative] = add_bytes(archive, f"{name}/{relative}", content)
                if omissions is not None:
                    manifest["EVIDENCE_OMISSIONS.json"] = add_bytes(archive, f"{name}/EVIDENCE_OMISSIONS.json", encoded(omissions))
                add_bytes(archive, f"{name}/SOURCE_MANIFEST.json", encoded(manifest))
            output.flush()
            os.fsync(output.fileno())
        verify_archive(temporary, name, manifest, from_git, omissions)
        if has_git and evidence.inventory(select=args.lean) != (revision, hidden, omitted):
            raise ValueError("Evidence selection changed during packaging. Run again.")
        os.replace(temporary, destination)
        print(json.dumps({"archive": str(destination), "files": len(manifest), "bytes": destination.stat().st_size,
                          "profile": "lean" if args.lean else "full", "omitted": len(omitted), "fromGit": len(from_git)}))
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
