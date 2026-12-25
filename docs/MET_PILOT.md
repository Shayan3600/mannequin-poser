# The Met reference pilot, original baseline

The [current index and comparison](MET_PILOT_V2.md) reuse the same 1,500 museum IDs.
The original index is archived as `docs/met-v1.json`.

## Using the two modes

**The Met · pose matches** loads `public/reference-catalog/met-v1.json` on demand.
The browser ranks artworks against the camera projection, including mirrored comparisons.
Changing the pose or camera updates the results locally. Image requests go to The Met.
Automatic mode still uses the separate 2,000-photo library.

**The Met · live search** searches the [Collection API](https://metmuseum.github.io/) for
the entered text. The Node endpoint accepts `provider=met`. On a static host the browser
can query The Met directly. The first page supplies up to 48 candidate IDs, with five
concurrent object workers and a 40 ms gap between request starts per process. The adapter
returns up to 18 works, including partial batches at timeout. It checks each object ID,
public-domain flag and both image URLs. The browser scans previews using MediaPipe and
keeps keyword-only results when no pose can be scored. A Met request stays on The Met.

Both modes use the same `met-<objectID>` identifier. Saving a pin keeps metadata, image
links, credit, and the museum record locally. The index includes coordinates, visibility
and joint angles. Neither the repository nor the saved project contains the image files.
See [The Met's Open Access policy](https://www.metmuseum.org/hubs/open-access).

## Sampling and detection

The pilot sampled public-domain candidates by title from the museum CSV, alternating
between six shuffled groups. The sample favors figurative objects. Title screening is
imperfect and the proportions need not represent the whole collection. API checks and
title filtering removed unrelated objects such as standing cups. The final sample
excluded 59 title matches and three repeated primary image URLs before counting 1,500
distinct images. The [audit](met-pilot.csv) lists each museum ID, group and outcome.

| Title group | Analyzed | In final index |
| --- | ---: | ---: |
| Standing | 238 | 25 |
| Seated or sitting | 277 | 11 |
| Kneeling, crouching or squatting | 280 | 6 |
| Reclining | 163 | 4 |
| Movement | 273 | 47 |
| Figure studies and statuettes | 269 | 54 |
| Total | 1,500 | 147 |

MediaPipe found no pose in 1,200 images. Another 143 failed the photo library's visibility
and scale checks. The 157 passing works (10.5%) had at least 11 of 13 reliable landmarks,
both shoulders and hips, at least one wrist and at least one ankle. Visual comparison of
the thumbnails with the skeletons removed ten suspect records, including an inverted
figure and a hat mistaken for a raised hand. The final yield was **147 of 1,500 (9.8%)**.
The review was a screen for obvious errors. Remaining landmarks can still be wrong.

## Retrieval check

We used each single-pose work whose title unambiguously named one of four categories as
a query against the other labeled works. The test disables the seated title bonus.
Titles provide approximate labels only. A match here means the two titles share a broad
category. This test does not measure exact joint accuracy or the probability that a
mannequin result is correct.

| Category | Queries | Same category first | Same category in top five slots |
| --- | ---: | ---: | ---: |
| Standing | 25 | 24 | 106 / 125 |
| Seated | 11 | 5 | 21 / 55 |
| Reclining | 4 | 0 | 1 / 20 |
| Kneeling | 4 | 0 | 1 / 20 |
| Total | 44 | 29 | 129 / 220 |

The first hit agreed in 65.9% of cases. A uniformly random other work from the same
labeled pool would agree 38.8% of the time, accounting for category imbalance. Before
manual exclusions the first hit agreed for 28 of 50 queries. The pool changed, so these
two rates cannot isolate the effect of curation. Standing dominates both sets. Each
kneeling or reclining query had only three possible peers in its category.

The studio also showed an arm with missing landmarks ranking high for the reaching preset.
The scorer now compares visible wrist elevation above each shoulder so a missing wrist
cannot hide this mismatch. A sensible next experiment is to collect more profile,
kneeling and reclining examples and label a separate mannequin-to-artwork evaluation
set by hand, including arm directions and camera angles.

## Rebuild and check

1. Run `npm ci` and `npm run prepare:mediapipe`. Use Python 3.13 with
   `python -m pip install mediapipe==0.10.32 Pillow==12.1.1 requests==2.34.2`.
2. Save the [official CSV](https://media.githubusercontent.com/media/metmuseum/openaccess/master/MetObjects.csv)
   at `.catalog-cache/MetObjects.csv`. The pilot CSV SHA-256 was
   `80a36c9f1ee744fcfa243f2a5ba01fdadad9e1525800e4496015650df1a65189`.
3. Run `python scripts/build-met-catalog.py --target 1500 --workers 8`. This command
   resumes cached metadata and detections under `.catalog-cache/`. Use a fresh work
   directory with `--work` to refresh the input records. The API and CSV can change.
4. Review the resulting `.catalog-cache/met-audit.csv` and the reviewed exclusions in
   the builder before replacing `docs/met-pilot.csv`. Commit the audit and index together.
5. Set `MET_REPORT=1` in the environment and run
   `npm test -- src/features/inspiration/metPilot.test.ts --reporter=verbose --silent=false`
   for per-category counts. The test also verifies that indexed IDs and the audit agree.
