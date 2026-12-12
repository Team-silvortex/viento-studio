#!/usr/bin/env python3
"""Preview, apply or restore a local checkout with optional evidence left in Git."""

import argparse
import json
import os
import sys

sys.dont_write_bytecode = True
from source_evidence import ROOT, git, inventory, managed_paths, matches, read_blobs, rules


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--apply", action="store_true", help="Omit verified clean attachments in this checkout")
    action.add_argument("--restore", action="store_true", help="Materialize attachments in this checkout")
    parser.add_argument("--list", action="store_true", help="Include relative paths in the report")
    args = parser.parse_args()
    active = managed_paths()
    revision, hidden, optional = inventory(select=not args.restore)
    mode = "preview"
    selected = hidden if args.restore else {k: v for k, v in optional.items() if k not in hidden}
    if args.restore or args.apply:
        if args.apply and active:
            raise ValueError("Restore the existing profile before applying a new selection.")
        if args.restore and not active:
            raise ValueError("This checkout has no Viento evidence profile.")
        # Do not touch the checkout until every selected local object is readable.
        for path, content in read_blobs(selected):
            if args.apply and (ROOT / path).read_bytes() != content:
                raise ValueError(f"Evidence changed during preview: {path}")
        if git("rev-parse", "HEAD").decode().strip() != revision or managed_paths() != active:
            raise ValueError("Checkout changed during verification. Preview again.")
        if args.restore:
            git("sparse-checkout", "disable")
            for path, (oid, _) in selected.items():
                if not matches((ROOT / path).read_bytes(), oid):
                    raise ValueError(f"Restored evidence differs: {path}")
            mode = "restored"
        elif selected:
            git("sparse-checkout", "set", "--no-cone", "--stdin", data=rules(selected).encode("ascii"))
            if managed_paths() != set(selected) or any(os.path.lexists(ROOT / path) for path in selected):
                raise ValueError("Checkout changed during selection. Run --restore and inspect local changes.")
            mode = "applied"
    result = {"mode": mode, "revision": revision, "selected": len(selected),
              "selectedBytes": sum(size for _, size in selected.values()),
              "alreadyOmittedBeforeCommand": len(hidden),
              "omittedBytesBeforeCommand": sum(size for _, size in hidden.values())}
    if args.list:
        result["paths"] = sorted(selected)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
