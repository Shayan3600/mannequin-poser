"""Sample The Met's open-access CSV, verify API records and index artwork poses."""

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
import importlib.util
from io import BytesIO
from itertools import islice
import json
from pathlib import Path
import random
import re
import threading
import time
from urllib.parse import urlsplit

import requests

# Keep the model, visibility gates and quantization identical to the photo catalog.
spec = importlib.util.spec_from_file_location("poses", Path(__file__).with_name("build-pose-catalog.py"))
poses = importlib.util.module_from_spec(spec)
spec.loader.exec_module(poses)

API = "https://collectionapi.metmuseum.org/public/collection/v1/objects/"
GROUPS = {
    "kneeling": r"kneeling|kneeler|crouching|squatting",
    "moving": r"dancer[s]?|dancing|running|leaping|wrestlers?|archer[s]?|throwing|walking",
    "reclining": r"reclining|recumbent|lying down",
    "seated": r"seated|sitting",
    "standing": r"standing",
    "study": r"figure study|study of a (?:man|woman|figure)|male figure|female figure|statuette of",
}
PATTERNS = {k: re.compile(r"\b(?:" + v + r")\b", re.I) for k, v in GROUPS.items()}
EXCLUDE = re.compile(r"\b(?:fragment|head|bust|child|children|baby|infant|nude|naked|erotic|torso|horse|dog|cat|bird|lion|animal|photograph|photographs)\b", re.I)
LOCK = threading.Lock()
NEXT = 0
RESOURCES = []
# Primary-image review for this pilot. Recheck if the museum changes these views.
REVIEW_EXCLUSIONS = {
    247555: "hand-on-hat", 257559: "inverted", 248371: "fragment",
    256909: "false-seated-profile", 436121: "obscured-body",
    248607: "ambiguous-doll-stance", 570705: "false-standing",
    313560: "headdress-as-arm", 314609: "missing-forearms",
    712861: "missed-high-kick",
}
# Pose words also occur in names of objects that don't depict a person.
FALSE_POSITIVE = re.compile(
    r"\b(?:standing (?:cups?|salts?|lamps?|clocks?|cross|bowls?|screens?|mirrors?|candlesticks?)"
    r"|walking[- ]stick flute|running (?:water|design)"
    r"|(?:walking|standing|reclining|seated|running|dancing|statuette of) (?:an? )?"
    r"(?:bull|tiger|bear|goat|sheepdog|dolphin|ram|poodle|monkey|mouse|hippopotamus|leopard|"
    r"falcon|jackal|owl|snake|donkey|hawk|rabbit|elephant|fox|deer|antelope|duck|swan|camel))\b", re.I,
)


def sample(path):
    groups = defaultdict(list)
    with path.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            if row["Is Public Domain"] != "True":
                continue
            title = row["Title"]
            if EXCLUDE.search(title + " " + row["Object Name"]):
                continue
            for key, pattern in PATTERNS.items():
                if pattern.search(title):
                    groups[key].append(int(row["Object ID"]))
                    break
    rng = random.Random(403)
    for values in groups.values():
        rng.shuffle(values)
    print("Candidate pools", {k: len(v) for k, v in groups.items()}, flush=True)
    while any(groups.values()):
        for key in PATTERNS:
            if groups[key]:
                yield groups[key].pop(), key


def setup():
    poses.configure_worker()
    session = requests.Session()
    session.headers["User-Agent"] = "Mannequin-Poser/1.0 (Open Access pose catalog)"
    poses.WORKER.session = session
    RESOURCES.append((session, poses.WORKER.detector))


def fetch(url):
    global NEXT
    for attempt in range(3):
        with LOCK:
            now = time.monotonic()
            start = max(now, NEXT)
            NEXT = start + 0.06
        time.sleep(max(0, start - time.monotonic()))
        try:
            result = poses.WORKER.session.get(url, timeout=12, allow_redirects=False)
            if result.status_code == 200:
                return result
            if result.is_redirect and valid_image(result.headers["Location"]):
                url = result.headers["Location"]
                continue
            if result.status_code == 429:
                with LOCK:
                    NEXT = max(NEXT, time.monotonic() + 10)
            elif result.status_code < 500:
                break
        except requests.RequestException:
            pass
        time.sleep(2 ** attempt)
    raise OSError("Download failed")


def valid_image(url):
    return url and urlsplit(url).scheme == "https" and urlsplit(url).hostname in {
        "images.metmuseum.org", "images2.metmuseum.org"
    }


def process(candidate):
    oid, group = candidate
    row = {"id": str(oid), "group": group}
    try:
        work = fetch(API + str(oid)).json()
        if work.get("objectID") != oid or work.get("isPublicDomain") is not True:
            return row, "rights"
        thumb, image = work.get("primaryImageSmall"), work.get("primaryImage")
        if not valid_image(thumb) or not valid_image(image):
            return row, "missing"
        row.update(title=work["title"], creator=(work.get("artistDisplayName") or "").strip() or work.get("culture") or "Unknown artist",
                   thumbnailUrl=thumb, imageUrl=image, objectDate=work["objectDate"],
                   medium=work["medium"], objectName=work["objectName"], poses=[])
        with poses.Image.open(BytesIO(fetch(thumb).content)) as original:
            img = poses.ImageOps.exif_transpose(original).convert("RGB")
        img.thumbnail((896, 896), poses.Image.Resampling.LANCZOS)
        mp = poses.mp
        result = poses.WORKER.detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=poses.np.asarray(img)))
        for landmarks, world in zip(result.pose_landmarks, result.pose_world_landmarks):
            pose = poses.normalized_pose(landmarks, img.width / img.height)
            if pose:
                row["poses"].append([pose[0], pose[1], poses.world_articulation(world, landmarks)])
        return row, "indexed" if row["poses"] else "partial" if result.pose_landmarks else "undetected"
    except (OSError, ValueError, KeyError, RuntimeError) as error:
        return row, type(error).__name__


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=Path(".catalog-cache"))
    parser.add_argument("--target", type=int, default=1500)
    parser.add_argument("--workers", type=int, default=6, choices=range(1, 9))
    parser.add_argument("--out", type=Path, default=Path("public/reference-catalog/met-v1.json"))
    args = parser.parse_args()
    cache = args.work / "met-pilot-v1.jsonl"
    history = {}
    if cache.exists():
        for line in cache.read_text(encoding="utf-8").splitlines():
            row, status = json.loads(line)
            if status in ("rights", "missing", "indexed", "partial", "undetected"):
                history[row["id"]] = row, status
    counts, media, images, audit = Counter(), set(), [], []
    candidates = sample(args.work / "MetObjects.csv")
    with cache.open("a", encoding="utf-8") as log, ThreadPoolExecutor(max_workers=args.workers, initializer=setup) as pool:
        while len(media) < args.target:
            batch = list(islice(candidates, min(36, args.target - len(media))))
            if not batch:
                break
            pending = (item for item in batch if str(item[0]) not in history)
            for row, status in pool.map(process, pending):
                log.write(json.dumps([row, status], separators=(",", ":")) + "\n")
                history[row["id"]] = row, status
            log.flush()
            for oid, group in batch:
                row, status = history[str(oid)]
                if status in ("indexed", "partial", "undetected"):
                    if FALSE_POSITIVE.search(row["title"]):
                        counts["nonfigure"] += 1
                        continue
                    if row["imageUrl"] in media:
                        counts["duplicate"] += 1
                        continue
                    media.add(row["imageUrl"])
                    if status == "indexed" and oid in REVIEW_EXCLUSIONS:
                        audit.append((oid, group, REVIEW_EXCLUSIONS[oid]))
                        counts["reviewExcluded"] += 1
                        continue
                    audit.append((oid, group, status))
                    if status == "indexed":
                        images.append({k: v for k, v in row.items() if k != "group"})
                counts[status] += 1
            print(len(media), dict(counts), flush=True)
            if sum(counts.values()) > args.target * 2 or (sum(counts.values()) >= 72 and not media):
                break
    for session, detector in RESOURCES:
        session.close()
        detector.close()
    if len(media) < args.target or not images:
        raise SystemExit("Pilot incomplete. Keeping previous catalog.")
    blob = {"schema": 1, "descriptor": "pose-2d-v2", "source": "met", "analyzed": len(media), "images": images}
    args.out.parent.mkdir(exist_ok=True, parents=True)
    temp = args.out.with_suffix(".tmp")
    temp.write_text(json.dumps(blob, separators=(",", ":")) + "\n", encoding="utf-8")
    temp.replace(args.out)
    with (args.work / "met-audit.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(("objectID", "samplingGroup", "outcome"))
        writer.writerows(audit)


if __name__ == "__main__":
    main()
