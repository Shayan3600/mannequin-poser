# Mannequin Poser

Pose a 3D figure, line up your drawing angle, and find photos or artwork with a similar pose.

## Using the studio

Pick a starting pose in **Pose Library**, then drag the rings on the hands and feet. Select a joint
for finer adjustments. Drag the background to orbit the figure or use **Front**, **3/4** and **Side**.
The small figure in **References** shows the joint positions the matcher sees.

On a phone, switch between **Poses**, **Joints** and **References** while the figure stays in view.
**Focus view** expands the stage. Choose **Panels** to return.

**Save** keeps one draft in this browser, including the pose, foot locks, camera and pinned public
references. **Export PNG** downloads the current canvas without the surrounding controls. Private
imports stay in the current tab, even when pinned.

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
not running, the photo and Met indexes still work. The browser can also search Wikimedia Commons
and The Met directly.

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

With **Automatic** selected, leave the suggested text in place and choose **Find matches** to compare
the figure with [2,000 indexed photos](docs/POSE_CATALOG.md). Move a limb or orbit the camera
to update the matches. Editing the query switches to web search.

Under **References → Image source**, choose **The Met · pose matches** and select **Match pose with
The Met** to compare your view with 297 reviewed artworks. Choose **The Met · live search** to
look up a subject or artist across the collection and scan the returned previews. Both modes
support pins and link to the museum record. See the [1,500-work comparison](docs/MET_PILOT_V2.md).

Under **References**, import up to 12 JPEG, PNG or WebP files, each up to 25 MB. Read the metrics
notice and select **Analyze local pose** or **Analyze local poses**. MediaPipe runs in
a browser worker, compares up to three detected people with the mannequin's current camera
projection, and returns the closest match. Moving the mannequin or camera re-scores the image without rerunning inference.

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

The application is organized by product feature. Keep code in the nearest feature until multiple features use it.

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
MIT
