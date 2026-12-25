"""Fetch exactly the original Met pilot, retaining thumbnails only in the ignored work directory."""

import csv
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock, local
from time import monotonic, sleep
from urllib.parse import urlsplit

import requests
from PIL import Image

WORK = Path(".catalog-cache")
CACHE = WORK / "met-thumbs"
AUDIT = Path("docs/met-pilot.csv")
API = "https://collectionapi.metmuseum.org/public/collection/v1/objects/"
LOCAL = local()
LOCK = Lock()
NEXT = 0.0


def cohort():
    with AUDIT.open(encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    ids = {r["objectID"] for r in rows}
    if (
        len(rows) != 1500
        or len(ids) != len(rows)
        or not all(i.isdecimal() for i in ids)
    ):
        raise ValueError("Expected 1,500 distinct original Met IDs")
    return rows


def request(url):
    global NEXT
    if not hasattr(LOCAL, "session"):
        LOCAL.session = requests.Session()
        LOCAL.session.headers.update(
            {"User-Agent": "Mannequin-Poser/2.0 (Met reference pilot)"}
        )
    for retry in range(5):
        parts = urlsplit(url)
        if parts.scheme != "https" or parts.hostname not in (
            "images.metmuseum.org",
            "images2.metmuseum.org",
            "collectionapi.metmuseum.org",
        ):
            raise ValueError("Unexpected image host")
        with LOCK:
            start = max(monotonic(), NEXT)
            NEXT = start + 0.06
        sleep(max(0, start - monotonic()))
        try:
            response = LOCAL.session.get(url, timeout=16, allow_redirects=False)
            if response.status_code == 200:
                return response
            if response.is_redirect:
                url = response.headers["Location"]
                continue
            if response.status_code == 429:
                with LOCK:
                    NEXT = max(NEXT, monotonic() + 15)
        except requests.RequestException:
            pass
        sleep(2**retry)
    raise OSError("Met request failed")


def download(record):
    oid = record["objectID"]
    metadata = CACHE / f"{oid}.json"
    path = CACHE / f"{oid}.jpg"
    try:
        if not metadata.exists():
            obj = request(API + oid).json()
            if str(obj.get("objectID")) != oid or obj["isPublicDomain"] is not True:
                raise ValueError("Unverified object or rights")
            row = dict(
                id=oid,
                title=obj["title"],
                creator=(obj.get("artistDisplayName") or "").strip()
                or obj.get("culture")
                or "Unknown artist",
                thumbnailUrl=obj["primaryImageSmall"],
                imageUrl=obj["primaryImage"],
                objectDate=obj["objectDate"],
                medium=obj["medium"],
                objectName=obj["objectName"],
                classification=obj.get("classification", ""),
                dimensions=obj.get("dimensions", ""),
            )
            metadata.write_text(json.dumps(row), encoding="utf-8")
        if not path.exists():
            row = json.loads(metadata.read_text(encoding="utf-8"))
            draft = path.with_suffix(".tmp")
            draft.write_bytes(request(row["thumbnailUrl"]).content)
            with Image.open(draft) as image:
                image.verify()
            draft.replace(path)
        return True
    except (KeyError, ValueError, OSError) as exc:
        print(oid, exc, flush=True)
        return False


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    rows = sorted(
        cohort(), key=lambda r: r["samplingGroup"] not in ("kneeling", "reclining")
    )
    with ThreadPoolExecutor(max_workers=10) as pool:
        count = 0
        for n, ok in enumerate(pool.map(download, rows), 1):
            count += ok
            if n % 50 == 0:
                print(count, "cached of", n, flush=True)
        if count != len(rows):
            raise SystemExit("Retry to fetch remaining works")
