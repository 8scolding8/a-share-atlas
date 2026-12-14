"""Build/verify an offline, allowlisted Pages tree. Never deploys or overwrites.

Usage: py -B scripts/release.py build NEW_FOLDER
       py -B scripts/release.py verify FOLDER
The destination's parent must exist. release.json inventories every other file;
its own bytes cannot include their own checksum. Checksums are not signatures.
"""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import stat

ROOT = Path(__file__).absolute().parents[1]
STATIC_FILES = frozenset({
    ".nojekyll", "index.html", "mark.svg", "atlas.css", "atlas.js", "engine.js",
    "events.css", "events.js", "levels.js", "library.css", "library.js",
    "matrix.css", "matrix.js", "oversold.js", "overview.js", "plots.css",
    "plots.js", "research.js", "study.css", "ui.js", "fonts/atlas-sc.woff2",
    "fonts/plex.woff2", "fonts/OFL.txt", "fonts/OFL-SC.txt",
})
# The 53 names verified against this project's public snapshot. The gaps are intentional.
DATA_NAMES = frozenset({"market", "oversold", "evidence", "events", "library", "lib/_base"}
                       | {f"lib/MS-{n:02d}" for n in range(1, 37) if n not in {13, 22}}
                       | {f"lib/OS-{n:02d}" for n in range(1, 15) if n != 5})
APPROVED = STATIC_FILES | {"data/manifest.json"} | {f"data/{n}.json" for n in DATA_NAMES}
PLACEHOLDER = "data/.gitkeep"
RELATIVE = re.compile(r"(?<![\w./])\./")


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, allow_nan=False,
                      separators=(",", ":")).encode("utf-8")


def no_duplicates(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key")
        result[key] = value
    return result


def parse(data):
    def invalid_constant(value):
        raise ValueError(f"Invalid JSON constant: {value}")
    return json.loads(data, object_pairs_hook=no_duplicates, parse_constant=invalid_constant)


def safe_path(path):
    path = Path(path)
    if ".." in path.parts:
        raise ValueError("Parent traversal is forbidden")
    path = path.absolute()
    for part in reversed((path, *path.parents)):
        try:
            info = part.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
            raise ValueError("Symlinks and reparse points are forbidden")
    return path


def scan(root, allowed, optional=frozenset()):
    """Validate names and link boundaries before reading any file contents."""
    root = safe_path(root)
    if not root.is_dir():
        raise ValueError("Expected a directory")
    names = set(allowed) | set(optional)
    directories = {str(Path(n).parent).replace("\\", "/") for n in names}
    directories |= {p.as_posix() for n in names for p in Path(n).parents if p.as_posix() != "."}
    found = {}

    def walk(folder):
        with os.scandir(folder) as entries:
            for entry in entries:
                path = safe_path(Path(entry.path))
                name = path.relative_to(root).as_posix()
                info = path.lstat()
                if stat.S_ISDIR(info.st_mode):
                    if name not in directories:
                        raise ValueError(f"Unapproved directory: {name}")
                    walk(path)
                elif stat.S_ISREG(info.st_mode) and name in names:
                    found[name] = path
                else:
                    raise ValueError(f"Unapproved file or type: {name}")

    walk(root)
    missing = set(allowed) - found.keys()
    if missing:
        raise ValueError("Missing approved files: " + ", ".join(sorted(missing)))
    return found


def validate_payload(payload):
    if set(payload) != APPROVED:
        raise ValueError("Payload does not match the fixed allowlist")
    manifest = parse(payload["data/manifest.json"])
    checksums = manifest.get("sha256") if isinstance(manifest, dict) else None
    if not isinstance(checksums, dict) or set(checksums) != DATA_NAMES or len(checksums) != 53:
        raise ValueError("Manifest must name exactly the approved 53 JSON files")
    for name, checksum in checksums.items():
        data = payload[f"data/{name}.json"]
        if not isinstance(checksum, str) or not re.fullmatch(r"[0-9a-f]{64}", checksum):
            raise ValueError("Invalid manifest checksum")
        if sha256(data).hexdigest() != checksum:
            raise ValueError(f"Snapshot checksum mismatch: {name}")
        parse(data)


def fingerprints(files):
    return {name: {"sha256": sha256(data).hexdigest(), "size": len(data)}
            for name, data in sorted(files.items())}


def versioned(payload):
    digest = sha256(canonical(fingerprints(payload))).hexdigest()
    rid = digest[:16]
    # External CSS/JS keep their relative layout; hash anchors and CSP are unchanged.
    html = RELATIVE.sub(f"./r/{rid}/", payload["index.html"].decode("utf-8"))
    files = {f"r/{rid}/{name}": data for name, data in payload.items()}
    files.update({"index.html": html.encode("utf-8"), ".nojekyll": payload[".nojekyll"]})
    record = {"schema": 1, "release_id": rid, "payload_sha256": digest,
              "files": fingerprints(files)}
    return record, files


def build(source, destination):
    source, destination = safe_path(source), safe_path(destination)
    if destination.is_relative_to(source) or destination.is_relative_to(ROOT):
        raise ValueError("Output must be outside the source/project tree")
    if destination.exists():
        raise ValueError("Output must be a new, nonexistent directory")
    if not destination.parent.is_dir():
        raise ValueError("Output parent must already exist")
    found = scan(source, APPROVED, {PLACEHOLDER})
    payload = {name: safe_path(found[name]).read_bytes() for name in sorted(APPROVED)}
    validate_payload(payload)
    record, files = versioned(payload)
    # A second bounded read detects concurrent input changes before any output is written.
    again = scan(source, APPROVED, {PLACEHOLDER})
    if any(safe_path(again[name]).read_bytes() != data for name, data in payload.items()):
        raise ValueError("Source changed during packaging")
    safe_path(destination).mkdir()
    for name, data in sorted(files.items()):
        target = safe_path(destination / name)
        target.parent.mkdir(parents=True, exist_ok=True)
        safe_path(target)
        with target.open("xb") as handle:
            handle.write(data)
    with safe_path(destination / "release.json").open("xb") as handle:
        handle.write(canonical(record) + b"\n")
    verify(destination)
    return record


def verify(folder):
    folder = safe_path(folder)
    record = parse(safe_path(folder / "release.json").read_bytes())
    rid = record.get("release_id") if isinstance(record, dict) else None
    if not isinstance(rid, str) or not re.fullmatch(r"[0-9a-f]{16}", rid):
        raise ValueError("Invalid release id")
    prefix = f"r/{rid}/"
    allowed = {prefix + name for name in APPROVED} | {"index.html", ".nojekyll", "release.json"}
    found = scan(folder, allowed)
    payload = {name: safe_path(found[prefix + name]).read_bytes() for name in APPROVED}
    validate_payload(payload)
    expected, files = versioned(payload)
    if record != expected:
        raise ValueError("Release metadata or payload checksum mismatch")
    for name, data in files.items():
        if safe_path(found[name]).read_bytes() != data:
            raise ValueError(f"Release content mismatch: {name}")
    return expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("build", "verify"))
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    try:
        record = build(ROOT / "docs", args.folder) if args.command == "build" else verify(args.folder)
    except (OSError, ValueError, UnicodeError) as error:
        parser.exit(1, f"ERROR: {error}\n")
    print(json.dumps({"release_id": record["release_id"], "files": len(record["files"]),
                      "payload_sha256": record["payload_sha256"]}))


if __name__ == "__main__":
    main()
