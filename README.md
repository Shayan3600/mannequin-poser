# Mannequin Poser

A creative 3D figure studio for shaping poses, composing cameras, and exploring related visual references.

## Status

This repository contains a functional local-first MVP with a production-shaped reference-search
boundary. The UI includes an articulated procedural mannequin, pose presets, accessible joint
controls, undo/redo, local project saving, PNG export, private in-tab image import, reference
pinning, Wikimedia Commons search, and an optional server-only Pexels adapter. A versioned 2D pose matcher
now projects the live mannequin view, extracts landmarks from private images in a reusable browser
worker, and ranks those images with aspect-correct direct and mirrored pose scores. The refreshed
quiet-atelier interface adds gesture previews, named camera views, focus mode, match meters, tactile
surfaces, and reduced-motion-aware interaction feedback while keeping the 3D stage dominant.

See [PRODUCT_CONCEPT.md](PRODUCT_CONCEPT.md) for the product vision,
[docs/IMAGE_SOURCING.md](docs/IMAGE_SOURCING.md) for the researched image-provider strategy, and
[docs/ART_DIRECTION.md](docs/ART_DIRECTION.md) for the interface and motion rationale. The complete
model walkthrough, local instructions, and deployment matrix are in
[docs/HOSTING.md](docs/HOSTING.md).

## Prerequisites

- Node.js 24 LTS
- npm 11
- A browser with WebGL support

The repository includes `.nvmrc` and `.node-version` files for compatible version managers.

## Quick start

```powershell
npm install
npm run dev:api
```

In a second terminal:

```powershell
npm run dev
```

Vite will print the local development URL. The API runs at `http://127.0.0.1:8787`. If the API is
not running, the browser deliberately falls back to direct Wikimedia Commons search.

`npm run dev` and `npm run build` first verify and prepare the pinned MediaPipe runtime and Full
Pose Landmarker model from checksum-verified inputs. The first local analysis in a tab lazily
loads about 20.5 MiB of uncompressed model and module-WASM assets from the app's own origin; merely
importing an image does not start inference.

Pexels is optional. Copy `.env.example` to `.env`, add a key obtained from Pexels, and restart the
API. The key stays on the server and must never use a `VITE_*` variable.

### Try pose matching

Drag a hand or foot ring to position it in the current camera plane. Orbit the view to adjust
depth, or use the joint sliders for precise edits. **Undo** reverses a whole drag. **Mirror pose**
reflects the figure. **Save** stores the pose, camera framing and pinned remote references locally.

Select **Left foot** or **Right foot** to plant that foot on the floor. Lock both feet and lower
**Hip height** to squat. The knees bend and the hips shift back while the soles stay in place.
Unlock a foot to drag it or edit that leg again. Saving preserves locks. Choosing a preset clears them.

With Automatic selected, leave the suggested text in place and choose **Find + rank** to compare
the figure with the [indexed photo library](docs/POSE_CATALOG.md). Move a limb or orbit the camera
to update the matches. Editing the query switches to web search.

Under **References → Image source**, choose **The Met · pose matches** and select **Match pose with
The Met** to compare your view with 297 reviewed artworks. Choose **The Met · live search** to
look up a subject or artist across the collection and scan the returned previews. Both modes
support pins and link to the museum record. See the [1,500-work comparison](docs/MET_PILOT_V2.md).

Import a JPEG, PNG, or WebP under Inspiration, then select **Analyze local poses**. MediaPipe runs in
a browser worker, compares up to three detected people with the mannequin's current camera
projection, and returns the closest match. The image stays in the active browser tab;
moving the mannequin or camera re-scores it without rerunning inference.

For the simplest hosted version, publish `dist` as a static site. It retains local pose analysis and
uses direct Wikimedia Commons fallback, but the optional Pexels adapter requires the Node API. See the
[hosting guide](docs/HOSTING.md) for exact requirements and production options.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run dev:api` | Start the reference API with file watching |
| `npm run start:api` | Start the reference API without file watching |
| `npm run prepare:mediapipe` | Verify and stage the pinned model and WASM assets |
| `npm run format` | Verify formatting |
| `npm run lint` | Run static lint rules |
| `npm run typecheck` | Run strict TypeScript checks |
| `npm test` | Run the test suite once |
| `npm run build` | Build the production bundle |
| `npm run check` | Run every local quality gate |

## Project structure

```text
src/
  app/                       Application entry and integration tests
  features/inspiration/      Reference client, direct fallback, and cards
  features/pose-analysis/    Local MediaPipe worker, client, landmark mapping, and protocol
  features/pose-matching/    Versioned canonical pose descriptors and scoring
  features/studio/           Studio UI, pose model, scene, and local services
  styles/                    Shared visual tokens and global styles
  test/                      Test environment setup
server/                      HTTP API and server-only provider adapters
shared/                      Browser/server reference contracts and query policy
.github/                     CI, dependency updates, and collaboration templates
docs/                        Architecture and GitHub setup guidance
tasks/                       Local planning and review notes
```

The application is organized by product feature. Add code to the nearest feature first; move it into a shared area only after more than one feature genuinely uses it.

## Product invariants

- Saved poses carry an explicit schema version.
- Image source, creator, license, and usage restrictions stay attached to every reference.
- User-uploaded references are private by default.
- Private image pixels and pose descriptors stay in the active browser tab and are never sent to
  the reference API.
- Provider credentials never enter browser bundles.
- Every provider fallback is visible to the user rather than silently changing sources.
- Accessibility includes keyboard and non-drag alternatives, not only visual contrast.
- Unimplemented prototype controls must be labeled or disabled rather than presented as working.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities through the private process in [SECURITY.md](SECURITY.md), not a public issue.

## License

No open-source license has been selected. All rights are reserved until the repository owner chooses and adds a license.
