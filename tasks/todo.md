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

## On-Device Pose Analysis Slice

Assumptions and success criteria:

- Analysis starts only after an explicit user action; importing an image alone does not load the
  model or run inference.
- Private image pixels remain inside the browser. The worker may fetch only same-origin,
  version-pinned runtime and model assets.
- Matching uses the pose currently visible through the Three.js camera, not preset labels or raw 3D
  rotations.
- The analyzer evaluates up to three people per image, rejects oversized/unsupported inputs, keeps
  the figure that best matches the current mannequin view, and retains results only for the active
  tab.
- A successful slice can analyze several imported images with one lazy worker, rank them against
  the current mannequin projection, report mirrored matches, and recover cleanly from no-pose,
  decode, model, or worker failures.

- [x] Confirm the official MediaPipe package/model version, license, size, checksum, and self-hosting strategy.
- [x] Add a reproducible asset preparation path that keeps runtime secrets and third-party CDN calls out of inference.
- [x] Extend the typed worker protocol for initialization, analysis, structured errors, and cleanup.
- [x] Map MediaPipe's 33 landmarks into the existing versioned 13-joint canonical pose.
- [x] Replace the one-shot capability helper with a reusable, lazy, timeout-safe analysis client.
- [x] Project the articulated mannequin's real world joints through the active Three.js camera.
- [x] Track local file analysis state separately from normalized reference metadata and rank by exact pose score.
- [x] Add a compact Analyze local poses experience with honest privacy, progress, match, and failure states.
- [x] Expand pure, worker-client, projection, and component coverage without requiring model inference in unit tests.
- [x] Run the full quality gate and browser acceptance with a real human image, inspect performance and privacy behavior.
- [x] Review the diff, document third-party assets and operational setup, commit, and publish the feature branch.

## On-Device Pose Analysis Review

The browser now prepares an exact MediaPipe Tasks Vision 1.0.1 runtime and checksum-pinned Full
Pose Landmarker model, but it creates the worker and transfers image pixels only after the user
selects Analyze. The worker verifies the same-origin model bytes again, analyzes files
sequentially, returns only a versioned 13-joint descriptor, and closes each transferred bitmap.
No image or descriptor enters the reference API or browser storage; the UI separately discloses
MediaPipe's operational-metrics behavior instead of claiming analysis is network-free.

Automated acceptance passes Biome, strict TypeScript, 63 tests across 16 files, reproducible asset
preparation, a production build, and a production-dependency audit with zero known vulnerabilities.
A real 640 x 640 Apache-licensed MediaPipe sample completed a cold browser analysis in roughly nine
seconds on this development machine, scoring 57% with a mirrored seated view. Selecting the Reaching
mannequin pose immediately recomputed the existing
descriptor to 51% without another import or analysis action. The main-page browser log contained
only Three.js's existing `Clock` deprecation. Worker and development-server diagnostics also
included an upstream MediaPipe source-map omission and TensorFlow Lite initialization messages;
neither affected inference or the production build. The known 1.13 MB main bundle warning also
remains, so route-level lazy loading is still the next performance task.

The reviewed feature branch is published. Generated WASM/model assets and the verified model cache
remain ignored; their exact versions, sizes, checksum, license, and reproduction steps are recorded
under `third_party/mediapipe/`.

## Pose Accuracy and Artistic Studio Polish

Assumptions and success criteria:

- Accuracy work must correct measurable geometry or confidence problems before adding speculative
  ranking features that need a labeled evaluation set.
- The 3D viewport remains the focal point. Visual personality belongs in typography, tactile
  surfaces, selective color, distinctive pose previews, and imagery rather than extra dashboard
  chrome.
- Motion must explain state changes, stay short, never interfere with direct joint manipulation,
  and stop when `prefers-reduced-motion` is enabled—including WebGL camera damping.
- Existing private-image, provenance, keyboard, save, export, and provider behavior must remain
  intact.

- [x] Record the current pose-accuracy and creative-interface research in a focused design note.
- [x] Make image and viewport landmark coordinates aspect-ratio invariant and version the descriptor change.
- [x] Separate geometric similarity from landmark confidence and require enough reliable joints.
- [x] Stabilize normalization, head fallback, mirrored scoring, CPU selection, and worker cleanup.
- [x] Establish an accessible quiet-atelier color, type, surface, and motion system.
- [x] Replace generic pose thumbnails with distinctive pose-specific SVG previews.
- [x] Add camera orientation shortcuts, a truthful free-orbit state, and a distraction-free focus mode.
- [x] Add compact match visualization and purposeful interaction/result animations.
- [x] Expand unit and integration coverage for accuracy, reduced motion, controls, and visual states.
- [x] Run the full quality gate and browser acceptance at desktop, mobile, and reduced-motion settings.
- [x] Review the final diff, record results, commit, and publish without touching unrelated files.

## Pose Accuracy and Artistic Studio Polish Review

Pose descriptor `pose-2d-v2` now compares imported landmarks and the projected mannequin in the
same height-relative coordinate space. Matching requires six reliable shared joints, keeps
geometric similarity independent from overlap coverage and detector confidence, rejects uncertain
anchors, stabilizes foreshortened normalization, and avoids insignificant mirrored labels. The
worker explicitly uses the CPU delegate and releases each result after converting it to the
13-joint descriptor.

The interface now follows the researched quiet-atelier direction: a dominant charcoal stage,
warm paper surfaces, accessible terracotta actions, expressive display type, pose-specific gesture
previews, camera shortcuts, truthful free-orbit status, focus mode, and compact pose-match meters.
Motion is short and state-driven. A live media-query hook disables WebGL damping, while CSS keeps
reduced-motion presentation instant without removing non-motion state cues.

`npm run check` passes Biome, strict TypeScript, 77 tests across 18 files, pinned MediaPipe asset
verification, and the production build. `npm audit --omit=dev` reports zero known vulnerabilities.
At 1440 x 900, browser acceptance measured an 806 px viewport within a 1,388 px workspace (58%);
focus mode expanded it to 1,361 px. Named camera states, free orbit, pose selection, and search-intent
updates were exercised without application errors. The existing Three.js `Clock` deprecation still
appears in development logs after HMR. At 390 px, the editable title remains visible and document
width is 375 px, so there is no page-level horizontal overflow. Reduced-motion behavior is covered
by initial and live-preference tests, and the browser confirmed the CSS media override is present.
The existing 1.13 MB main-bundle warning remains the next performance slice.

## Web Performance and Hosting Slice

Assumptions and success criteria:

- “Fix those” means remove the development-time Three.js `Clock` deprecation and stop shipping the
  complete WebGL stack in the initial application chunk; it does not mean hiding the warning by
  merely increasing Vite's threshold.
- The pose studio must remain the first useful surface. Lazy loading may show only a compact stage
  placeholder while the 3D runtime arrives, with equivalent accessible status text.
- On-device MediaPipe analysis remains browser-only. Hosting must serve the model, WASM, and worker
  assets from the same origin, while the optional Pexels adapter still requires a separate
  server-capable deployment.
- Success requires a smaller initial JavaScript entry, no `Clock` deprecation from application
  code, unchanged pose behavior, passing automated checks, a production build, and a documented
  local and hosted usage path.

- [x] Replace render-loop elapsed time with a monotonic browser timestamp and cover the projection gate.
- [x] Lazy-load the WebGL viewport behind an accessible, layout-stable studio placeholder.
- [x] Split stable 3D/runtime dependencies into cacheable production chunks and inspect emitted sizes.
- [x] Document exactly how MediaPipe is loaded, invoked, kept private, and used for pose ranking.
- [x] Document local play instructions and static-versus-full-stack hosting requirements.
- [x] Run automated, production-build, and dependency-audit verification.
- [x] Review the final diff, record measured results, commit, publish, and prepare a private web deployment.

## Web Performance and Hosting Review

The 3D viewport now loads through a React lazy boundary with an accessible, layout-stable studio
placeholder. The production entry fell from 1,132.74 kB to 230.06 kB uncompressed (312.78 kB to
72.95 kB gzip). The intentionally deferred viewport chunk is 890.07 kB uncompressed and 237.72 kB
gzip, while MediaPipe remains a separate 159.24 kB worker plus same-origin model and WASM assets.
The Vite warning threshold is calibrated to the isolated 900 kB WebGL boundary so future growth
still trips the build warning instead of masking a monolithic entry regression.

Three.js deprecated `Clock` in r183 while stable React Three Fiber 9.7 still constructs one. The
project now pins runtime and types to the compatible r182 release rather than suppressing the
warning or adopting prerelease Fiber 10. Application throttling uses `performance.now()` and no
longer reads Fiber's clock.

Static hosts now recover from both a missing `/api` route and an HTML SPA rewrite by using the
existing direct Openverse path, while real backend validation errors remain visible. The Node API
also accepts an explicit bind host for conventional cloud runtimes. `docs/HOSTING.md` records the
exact model lifecycle, privacy boundary, local workflow, static deployment constraints, optional
Pexels topology, and smoke test.

`npm run check` passes Biome, strict TypeScript, 79 tests across 18 files, MediaPipe asset
verification, and the warning-free production build. `npm audit --omit=dev` reports zero known
production vulnerabilities. The reviewed tree was published to `codex/backend-adapters`, and a
private Sites project accepted the exact commit and its validated 46 MB static package as version
1. Two private deployment attempts reached the TLS step but failed with the same certificate
issuance timeout for the generated host. The saved version remains ready for a later deploy retry;
the failure occurred after package validation and does not require an application-code change.

## Utilitarian Studio Redesign and Search Accuracy

Assumptions and success criteria:

- Replace the decorative atelier styling with a compact, plain early-2010s creative-tool shell;
  preserve the working posing, saving, export, provider, and accessibility behavior.
- Use optical SVG displacement glass only for a small shared selection surface. Do not use generic
  blurred translucent cards or put glass on every panel.
- Motion follows the 2014-2016 FLIP and Material vocabulary: short, interruptible,
  transform-based, state-driven, and fully reduced-motion aware.
- A web result is not a pose match until it has been analyzed. Search a much larger licensed-image
  candidate pool, analyze downloadable thumbnails on-device, and rank by the current mannequin view.
- Preserve a useful keyword-ranked fallback for images whose origin blocks browser download or
  when the local pose engine cannot start.

- [x] Record the design, animation, glass, provider, and pose-ranking research.
- [x] Establish a restrained grayscale editor shell and remove decorative AI-app styling.
- [x] Add a progressive-enhancement SVG displacement lens with a crisp no-blur fallback.
- [x] Implement purposeful selection, result, and control animations with reduced-motion coverage.
- [x] Expand provider candidate pools and expose truthful pool/ranking status.
- [x] Analyze eligible web thumbnails on-device and rank results against the mannequin pose.
- [x] Improve pose scoring calibration and add accuracy-focused regression tests.
- [x] Update component, provider, and UI tests for the new behavior.
- [x] Preview the representative slice, then run complete automated and browser acceptance checks.
- [x] Review the diff, document results, commit, push, and publish the private Site.

## Utilitarian Studio Redesign and Search Accuracy Review

The decorative atelier treatment is replaced by a compact grayscale desktop-tool shell with square
controls, quiet cobalt state color, a dark stage, and no blurred card surfaces. The camera selector
uses one shared SVG-displacement backdrop lens with a crisp fallback; selection movement and result
reordering use short transform-based motion and stop under reduced-motion preferences.

Provider searches now request 40 candidates instead of 12. A static deployment tries direct
Openverse and then the official Wikimedia Commons API when anonymous Openverse access is rejected.
Eligible public thumbnails are bounded, downloaded without credentials, and analyzed locally. The
worker evaluates up to three people per image; every temporary descriptor is retained for the tab so
the best person can be selected again whenever the mannequin or camera changes. Ranking blends
normalized joint distance with eight major limb directions, then discounts weak landmark coverage
and confidence. Failed downloads and no-pose images remain clearly labeled keyword-only results.

`npm run check` passes Biome, strict TypeScript, 86 tests across 20 files, MediaPipe asset
verification, and the production build. `npm audit --omit=dev` reports zero known production
vulnerabilities. The production entry is 238.89 kB uncompressed / 75.69 kB gzip, the deferred 3D
viewport is 889.87 kB / 237.67 kB gzip, and the worker is 159.30 kB. Browser acceptance at
1280×720 completed a 40-candidate seated search with 18 pose-ranked images and 22 truthful
keyword-only fallbacks, re-ranked those detections after switching to Reaching, moved the optical
lens between camera states, showed no console warnings, and had no horizontal overflow at desktop
or 390×844 phone width. These changes shipped with the broader reference search below.

## Broader reference search and pose ranking

- [x] Expand provider search with complementary full-figure photo terms, bounded requests, and deduplication.
- [x] Compare articulation and visible evidence more reliably while retaining the existing interface.
- [x] Verify ranking against representative true matches and distractors. Check early search and live results.
- [x] Record the verified results and publish the private build.

### Review

An Automatic seated search returned 96 distinct Openverse and Wikimedia Commons candidates in the
browser. The worker detected poses in 30 images and kept 66 as keyword results. Changing the camera
from Side to Front updated the scores from the same detections. The desktop layout fit the tested
1280px viewport. These counts describe one live search, not a benchmark of real-world accuracy.

`npm run check` passed all 90 tests, type checking, model asset verification, and the production
build. The regression suite covers misleading crops, the same knee bend on different proportions,
far-side limb overlap, landmarks outside the image, and searches started before the viewport loads.

The tested source tree was verified on the private GitHub feature branch. Sites published the
owner-only build at <https://mannequin-poser.lemons99.chatgpt.site> on December 1, 2026. The URL
prompted for sign-in when opened without a Site session.

## Indexed photo library

- [x] Compare photo sources and confirm what attribution each record needs.
- [x] Build a repeatable, quality-gated image index of 2,000 distinct photos.
- [x] Search the index in the existing studio and rerank as the camera changes.
- [x] Verify the browser workflow and regression cases for raised arms, false crops and seated poses.
- [ ] Publish the tested private build.

### Review

The checked catalog contains 2,000 distinct Open Images photos with source credits and 11 or more
detected joints per retained pose. Search uses the full pose index, then shows 18 matches at a time.
The browser check verified early search, live pose/view changes, full-frame cards and showing more
matches. In a three-quarter seated spot check, the top four photos showed people seated after the
matcher gained depth-aware joint angles and a seated-context preference. A human-labeled accuracy
benchmark across more poses remains open.

The production build and all 94 tests passed. Its catalog bytes match the source catalog,
including 1,911 photos with at least three usable depth-aware angle measurements on a figure.

## Artist workspace refresh

- [x] Read the portfolio design notes and artwork, the BottleBrain ZIP, and the studio lessons.
- [x] Compare the checkout with GitHub. Target main at b257f45, including direct posing, foot locks and Met references. Preserve the existing local storage edits and notes.
- [x] Verify the current studio in an isolated working tree and capture a baseline.
- [x] Make the figure the largest usable surface. Group project, history and export actions together. Keep pose silhouettes, joint controls, camera views, references and focus mode accessible.
- [x] Use a white workspace, cobalt for selection and action, and one recognizable mannequin detail. Keep text specific, avoid generated images and keep motion tied to controls.
- [x] Check visible hints, search and save descriptions against the code. Update the studio documentation.
- [x] Check the UI on desktop, tablet and phone. Exercise dragging, locks, sliders, undo, camera, saving, PNG export, references and keyboard use. Run the project checks and review the diff against main.

### Review

At 1440 × 900 the canvas grew from 900 × 543 to 792 × 765 CSS pixels. History and export
stay in the header. Narrow layouts keep the figure visible while the active tool panel scrolls.
The small reference diagram reads the existing projected joints. The rig, camera math, scoring,
storage, providers, catalogs and PNG exporter are unchanged.

The baseline passed 128 tests. The refreshed UI passed Biome, TypeScript, all 130 tests across
24 files, MediaPipe asset checks and the production build. Headless Edge checks covered 15 sizes
from 320 to 1920 pixels wide, simulated touch, reduced motion, blocked storage, hand and foot
drags, joint edits, locks, mirror, undo and redo, focus, camera restore, PNG export and private
analysis of the exported pose. The browser loaded all 36 photos checked using the existing
full-image fallback where needed. It also confirmed the Met index, camera reranking and pin restore.
Physical phone browsers and live searches using a Pexels key were outside the local test run.

## Reference studio · December 26, 2026

Work in the isolated [reference studio](../README.md) on
`codex/reference-studio`. Use the artist workspace at 67b9ac4 and reconcile main's two README
revisions. Preserve the original checkout, drafts, assets and credit trails. No deployment,
purchases, generated images, uploads of private files, or changes to provider accounts.

### Scope and acceptance

- [x] Confirm project history, original edits, active app revision, catalog and design constraints.
- [x] Capture matched desktop and phone screens, browser behavior, accessibility, timings and
  current checks. Record specific before-state obstacles and what works.
- [x] Freeze representative projected poses, views, crops and confusers. Separate ranking gains
  on the same bank from coverage gains on more data. Report minority gestures and failures.
- [x] Inspect available sources. Expand the real photo bank substantially with attribution,
  usable landmarks, deduplication, resumable bounded jobs and a reproducible validation gate.
  Aim for at least 12,000 usable unique photos if source quality and access allow.
- [x] Test alternate scoring schemes on held-out examples and real retrieved photos. Keep changes
  only where evidence supports them. Bound per-edit work and avoid stale or misleading matches.
- [x] Compare alternative layouts for posing and finding references, including small screens.
  Keep the figure visible. Let an artist inspect real matches at usable size, understand the
  comparison, refine it, pin, return and export without losing a pose.
- [x] Implement, render and iterate on the weakest states. Preserve joint, hand, foot, lock,
  history, camera, import, credit, pin, save/restore and PNG behavior.
- [x] Exercise keyboard, simulated touch, reduced motion, zoom, responsive breakpoints, failures
  and cancellation. Compare renderings separately from functional assertions.
- [x] Run automated checks and production browser journeys. Inspect the diff, console and network.
  Review independent findings, correct regressions and rerun affected checks.
- [x] Record experiments, tradeoffs, results, unresolved gaps, local run instructions and detailed
  dated Obsidian handoff. Keep a concise review here.

Treat “500%” as an ambition. A sixfold library is measurable. It cannot establish a sixfold gain
in accuracy, creative usefulness or overall product quality. No aggregate quality claim without a
defined baseline and independent evidence.

### Crouch follow-up after the blind comparison

- [x] Check the chair preference on the actual Squat preset at four angles. Preserve the
  original 15-query comparison as a frozen result. Three low poses now count as diagnostics.
- [x] Compare the current score, removing the chair preference and checking for more deeply
  folded hips and knees together. Repeat the blind sheet review. Require fewer wrong results
  on Squat, no loss of close matches and no change to the other 44 queries before adoption.
- [x] If kept, add tests, compare the new ranked IDs with the assessed run, rerun integration
  checks and separate follow-up grades from the earlier independent result.

### Review · December 27, 2026

- Completed the initial local review on `codex/reference-studio`. The starting code in
  the original checkout and the artist baseline remain intact.
- Real photos grew from 2,000 to 18,000. Verified all source rows and 21,137 sets of landmarks.
  The expanded bank favors close first results. The revised small bank still has fewer wrong
  items in the first five. More data also costs more transfer and scan time.
- Compared three systems across 15 new views with two blind AI reviews each. In the local
  build, close first grades moved from 3 to 22 of 30 and queries with a close top-five result
  from 9 to 28 of 30. Twelve cases keep original grades. Three crouch cases were retested after
  a fix and count as diagnostic. All 225 top-five IDs matched the recorded comparisons.
- The narrow chair correction reduced wrong Squat grades from 26 to 24 of 40 and retained
  four close. All 44 non-crouch rankings stayed identical. The front squat still returns sitters.
- All 173 TS tests, 20 Python tests, production build, catalog check, 48 touch targets, 27
  named views and three consecutive browser journeys passed. The layout review found no
  blocking visual issues. At 200% text the figure can scroll away. A dependency warns about
  THREE.Clock. Phone sizes are simulated. Artist acceptance and release remain open.
- In the lab see `docs/REFERENCE_STUDIO_AUDIT.md`, `docs/benchmarks/`, `DESIGN.md` and
  `.catalog-cache/qa/Review.html` for evidence, assumptions, failed trials and reproduction.
  Use `npm.cmd run dev` there. Review photos stay local. Next collect unsupported crouches and
  profile gestures, and measure time to a useful pin with artists on real phones.

## Personal review and main update · December 27, 2026

- [x] Reconcile the lab with current main. Preserve the author's introduction and unrelated
  work. Exclude local review captures, caches, credentials and external image pixels.
- [x] Inspect the rendered desktop and phone workflows, interaction and persistence. Fix any
  material regression and rerun the relevant checks.
- [x] Verify lint, types, tests, build, catalog and browser flows. Document the decision and limits.
- [x] Confirm the parent against the upstream tree. Require exact candidate tree equality before
  moving main. Record the remote commit and Actions result in the project handoff after the push.

The requested destination is the repository. No separate hosting deployment. If a core
regression appears, stop the update and fix it or revert the change through a new commit.

### Personal review

Ready for the repository. Comparing the mannequin with a specific person is the strongest
improvement. The first results and pin control fit beside the figure on desktop and below it
on a phone. The small phone joint editor needs scrolling. Unsupported frontal squats can still
return seated people. Artists should judge the support points themselves.

One phone assertion failed during the first release run. At fourfold CPU throttling the old
300 ms wait could end with an unscored grid. I could not reproduce persistent clipping. The
test now waits for the scored grid and checks the panel and screen bounds. Three consecutive
Edge runs passed, including recovery, an actual drag, keyboard comparison, private image
analysis and persistence. The 173 app tests, 20 Python tests and full catalog checks passed.
These are local browser and simulated screen checks. No physical device or hosted app was tested.

Use the previous repository revision as a recovery point. If the studio fails to load or
restore a draft, revert the release through a new commit and verify the stored project again.
Keep previously served catalog hashes available during any later hosting rollout.
