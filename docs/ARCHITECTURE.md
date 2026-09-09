# Architecture

## Current boundary

The repository is a web-first, local-first MVP with a small stateless reference API. It has no
router, account system, database, or global state dependency. The browser can pose and export a
procedural mannequin, persist a versioned project in `localStorage`, import session-private images,
and search normalized Openverse or Pexels results without receiving provider credentials.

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
    │   ├── Direct Openverse resilience path
    │   └── Provenance-aware cards
    └── Pose-analysis feature
        ├── Versioned canonical descriptor and exact scorer
        └── Lazy worker capability boundary

Reference API
├── Input validation and CORS boundary
├── Provider selection and explicit fallback policy
├── Openverse adapter
└── Optional server-key Pexels adapter
```

React owns application and history state. React Three Fiber owns scene rendering. The scene receives an immutable pose frame and sends only selection and canvas-ready events back to React. It does not own saved state.

## Pose state

`PoseDocument` is schema version 1 and records the mannequin version, project title, current preset, root height, local joint rotations, and update time. Joint limits are enforced in the reducer, not only in sliders. Slider preview changes share one baseline so a complete gesture becomes one undo step.

The current procedural rig is intentionally small: torso, neck, shoulders, elbows, hips, and knees. Nested Three.js pivots make presets and joint controls truthful without introducing inverse kinematics prematurely.

## Inspiration boundary

`ReferenceImage` normalizes local and remote results. Every remote card must show its creator,
license, source link, and why it was suggested. The shared browser/server contract also reports the
requested provider, the provider that actually served the result, fallback reason, availability,
and rate-limit metadata when a provider supplies it.

The UI calls the API first. Automatic mode chooses Pexels when a server key is configured and
Openverse otherwise. A Pexels timeout, rate limit, or provider failure falls back once to
Openverse, with the reason shown in the UI. A transport-level API outage uses a direct Openverse
browser request so the credential-free workflow stays useful. Validation errors are not hidden by
that fallback.

Local imports use object URLs and stay in the active tab. Only remote metadata is persisted when a project is saved. See [IMAGE_SOURCING.md](IMAGE_SOURCING.md) for provider and pose-matching decisions.

## Pose matching boundary

The pure pose-matching module maps 13 canonical 2D joints into a descriptor versioned separately
from the mannequin document. It centers poses at the hip midpoint, normalizes scale by torso length
with a shoulder-width fallback, retains visibility, supports mirrored descriptors, and performs
deterministic visibility-aware exact scoring. It does not claim that keyword results are geometric
matches.

The worker is lazy and currently exposes a capability handshake only. It reports that model assets
are unavailable and never receives image bytes. The next slice will install and self-host a pinned
MediaPipe Pose Landmarker package, WASM runtime, and model, then map detected landmarks into the
existing descriptor. User-owned images remain on-device by default.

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
