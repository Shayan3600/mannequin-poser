# Architecture

## Current boundary

The repository is a web-first, local-first MVP. It has no backend, router, account system, or global state dependency. The browser can pose and export a procedural mannequin, persist a versioned project in `localStorage`, import session-private images, and search Openverse through a typed provider boundary.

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
    └── Inspiration feature
        ├── Normalized reference contract
        ├── Openverse search adapter
        └── Provenance-aware cards
```

React owns application and history state. React Three Fiber owns scene rendering. The scene receives an immutable pose frame and sends only selection and canvas-ready events back to React. It does not own saved state.

## Pose state

`PoseDocument` is schema version 1 and records the mannequin version, project title, current preset, root height, local joint rotations, and update time. Joint limits are enforced in the reducer, not only in sliders. Slider preview changes share one baseline so a complete gesture becomes one undo step.

The current procedural rig is intentionally small: torso, neck, shoulders, elbows, hips, and knees. Nested Three.js pivots make presets and joint controls truthful without introducing inverse kinematics prematurely.

## Inspiration boundary

`ReferenceImage` normalizes local and remote results. Every remote card must show its creator, license, source link, and why it was suggested. The current Openverse adapter performs pose-derived keyword search; this is not presented as geometric pose similarity.

Local imports use object URLs and stay in the active tab. Only remote metadata is persisted when a project is saved. See [IMAGE_SOURCING.md](IMAGE_SOURCING.md) for provider and pose-matching decisions.

## Next technical seams

### Pose descriptors

Add a pure pose-core module for camera projection, canonical joint mapping, normalization, mirroring, descriptor creation, and distance scoring. Version descriptors independently from the pose document.

### Browser inference

Run a self-hosted, version-pinned MediaPipe Pose Landmarker model in a Web Worker. Keep user images on-device by default and store small private libraries in IndexedDB rather than `localStorage`.

### Server adapters

Introduce a small backend before adding Pexels, Unsplash, Pinterest, or paid visual-search credentials. It should own secrets, provider-specific caching, throttling, provenance normalization, and takedown behavior.

### Production persistence

If cloud sync becomes necessary, use private object storage, tenant-scoped rows, signed URLs, encryption at rest, EXIF stripping, and complete deletion across originals, derivatives, and descriptors. Postgres plus exact pgvector search is sufficient until benchmarks justify approximate indexes.

## Dependency rules

- Prefer browser and React capabilities before adding a package.
- Keep 3D code inside the scene boundary.
- Do not place API keys in `VITE_*` variables; all client-side variables are public.
- Review lockfile changes and dependency lifecycle scripts.
- Add large or licensed assets only with provenance and repository-size review.
- Never index third-party images unless the provider and the work's rights permit that processing.
