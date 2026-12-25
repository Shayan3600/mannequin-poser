# The Met pose catalog, second pass

**297 of 1,500 artworks** passed detection and review, up from 147. The [audit](met-pilot-v2.csv)
keeps the [original IDs, sampling groups and outcomes](met-pilot.csv) in order. All 1,500
object records and primary previews were fetched again. The museum can update these files
between runs. No substitute objects were sampled. Of the original 147 works, 49 remain.
The new index adds 248 and drops 98.

| Original sampling group | Works | Original index | Revised index |
| --- | ---: | ---: | ---: |
| Standing | 238 | 25 | 80 |
| Seated or sitting | 277 | 11 | 61 |
| Kneeling, crouching or squatting | 280 | 6 | 33 |
| Reclining | 163 | 4 | 21 |
| Movement | 273 | 47 | 93 |
| Studies and statuettes | 269 | 54 | 9 |
| Total | 1,500 | 147 (9.8%) | 297 (19.8%) |

These counts measure coverage. Sampling groups come from titles. A drawing may have
multiple figures or a different subject on the reverse. The stricter sculpture screen
particularly affected studies and statuettes.

## How matching changed

The offline builder runs the HumanArt YOLOX-m detector, then RTMPose-m body7 on up to three
large person regions. It tries the entire image if detection returns no boxes. Each region
gets a reflected pass with left and right landmarks restored. Disagreement reduces joint
confidence. Wide crops and the reclining sample also get both quarter turns. Coordinates
return to the original image before scoring. Eight of the 21 selected reclining works used
a rotated prediction. This count records the winning view, not a controlled estimate of
the gain from rotation alone.

The exporter retains the strongest passing person per image. It requires 11 of 13 reliable
anchors, including the head, shoulders, hips, a wrist and an ankle. It rejects tiny projections
and unstable poses. Coordinates are hip-centered and scaled in the image plane. There are
no estimated depth angles in this catalog. For these 2D Met entries the ranker also compares
shoulder displacement from the hip center, projected knee and ankle heights, and how far
the ankles sit below the knees. These signals help separate folded legs from extended legs.

The studio fetches [the index](../public/reference-catalog/met-v2.json) on demand and reranks
it on the device when the camera or mannequin moves. Each entry stores a Met object ID,
attribution, URLs and a pose. Image pixels come directly from The Met. Pins keep using the
same object IDs. Model weights and working previews stay outside Git.

## Sculpture and visual checks

Of the 1,500 works, 687 failed the pose gates. The sculpture screen then excluded 194
miniatures and two objects missing metric dimensions. The remaining 617 thumbnail and
skeleton pairs were visually screened. The [review file](../scripts/met-review.csv)
excludes 114 for joint issues, 109 for subject selection, 70 for stylization or unsuitable
proportions, 26 incomplete figures and one nonhuman subject. This review can miss errors
in hands, overlapping limbs, small figures and drapery.

The metadata heuristic flagged 620 possible sculptures. The original catalog contained
92 of them. The revised one contains 16. Sculpture checks require a person box, stronger
confidence, both knees and ankles, plausible head and leg proportions, and a longest
reported dimension of at least 25 cm. This cutoff is a curation choice. A long reclining
work can pass even if its height is small. Bases and mounts can distort measurements.
No culture or geographic origin is used as a filter.

**The Met · live search** still uses MediaPipe in the browser. The shared search adapter
screens object type and size and skips all 604 rejected sculpture IDs from this cohort.
A new sculpture outside the pilot has no prior visual review and may still be stylized.
Live keyword matches may lack a reliable pose. For screened references use **The Met · pose matches**.

## Retrieval on the same queries

The [original 44 queries](met-v1.json) retain their original pose vectors. For each query,
we removed that object ID from the candidate pool. We compared only single-pose works with
one explicit title category, with the seated title bonus disabled. The original gallery
had 44 eligible entries and the revised gallery had 181. A hit means the title category
agrees. The top-five columns count queries with at least one hit.

| Query category | Queries | First before | First after | Top five before | Top five after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standing | 25 | 24 | 19 | 25 | 21 |
| Seated | 11 | 5 | 7 | 9 | 10 |
| Reclining | 4 | 0 | 3 | 1 | 4 |
| Kneeling | 4 | 0 | 2 | 1 | 3 |
| All | 44 | 29 | 31 | 36 | 38 |

First-result agreement moved from 65.9% to 70.5%. Matching slots across the top five
rose from 129 to 144 out of 220. Standing regressed. The original pool was dominated by
standing works, and some old queries are sculptures now excluded. Gallery composition,
curation, detector and ranking changed together. Four queries per difficult category
give a directional signal only. These checks informed development and use approximate
labels. They cannot establish joint localization accuracy or a general success rate.

Repeating leave-one-out retrieval entirely within the revised gallery gives 74/80 standing,
39/58 seated, 14/18 reclining and 14/25 kneeling first hits. This separate check changes
the queries too. Two synthetic profile smoke tests also check the full 297-work index.
The next useful evaluation is a held-out set of mannequin camera views with human judgments
of limb placement and direction, especially for standing and half-kneeling.

## Reproduce

Use Python 3.13 in a fresh environment and run from the repository root. Install RTMLib
separately because the contrib OpenCV wheel already supplies cv2. Model downloads from
[OpenMMLab](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose) are checksum
verified. See [RTMLib](https://github.com/Tau-J/rtmlib) and
[The Met Collection API](https://metmuseum.github.io/).

```sh
python -m pip install -r scripts/requirements-met.txt
python -m pip install --no-deps rtmlib==0.0.16
python -m unittest discover -s scripts
python scripts/met_images.py
python scripts/met_detect.py
python scripts/index_met.py --preview
python scripts/index_met.py
```

The ignored `.catalog-cache/met-thumbs` and `.catalog-cache/met-rtm-v2` directories
support resuming downloads and inference. Start with fresh directories when changing inputs
or detector settings. Preview writes `.catalog-cache/review.json` with candidate IDs,
visibility and joint locations in image-height units. Check those against the cached
previews before updating review decisions. The final command writes the audit, index and
live exclusions. Commit them together.

After `npm ci`, set `MET_REPORT=1` and run
`npm test -- src/features/inspiration/metPilot.test.ts --reporter=verbose --silent=false`.
See the [original pilot](MET_PILOT.md) for the sampling procedure.
