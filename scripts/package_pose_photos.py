"""Validate the photo bank and write deterministic, bounded static chunks.

Use content-addressed chunks so an older HTML shell cannot mix catalog releases.
The first ~1,500 rows sample the entire bank, not only its first split.
"""

import argparse
from collections import Counter
import csv
import hashlib
import json
import math
from pathlib import Path
import random
import re
from tempfile import NamedTemporaryFile

from select_pose_photos import SPLITS, candidate, credit_text, exclude_title, https_on

DESTINATION = Path("public/reference-catalog")
MANIFEST = Path("src/features/inspiration/photoManifest.json")


def require(ok, description):
    if not ok:
        raise ValueError(description)


def valid_number(value):
    return type(value) in (int, float) and math.isfinite(value)


def validate_pose(pose):
    coords, visibility, angles, frame = pose
    require(len(coords) == 26 and all(valid_number(v) for v in coords), "Coordinates")
    require(len(visibility) == 13 and all(valid_number(v) and 0 <= v <= 1 for v in visibility),
            "Visibility")
    visible = {i for i, v in enumerate(visibility) if v >= 0.4}
    require(len(visible) >= 11 and {1, 2, 7, 8} <= visible and visible & {5, 6}
            and visible & {11, 12}, "Insufficient landmarks")
    require(len(angles) == 6 and all(v is None or valid_number(v) and 0 <= v <= 1 for v in angles),
            "Articulation")
    require(len(frame) == 4 and all(valid_number(v) for v in frame), "Image frame")
    x, y, sx, sy = frame
    require(0 <= x <= 1 and 0 <= y <= 1 and 0 < sx <= 2 and 0 < sy <= 2, "Image dimensions")
    xs = [coords[2*i] for i in visible]
    ys = [coords[2*i+1] for i in visible]
    require(max((max(xs)-min(xs))*sx, (max(ys)-min(ys))*sy) >= 0.25, "Figure too small")
    for i in visible:
        require(-0.002 <= x + coords[2 * i] * sx <= 1.002
                and -0.002 <= y + coords[2 * i + 1] * sy <= 1.002, "Joint outside image")


def validate(images):
    ids = set()
    urls = set()
    creators = Counter()
    splits = Counter()
    figures = Counter()
    for row in images:
        image_id = row["id"]
        require(re.fullmatch("[0-9a-f]{16}", image_id) and image_id not in ids, "Duplicate or invalid ID")
        require(row["split"] in SPLITS, "Split")
        require(https_on(row["landingUrl"], "flickr.com") and row["landingUrl"] not in urls,
                "Duplicate or invalid source")
        require(not row["creatorUrl"] or https_on(row["creatorUrl"], "flickr.com"), "Creator URL")
        require(not row["thumbnailUrl"] or https_on(row["thumbnailUrl"], "staticflickr.com"), "Thumbnail")
        require(row["creator"].strip() and row["title"].strip() and not exclude_title(row["title"]),
                "Uncredited or excluded item")
        require(1 <= len(row["poses"]) <= 2, "Pose count")
        ids.add(image_id)
        urls.add(row["landingUrl"])
        splits[row["split"]] += 1
        creators[row["creatorUrl"] or row["creator"]] += 1
        for pose in row["poses"]:
            validate_pose(pose)
            figures["total"] += 1
            c, vis, a, _ = pose
            figures["complete"] += min(vis) >= 0.4
            figures["depth3"] += sum(v is not None for v in a) >= 3
            lifted = sum(vis[w] >= 0.5 and c[2*w+1] < (c[3]+c[5])/2-0.15 for w in (5, 6))
            figures[f"raised{lifted}"] += 1
            figures["folded"] += (all(v is not None for v in a[2:]) and max(a[2:4]) < 0.70
                                  and min(a[4:6]) > 0.28)
            figures["profile"] += abs(c[2]-c[4]) < 0.34 and abs(c[14]-c[16]) < 0.24
    require(0 < len(ids) <= 25000 and max(creators.values()) <= 24, "Bank or creator cap")
    return dict(photos=len(ids), sources=len(urls), creators=len(creators),
                maxPerCreator=max(creators.values()), splits=dict(splits), figures=dict(figures))


def clean_row(item):
    # Do this exactly once. The source CSV, raw candidates and detection cache
    # remain untouched for future provenance audits.
    return {**item, "title": credit_text(item["title"]), "creator": credit_text(item["creator"])}


def verify_sources(images, sources):
    """Check every delivered ID against its split's original metadata, offline."""
    originals = set()
    for split in SPLITS:
        remaining = {row["id"]: row for row in images if row["split"] == split}
        if not remaining:
            continue
        with (sources / f"{split}-images.csv").open(encoding="utf-8", newline="") as file:
            for raw in csv.DictReader(file):
                row = remaining.pop(raw["ImageID"], None)
                if row is None:
                    continue
                original = candidate(raw, (), split)
                require(original is not None, "Source license, orientation, title or author changed")
                require(original["original"] not in originals, "Repeated original digest")
                originals.add(original["original"])
                expected = clean_row(original)
                for field in ("id", "split", "creator", "creatorUrl", "landingUrl", "title", "thumbnailUrl"):
                    require(row[field] == expected[field], f"Credit mismatch in {field}")
                if not remaining:
                    break
        require(not remaining, "Some original metadata is missing")
    return len(originals)


def verify(directory, manifest, sources=None):
    data = json.loads(manifest.read_text(encoding="utf-8"))
    images = []
    for chunk in data["chunks"]:
        name = chunk["file"]
        require(re.fullmatch(r"photos-[a-f0-9]{12}\.json", name), "Unexpected shard name")
        raw = (directory / name).read_bytes()
        require(hashlib.sha256(raw).hexdigest()[:12] == name[7:-5], "Chunk checksum")
        payload = json.loads(raw)
        require(payload["schema"] == 2 and payload["descriptor"] == "pose-2d-v2", "Descriptor")
        require(0 < len(payload["images"]) == chunk["count"] <= 4000, "Chunk count")
        images.extend(payload["images"])
    require(len(images) == data["total"], "Manifest total")
    report = validate(images)
    if sources:
        report["metadataVerified"] = verify_sources(images, sources)
    return report


def package(images, directory, manifest):
    images = [clean_row(row) for row in images]
    validate(images)
    directory.mkdir(parents=True, exist_ok=True)
    manifest.parent.mkdir(parents=True, exist_ok=True)
    random.Random(98).shuffle(images)
    chunks = []
    start = 0
    while start < len(images):
        batch = images[start:start + (1500 if start == 0 else 3500)]
        payload = {"schema": 2, "descriptor": "pose-2d-v2", "images": batch}
        raw = (json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
               + "\n").encode("utf-8")
        name = f"photos-{hashlib.sha256(raw).hexdigest()[:12]}.json"
        target = directory / name
        if not target.exists() or target.read_bytes() != raw:
            with NamedTemporaryFile(dir=directory, delete=False) as file:
                file.write(raw)
            Path(file.name).replace(target)
        chunks.append({"file": name, "count": len(batch)})
        start += len(batch)
    output = json.dumps({"total": len(images), "chunks": chunks}, indent=2)
    output = re.sub(r'\{\s+"file": "([^"]+)",\s+"count": (\d+)\s+\}', r'{ "file": "\1", "count": \2 }',
                    output)
    manifest.write_bytes((output + "\n").encode())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bank", type=Path, default=Path(".catalog-cache/photos.json"))
    parser.add_argument("--directory", type=Path, default=DESTINATION)
    parser.add_argument("--manifest", type=Path, default=MANIFEST)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verify-sources", type=Path, help="Folder with original split metadata CSV files")
    args = parser.parse_args()
    if args.check:
        report = verify(args.directory, args.manifest, args.verify_sources)
    else:
        # Only publish the manifest once both the bytes and optional original
        # credits pass. Readers can finish using the previous version throughout.
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=args.manifest.parent, delete=False) as file:
            draft = Path(file.name)
        try:
            package(json.loads(args.bank.read_text(encoding="utf-8"))["images"], args.directory, draft)
            report = verify(args.directory, draft, args.verify_sources)
            draft.replace(args.manifest)
        finally:
            draft.unlink(missing_ok=True)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
