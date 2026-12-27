"""Hold out independent action labels. Never import this file into the product."""

import argparse
import csv
from collections import Counter, defaultdict
import json
from pathlib import Path

ACTIONS = {
    "/m/02wzbmj": "Stand", "/m/015c4z": "Sit", "/m/083mg": "Walk",
    "/m/06h7j": "Run", "/m/0by3w": "Jump", "/m/051_dmw": "Lay",
}
PEOPLE = {"/m/01g317", "/m/03bt1vf", "/m/04yx4"}


def extract(catalog, sources):
    poses = {item["id"] for item in catalog["images"] if len(item["poses"]) == 1}
    actions = defaultdict(list)
    for split in ("test", "validation"):
        path = sources / f"oidv6-{split}-annotations-vrd.csv"
        with path.open(encoding="utf-8", newline="") as file:
            for row in csv.DictReader(file):
                if (row["ImageID"] in poses and row["RelationshipLabel"] == "is"
                        and row["LabelName1"] in PEOPLE and row["LabelName2"] in ACTIONS):
                    actions[row["ImageID"]].append(ACTIONS[row["LabelName2"]])
    return {key: labels[0] for key, labels in actions.items() if len(labels) == 1}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, default=Path(".catalog-cache/photos.json"))
    parser.add_argument("--sources", type=Path, default=Path(".catalog-cache/sources"))
    parser.add_argument("--out", type=Path, default=Path(".catalog-cache/v2labels.json"))
    args = parser.parse_args()
    labels = extract(json.loads(args.catalog.read_text(encoding="utf-8")), args.sources)
    args.out.write_text(json.dumps(labels, sort_keys=True), encoding="utf-8")
    print(len(labels), dict(Counter(labels.values())))
