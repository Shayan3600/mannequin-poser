"""Select a repeatable, split-balanced set of credited Open Images candidates.

Only train actions affect sampling. Test / validation action labels are reserved
for evaluation and no action annotation is bundled or used in the ranker.
"""

import csv
from collections import Counter, defaultdict, deque
from pathlib import Path
import argparse
import html
import json
import random
import re
from urllib.parse import urlsplit

LICENSE = "https://creativecommons.org/licenses/by/2.0/"
SPLITS = ("test", "validation", "train")
PERSON_CLASSES = {"Person", "Woman", "Man"}
ACTIVITY_CLASSES = {
    "Bicycle", "Skateboard", "Surfboard", "Tennis racket", "Sports equipment",
    "Swimming pool", "Football", "Basketball", "Baseball bat", "Musical instrument",
    "Ski", "Snowboard", "Camera", "Chair", "Bench", "Horse", "Motorcycle",
    "Guitar", "Ball", "Racket", "Dumbbell", "Wheelchair", "Saxophone", "Violin",
}
# A conservative title screen, not a certification of suitability.
SKIP_TITLE = re.compile(
    r"\b(nud[ei](?:s|ty)?|naked|porn\w*|erotic\w*|fetish\w*|topless|dead body|"
    r"statue|sculpture|mannequin|waxwork|nsfw|gore|xxx|burlesque|stripper|"
    r"lingerie|boudoir|sex(?:y|ual)?|bikini|bikinis|swimsuit|underwear|"
    r"child(?:ren)?|toddler|baby|kid[s]?|schoolgirl|little girl|little boy)\b", re.I,
)
# Keep the seeded selection order stable across cache replays. Apply these
# additional exclusions to decoded titles in the bank and package validator.
REVIEW_TITLE = re.compile(
    r"\b(toddlers?|babies|schoolgirls?|boys?|girls?|youth|teens?|teenagers?|"
    r"little league|preschool|kindergarten|high school|middle school|elementary school|"
    r"madame tussauds|wax museum|dolls?|figurines?|lifelike|striptease)\b", re.I,
)
ACTIONS = {
    "/m/015c4z": "sit", "/m/0by3w": "jump", "/m/051_dmw": "lay",
    "/m/06h7j": "run", "/m/083mg": "walk",
}
SAMPLE_WEIGHTS = {
    "sit": 4, "jump": 3, "lay": 2, "run": 2, "walk": 2, "gestures": 4,
    "activity": 4, "seats": 2, "everyday": 6,
}


ENTITY = re.compile(r"&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);")


def credit_text(text):
    """Decode one layer of complete entities. Preserve unrelated ampersands."""
    return ENTITY.sub(lambda match: html.unescape(match[0]), text)


def exclude_title(title):
    title = title.replace("_", " ")
    return bool(SKIP_TITLE.search(title) or REVIEW_TITLE.search(title))


def https_on(url, domain):
    try:
        parsed = urlsplit(url)
        return parsed.scheme == "https" and parsed.username is None and parsed.password is None and parsed.port in (None, 443) and (
            parsed.hostname == domain or (parsed.hostname or "").endswith("." + domain)
        )
    except ValueError:
        return False


def largest_people(work, split, labels):
    """Keep only reasonably sized, uninterrupted full-person boxes."""
    people = {}
    props = defaultdict(set)
    for_person = {code for code, label in labels.items() if label in PERSON_CLASSES}
    child = {code for code, label in labels.items() if label in ("Boy", "Girl", "Baby")}
    skip = set()
    with (work / f"{split}-boxes.csv").open(encoding="utf-8", newline="") as file:
        rows = csv.reader(file)
        header = next(rows)
        if header[:3] != ["ImageID", "Source", "LabelName"] or header[8:12] != [
                "IsOccluded", "IsTruncated", "IsGroupOf", "IsDepiction"]:
            raise ValueError(f"Unexpected {split} annotation columns")
        for row in rows:
            image_id, label = row[0], row[2]
            if label in child:
                skip.add(image_id)
            elif labels.get(label) in ACTIVITY_CLASSES:
                props[image_id].add(labels[label].casefold())
            if label not in for_person or "1" in row[8:12]:
                continue
            left, right, top, bottom = map(float, row[4:8])
            width, height = right - left, bottom - top
            # Include active horizontal poses, which are often wider than tall.
            if min(width, height) < 0.08 or max(height, width) < 0.43 or width * height < 0.055:
                continue
            if width * height > people.get(image_id, 0):
                people[image_id] = width * height
    for key in skip:
        people.pop(key, None)
    actions = {}
    if split == "train":
        with (work / "oidv6-train-annotations-vrd.csv").open(encoding="utf-8", newline="") as file:
            for row in csv.reader(file):
                if (row[0] in people and row[1] in for_person and row[2] in ACTIONS and
                        row[11] == "is" and max(float(row[4]) - float(row[3]),
                                                float(row[6]) - float(row[5])) >= 0.40):
                    actions[row[0]] = ACTIONS[row[2]]
    return people, props, actions


def candidate(row, tags, split):
    image_id = row["ImageID"]
    landing = row["OriginalLandingURL"].replace("http:", "https:", 1)
    if (not re.fullmatch("[0-9a-f]{16}", image_id) or row["Subset"] != split
            or row["Rotation"] not in ("0", "0.0")
            or row["License"].rstrip("/").replace("http:", "https:", 1) != LICENSE.rstrip("/")
            or not row["Author"].strip() or SKIP_TITLE.search(row["Title"])
            or not https_on(landing, "flickr.com") or not row["OriginalMD5"]):
        return None
    profile = row["AuthorProfileURL"].replace("http:", "https:", 1)
    thumbnail = row["Thumbnail300KURL"].replace("http:", "https:", 1)
    return {
        "id": image_id, "split": split,
        "title": row["Title"].strip() or "Figure reference",
        "creator": row["Author"].strip(),
        "creatorUrl": profile if https_on(profile, "flickr.com") else None,
        "landingUrl": landing,
        "thumbnailUrl": thumbnail if https_on(thumbnail, "staticflickr.com") else None,
        "tags": sorted(tags), "original": row["OriginalMD5"],
    }


def select(work, split):
    with (work / "classes.csv").open(encoding="utf-8") as file:
        labels = dict(csv.reader(file))
    people, props, actions = largest_people(work, split, labels)
    groups = defaultdict(list)
    with (work / f"{split}-images.csv").open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            image_id = row["ImageID"]
            if image_id not in people:
                continue
            data = candidate(row, props.get(image_id, ()), split)
            if not data:
                continue
            if image_id in actions:
                group = actions[image_id]
            elif re.search(r"\b(danc\w*|gymnast\w*|yoga|ballet|stretch\w*|kick\w*|jump\w*|"
                           r"throw\w*|swing\w*|climb\w*|acrobat\w*|surf\w*|skate\w*|dive|"
                           r"martial|karate|skating|handstand|squat\w*|posing|leap\w*|"
                           r"reaching|volleyball|cheer\w*|pitcher|kung fu|hurdles)\b", data["title"], re.I):
                group = "gestures"
            elif "chair" in data["tags"] or "bench" in data["tags"]:
                group = "seats"
            else:
                group = "activity" if data["tags"] else "everyday"
            groups[group].append(data)
    print(split, "eligible", {k: len(v) for k, v in sorted(groups.items())}, flush=True)
    rng = random.Random(401)
    queues = []
    for group, rows in sorted(groups.items()):
        rng.shuffle(rows)
        queues.append((deque(rows), SAMPLE_WEIGHTS[group]))
    while any(queue for queue, _ in queues):
        for queue, weight in queues:
            for _ in range(min(len(queue), weight)):
                yield queue.popleft()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources", type=Path, default=Path(".catalog-cache/sources"))
    parser.add_argument("--out", type=Path, default=Path(".catalog-cache/candidates.jsonl"))
    parser.add_argument("--limit", type=int, default=65000)
    args = parser.parse_args()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    seen = set()
    urls = set()
    ids = set()
    counts = Counter()
    authors = Counter()
    draft = args.out.with_suffix(".partial")
    with draft.open("w", encoding="utf-8") as file:
        for split in SPLITS:
            for data in select(args.sources, split):
                author = data["creatorUrl"] or data["creator"]
                if (data["original"] in seen or data["landingUrl"] in urls
                        or data["id"] in ids or authors[author] >= 80):
                    continue
                authors[author] += 1
                ids.add(data["id"])
                seen.add(data["original"])
                urls.add(data["landingUrl"])
                counts[split] += 1
                file.write(json.dumps(data, separators=(",", ":")) + "\n")
                if len(ids) >= args.limit:
                    break
            file.flush()
            if len(ids) >= args.limit:
                break
    if not ids:
        raise SystemExit("No eligible photo records. Check split names, licenses and rotations.")
    draft.replace(args.out)
    print("Selected", dict(counts), "from", len(authors), "creators", flush=True)


if __name__ == "__main__":
    main()
