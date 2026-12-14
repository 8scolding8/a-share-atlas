"""Offline release contract tests using per-test temporary directories."""
import importlib.util
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch
import tempfile

sys.dont_write_bytecode = True
PROJECT = Path(__file__).absolute().parents[1]
spec = importlib.util.spec_from_file_location("atlas_release", PROJECT / "scripts" / "release.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        fixture = tempfile.TemporaryDirectory(prefix="atlas-test-")
        self.addCleanup(fixture.cleanup)
        self.work = Path(fixture.name).resolve()
        self.docs = self.work / "docs"
        self.docs.mkdir()
        for name in release.STATIC_FILES:
            file = self.docs / name
            file.parent.mkdir(exist_ok=True)
            file.write_bytes(b"" if name == ".nojekyll" else b"fixture")
        self.html = (b'<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; base-uri \'none\'">'
                     b'<link href="./atlas.css"><script src="./atlas.js"></script>'
                     b'<a href="#today">route</a><img src="./mark.svg">'
                     b'<svg><path d="M0 0L1 1"/></svg>')
        (self.docs / "index.html").write_bytes(self.html)
        (self.docs / "atlas.css").write_bytes(b'@font-face{src:url("./fonts/plex.woff2")}')
        checksums = {}
        for name in release.DATA_NAMES:
            data = b'{"public":true}'
            file = self.docs / "data" / (name + ".json")
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(data)
            checksums[name] = release.sha256(data).hexdigest()
        (self.docs / "data" / "manifest.json").write_text(json.dumps({"sha256": checksums}), encoding="utf-8")
        self.out = self.work / "release"

    def test_complete_tree_and_root_paths(self):
        (self.docs / ".nojekyll").write_bytes(b"\n")
        record = release.build(self.docs, self.out)
        self.assertEqual(release.verify(self.out), record)
        rid = record["release_id"]
        self.assertEqual(len(rid), 16)
        root = (self.out / "index.html").read_bytes()
        self.assertIn(f'"./r/{rid}/atlas.js"'.encode(), root)
        self.assertIn(b'href="#today"', root)
        self.assertIn(b"base-uri 'none'", root)
        self.assertIn(b'<svg><path d="M0 0L1 1"/></svg>', root)
        self.assertEqual((self.out / ".nojekyll").read_bytes(), b"\n")
        self.assertEqual((self.out / "r" / rid / "atlas.css").read_bytes(),
                         (self.docs / "atlas.css").read_bytes())

    def test_unapproved_source_file_blocks_before_writes(self):
        (self.docs / "private.txt").write_text("never publish")
        with self.assertRaises(ValueError):
            release.build(self.docs, self.out)
        self.assertFalse(self.out.exists())

    def test_source_data_tamper_blocks(self):
        (self.docs / "data" / "market.json").write_bytes(b"{}")
        with self.assertRaises(ValueError):
            release.build(self.docs, self.out)
        self.assertFalse(self.out.exists())

    def test_released_byte_tamper_blocks(self):
        record = release.build(self.docs, self.out)
        file = self.out / "r" / record["release_id"] / "atlas.js"
        file.write_bytes(file.read_bytes() + b"!")
        with self.assertRaises(ValueError):
            release.verify(self.out)

    def test_extra_release_file_blocks(self):
        release.build(self.docs, self.out)
        (self.out / "extra.json").write_bytes(b"{}")
        with self.assertRaises(ValueError):
            release.verify(self.out)

    def test_metadata_tamper_blocks(self):
        release.build(self.docs, self.out)
        file = self.out / "release.json"
        record = json.loads(file.read_bytes())
        record["release_id"] = "0" * 16
        file.write_text(json.dumps(record), encoding="utf-8")
        with self.assertRaises(ValueError):
            release.verify(self.out)

    def test_versions_are_isolated_and_existing_output_refused(self):
        first = release.build(self.docs, self.out)
        original = {p: p.read_bytes() for p in self.out.rglob("*") if p.is_file()}
        (self.docs / "atlas.js").write_bytes(b"new version")
        second_out = self.work / "second"
        second = release.build(self.docs, second_out)
        self.assertNotEqual(first["release_id"], second["release_id"])
        self.assertEqual(original, {p: p.read_bytes() for p in original})
        with self.assertRaises(ValueError):
            release.build(self.docs, self.out)
        release.verify(self.out)
        release.verify(second_out)

    def test_placeholder_is_ignored_and_output_inside_source_refused(self):
        (self.docs / "data" / ".gitkeep").write_bytes(b"")
        release.build(self.docs, self.out)
        self.assertFalse(any(p.name == ".gitkeep" for p in self.out.rglob("*")))
        with self.assertRaises(ValueError):
            release.build(self.docs, self.docs / "release")

    def test_manifest_path_injection_blocks(self):
        file = self.docs / "data" / "manifest.json"
        record = json.loads(file.read_bytes())
        checksum = record["sha256"].pop("market")
        record["sha256"]["../../private"] = checksum
        file.write_text(json.dumps(record), encoding="utf-8")
        with self.assertRaises(ValueError):
            release.build(self.docs, self.out)

    def test_invalid_json_constant_blocks_even_with_matching_checksum(self):
        invalid = b'{"value":NaN}'
        (self.docs / "data" / "market.json").write_bytes(invalid)
        file = self.docs / "data" / "manifest.json"
        manifest = json.loads(file.read_bytes())
        manifest["sha256"]["market"] = release.sha256(invalid).hexdigest()
        file.write_text(json.dumps(manifest), encoding="utf-8")
        with self.assertRaises(ValueError):
            release.build(self.docs, self.out)

    def test_cli_build_verify_and_existing_output_error(self):
        output = self.work / "cli"
        source = self.work / "src"
        source.mkdir()
        self.docs.rename(source / "docs")
        with patch.object(release, "ROOT", source):
            for command in ("build", "verify"):
                text = StringIO()
                with patch.object(sys, "argv", ["release.py", command, str(output)]), redirect_stdout(text):
                    release.main()
                self.assertEqual(json.loads(text.getvalue())["files"], len(release.APPROVED) + 2)
            with patch.object(sys, "argv", ["release.py", "build", str(output)]), redirect_stderr(StringIO()):
                with self.assertRaises(SystemExit) as caught:
                    release.main()
                self.assertEqual(caught.exception.code, 1)

    def test_reparse_or_symlink_is_rejected(self):
        # Windows junctions require no developer mode or admin privileges.
        link = self.docs / "linked"
        target = self.work / "outside"
        target.mkdir()
        if os.name == "nt":
            result = subprocess.run(["cmd.exe", "/d", "/c", "mklink", "/J", str(link), str(target)],
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
        else:
            link.symlink_to(target, target_is_directory=True)
        with self.assertRaises(ValueError):
            release.build(self.docs, self.out)
        with self.assertRaises(ValueError):
            release.build(self.docs, link / "release")


if __name__ == "__main__":
    unittest.main()
