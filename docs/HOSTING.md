# Running and Hosting Mannequin Poser

## What the model actually does

The mannequin is a procedural Three.js figure, not a generated image or language model. The machine
learning component is the pinned MediaPipe Pose Landmarker Full model. It runs when the user
selects **Find + rank** for web results or **Analyze local poses** for imported images.

The browser then:

1. Creates a Web Worker so inference does not block the studio controls.
2. Loads the same-origin MediaPipe WASM runtime and `pose_landmarker_full.task` model.
3. Verifies the model's exact size and SHA-256 before initialization.
4. Detects up to three people's 33 landmarks and maps each usable figure to the app's 13-joint
   skeleton.
5. Compares those 2D skeletons with the mannequin as seen through the current camera and keeps the
   best-matching figure from each image.
6. Ranks images by direct or mirrored geometric similarity, adjusted for coverage and confidence.

Only pose descriptors, model version, and inference time return from the worker. The imported
file is not uploaded to the reference API, saved to browser storage, or sent to an image provider.
Changing the mannequin pose or camera re-scores an analyzed image without rerunning the model.

## Play with it locally

Install Node.js 24 and npm 11, then run:

```powershell
npm install
npm run dev
```

Open the Local URL printed by Vite. The frontend can search The Met and Wikimedia Commons
directly. To exercise the full reference-provider boundary, start the API in another
terminal:

```powershell
npm run dev:api
```

In the studio:

1. Pick a preset or select joints and move the slider.
2. Use Front, 3/4, Side, drag, and zoom to compose the camera.
3. Under References, search public images or import one or more JPEG, PNG, or WebP images.
4. Select **Analyze local poses**. The first analysis downloads and initializes about 20.5 MiB of
   model and WASM data; later images reuse the same worker.
5. Change the mannequin or camera and watch the existing images re-rank immediately.
6. Save the project locally or export the current canvas as PNG.

For a production-like local check:

```powershell
npm run build
npm run preview
```

`vite preview` is only a local verification server, not a production host.

## Hosting modes

### Private static studio

This is the simplest useful deployment and the one configured in `.openai/hosting.json`. Publish the
complete `dist` directory. The mannequin, project saving, PNG export, private pose analysis, and
direct web search work entirely in the browser. Pexels is unavailable because a static site
cannot safely hold its API key.

The host must:

- serve `index.html`, `/assets/**`, `/reference-catalog/**` and `/vendor/mediapipe/**` from the same HTTPS origin;
- serve the content-addressed photo chunks as compressed JSON, keep the hashes required by
  cached clients, and check a complete photo search as well as the first results;
- return JavaScript for worker URLs instead of rewriting them to `index.html`;
- serve `.wasm` as `application/wasm` and the `.task` file as binary data;
- allow `worker-src 'self'` and WebAssembly execution if it applies a Content Security Policy; and
- avoid immutable caching for the stable model/WASM filenames until those filenames are versioned.

The prepared MediaPipe deployment directory is roughly 45 MiB because it includes browser-specific
WASM variants. A browser fetches only the compatible path during analysis.

### Full reference API

For optional Pexels search, deploy the static frontend and `server/server.ts` behind one public
origin. Route `/api/**` to the Node service and everything else to `dist`. Configure:

```dotenv
HOST=0.0.0.0
PORT=8787
PEXELS_API_KEY=your_server_only_key
ALLOWED_ORIGINS=https://your-domain.example
```

Keep `PEXELS_API_KEY` server-side. Never rename it to a `VITE_*` variable because Vite variables are
embedded into public browser code. A same-origin reverse proxy is preferred; a separate public API
origin would require an explicit frontend API-base configuration that this MVP does not yet expose.

### GitHub Pages or another static provider

Run `npm run build` and publish `dist`. For a project URL such as
`https://shayan3600.github.io/mannequin-poser/`, build with Vite's base path set to
`/mannequin-poser/`; root domains keep the default `/`. Ensure the host does not intercept the worker
or MediaPipe asset directories. Static hosting has the same feature set as the private static studio.

## Deployment smoke test

After publishing:

1. Confirm the mannequin appears and camera orbit works.
2. Import a rights-controlled human image and complete one analysis.
3. Confirm the browser successfully loads the worker, `.task`, and `.wasm` files from the deployed
   origin.
4. Change the pose and confirm the match score changes without another model request.
5. Search references and confirm the UI reports the provider or providers used.
6. Export a PNG and reload a saved local project.

See [Architecture](ARCHITECTURE.md) and [MediaPipe asset provenance](../third_party/mediapipe/README.md)
for the trust boundaries and pinned asset details.
