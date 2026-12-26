# Mannequin Poser

Pose a 3D figure, line up your drawing angle, and find photos or artwork with a similar pose.

<!-- Introduction -->

<!--
## Why I built it

-->

## Try it in one minute

1. Choose **Reaching** in the **Pose Library**. Drag a hand ring to change the gesture.
2. Switch from **Front** to **3/4**. Watch the small figure under **References → Match this view** to see which joints the matcher can see.
3. Under **Image source**, select **The Met · pose matches**, then **Match pose with The Met**.
4. Drag the background to orbit the figure. The results update as the silhouette changes. Pin a reference and open its museum record.
5. Name the project and choose **Save** to keep editing later. **Export PNG** downloads the current canvas without the surrounding panels.

## Features

### Pose the mannequin

- **Four illustrated presets** give you a starting point for a gesture. Choose Neutral, Contrapposto, Seated, or Reaching.
- **Direct manipulation** lets you drag a hand or foot in the plane of the camera. Inverse kinematics adjusts the connected joints within their rotation limits. Orbit and drag again to change depth.
- **Ten body controls** cover the torso, head, and both shoulders, elbows, hips, and knees. Select a joint and use the keyboard-accessible sliders to fine-tune its angles in degrees.
- **Reset joint** clears the selected rotation. **Mirror pose** reflects the whole figure. **Undo** and **Redo** treat a continuous drag as one edit.

### Plant the feet

Lock **Left foot**, **Right foot**, or both to keep the soles on the floor. For a squat, lock both
feet and lower **Hip height**. The knees bend, the hips move back, and the torso leans forward.
The height slider limits the motion to what the legs can reach. Ground constraints also keep
unlocked feet from passing through the floor.

Unlock a foot before dragging it or editing that leg. Saving preserves the locks. Choosing a
new preset clears them.

### Frame the view

- Choose **Front**, **3/4**, or **Side** for a repeatable angle. Drag the background for free orbit and scroll to zoom.
- Choose **Focus view** to expand the stage and **Panels** to return. On phones, switch between **Poses**, **Joints**, and **References** while the figure stays in view.
- The studio respects reduced-motion preferences and announces save and analysis status to screen readers.

### Find and keep references

| Source | How to use it |
| --- | --- |
| **Automatic** | Keep the suggested terms and select **Find matches** to rank [2,000 Open Images photos](docs/POSE_CATALOG.md) by pose. Edit the terms to search the web. |
| **The Met · pose matches** | Compare your camera view with 297 reviewed Open Access artworks. Moving the figure or camera reranks them locally. |
| **The Met · live search** | Enter an artwork, artist, or subject. **Search The Met** fetches collection records and scans their previews for poses. |
| **Wikimedia Commons** | Search by keyword and follow each result to its original file page and licensing details. |
| **Pexels** | Search photographs through the optional Node API. This source requires a server-side key. |
| **Your images** | Import up to 12 JPEG, PNG, or WebP files per tab, up to 25 MB each. Read the metrics notice and select **Analyze local poses**. |

Use **Match range** to move from **Closer poses** through **Balanced matches** to **Broad inspiration**.
For indexed searches, a broader range brings more creators into the first results.
Use **Show more matches** to browse further. Live searches can also show keyword results when a preview cannot be scored.
The panel reports which provider supplied the results and when a fallback was used.

**Pin** keeps a reference in view across searches. Select **Pinned** to remove it. Cards show the
match score when available, creator, license, and source link. Museum cards also include object type,
date, and medium when available.

## How pose matching works

The camera is part of the query. A bent arm can look straight when viewed end-on, so rotating
the camera can change the best match even if no joint moves.

1. **Project the mannequin.** The studio maps 13 landmarks into the current view, from the head to the ankles. It accounts for the viewport aspect ratio, centers the pose at the hips, and scales it using torso length and shoulder width.
2. **Read or detect reference poses.** Indexed entries already contain joint coordinates and visibility scores. For private files and supported web previews, a browser worker runs MediaPipe Pose Landmarker and compares up to three detected people. The closest pose represents that image.
3. **Compare the geometry.** The matcher checks both direct and mirrored poses. It weighs shared landmarks, limb directions, joint bends, and depth angles when both poses supply them. The 2D Met index also uses torso inclination, knee and ankle heights, and how far the ankles sit below the knees.
4. **Rank the results.** The percentage combines geometric similarity with the number and reliability of comparable joints. A mirrored match is labeled. Moving the mannequin or camera reuses the extracted poses without running detection again.

A percentage measures visual similarity in this view. It cannot establish the subject’s exact 3D
pose. Cropping, overlapping limbs, loose clothing, and foreshortening can hide joints. If a match
looks wrong, zoom out to include the whole figure or try a second angle.

## Storage and privacy

| Data | Where it lives |
| --- | --- |
| Editable project | **Save** writes one versioned draft to browser local storage, including the title, pose, foot locks, camera framing, and public pins. Saving replaces the previous draft. Clearing site data removes it. |
| Photo and artwork indexes | [Static JSON files](public/reference-catalog) store pose data, IDs, credits, and image URLs. The browser requests pictures from their hosts as it displays results. |
| Public pins | The saved draft keeps links and attribution. Both Met modes use the same museum object ID, so a work has the same identity in either search. The original image must remain available at its source. |
| Private imports | Image pixels, extracted poses, and private pins stay in the active tab. Reloading or closing it clears them. The reference API never receives these files or poses. |
| PNG export | A downloaded rendering of the canvas. Reopen the saved browser draft to edit joint angles. |

Importing a file does not start analysis. Selecting **Analyze** accepts the in-app notice about
MediaPipe sending operational metrics to Google. See the [privacy details](https://policies.google.com/privacy).
Live searches send search terms to the selected service, directly or through the reference API.

## The Met pilot

The second pass used the same 1,500 museum object IDs as the first. The offline builder uses
YOLOX to locate figures and RTMPose to estimate joints. It checks mirrored predictions and tries
quarter turns for wide crops and reclining works. Eight of the 21 retained reclining works used
a rotated prediction.

| Works retained after review | First pass | Second pass |
| --- | ---: | ---: |
| Kneeling, crouching, or squatting | 6 | 33 |
| Reclining | 4 | 21 |
| All sampling groups | 147 | 297 |

Sculptures face stricter joint and proportion checks. The longest reported dimension must be at
least 25 cm, so a low reclining sculpture can qualify. Visual review reduced the final sculpture
selection to 16. Live search screens size and type and skips rejected pilot sculptures. Works
outside the pilot may still be stylized.

**Retrieval quality** was checked separately. For the same 44 original queries, the first result
shared the query’s title category in 31 cases, up from 29. Standing fell from 24/25 to 19/25.
Kneeling rose from 0/4 to 2/4 and reclining from 0/4 to 3/4. The small samples and approximate
title labels limit what these numbers say about joint accuracy.

See the [comparison and rebuild instructions](docs/MET_PILOT_V2.md) and [per-object audit](docs/met-pilot-v2.csv).

## Run locally

Use **Node.js 24**, **npm 11**, and a browser with WebGL support. Version managers can use
`.nvmrc` or `.node-version`.

```sh
git clone https://github.com/Shayan3600/mannequin-poser.git
cd mannequin-poser
npm ci
npm run dev
```

Open the URL Vite prints. The frontend supports posing, both indexes, private analysis, and
direct searches of Wikimedia Commons and The Met. Python is only needed to rebuild the indexes.

The development and build commands prepare the pinned MediaPipe runtime and verify the model
checksum. The first run needs network access if the model is missing. The first analysis in a tab
loads about 20.5 MiB of uncompressed model and WebAssembly assets from the app’s own origin.

### Optional reference API

Run `npm run dev:api` in a second terminal. The API listens at `http://127.0.0.1:8787` by default.
To enable Pexels, copy [.env.example](.env.example) to `.env`, set `PEXELS_API_KEY`, and restart
the API. Keep the key server-side and never give it a `VITE_` prefix.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Check that the API is running. |
| `GET /api/references/providers` | Check provider availability and whether Pexels is configured. |
| `GET /api/references/search?provider=met&q=seated` | Try a live museum search. |

Use `HOST`, `PORT`, `ALLOWED_ORIGINS`, and `PROVIDER_TIMEOUT_MS` to customize the API.
If public thumbnails fail to load, check the original source link. A host can allow an image
to display while blocking the browser from reading its pixels for pose analysis.

## Development

The frontend uses React, TypeScript, and Vite. Three.js, React Three Fiber, and Drei render
the procedural mannequin. The optional Node service handles provider requests. The Met builder
uses Python and ONNX Runtime offline.

| Area | Responsibility |
| --- | --- |
| [Studio](src/features/studio) | Pose state, joint constraints, inverse kinematics, camera, history, saves, and export |
| [References](src/features/inspiration) | Catalog loading, provider selection, ranking, and cards |
| [Pose analysis](src/features/pose-analysis) | MediaPipe worker, image decoding, and landmark mapping |
| [Pose matching](src/features/pose-matching) | Normalized descriptors, mirroring, and similarity scores |
| [Server](server) and [shared code](shared) | HTTP routes, provider adapters, data contracts, and search rules |
| [Scripts](scripts) | Model preparation, catalog builders, and offline checks |

### Tests and builds

| Command | Purpose |
| --- | --- |
| `npm run check` | Run Biome, TypeScript checks, Vitest, and the production build |
| `npm run format`, `npm run lint`, `npm run typecheck` | Check formatting, lint rules, or types individually |
| `npm test`, `npm run test:watch` | Run the test suite once or watch for changes |
| `npm run prepare:mediapipe` | Verify and stage the browser model and WebAssembly assets |
| `npm run build`, `npm run preview` | Build the production frontend and preview it locally |
| `python -m unittest discover -s scripts` | Run the separate Python tests after installing the [Met builder dependencies](docs/MET_PILOT_V2.md#reproduce) |

### Deployment

Publish `dist/` on a static host for the browser-only setup. Serve the worker, WebAssembly,
and model files at their original paths. For Pexels or a shared API, run `npm run start:api`
and route `/api/` requests to the Node service. See the [hosting guide](docs/HOSTING.md).

Further reading includes the [architecture](docs/ARCHITECTURE.md), [image sourcing](docs/IMAGE_SOURCING.md),
[art direction](docs/ART_DIRECTION.md), and [product concept](PRODUCT_CONCEPT.md).

<!--
## Roadmap

-->

## Contributing and security

Read the [contribution guide](CONTRIBUTING.md) before opening a pull request.
Report vulnerabilities through the private process in [SECURITY.md](SECURITY.md).

## License and credits

The project uses the MIT license. Reference images, fonts, and models retain their own terms.
The Met catalog uses Open Access works marked CC0. Check the creator, license, and original
source linked on each card before reusing an image.
