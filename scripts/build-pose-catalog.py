"""Build the static reference index from the official Open Images test split.

Place the image, box, and class CSVs in the work directory as described in
docs/POSE_CATALOG.md. Images are read from the official CVDF mirror and never
written to the checkout. Output includes the original photo's attribution.
"""

import argparse
from collections import Counter, defaultdict, deque
import csv
import hashlib
from io import BytesIO
import json
import math
from pathlib import Path
import random
import re
import statistics
import threading
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageOps
import mediapipe as mp
import numpy as np


LICENSE = "https://creativecommons.org/licenses/by/2.0/"
MODEL = Path("public/vendor/mediapipe/models/pose_landmarker_full.task")
DESTINATION = Path("public/reference-catalog/open-images-v1.json")
JOINTS = (None, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28)
ANCHORS = (1, 2, 7, 8)
WORLD_BENDS = ((11, 13, 15), (12, 14, 16), (23, 25, 27), (24, 26, 28))
PERSON_CLASSES = {"Person", "Woman", "Man"}
ACTIVITY_CLASSES = {
    "Bicycle", "Skateboard", "Surfboard", "Tennis racket", "Sports equipment",
    "Swimming pool", "Football", "Basketball", "Baseball bat", "Musical instrument",
    "Ski", "Snowboard", "Camera", "Chair", "Bench", "Horse", "Motorcycle",
}
SKIP_TITLE = re.compile(
    r"\b(nud[ei]|naked|porn|erotic|fetish|topless|dead body|statue|sculpture|mannequin|waxwork)\b", re.I,
)
MIRROR = "https://open-images-dataset.s3.amazonaws.com/test/"
WORKER = threading.local()


def https_on(url, domain):
    parsed = urlsplit(url)
    return parsed.scheme == "https" and (
        parsed.hostname == domain or (parsed.hostname or "").endswith("." + domain)
    )


def select_candidates(work):
    with (work / "classes.csv").open(encoding="utf-8") as file:
        labels = dict(csv.reader(file))

    people = {}
    activities = defaultdict(set)
    with (work / "test-boxes.csv").open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            label = labels.get(row["LabelName"])
            image_id = row["ImageID"]
            if label in ACTIVITY_CLASSES:
                activities[image_id].add(label.casefold())
            if label not in PERSON_CLASSES or any(
                row[flag] == "1" for flag in ("IsTruncated", "IsGroupOf", "IsDepiction", "IsOccluded")
            ):
                continue
            left, right, top, bottom = (float(row[key]) for key in ("XMin", "XMax", "YMin", "YMax"))
            height = bottom - top
            if 0.43 <= height and right - left >= 0.08 and re.fullmatch("[0-9a-f]{16}", image_id):
                size = height * (right - left)
                previous = people.get(image_id)
                if previous is None or size > previous[0]:
                    people[image_id] = (size, (left, right, top, bottom))

    groups = defaultdict(list)
    with (work / "test-images.csv").open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            image_id = row["ImageID"]
            if image_id not in people:
                continue
            if (
                row["License"].rstrip("/").replace("http:", "https:", 1) != LICENSE.rstrip("/")
                or not row["Author"].strip()
                or SKIP_TITLE.search(row["Title"])
                or not https_on(row["OriginalLandingURL"].replace("http:", "https:", 1), "flickr.com")
            ):
                continue
            tags = sorted(activities.get(image_id, ()))
            # Include everyday gestures while keeping sport and prop poses represented.
            group = tags[0] if tags else "everyday"
            groups[group].append((row, tags, people[image_id][1]))

    rng = random.Random(401)
    pending = []
    for group, rows in sorted(groups.items()):
        rng.shuffle(rows)
        pending.append((deque(rows), 4 if group == "everyday" else 1))
    while any(queue for queue, _ in pending):
        for queue, weight in pending:
            for _ in range(min(len(queue), weight)):
                yield queue.popleft()


def configure_worker():
    options = mp.tasks.vision.PoseLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(MODEL)),
        num_poses=2,
        min_pose_detection_confidence=0.6,
        min_pose_presence_confidence=0.6,
    )
    WORKER.detector = mp.tasks.vision.PoseLandmarker.create_from_options(options)


def normalized_pose(landmarks, aspect):
    def point(index):
        item = landmarks[index]
        return (item.x * aspect, item.y, item.visibility) if (
            0 <= item.x <= 1 and 0 <= item.y <= 1 and item.visibility >= 0.4
        ) else None

    def head():
        for left, right in ((7, 8), (2, 5)):
            a, b = point(left), point(right)
            if a and b and min(a[2], b[2]) >= 0.5:
                return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, min(a[2], b[2]))
        return point(0)

    points = [head() if index is None else point(index) for index in JOINTS]
    if sum(p is not None for p in points) < 11 or any(points[i] is None for i in ANCHORS):
        return None
    if not any(points[i] for i in (5, 6)) or not any(points[i] for i in (11, 12)):
        return None
    left, right, left_hip, right_hip = (points[index] for index in ANCHORS)
    center_x = (left_hip[0] + right_hip[0]) / 2
    center_y = (left_hip[1] + right_hip[1]) / 2
    scale = max(
        ((center_x - (left[0] + right[0]) / 2) ** 2 + (center_y - (left[1] + right[1]) / 2) ** 2) ** 0.5,
        ((left[0] - right[0]) ** 2 + (left[1] - right[1]) ** 2) ** 0.5,
    )
    if scale < 0.035:
        return None
    coords = [value for point in points for value in (
        [round((point[0] - center_x) / scale, 3), round((point[1] - center_y) / scale, 3)]
        if point else [0, 0]
    )]
    vis = [round(point[2], 2) if point else 0 for point in points]
    inside = [point for point in points if point]
    area = (max(p[0] for p in inside) - min(p[0] for p in inside)) * (
        max(p[1] for p in inside) - min(p[1] for p in inside)
    )
    return coords, vis, statistics.mean(vis) * area


def world_articulation(world, image_points):
    def vector(start, end):
        return tuple(getattr(world[end], axis) - getattr(world[start], axis) for axis in ("x", "y", "z"))

    def angle(a, b):
        denom = math.hypot(*a) * math.hypot(*b)
        if denom < 0.0001:
            return None
        cosine = sum(x * y for x, y in zip(a, b)) / denom
        return round(math.acos(min(1, max(-1, cosine))) / math.pi, 3)

    def reliable(*indices):
        return all(image_points[i].visibility >= 0.60 and 0 <= image_points[i].x <= 1
                   and 0 <= image_points[i].y <= 1 for i in indices)

    torso = tuple((a + b) / 2 for a, b in zip(vector(11, 23), vector(12, 24)))
    bends = [angle(vector(joint, start), vector(joint, end)) if reliable(start, joint, end)
             else None for start, joint, end in WORLD_BENDS]
    thighs = [angle(torso, vector(hip, knee)) if reliable(11, 12, 23, 24, knee) else None
              for hip, knee in ((23, 25), (24, 26))]
    return bends + thighs


def index_image(candidate):
    photo, tags, _ = candidate
    image_id = photo["ImageID"]
    url = f"{MIRROR}{image_id}.jpg"
    try:
        request = Request(url, headers={"User-Agent": "Mannequin-Poser/1.0 (creative reference catalog)"})
        with urlopen(request, timeout=9) as response:
            pixels = response.read(12 * 1024 * 1024 + 1)
        if len(pixels) > 12 * 1024 * 1024:
            return image_id, None, "large"
        with Image.open(BytesIO(pixels)) as opened:
            image = ImageOps.exif_transpose(opened).convert("RGB")
        image.thumbnail((896, 896), Image.Resampling.LANCZOS)
        width, height = image.size
        if min(width, height) < 220:
            return image_id, None, "small"
        result = WORKER.detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(image)))
        poses = []
        for landmarks, world in zip(result.pose_landmarks, result.pose_world_landmarks):
            pose = normalized_pose(landmarks, width / height)
            if pose:
                poses.append((*pose, world_articulation(world, landmarks)))
        if not poses:
            return image_id, None, "incomplete"
        poses.sort(key=lambda pose: -pose[2])
        grayscale = list(image.convert("L").resize((9, 8)).get_flattened_data())
        fingerprint = sum(
            1 << (row * 8 + col) for row in range(8) for col in range(8)
            if grayscale[row * 9 + col] > grayscale[row * 9 + col + 1]
        )
        landing = photo["OriginalLandingURL"].replace("http:", "https:", 1)
        profile = photo["AuthorProfileURL"].replace("http:", "https:", 1)
        thumbnail = photo["Thumbnail300KURL"].replace("http:", "https:", 1)
        return image_id, {
            "id": image_id,
            "title": photo["Title"].strip()[:140] or "Figure reference",
            "creator": photo["Author"].strip()[:140],
            "creatorUrl": profile if https_on(profile, "flickr.com") else None,
            "landingUrl": landing,
            "thumbnailUrl": thumbnail if https_on(thumbnail, "staticflickr.com") else url,
            "tags": tags,
            "poses": [[points, vis, articulation] for points, vis, _, articulation in poses],
            "fingerprint": fingerprint,
            "digest": hashlib.sha256(pixels).hexdigest(),
        }, "ok"
    except (OSError, ValueError) as error:
        return image_id, None, type(error).__name__


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=Path(".catalog-cache"))
    parser.add_argument("--out", type=Path, default=DESTINATION)
    parser.add_argument("--target", type=int, default=2000)
    parser.add_argument("--budget", type=int, default=6500)
    parser.add_argument("--workers", type=int, default=6, choices=range(1, 9))
    args = parser.parse_args()
    if args.target < 1 or args.budget < args.target:
        parser.error("budget must be at least the positive target")

    candidates = select_candidates(args.work)
    entries = []
    counts = Counter()
    authors = Counter()
    digests = set()
    fingerprints = set()
    sources = set()
    cache_file = args.work / "detections-v2.jsonl"

    def retain(photo, reason):
        counts[reason] += 1
        if not photo or SKIP_TITLE.search(photo["title"]) or authors[photo["creator"]] >= 24:
            return
        if photo["digest"] in digests or photo["fingerprint"] in fingerprints or photo["landingUrl"] in sources:
            return
        digests.add(photo["digest"])
        fingerprints.add(photo["fingerprint"])
        sources.add(photo["landingUrl"])
        authors[photo["creator"]] += 1
        entries.append({key: value for key, value in photo.items() if key not in ("digest", "fingerprint")})

    seen = set()
    if cache_file.exists():
        for line in cache_file.read_text(encoding="utf-8").splitlines():
            image_id, photo, reason = json.loads(line)
            seen.add(image_id)
            retain(photo, reason)
    print(f"Resuming with {len(entries)} indexed photos from {len(seen)} attempts", flush=True)

    from itertools import islice

    with cache_file.open("a", encoding="utf-8") as cache, ThreadPoolExecutor(
        max_workers=args.workers, initializer=configure_worker,
    ) as pool:
        remaining = (candidate for candidate in candidates if candidate[0]["ImageID"] not in seen)
        while len(entries) < args.target and len(seen) < args.budget:
            batch = list(islice(remaining, min(40, args.budget - len(seen))))
            if not batch:
                break
            for image_id, photo, reason in pool.map(index_image, batch):
                seen.add(image_id)
                retain(photo, reason)
                cache.write(json.dumps([image_id, photo, reason], ensure_ascii=True, separators=(",", ":")) + "\n")
            cache.flush()
            print(f"{len(entries)}/{args.target} indexed from {len(seen)} candidates {dict(counts)}", flush=True)

    if len(entries) < args.target:
        raise SystemExit(f"Index target unmet: {len(entries)}/{args.target}; existing output unchanged")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    blob = {"schema": 1, "descriptor": "pose-2d-v2", "images": entries[:args.target]}
    draft = args.out.with_suffix(".tmp")
    draft.write_text(json.dumps(blob, ensure_ascii=True, separators=(",", ":")) + "\n", encoding="utf-8")
    draft.replace(args.out)
    print(f"Wrote {len(blob['images'])} distinct indexed photos to {args.out}")


if __name__ == "__main__":
    main()
