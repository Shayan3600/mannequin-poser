"""Convert the cached COCO predictions to the studio's projected joint coordinates."""

import argparse
import csv
import json
import math
import re
from collections import Counter
from pathlib import Path
from statistics import mean

from met_images import CACHE, WORK, cohort

RUN = WORK / "met-rtm-v2"
REVIEW = Path("scripts/met-review.csv")
SCULPTURE = re.compile(
    r"sculpt|statu|figur(?:e|ine)|bronze|terra.?cotta|ceramic|porcelain|relief|cr.che|"
    r"carving|doll|amulet|marble|pottery|wood|ivory|stone|faience|alabaster|copper alloy|metalwork",
    re.I,
)
FLAT = re.compile(
    r"print|drawing|painting|photograph|sketch|lithograph|etching|engraving", re.I
)


def sculpture(row):
    kind = row["classification"] + " " + row["objectName"]
    return not FLAT.search(kind) and bool(SCULPTURE.search(kind + " " + row["medium"]))


def size_cm(row):
    # Use the largest reported metric extent. A single height penalizes recumbent works.
    chunks = re.findall(r"([\d., ×xX/]+)\s*cm", row["dimensions"], re.I)
    values = [float(v) for chunk in chunks for v in re.findall(r"\d+(?:\.\d+)?", chunk)]
    return max(values, default=None)


def midpoint(a, b):
    return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)


def descriptor(candidate, aspect, strict):
    # COCO scores are peak responses, not MediaPipe visibility probabilities.
    # Use mirror agreement to discard unstable joints before normalizing.
    pts = [(x * aspect, y) for x, y in candidate["points"]]
    scores = candidate["score"]
    errors = candidate["error"]
    conf = [
        round(min(1, s / 0.65) * max(0, 1 - e * 3), 2)
        if s >= 0.26 and e <= 0.105 and 0 <= x <= aspect and 0 <= y <= 1
        else 0
        for (x, y), s, e in zip(pts, scores, errors)
    ]
    head = pts[0]
    quality = conf[0]
    for a, b in ((3, 4), (1, 2)):
        if min(conf[a], conf[b]) >= 0.52:
            head = midpoint(pts[a], pts[b])
            quality = min(conf[a], conf[b])
            break
    joints = [head] + pts[5:]
    visibility = [v if v >= 0.4 else 0 for v in [quality] + conf[5:]]
    if (
        not all(visibility[i] for i in (0, 1, 2, 7, 8))
        or sum(bool(v) for v in visibility) < 11
    ):
        return None
    if not any(visibility[5:7]) or not any(visibility[11:13]):
        return None
    hip = midpoint(*joints[7:9])
    shoulders = midpoint(*joints[1:3])
    spine = math.dist(hip, shoulders)
    scale = max(spine, math.dist(joints[1], joints[2]))
    if spine < 0.055 or scale < 0.1 or math.dist(shoulders, head) / scale > 0.87:
        return None
    extent = [p for p, v in zip(joints, visibility) if v]
    span = max(max(axis) - min(axis) for axis in zip(*extent))
    if span < 0.27 * min(aspect, 1):
        return None
    if not candidate["box"] and mean(visibility) < 0.7:
        return None
    if strict:
        if not candidate["box"] or mean(visibility) < 0.71 or not all(visibility[9:]):
            return None
        if not 0.16 <= math.dist(shoulders, head) / scale <= 0.67:
            return None
        # Reject collapsed legs and implausibly long projected limbs. Shortening
        # on one side is expected for bent and foreshortened limbs.
        lengths = [math.dist(joints[i], joints[i + 2]) / scale for i in (7, 8, 9, 10)]
        if max(lengths) > 1.7 or sum(lengths) < 1.35:
            return None
    coords = [
        round((p[k] - hip[k]) / scale, 3) if v else 0
        for p, v in zip(joints, visibility)
        for k in (0, 1)
    ]
    # The model estimates 2D points only. Omit depth angles instead of inventing them.
    return [coords, visibility], mean(visibility) * math.sqrt(min(span, 1.2)), joints


def assess(row):
    oid = row["objectID"]
    meta = json.loads((CACHE / f"{oid}.json").read_text(encoding="utf-8"))
    data = json.loads((RUN / f"{oid}.json").read_text(encoding="utf-8"))
    strict = sculpture(meta)
    cm = size_cm(meta) if strict else None
    best = None
    for candidate in data["candidates"]:
        result = descriptor(candidate, data["aspect"], strict)
        if result and (best is None or result[1] > best[1]):
            best = (*result, candidate["turn"])
    detail = {"id": oid, "group": row["samplingGroup"], "sculpture": strict, "cm": cm}
    if not best:
        return detail, None, "low-evidence"
    if strict and cm is None:
        return detail, None, "unknown-scale"
    if strict and cm < 25:
        return detail, None, "miniature"
    if strict and re.search(
        r"\b(amulet|doll|puppet|idol|fragmentary|fragment|mask|pendant|seal|toy|figurine|miniature|bust)\b",
        meta["title"] + " " + meta["objectName"] + " " + meta["classification"],
        re.I,
    ):
        return detail, None, "object-type"
    pose, _, points, turn = best
    detail.update(points=points, aspect=data["aspect"], turn=turn, visibility=pose[1])
    record = {
        k: v for k, v in meta.items() if k not in ("dimensions", "classification")
    }
    record["poses"] = [pose]
    return detail, record, "candidate"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args()
    excluded = {}
    if not args.preview and not REVIEW.is_file():
        raise SystemExit(
            "Missing visual review file. Run --preview to inspect candidates."
        )
    if REVIEW.exists():
        with REVIEW.open(encoding="utf8") as f:
            excluded = {r["objectID"]: r["reason"] for r in csv.DictReader(f)}
    images, audit, preview = [], [], []
    for row in cohort():
        oid = row["objectID"]
        if args.preview and not (RUN / f"{oid}.json").exists():
            continue
        detail, record, status = assess(row)
        if record:
            preview.append(detail)
            status = excluded.get(oid, "indexed")
            if status == "indexed":
                images.append(record)
        audit.append(
            [
                oid,
                row["samplingGroup"],
                row["outcome"],
                status,
                int(detail["sculpture"]),
                detail.get("turn", ""),
            ]
        )
    print(
        len(audit),
        Counter(r[3] for r in audit),
        Counter(r[1] for r in audit if r[3] == "indexed"),
    )
    if args.preview:
        (WORK / "review.json").write_text(json.dumps(preview), encoding="utf8")
        return
    if not images or not set(excluded).issubset({r["id"] for r in preview}):
        raise SystemExit("Missing images or out-of-date review decisions")
    with Path("docs/met-pilot-v2.csv").open("w", encoding="utf8", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(
            (
                "objectID",
                "samplingGroup",
                "baseline",
                "outcome",
                "sculpture",
                "quarterTurns",
            )
        )
        writer.writerows(audit)
    blocked = sorted(
        int(oid)
        for oid, _, _, status, strict, _ in audit
        if strict and status != "indexed"
    )
    Path("shared/metSculptures.ts").write_text(
        "// Generated by scripts/index_met.py from the Met pilot audit.\n"
        "// biome-ignore format: Keep generated IDs grouped by the exporter.\n"
        "export const excludedMetSculptures = new Set([\n"
        + "".join(
            "  " + ", ".join(map(str, blocked[i : i + 10])) + ",\n"
            for i in range(0, len(blocked), 10)
        )
        + "]);\n",
        encoding="utf8",
        newline="\n",
    )
    output = Path("public/reference-catalog/met-v2.json")
    blob = {
        "schema": 1,
        "descriptor": "pose-2d-v2",
        "source": "met",
        "analyzed": len(audit),
        "images": images,
    }
    output.write_text(
        json.dumps(blob, separators=(",", ":")) + "\n", encoding="utf8", newline="\n"
    )


if __name__ == "__main__":
    main()
