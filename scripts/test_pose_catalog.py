"""Offline photo checks. Run python -B scripts/test_pose_catalog.py."""

import csv
import hashlib
import importlib.util
import io
import json
from contextlib import redirect_stdout
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import package_pose_photos as pack
import select_pose_photos as select

spec = importlib.util.spec_from_file_location(
    "build_pose_catalog", Path(__file__).with_name("build-pose-catalog.py")
)
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


def metadata(n=1, split="test", **changes):
    return {
        "ImageID": f"{n:016x}", "Subset": split, "Rotation": "0.0",
        "License": "https://creativecommons.org/licenses/by/2.0/",
        "OriginalMD5": f"{n:032x}",
        "OriginalLandingURL": f"http://www.flickr.com/photos/artist/{n}",
        "AuthorProfileURL": f"https://www.flickr.com/people/artist{n}/",
        "Thumbnail300KURL": f"https://live.staticflickr.com/1/{n}_photo.jpg",
        "Author": "Léa O&#x27;Neil &amp; 林", "Title": "Study &quot;A&#34; " + "é" * 160,
        **changes,
    }


def pose(scale=0.25, horizontal=False):
    # Visible span is two torso lengths along the long axis.
    coords = [0.0] * 26
    axis = 0 if horizontal else 1
    coords[axis] = -1.0
    coords[24 + axis] = 1.0
    sx, sy = (scale, 0.3) if horizontal else (0.3, scale)
    return [coords, [1.0] * 13, [0.5] * 6, [0.5, 0.5, sx, sy]]


def detection(n, **changes):
    return {"digest": f"{n:064x}", "fingerprint": n, "poses": [pose()], **changes}


def candidate(n=1, split="test", **changes):
    return select.candidate(metadata(n, split, **changes), (), split)


def image(n=1, split="test", **changes):
    row = candidate(n, split, **changes)
    del row["original"]
    return {**row, "poses": [pose()]}


class SelectionTests(unittest.TestCase):
    def test_rejects_unknown_orientation_license_or_source(self):
        for field, value in (
            ("ImageID", "bad"), ("Subset", "train"), ("Author", " "), ("OriginalMD5", ""),
            ("Rotation", ""), ("Rotation", "90.0"), ("Title", "Statue in a park"),
            ("License", "https://creativecommons.org/licenses/by-nc/2.0/"),
            ("OriginalLandingURL", "https://flickr.com.example.org/photo"),
            ("OriginalLandingURL", "https://somebody@flickr.com/photo"),
            ("OriginalLandingURL", "https://flickr.com:444/photo"),
        ):
            with self.subTest(field=field, value=value):
                self.assertIsNone(select.candidate(metadata(**{field: value}), (), "test"))

    def test_optional_urls_can_be_omitted_without_losing_credit(self):
        row = candidate(Rotation="0", AuthorProfileURL="", Thumbnail300KURL="https://example.org/a.jpg")
        self.assertIsNone(row["creatorUrl"])
        self.assertIsNone(row["thumbnailUrl"])
        self.assertEqual(row["landingUrl"], "https://www.flickr.com/photos/artist/1")
        self.assertEqual(pack.clean_row(row)["creator"], "Léa O'Neil & 林")

    def test_boxes_keep_horizontal_people_and_exclude_flagged_scenes(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            with (root / "test-boxes.csv").open("w", newline="", encoding="utf-8") as stream:
                writer = csv.writer(stream)
                writer.writerow("ImageID Source LabelName Confidence XMin XMax YMin YMax "
                                "IsOccluded IsTruncated IsGroupOf IsDepiction".split())
                for n, flags in enumerate(((0, 0, 0, 0), (1, 0, 0, 0), (0, 1, 0, 0),
                                           (0, 0, 1, 0), (0, 0, 0, 1), (0, 0, 0, 0))):
                    writer.writerow([n, "box", "p", 1, 0.1, 0.9, 0.3, 0.5, *flags])
                writer.writerow([5, "box", "b", 1, 0.1, 0.4, 0.1, 0.9, 0, 0, 0, 0])
                writer.writerow([6, "box", "p", 1, 0.1, 0.2, 0.1, 0.3, 0, 0, 0, 0])
            people, _, actions = select.largest_people(root, "test", {"p": "Person", "b": "Boy"})
            self.assertEqual(set(people), {"0"})
            self.assertEqual(actions, {})  # Test actions are reserved for evaluation.


class BankTests(unittest.TestCase):
    def test_span_is_measured_in_original_frame_on_either_axis(self):
        for horizontal in (True, False):
            exact = pose(0.125, horizontal)
            self.assertTrue(build.useful_span(exact))
            pack.validate_pose(exact)
            tiny = pose(0.124, horizontal)
            tiny[1][4] = 0.39
            tiny[0][8:10] = [8, 8]  # A hidden outlier cannot make the figure eligible.
            self.assertFalse(build.useful_span(tiny))
            with self.assertRaisesRegex(ValueError, "Figure too small"):
                pack.validate_pose(tiny)

    def test_excludes_decoded_titles_and_small_bystanders(self):
        rows = [candidate(1, Title="Study_of_a_g&#105;rl"), candidate(2), candidate(3)]
        bank = build.PhotoBank({row["id"]: row for row in rows})
        bank.add((rows[0]["id"], detection(1), "ok", 1))
        bank.add((rows[1]["id"], detection(2, poses=[pose(0.1)]), "ok", 1))
        bank.add((rows[2]["id"], detection(3, poses=[pose(0.1), pose()]), "ok", 1))
        self.assertEqual(bank.excluded, {"title": 1, "small_figure": 1})
        self.assertEqual(bank.images, [image(3)])

    def test_deduplicates_across_splits_and_replay(self):
        first = candidate()
        for key in ("original", "landingUrl", "digest", "fingerprint"):
            with self.subTest(key=key):
                second = candidate(2, "train")
                result = detection(2)
                if key in first:
                    second[key] = first[key]
                else:
                    result[key] = detection(1)[key]
                bank = build.PhotoBank({row["id"]: row for row in (first, second)})
                bank.add((first["id"], detection(1), "ok", 10))
                bank.add((first["id"], detection(1), "ok", 10))
                bank.add((second["id"], result, "ok", 10))
                self.assertEqual(bank.images, [image()])
                self.assertEqual(bank.excluded, {"duplicate": 1})

    def test_creator_limit_applies_across_splits(self):
        rows = [candidate(i, "train" if i == 25 else "test", AuthorProfileURL="")
                for i in range(1, 26)]
        bank = build.PhotoBank({row["id"]: row for row in rows})
        for i, row in enumerate(rows):
            bank.add((row["id"], detection(i), "ok", 1))
        self.assertEqual(len(bank.images), 24)
        self.assertEqual(bank.excluded, {"creator_limit": 1})


class FileTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.chunks = self.root / "catalog"
        self.manifest = self.root / "manifest.json"
        self.checkpoint = self.root / "detections-v3.jsonl"
        self.out = self.root / "bank.json"

    def build_bank(self, *args):
        argv = ["build", "--work", str(self.root), "--out", str(self.out), "--target", "1", *args]
        with (
            patch.object(sys, "argv", argv),
            patch.object(build, "configure_worker"),
            patch.object(build, "urlopen", side_effect=AssertionError("Network disabled")),
            redirect_stdout(io.StringIO()),
        ):
            build.main()

    def test_resume_skips_old_throttle_and_rebuilds_offline(self):
        first, second = candidate(), candidate(2)
        (self.root / "candidates.jsonl").write_text(
            "".join(json.dumps(row) + "\n" for row in (first, second)), encoding="utf-8")
        self.checkpoint.write_text(json.dumps([first["id"], None, "http-429", 0]) + "\n", encoding="utf-8")
        self.out.write_bytes(b"old")
        with self.assertRaisesRegex(SystemExit, "Index target unmet"):
            self.build_bank("--offline")
        self.assertEqual(self.out.read_bytes(), b"old")
        result = (second["id"], detection(2), "ok", 42)
        with patch.object(build, "index_image", return_value=result) as fetch:
            self.build_bank()
            fetch.assert_called_once()
            self.assertEqual(fetch.call_args.args[0], second)
        self.assertEqual(json.loads(self.out.read_bytes())["images"], [image(2)])
        before = self.checkpoint.read_bytes()
        self.build_bank("--offline")
        self.assertEqual(self.checkpoint.read_bytes(), before)
        self.assertEqual(json.loads(self.out.read_bytes())["images"], [image(2)])

    def test_new_throttle_stops_before_the_next_batch(self):
        # One 429 is significant even if every other request completed normally.
        rows = [candidate(n) for n in range(31)]
        (self.root / "candidates.jsonl").write_text(
            "".join(json.dumps(row) + "\n" for row in rows), encoding="utf-8"
        )

        def detect(row, _pace):
            reason = "http-429" if row == rows[0] else "incomplete"
            return row["id"], None, reason, 0

        with patch.object(build, "index_image", side_effect=detect) as fetch:
            with self.assertRaisesRegex(SystemExit, "throttling"):
                self.build_bank()
            self.assertLess(fetch.call_count, len(rows))
        self.assertEqual(list(build.read_cache(self.checkpoint))[0][2], "http-429")
        self.assertFalse(self.out.exists())

    def test_truncated_checkpoint_stays_intact(self):
        raw = b'["ok"]\n["partial"'
        self.checkpoint.write_bytes(raw)
        with self.assertRaisesRegex(ValueError, "Incomplete last checkpoint"):
            list(build.read_cache(self.checkpoint))
        self.assertEqual(self.checkpoint.read_bytes(), raw)

    def source(self, row):
        with (self.root / f"{row['Subset']}-images.csv").open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=row.keys())
            writer.writeheader()
            writer.writerow(row)

    def test_credits_survive_packaging_and_match_raw_csv(self):
        raw = metadata()
        self.source(raw)
        row = image()
        pack.package([row], self.chunks, self.manifest)
        report = pack.verify(self.chunks, self.manifest, self.root)
        self.assertEqual(report["metadataVerified"], 1)
        chunk = next(self.chunks.glob("*.json"))
        saved = json.loads(chunk.read_bytes())["images"][0]
        self.assertEqual(saved["title"], 'Study "A" ' + "é" * 160)
        self.assertEqual(saved["creator"], "Léa O'Neil & 林")
        self.assertEqual(row["title"], raw["Title"])
        self.assertEqual(select.credit_text("A&B &amp;quot;"), "A&B &quot;")
        for key, value in (
            ("License", ""), ("Author", "Changed"), ("ImageID", "other"), ("Rotation", "90"),
        ):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.source({**raw, key: value})
                pack.verify(self.chunks, self.manifest, self.root)

    def test_rejects_same_original_in_two_splits(self):
        self.source(metadata())
        self.source(metadata(2, "train", OriginalMD5=metadata()["OriginalMD5"]))
        pack.package([image(), image(2, "train")], self.chunks, self.manifest)
        with self.assertRaisesRegex(ValueError, "Repeated original digest"):
            pack.verify(self.chunks, self.manifest, self.root)

    def test_content_addressed_shards_are_repeatable_and_detect_corruption(self):
        images = [image(i) for i in range(1501)]
        pack.package(images, self.chunks, self.manifest)
        initial = self.manifest.read_bytes()
        pack.package(images, self.chunks, self.manifest)
        self.assertEqual(self.manifest.read_bytes(), initial)
        chunks = json.loads(initial)["chunks"]
        self.assertEqual([c["count"] for c in chunks], [1500, 1])
        self.assertEqual(pack.verify(self.chunks, self.manifest)["photos"], len(images))
        shard = self.chunks / chunks[1]["file"]
        raw = shard.read_bytes()
        self.assertEqual(shard.name, f"photos-{hashlib.sha256(raw).hexdigest()[:12]}.json")
        shard.write_bytes(raw + b" ")
        with self.assertRaisesRegex(ValueError, "Chunk checksum"):
            pack.verify(self.chunks, self.manifest)
        pack.package(images, self.chunks, self.manifest)
        self.assertEqual(shard.read_bytes(), raw)
        self.assertEqual(self.manifest.read_bytes(), initial)

    def test_manifest_cannot_redirect_or_miscount_a_valid_shard(self):
        pack.package([image()], self.chunks, self.manifest)
        raw = self.manifest.read_bytes()
        for key, value, error in (
            ("file", "../photos-000000000000.json", "Unexpected shard name"),
            ("count", 2, "Chunk count"),
            ("total", 2, "Manifest total"),
        ):
            with self.subTest(key=key):
                manifest = json.loads(raw)
                target = manifest if key == "total" else manifest["chunks"][0]
                target[key] = value
                self.manifest.write_text(json.dumps(manifest), encoding="utf-8")
                with self.assertRaisesRegex(ValueError, error):
                    pack.verify(self.chunks, self.manifest)

    def test_failed_cli_provenance_check_preserves_current_manifest(self):
        pack.package([image()], self.chunks, self.manifest)
        original = self.manifest.read_bytes()
        self.source(metadata(2, Author="Different credit"))
        bank = {"schema": 2, "descriptor": "pose-2d-v2", "images": [image(2)]}
        self.out.write_text(json.dumps(bank), encoding="utf-8")
        argv = [
            "package", "--bank", str(self.out), "--directory", str(self.chunks),
            "--manifest", str(self.manifest), "--verify-sources", str(self.root),
        ]
        with patch.object(sys, "argv", argv), self.assertRaisesRegex(ValueError, "Credit mismatch"):
            pack.main()
        self.assertEqual(self.manifest.read_bytes(), original)
        self.assertEqual(pack.verify(self.chunks, self.manifest)["photos"], 1)

        # Correcting the CSV should allow a retry against the very same draft bank.
        self.source(metadata(2))
        with patch.object(sys, "argv", argv), redirect_stdout(io.StringIO()) as report:
            pack.main()
        self.assertEqual(json.loads(report.getvalue())["metadataVerified"], 1)
        published = self.manifest.read_bytes()
        self.assertNotEqual(published, original)
        self.out.write_bytes(b"unreadable draft")
        with patch.object(sys, "argv", [*argv, "--check"]), redirect_stdout(io.StringIO()):
            pack.main()
        self.assertEqual(self.manifest.read_bytes(), published)

    def test_invalid_rows_cannot_replace_valid_manifest(self):
        pack.package([image()], self.chunks, self.manifest)
        original = self.manifest.read_bytes()
        with self.assertRaisesRegex(ValueError, "Uncredited or excluded"):
            pack.package([image(Title="Wax_muse&#117;m")], self.chunks, self.manifest)
        self.assertEqual(self.manifest.read_bytes(), original)
        self.assertEqual(pack.verify(self.chunks, self.manifest)["photos"], 1)


if __name__ == "__main__":
    unittest.main()
