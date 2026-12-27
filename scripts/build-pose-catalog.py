"""Build the on-demand photo index. Requires select_pose_photos.py output.

Pixels never leave memory. Descriptors include the source frame of the hips and
torso to make the exact person usable in the studio. No face crops are stored.
"""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import hashlib
from http.client import HTTPException
from io import BytesIO
from itertools import islice
import json
import math
from pathlib import Path
import statistics
import threading
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from PIL import Image, ImageOps
import mediapipe as mp
import numpy as np

from select_pose_photos import SPLITS, credit_text, exclude_title

MODEL = Path("public/vendor/mediapipe/models/pose_landmarker_full.task")
DESTINATION = Path(".catalog-cache/photos.json")
MIRROR = "https://open-images-dataset.s3.amazonaws.com/"
MAX_IMAGE_BYTES = 4 * 1024 * 1024
WORKER = threading.local()
JOINTS = (None, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28)
ANCHORS = (1, 2, 7, 8)
WORLD_BENDS = ((11, 13, 15), (12, 14, 16), (23, 25, 27), (24, 26, 28))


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
    # Unit image coordinates for an optional matched-person overlay. Keep
    # independent x and y scales so the overlay survives letterboxing.
    frame = [round(value, 5) for value in (center_x / aspect, center_y, scale / aspect, scale)]
    return coords, vis, statistics.mean(vis) * area, frame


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


def detect(pixels):
    with Image.open(BytesIO(pixels)) as opened:
        if opened.format != "JPEG" or opened.width * opened.height > 16_000_000:
            return None, "invalid"
        image = ImageOps.exif_transpose(opened).convert("RGB")
    image.thumbnail((896, 896), Image.Resampling.LANCZOS)
    width, height = image.size
    if min(width, height) < 220:
        return None, "small"
    result = WORKER.detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(image)))
    poses = []
    for landmarks, world in zip(result.pose_landmarks, result.pose_world_landmarks):
        pose = normalized_pose(landmarks, width / height)
        if pose:
            coords, vis, area, frame = pose
            poses.append((area, [coords, vis, world_articulation(world, landmarks), frame]))
    if not poses:
        return None, "incomplete"
    poses.sort(key=lambda pair: -pair[0])
    grayscale = list(image.convert("L").resize((9, 8)).get_flattened_data())
    fingerprint = sum(
        1 << (row * 8 + col) for row in range(8) for col in range(8)
        if grayscale[row * 9 + col] > grayscale[row * 9 + col + 1]
    )
    return {
        "poses": [pose for _, pose in poses],
        "fingerprint": fingerprint,
        "digest": hashlib.sha256(pixels).hexdigest(),
    }, "ok"


class Pace:
    def __init__(self, rate):
        self.delay = 1 / rate
        self.lock = threading.Lock()
        self.next_time = 0

    def wait(self):
        with self.lock:
            now = time.monotonic()
            slot = max(now, self.next_time)
            self.next_time = slot + self.delay
        if slot > now:
            time.sleep(slot - now)


def index_image(photo, pace):
    image_id, split = photo["id"], photo["split"]
    if split not in SPLITS or len(image_id) != 16 or any(c not in "0123456789abcdef" for c in image_id):
        raise ValueError("Invalid mirror key")
    url = f"{MIRROR}{split}/{image_id}.jpg"
    size = 0
    try:
        pace.wait()
        request = Request(url, headers={"User-Agent": "Mannequin-Poser/2.0 (creative reference catalog)"})
        with urlopen(request, timeout=15) as response:
            if int(response.headers.get("Content-Length", 0)) > MAX_IMAGE_BYTES:
                return image_id, None, "large", 0
            pixels = response.read(MAX_IMAGE_BYTES + 1)
        size = len(pixels)
        if size > MAX_IMAGE_BYTES:
            return image_id, None, "large", size
        record, status = detect(pixels)
        return image_id, record, status, size
    except HTTPError as error:
        return image_id, None, f"http-{error.code}", size
    except (HTTPException, OSError, ValueError, Image.DecompressionBombError) as error:
        return image_id, None, type(error).__name__, size


def read_cache(file):
    """Only completed rows count. A truncated last row is kept for diagnosis."""
    if not file.exists():
        return
    with file.open(encoding="utf-8") as stream:
        for line in stream:
            if line.endswith("\n"):
                if line.strip():
                    yield json.loads(line)
            else:
                raise ValueError(f"Incomplete last checkpoint. Save a copy and repair the final line of {file}.")


def useful_span(pose):
    """Reject tiny bystanders. Use original image fractions, before any UI zoom."""
    coords, visibility, _, (_, _, sx, sy) = pose
    reliable = [i for i, value in enumerate(visibility) if value >= 0.4]
    if len(reliable) < 11:
        return False
    xs = [coords[2*i] for i in reliable]
    ys = [coords[2*i + 1] for i in reliable]
    return max((max(xs) - min(xs)) * sx, (max(ys) - min(ys)) * sy) >= 0.25


class PhotoBank:
    def __init__(self, candidates):
        self.candidates = candidates
        self.images = []
        self.authors = Counter()
        self.status = Counter()
        self.excluded = Counter()
        self.splits = Counter()
        self.seen = set()
        self.sources = set()
        self.originals = set()
        self.digests = set()
        self.fingerprints = set()
        self.size = 0

    def add(self, result):
        image_id, detected, reason, size = result
        self.size += size
        if image_id in self.seen or image_id not in self.candidates:
            return
        self.seen.add(image_id)
        self.status[reason] += 1
        photo = self.candidates[image_id]
        author = photo["creatorUrl"] or photo["creator"]
        if not detected:
            return
        if self.authors[author] >= 24:
            self.excluded["creator_limit"] += 1
            return
        if exclude_title(credit_text(photo["title"])):
            self.excluded["title"] += 1
            return
        poses = [pose for pose in detected["poses"] if useful_span(pose)]
        if not poses:
            self.excluded["small_figure"] += 1
            return
        if (detected["digest"] in self.digests or detected["fingerprint"] in self.fingerprints
                or photo["landingUrl"] in self.sources or photo["original"] in self.originals):
            self.excluded["duplicate"] += 1
            return
        self.digests.add(detected["digest"])
        self.fingerprints.add(detected["fingerprint"])
        self.sources.add(photo["landingUrl"])
        self.originals.add(photo["original"])
        self.authors[author] += 1
        self.splits[photo["split"]] += 1
        self.images.append({**{k: v for k, v in photo.items() if k != "original"},
                            "poses": poses})

    def report(self):
        print(time.strftime("%Y-%m-%d %H:%M:%S"), f"{len(self.images)} photos from {len(self.seen)}",
              f"{self.size/1e6:.1f} MB", dict(self.status), dict(self.splits), dict(self.excluded), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=Path(".catalog-cache"))
    parser.add_argument("--out", type=Path, default=DESTINATION)
    parser.add_argument("--target", type=int, default=12000)
    parser.add_argument("--budget", type=int, default=38000)
    parser.add_argument("--max-gb", type=float, default=8)
    parser.add_argument("--rate", type=float, default=1.5, help="Max requests per second across all workers")
    parser.add_argument("--workers", type=int, default=3, choices=range(1, 7))
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    if args.target < 1 or args.budget < args.target or not 0 < args.rate <= 6 or not args.max_gb > 0:
        parser.error("Invalid target, attempt budget, download budget or rate")

    candidates = {}
    with (args.work / "candidates.jsonl").open(encoding="utf-8") as file:
        for line in file:
            item = json.loads(line)
            candidates[item["id"]] = item
    bank = PhotoBank(candidates)
    cache_file = args.work / "detections-v3.jsonl"
    for result in read_cache(cache_file):
        bank.add(result)
    bank.report()
    remaining = (photo for key, photo in candidates.items() if key not in bank.seen)
    pace = Pace(args.rate)
    if not args.offline and len(bank.images) < args.target:
        with cache_file.open("a", encoding="utf-8") as cache, ThreadPoolExecutor(
            max_workers=args.workers, initializer=configure_worker,
        ) as pool:
            while len(bank.images) < args.target and len(bank.seen) < args.budget:
                if (args.work / "pause-index").exists() or bank.size >= args.max_gb * 1e9:
                    break
                batch = list(islice(remaining, min(30, args.budget - len(bank.seen))))
                if not batch:
                    break
                errors = 0
                throttled = False
                for result in pool.map(index_image, batch, [pace] * len(batch)):
                    bank.add(result)
                    throttled = throttled or result[2] == "http-429"
                    cache.write(json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n")
                    errors += result[2] not in ("ok", "incomplete", "small", "large", "invalid")
                cache.flush()
                bank.report()
                if errors >= 10 or throttled:
                    raise SystemExit("Remote errors or throttling. Stop before requesting more images.")

    if len(bank.images) < args.target:
        raise SystemExit(f"Index target unmet: {len(bank.images)}/{args.target}. Existing output unchanged.")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    blob = {"schema": 2, "descriptor": "pose-2d-v2", "images": bank.images[:args.target]}
    draft = args.out.with_suffix(".tmp")
    draft.write_text(json.dumps(blob, ensure_ascii=True, separators=(",", ":"), allow_nan=False) + "\n",
                     encoding="utf-8")
    draft.replace(args.out)
    print(f"Wrote {len(blob['images'])} distinct photos to {args.out}")


if __name__ == "__main__":
    main()
