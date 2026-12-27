# Architecture

## Current boundary

The repository is a web-first, local-first MVP with a small stateless reference API. It has no
router, account system, database, or global state dependency. The browser can pose and export a
procedural mannequin, persist a versioned project in `localStorage`, import session-private images,
and search normalized Wikimedia Commons or Pexels results without receiving provider credentials.

## Frontend layers

```text
App
└── StudioPage orchestration
    ├── Studio model
    │   ├── Versioned pose document
    │   ├── Anatomical limits and presets
    │   └── Reducer history
    ├── 3D scene
    │   └── Articulated procedural mannequin
    ├── Local services
    │   ├── Project persistence
    │   └── PNG export
    ├── Inspiration feature
    │   ├── Backend-first search client
    │   ├── Direct Wikimedia Commons resilience path
    │   └── Provenance-aware cards
    └── Pose-analysis feature
        ├── Live mannequin-to-camera projection
        ├── Versioned canonical descriptor and mirrored exact scorer
        └── Lazy MediaPipe worker and reusable analysis client

Reference API
├── Input validation and CORS boundary
├── Provider selection and explicit fallback policy
├── Wikimedia Commons adapter
├── Met Open Access search and object lookup
└── Optional server-key Pexels adapter
```

React owns application and history state. React Three Fiber renders the immutable pose frame and reports joint selection, drag previews, camera changes, projected landmarks and canvas readiness to React.

## Pose state

`PoseDocument` is schema version 1 and records the mannequin version, project title, current preset, root height, local joint rotations, and update time. Joint limits are enforced in the reducer, not only in sliders. Slider preview changes share one baseline so a complete gesture becomes one undo step.

The torso, neck, shoulders and hips have three rotation controls. Elbows and knees act as hinges.
Hand and foot drags keep the endpoint at its starting camera depth and solve a two-bone chain
relative to the shoulder or hip. The solver and renderer share the limb lengths and rotation
orders. The reducer commits both joint rotations as one undo step.

The procedural-v2 rig stores foot locks alongside joint rotations and hip height. The stance
solver derives each footprint from the leg transforms, limits hip travel to the reach of
locked legs and solves the knees again as the hips move. The renderer levels grounded soles.
The reach constraint limits torso tilt when an arm would pass through the floor. Loading a v1
draft restores named presets from the current rig or converts custom hip rotations to the new order.

Saved projects can include an optional camera position, target and view. Older drafts use the
default three-quarter view. Pinned references get fresh scores when comparable pose data is
available. Stored pins omit time-dependent scores.

## Inspiration boundary

`ReferenceImage` normalizes local and remote results. Every remote card must show its creator,
license, source link, and why it was suggested. The shared browser/server contract also reports the
requested provider, the provider that actually served the result, fallback reason, availability,
and rate-limit metadata when a provider supplies it.

The [Met pilot](MET_PILOT_V2.md) has two explicit modes. Indexed matching uses the same local
ranking code as the photo catalog. Live queries use the Met adapter through the API or, on
static hosts, directly from the browser. Both paths use the Met object ID as the pin key
and the same metadata mapping. Met queries stay on that provider.

Photo library ranks the [static pose catalog](POSE_CATALOG.md) locally. A dedicated module worker
loads versioned chunks after the first explicit search. It announces a starter group and then the
complete bank. A late transfer error preserves previously checked chunks and offers a retry. If
workers are blocked, the browser searches only the first chunk. An index failure never starts a
web search. Changing source cancels the current search. Selecting a web source enables keyword search.
For automatic web searches the API chooses Pexels when a server key is configured and
Wikimedia Commons otherwise. A Pexels timeout, rate limit, or provider failure falls back once to
Wikimedia Commons, with the reason shown in the UI. A transport-level API outage uses a direct Wikimedia Commons
browser request so the credential-free workflow stays useful. Validation errors are not hidden by
that fallback.

Local imports use object URLs and stay in the active tab. Only remote metadata is persisted when a project is saved. See [IMAGE_SOURCING.md](IMAGE_SOURCING.md) for provider and pose-matching decisions.

## Pose matching boundary

The pure pose-matching module maps 13 canonical 2D joints into a descriptor versioned separately
from the mannequin document. Descriptor `pose-2d-v2` converts horizontal coordinates into
height-relative units before it centers poses at the hip midpoint and normalizes scale by the
larger of torso length and shoulder width. It retains visibility, supports mirrored descriptors,
and separates deterministic geometric similarity from overlap coverage and landmark confidence.
It does not claim that keyword results are geometric
matches.

The scene records the world positions of the 13 actual procedural-rig joints and projects them
through the active Three.js camera. It emits a deduplicated 2D pose at most ten times per second, so
orbiting the camera or editing a joint updates local-reference ranking without re-running image
inference.

The mannequin uses viewer-side rig names. The matching adapter maps its pairs to anatomical
landmark names and accounts for the proportions of the wooden limbs. Ranking compares a prepared
query and its reflection with every eligible person. Gesture, Balanced and Angle adjust how much
the projected shoulder and hip spans matter. The worker takes one active request and keeps the
latest pending request. Changed inputs invalidate stale scores and comparison guides while the
photos remain visible. The displayed score includes evidence coverage. A small seated-context
tie breaker and a creator diversity pass can change order without changing that score.

Compare freezes the current canvas alongside the selected reference. Framing and the measured
guide share a transform based on the selected person's original hip center, landmark scale and
mirror status. Private matches and pose descriptors never enter the saved draft. The 3D viewport
renders on demand, with one delayed invalidation if a throttled projection is still pending.

Importing a private image creates only an in-tab object URL and queued record. An explicit Analyze
action creates one reusable module worker, verifies and loads the self-hosted MediaPipe 1.0.1 WASM
runtime and Full float16 model, decodes one image at a time into a transferred `ImageBitmap`, maps
the 33 landmarks of up to three people into canonical skeletons, and closes the bitmap in the
worker. Direct and mirrored scores are compared and the best orientation is shown. Files, pixels,
and descriptors are not sent to the reference API or written to browser storage.

The downloaded model and installed runtime have pinned versions, byte lengths, provenance, and a
verified model SHA-256. The model cache and generated public assets are ignored and reproduced by
`npm run prepare:mediapipe` before development and production builds. Production hosting must
serve `.wasm` as `application/wasm`, serve worker JavaScript rather than an SPA fallback, and permit
same-origin worker/model requests. MediaPipe's package notice says inputs remain on-device and also
discloses performance and utilization metrics sent to Google; the UI surfaces that disclosure at
the explicit analysis action rather than claiming there is no network activity.

## Server boundary

The API owns Pexels credentials, bounded query parsing, upstream timeouts, provenance
normalization, rate-limit metadata, and provider fallback. It is intentionally stateless and sends
`Cache-Control: no-store`; it does not proxy image binaries or cache third-party content. A future
cache must be added provider by provider only after its rules and takedown behavior are encoded.

### Production persistence

If cloud sync becomes necessary, use private object storage, tenant-scoped rows, signed URLs, encryption at rest, EXIF stripping, and complete deletion across originals, derivatives, and descriptors. Postgres plus exact pgvector search is sufficient until benchmarks justify approximate indexes.

## Dependency rules

- Prefer browser and React capabilities before adding a package.
- Keep 3D code inside the scene boundary.
- Do not place API keys in `VITE_*` variables; all client-side variables are public.
- Review lockfile changes and dependency lifecycle scripts.
- Add large or licensed assets only with provenance and repository-size review.
- Never index third-party images unless the provider and the work's rights permit that processing.
- Keep Pinterest behind the documented OAuth live-read boundary; never scrape or bulk-ingest it.
