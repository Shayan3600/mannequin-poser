# Image sourcing and pose matching

Research verified against first-party sources on September 8, 2026.

## Decision

Do not build the product around Pinterest scraping. Private or personal use does not remove copyright, privacy, platform-contract, or account-enforcement risk. Pinterest's [developer guidelines](https://policy.pinterest.com/en/developer-guidelines) prohibit automated scraping and generally prohibit storing Pinterest API material. The official API can read an authorized user's secret boards with the `boards:read_secret` and `pins:read_secret` scopes, but access requires OAuth, a business account, and app approval. Pinterest is therefore an optional future live-read panel, not an ingestion source or pose index.

The provider order is:

1. **Openverse now:** credential-free MVP search with creator, source, and license metadata. Restrict results to CC0, Public Domain Mark, and CC BY while still telling users to verify each work at its source. Openverse states that it does not verify license accuracy in its [documentation](https://docs.openverse.org/_preview/5137/api/reference/made_with_ov.html) and requires downstream license compliance in its [terms](https://docs.openverse.org/_preview/3965/terms_of_service.html).
2. **Pexels now optional:** the first server-key provider for contemporary portraits and candid photography. Its [API](https://www.pexels.com/api/documentation/) starts at 200 requests per hour and 20,000 per month, asks for a prominent Pexels link and photographer credit where possible, and is called only through the server so the key is not exposed.
3. **User-owned libraries:** originals stay in the browser. The current MediaPipe worker extracts
   pose vectors on-device after an explicit action and retains them only for the active tab;
   IndexedDB can later support an opt-in private library.
4. **Unsplash optional:** strong editorial photography, but its [API](https://unsplash.com/documentation) requires hotlinking, display attribution, production approval, and download-event tracking. AI use needs a separate data arrangement under the [API terms](https://unsplash.com/api-terms).
5. **Shutterstock experiment:** its [computer-vision API](https://api-reference.shutterstock.com/) can accept a mannequin render and return visually similar licensed images. This is the clearest paid experiment for measuring whether visual search materially beats pose-derived keywords.

## Current provider contract

Every visible reference carries:

```ts
interface ReferenceImage {
  id: string;
  title: string;
  alt: string;
  thumbnailUrl: string;
  imageUrl: string;
  landingUrl: string | null;
  creator: string;
  creatorUrl: string | null;
  licenseName: string;
  licenseUrl: string | null;
  attribution: string;
  source: "openverse" | "pexels" | "local";
  matchReason: string;
}
```

Openverse search is explicit rather than firing on every slider movement. It requests non-mature
results, filters dead links, and limits licenses to `cc0`, `pdm`, and `by`. Pexels search uses a
server-only `Authorization` header, returns provider attribution and license links, and surfaces
the quota headers from successful responses. Automatic mode uses Pexels when configured and
truthfully reports a one-time Openverse fallback when it is not configured, times out, is rate
limited, or fails.

Local imports use browser object URLs, are never uploaded, and are deliberately omitted from
`localStorage` because object URLs cannot survive a session. The API is stateless, returns
`Cache-Control: no-store`, and does not copy, proxy, cache, or pose-index provider image binaries.

Production providers must implement the same normalized contract. API secrets belong in a
server-side adapter, never a `VITE_*` variable. Store provider metadata by default rather than
copying originals. Centralize attribution rendering, cache only within provider rules, keep
retrieval timestamps, support takedowns, and never present the app as a general stock-download
service. See [PINTEREST_OAUTH.md](PINTEREST_OAUTH.md) for the only permitted Pinterest integration
shape.

## Pose matching architecture

The defining search should compare the 2D pose the artist sees, not raw 3D joint rotations.

1. Project the mannequin's known joints through its active Three.js camera.
2. Extract 33 landmarks from owned or licensed images with [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js).
3. Map both into a versioned canonical skeleton.
4. Convert horizontal coordinates into height-relative units so portrait images, landscape images,
   and the 3D viewport share one physical coordinate convention.
5. Center on the hip midpoint, normalize by the larger of torso length and shoulder width, and
   retain lean and facing direction.
6. Build the versioned descriptor from 13 normalized joint coordinates and visibility values.
   Compare geometry only across reliable joints, while reporting overlap coverage and landmark
   confidence separately; add limb or angle features only if evaluation shows that they improve
   ranking quality.
7. Run exact distance search for small catalogs, then confidence-aware presentation. Add pgvector
   HNSW only after measured latency requires it.

User-image inference runs in a Web Worker because MediaPipe's image calls block their calling
thread. The app self-hosts version-pinned WASM and model files and lazy-loads the worker only when
the user presses Analyze, not on import. Images are processed sequentially, transferred as
`ImageBitmap` objects, and closed after inference. The worker uses the Full float16 v1 model on CPU,
maps one primary person into the existing 13-joint descriptor, and returns only that descriptor,
model version, and inference time. No face or identity embeddings are created.

The package's current privacy notice states that input images remain on-device and also says that
MediaPipe sends API performance and utilization metrics to Google. The analysis UI discloses that
behavior beside the explicit action; product copy must say that image pixels are not uploaded, not
that analysis creates zero network activity.

The server ingestion pipeline is:

```text
authorized source
→ safe decode and EXIF removal
→ thumbnail
→ pose detection and quality gate
→ versioned descriptor
→ provenance record
→ exact search index
```

Each image needs a rights state, provider ID, original landing page, creator, license, retrieval time, model version, and descriptor version. Multi-person images produce one pose instance per person while retaining one image record.

## Delivery sequence

1. **Delivered:** pose-to-keyword search, private import, pinning, save, export, and the stateless provider API.
2. **Delivered:** optional Pexels adapter, explicit fallback, quota metadata, and provider-compliant no-cache behavior.
3. **Delivered:** on-device MediaPipe inference, live mannequin projection, mirrored exact local
   matching, and explicit per-image failure states.
4. **Next:** build a small rights-controlled evaluation set and measure successful detections,
   ranking usefulness, and p95 initialization/inference latency. Recall@24 and NDCG@24 become
   meaningful only after a rights-controlled indexed catalog exists.
5. **Later:** trial Shutterstock visual search and compare usefulness against keywords and local landmark matching.
6. **Optional:** add Pinterest OAuth only if live access to a user's own boards remains valuable after the core match experience works.
