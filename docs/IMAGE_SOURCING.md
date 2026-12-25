# Image sourcing and pose matching

Automatic pose search uses the shipped [indexed photo library](POSE_CATALOG.md).
[The Met](MET_PILOT.md) is available separately for indexed matching and live collection search.
The provider
search described below supplies edited text queries and explicit provider selections.

Research verified against first-party sources on September 8, 2026.

## Decision

Do not build the product around Pinterest scraping. Private or personal use does not remove copyright, privacy, platform-contract, or account-enforcement risk. Pinterest's [developer guidelines](https://policy.pinterest.com/en/developer-guidelines) prohibit automated scraping and generally prohibit storing Pinterest API material. The official API can read an authorized user's secret boards with the `boards:read_secret` and `pins:read_secret` scopes, but access requires OAuth, a business account, and app approval. Pinterest is therefore an optional future live-read panel, not an ingestion source or pose index.

The provider order is:

1. **Openverse through the backend:** licensed search with creator, source, and license metadata.
   Restrict results to CC0, Public Domain Mark, and CC BY while still telling users to verify each
   work at its source. The anonymous endpoint returned HTTP 401 during live verification on
   September 18, 2026, so a static browser must not depend on it as its only source.
2. **Wikimedia Commons static fallback:** anonymous CORS search through the official MediaWiki
   Action API, including each file page, thumbnail, author, and machine-readable license fields.
   Commons metadata can be incomplete, so every card links back to the file page for verification.
3. **Pexels optional:** the server-key provider for contemporary portraits and candid photography.
   Its [API](https://www.pexels.com/api/documentation/) allows up to 80 results per page, starts at
   200 requests per hour and 20,000 per month, asks for a prominent Pexels link and photographer
   credit where possible, and is called only through the server so the key is not exposed.
4. **User-owned libraries:** originals stay in the browser. The current MediaPipe worker extracts
   pose vectors on-device after an explicit action and retains them only for the active tab;
   IndexedDB can later support an opt-in private library.
5. **Unsplash optional:** strong editorial photography, but its [API](https://unsplash.com/documentation) requires hotlinking, display attribution, production approval, and download-event tracking. AI use needs a separate data arrangement under the [API terms](https://unsplash.com/api-terms).
6. **Shutterstock experiment:** its [computer-vision API](https://api-reference.shutterstock.com/) can accept a mannequin render and return visually similar licensed images. This is the clearest paid experiment for measuring whether visual search materially beats pose-derived keywords.

Wikimedia documents anonymous cross-origin requests with `origin=*` and image metadata through
`prop=imageinfo&iiprop=url|extmetadata`:

- [MediaWiki: cross-site requests](https://www.mediawiki.org/wiki/API:Cross-site_requests)
- [Wikimedia Commons API examples](https://commons.wikimedia.org/wiki/Commons:API/MediaWiki)
- [Commons machine-readable data](https://commons.wikimedia.org/wiki/Help:Machine-readable_data)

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
  source: "openverse" | "pexels" | "wikimedia" | "local";
  matchReason: string;
}
```

Search starts on Find + rank. Automatic search merges and deduplicates up to 96 candidates.
Openverse requests up to three 20-result photo pages, filters mature results and dead links, and
limits licenses to `cc0`, `pdm`, and `by`. Wikimedia Commons adds a full-figure search in Automatic
mode. As a standalone fallback, Commons combines up to three query variants for full figures, the
original phrase, and photographs. Pexels requests up to 80 photos and uses a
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
   Compare reliable joint positions, limb and torso directions, and the bend of each elbow and
   knee. Ignore landmark predictions outside the photo and far-side limb joints that overlap in a
   mannequin profile view.
7. Adjust geometric similarity for overlap coverage and landmark confidence. The same score chooses
   the best person and mirrored orientation, sorts the list, and appears on the card.
8. Run exact distance search for small catalogs, then confidence-aware presentation. Add pgvector
   HNSW only after measured latency requires it.

User-image inference runs in a Web Worker because MediaPipe's image calls block their calling
thread. The app self-hosts version-pinned WASM and model files and lazy-loads the worker only when
the user presses Analyze, not on import. Images are processed sequentially, transferred as
`ImageBitmap` objects, and closed after inference. The worker uses the Full float16 v1 model on CPU,
detects up to three people, maps every usable figure into the existing 13-joint descriptor, and
returns those descriptors with the model version and inference time. The client selects the figure
that best matches the current mannequin view. No face or identity embeddings are created.

Provider search results are shown before pose scanning completes. The browser prefetches up to three
thumbnails at a time without credentials and analyzes each in sequence through the same worker.
Results reorder through FLIP animation as scores arrive. A provider or CORS failure keeps that image in
the keyword-only tail instead of failing the complete search. Moving the mannequin or camera
re-scores stored descriptors immediately without another download or inference run.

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
4. **Delivered:** up to 96 web candidates, Wikimedia static fallback, automatic on-device provider
   thumbnail analysis, up-to-three-person selection, live re-ranking, limb-direction scoring, and
   evidence-aware rank quality.
5. **Next:** build a small rights-controlled evaluation set and measure successful detections,
   ranking usefulness, and p95 initialization/inference latency. Recall@24 and NDCG@24 become
   meaningful only after a rights-controlled indexed catalog exists.
6. **Later:** trial Shutterstock visual search against the same evaluation set.
7. **Optional:** add Pinterest OAuth only if live access to a user's own boards remains valuable after the core match experience works.
