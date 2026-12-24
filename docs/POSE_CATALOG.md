# Indexed pose library

Automatic mode uses a static index of real photos for the current mannequin view. The index contains
credits, URLs, quantized 2D landmarks and six joint angles estimated from depth-aware landmarks. It
ships with the app and runs on the private static host.
The browser downloads only the displayed result photos. Typing a custom search or choosing a provider
keeps the existing live web search. The source card links to the original Flickr listing with the
recorded author and license. The original listing is the place to confirm rights before reuse.

## Why this approach

- **Live provider searches** work well for subject and mood. Large per-query scans would add latency
  and make pose search depend on thumbnail CORS and provider quotas.
- **Open Images plus offline landmark inference** works on the static host, includes per-photo
  source and author fields, and lets the studio compare every eligible figure per search. The
  starter bank covers everyday people and a range of sports, objects and settings. It inherits the
  biases of the source collection, alongside the limits of the pose detector.
- **Manually curated studio or user-owned photos** are the most useful next addition for missing
  angles and rare poses. Keep them in a separate manifest with rights and provenance. A small
  manually labeled evaluation set should be held out from the bank to measure ranking on those poses.

## Rebuild

Run `npm ci` and `npm run prepare:mediapipe` first. Use Python 3.13 with MediaPipe 0.10.32 and Pillow
12.1.1 in a local virtual environment. Install those tools with `python -m pip install
mediapipe==0.10.32 Pillow==12.1.1`.

Download the test split's [image metadata](https://storage.googleapis.com/openimages/2018_04/test/test-images-with-rotation.csv),
[boxes](https://storage.googleapis.com/openimages/v5/test-annotations-bbox.csv) and
[class map](https://storage.googleapis.com/openimages/v5/class-descriptions-boxable.csv) from the
[Open Images downloads](https://storage.googleapis.com/openimages/web/download_v7.html) into
`.catalog-cache/test-images.csv`, `.catalog-cache/test-boxes.csv`, and `.catalog-cache/classes.csv`.
Run `python scripts/build-pose-catalog.py --target 2000`. The job reads only selected images from
the [CVDF mirror](https://github.com/cvdfoundation/open-images-dataset) with bounded concurrency.
It resumes its local checkpoints and writes the catalog only once the target is met.

The builder samples untruncated people, checks every record for a source URL, non-empty creator and
a CC BY 2.0 license in the source metadata, and retains only photos with landmarks for at least 11
of 13 joints, including a wrist and ankle. It removes repeated URLs and image fingerprints and caps
each photographer's contribution. It stores no photo pixels or facial identifiers. Only the
generated index in `public/reference-catalog/` ships. Source metadata and checkpoints stay local.
The extra angle measurements compare elbow flexion, knee flexion and thigh direction relative to
the torso. The app combines them with the on-screen match when enough estimated angles are reliable.
For clearly seated poses, a chair or bench tag or a seated caption helps break close calls with
crouching or jumping figures. The card percentage continues to show geometric pose similarity.

Open Images documents that its image-license claims are historical metadata without a warranty.
Per-photo credit and links travel with the image. See the [Open Images license and dataset
citation](https://storage.googleapis.com/openimages/web/factsfigures_v7.html#licenses) and
Kuznetsova et al., *The Open Images Dataset V4*, IJCV 2020.

## Evaluate future changes

For a labeled set, use held-out figures spanning neutral standing, weight shifts, seated, raised
arm, cross-body, crouched and moving poses across front, side and three-quarter views. Label each
candidate at least as close, partial, or wrong for the query. Compare Precision@10 and the fraction
of queries with a close match in the first five results. Keep standing and unusual gestures in
separate slices so common upright photos cannot mask a regression on harder poses.
