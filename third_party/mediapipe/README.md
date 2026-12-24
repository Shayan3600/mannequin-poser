# MediaPipe Pose Landmarker assets

This directory records the pinned third-party inputs used by the browser-only pose analysis
worker. `npm run prepare:mediapipe` verifies the installed runtime, downloads and caches the model
when it is absent, and copies both to the ignored `public/vendor/mediapipe/` directory for Vite to
serve from the application's own origin.

## Runtime

- Package: `@mediapipe/tasks-vision`
- Version: `1.0.1` (exactly pinned in `package.json` and `package-lock.json`)
- Registry: <https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.0.1>
- npm package integrity:
  `sha512-rvRE2FmAZ6ZxKSw7wq+e+jQDpN3t1B/tD2mJz9SmAzb1msoDkd4dMoE4wAh8Z30Um0PQwLiHr9QtomhmXk3aUQ==`
- License: Apache License 2.0; see [LICENSE](./LICENSE)

The preparation script resolves the installed package, verifies that its version is `1.0.1`,
checks the expected byte length of every distributed Vision WASM loader and binary, and copies all
six files without renaming them:

- `vision_wasm_internal.js` — 323,377 bytes
- `vision_wasm_internal.wasm` — 11,756,954 bytes
- `vision_wasm_module_internal.js` — 323,415 bytes
- `vision_wasm_module_internal.wasm` — 11,756,972 bytes
- `vision_wasm_nosimd_internal.js` — 323,180 bytes
- `vision_wasm_nosimd_internal.wasm` — 10,960,242 bytes

## Pose Landmarker model

- Variant: Pose Landmarker Full, float16, version 1
- Upstream URL:
  <https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task>
- Ignored local cache: `models/pose_landmarker_full.task`
- Exact size: 9,398,198 bytes
- SHA-256: `5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1`
- Model card:
  <https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf>
- License: Apache License 2.0; see [LICENSE](./LICENSE)

The model card describes the Full landmark model itself as approximately 6 MB. The `.task` file
above is a larger 9,398,198-byte task bundle containing the assets needed by Pose Landmarker. Do
not substitute the moving `/latest/` alias: its archive bytes and checksum differ from the pinned
version even when its model contents appear equivalent.

## Reproducing the served assets

From the repository root, after `npm ci`, run:

```sh
npm run prepare:mediapipe
```

The command downloads the immutable model URL only when the verified ignored cache is absent, then
creates these ignored deployment inputs:

```text
public/vendor/mediapipe/
|-- models/pose_landmarker_full.task
`-- wasm/<six package files listed above>
```

`predev` and `prebuild` run the same preparation automatically. Preparation performs no network
requests after the model has been cached. npm supplies the locked runtime. A mismatched cached or
downloaded file, package version, byte length, or model checksum fails the build instead of
publishing an unverified asset.

To update either dependency, review the new upstream release and model card, record a versioned
source URL, recompute the expected sizes and SHA-256, update the constants in
`scripts/prepare-mediapipe-assets.mjs` and `src/features/pose-analysis/poseAnalysisProtocol.ts`,
update the lockfile, and run the complete project quality gate before accepting the change.
