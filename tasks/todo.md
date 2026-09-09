# Mannequin Poser App Concept

- [x] Define the audience, core problem, and product promise.
- [x] Map the end-to-end creative workflow and information architecture.
- [x] Specify the 3D posing interactions, controls, and accessibility behavior.
- [x] Specify pose-matched image discovery, ranking, provenance, and safety.
- [x] Define supporting creative tools, project organization, and sharing.
- [x] Outline the technical architecture, core data model, and MVP phases.
- [x] Review the concept for simplicity, feasibility, and creative usefulness.

## Review

The concept keeps the first release focused on a dependable single-figure creative loop: pose, compose, discover, compare, save, and export. Advanced matching, multi-person scenes, detailed hands/faces, animation, clothing simulation, and social features are explicitly deferred. The image system distinguishes physical similarity from creative complement, preserves provenance, and gives users control over privacy and recommendation breadth.

## GitHub Project Foundation

- [x] Confirm the local Git, Node, and package-manager baseline.
- [x] Establish a minimal React and TypeScript application structure.
- [x] Add formatting, linting, type-checking, and test configuration.
- [x] Add GitHub Actions continuous integration.
- [x] Add pull-request, issue, ownership, security, and dependency templates.
- [x] Document setup, architecture, workflow, and contribution expectations.
- [x] Install dependencies and run all available validation commands.
- [x] Review the final tree and record setup results.

## GitHub Foundation Review

The repository now uses the `main` branch and includes a Node 24/npm React, TypeScript, Vite, React Three Fiber, Vitest, and Biome baseline. The starter UI provides a responsive studio shell and a working orbitable 3D mannequin without claiming that pose editing, saving, export, or image retrieval already exist. GitHub CI, Dependabot, issue forms, a pull-request template, security guidance, contribution rules, architecture notes, and remote-setup instructions are present. `npm run check` passes formatting, linting, strict type-checking, three UI tests, and a production build. Browser QA confirmed the mannequin renders and that pose selection and the inspiration-breadth control update correctly. The production bundle emits a non-blocking size warning because the initial 3D libraries are substantial; code splitting should be addressed when the studio feature grows.

## GitHub Publication

- [x] Verify the target repository, private visibility, permissions, and empty state.
- [x] Replace repository-specific ownership and security-link placeholders.
- [x] Configure the repository-local Git author and create the initial commit.
- [x] Connect `origin` and publish `main` without overwriting remote work.
- [x] Verify the published branch and foundation files through GitHub.

## Publication Review

The connected GitHub account confirmed that `Shayan3600/mannequin-poser` was private, empty, and writable before publication. The 44-file framework was published to `main`; every uploaded blob matched its local Git object hash, and the complete remote tree hash matched the local tree exactly. GitHub readback confirmed the README and CODEOWNERS content on `main`. The local HTTPS credential manager is not authenticated for this private repository, so initial publication used the connected GitHub account; authenticate local Git before the next CLI pull or push.

## MVP Vertical Slice

- [x] Research durable image sources, Pinterest access, licensing, and pose-estimation options.
- [x] Record the image-source decision and production architecture.
- [x] Replace decorative inspiration placeholders with a typed provider and live open-image search.
- [x] Add private local reference import, attribution, license display, and pinning.
- [x] Make pose presets visibly drive the 3D mannequin and add useful pose controls.
- [x] Connect undo, redo, local pose saving, and PNG export.
- [x] Expand automated tests for the new creative workflow.
- [x] Run the full quality gate and visually verify the MVP slice.

## MVP Vertical Slice Review

The prototype now supports a complete local-first creative loop: choose one of four articulated
pose presets, select and rotate ten body parts, undo or redo edits, rename and save a versioned
local project, export the WebGL canvas as PNG, search Openverse deliberately, inspect attribution
and license links, pin web references, and import session-only private images without uploading or
persisting their object URLs. The image provider is isolated behind typed normalization so a
server-backed Pexels adapter can be added without changing the studio UI. Pinterest is reserved for
an optional OAuth, live-read integration rather than scraping.

Browser acceptance testing verified visible pose changes, direct joint editing, undo, a real
Openverse search, resilient fallback from a failed Openverse thumbnail proxy to its source image,
pinning, save/reload restoration, PNG export, and a 390px responsive layout with no page-level
horizontal overflow. `npm run check` passes Biome, strict TypeScript, 18 tests across 8 files, and a
production build. The remaining build warning is the known 1.11 MB Three.js bundle; route-level
lazy loading is the next performance task, alongside MediaPipe pose descriptors and a backend
provider/cache layer.

## Production Provider and Pose-Matching Slice

Assumptions and boundaries:

- "Steps 1–4" means retain Openverse, add a server-side Pexels path, begin on-device pose
  descriptors for private images, and leave Pinterest behind an OAuth-only integration seam.
- The app must remain useful with no paid credentials: Openverse and private local references are
  the fallback path.
- No private image may leave the browser in this slice. Pexels keys must never enter client code.

- [x] Preserve the completed local-first MVP in a focused commit and create a `codex/` feature branch.
- [x] Define and test a normalized backend reference-search contract with bounded inputs and errors.
- [x] Implement Openverse and optional Pexels server adapters with timeouts, attribution, and rate metadata.
- [x] Route the studio through the backend while retaining a deliberate no-server Openverse fallback.
- [x] Add a provider selector and truthful availability/provenance states without expanding the UI unnecessarily.
- [x] Add a versioned canonical pose descriptor and deterministic exact scoring for owned images.
- [x] Add a lazy browser-worker MediaPipe boundary that fails clearly when model assets are unavailable.
- [x] Record the Pinterest OAuth contract and keep scraping, caching, and pose indexing out of scope.
- [x] Expand unit and integration coverage, including provider failures and descriptor invariants.
- [x] Run full automated and browser acceptance checks, review the diff, commit, and push the feature branch.

## Production Provider and Pose-Matching Review

The feature branch now contains a stateless Node reference API with bounded inputs, local-origin
CORS, upstream timeouts, server-only credentials, `Cache-Control: no-store`, normalized Openverse
and optional Pexels adapters, transparent one-time fallback, and Pexels quota metadata. The studio
uses the API first but can still search Openverse directly when the API or its gateway is offline.
No provider image binaries are proxied, cached, or indexed.

The pose work establishes one independently versioned 13-joint descriptor, torso normalization,
visibility-aware exact scoring, mirroring, and a lazy Web Worker handshake. The worker reports that
MediaPipe assets are unavailable and receives no image bytes; installing a pinned runtime and model
is intentionally the next slice. Pinterest is specified only as an OAuth, user-authorized live-read
integration with no scraping or image retention.

`npm run check` passes Biome, strict TypeScript, 43 tests across 13 files, and the production build.
Live browser checks confirmed provider availability, real backend-served Openverse results with
provenance, the no-image MediaPipe state, and direct Openverse recovery after shutting down the API.
That outage test exposed a Vite proxy `502` edge case; the client now falls back on backend `5xx`
responses while continuing to surface `4xx` validation errors. The known 1.12 MB Three.js bundle
warning remains and should be addressed with route-level code splitting in the performance slice.

The connected GitHub account published `codex/backend-adapters` because the local HTTPS credential
manager is not authenticated for this private repository. GitHub readback confirmed the branch is
ahead of `main`, and the published feature tree SHA exactly matched the local reviewed tree.
