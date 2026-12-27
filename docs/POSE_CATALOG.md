# Photo library

The app downloads a local search index when an artist requests matches. It ranks the pose projected by the current camera, compares both orientations and chooses one person per picture. The photos themselves stay with their hosts. The saved draft keeps credits and links for public pins.

## What ships

- A compact [manifest](../src/features/inspiration/photoManifest.json) lists six content-addressed JSON files. A seeded shuffle spreads the splits across them. The first 1,500 photos are searchable while the remaining chunks load. The grid refreshes once at completion. A failed transfer preserves complete, validated chunks and offers Retry. Browsers that block the worker can still search the first chunk.
- Each row stores the source split and ID, original listing, title, author, available thumbnail and creator links, coarse object tags and up to two pose descriptors. Each descriptor has 13 normalized points, visibilities, six depth-based angles where available, and the original scale and center for framing a person. No reference photo pixels, cropped faces or inferred identities ship.
- The browser worker verifies structure, counts and source uniqueness. The offline verifier additionally checks each file’s SHA-256 prefix, expected shape and credit fields. The manifest is replaced only after the requested checks pass. Keep prior hashes available when serving an older app shell from cache.
- The earlier [2,000-row catalog](benchmarks/open-images-v1.json) is retained only for comparisons. Existing pins refer to image IDs and URLs, independent of whether an image made the new selection.

## Source and limitations

The records come from [Open Images](https://storage.googleapis.com/openimages/web/download_v7.html), with images obtained for local detection from the [CVDF mirror](https://github.com/cvdfoundation/open-images-dataset). See Kuznetsova et al., *The Open Images Dataset V4*, IJCV 2020. Only records with a [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) photo license in the historical metadata and a known zero rotation are eligible. Open Images publishes the annotations under CC BY 4.0. See the [license and attribution notes](https://storage.googleapis.com/openimages/web/factsfigures_v7.html#licenses) and [rotation advisory](https://storage.googleapis.com/openimages/web/2018-05-17-rotation-information.html). The historical record cannot guarantee current rights or availability. Check the creator and source listing on each card before reuse.

The selector samples full-person boxes, seated contexts, sports, motion and everyday scenes. Only training actions affect inclusion. Test and validation action labels stay out of the product and guide offline evaluation. Filtering limits repeated creators and noisy, truncated or tiny subjects. It does not establish a person's age, certify image suitability or eliminate all near-duplicate shots. The detector and collection both have biases. Extreme foreshortening, reclining people, overlap and unusual camera angles remain challenging. A match percentage measures available geometry, not a probability of correctness.

## Rebuild on a workstation

Use Node 24 and npm 11. Run `npm ci` and `npm run prepare:mediapipe`. Prepare a separate Python 3.13 environment with `python -m pip install mediapipe==0.10.32 Pillow==12.1.1`. The Met build has its [own dependencies](MET_PILOT_V2.md#reproduce).

From the [Open Images downloads](https://storage.googleapis.com/openimages/web/download_v7.html) place the boxable classes, boxes, image metadata with rotation and relationship annotations under `.catalog-cache/sources/`. Use the following local names. Keep the original CSV contents and headers.

| File | Data |
| --- | --- |
| `classes.csv` | Boxable class descriptions |
| `{split}-images.csv` | Image IDs, orientation, source URLs, digest, author, title and license |
| `{split}-boxes.csv` | Bounding boxes and flags |
| `oidv6-{split}-annotations-vrd.csv` | Visual relationships, including the action of the person |

Substitute `train`, `test` and `validation` for `{split}`. Selection scans the CSV files locally. Detection uses network and CPU for several hours and can transfer more than 12 GB. Set a suitable limit for your connection. Keep one writer per cache. A hard attempt cap or a batch reaching the byte limit stops the job and preserves any previous output.

```sh
python scripts/select_pose_photos.py
python scripts/build-pose-catalog.py --workers 3 --rate 1.65 --target 18000 --budget 45000 --max-gb 15
python scripts/package_pose_photos.py --verify-sources .catalog-cache/sources
python scripts/package_pose_photos.py --check
python scripts/pose_action_labels.py
```

Selection uses fixed seeds. Host failures, changed source metadata and different inference libraries can change membership. Place a `pause-index` file in the cache to stop at the next batch. Remove only that flag to continue. Resume with the same candidate list. The cache records failed attempts as well as detections. A rate-limit response or repeated remote failures stops the current batch. Wait for service recovery. The `--offline` option rebuilds from accumulated detections without contacting the mirror. Only package the completed bank.

Acceptance requires shoulder and hip anchors, a wrist, an ankle, at least 11 reliable points out of 13, and a visible span of at least a quarter of an image dimension. The builder deduplicates landing URL, source digest, image digest and fingerprint, and limits each creator to 24 photos. A title screen and box flags reduce some inappropriate or non-person results. The packager decodes HTML entities once and checks selected metadata against the original CSV files when requested.

Keep the new manifest and its exact filenames together. Archive unreferenced test shards outside `public/` before building. The offline unit suite uses synthetic fixtures and makes no requests. Run `python scripts/test_pose_catalog.py`. For ranking and real-photo checks, see the [audit and reproduction guide](REFERENCE_STUDIO_AUDIT.md).
