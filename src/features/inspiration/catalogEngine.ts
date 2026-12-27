import type { MatchPriority, PoseDescriptor, PoseSimilarityScore } from "../pose-matching";
import { rankPoseMatch } from "../pose-matching";
import photoManifest from "./photoManifest.json";
import {
  type CatalogReference,
  type CatalogSource,
  parsePoseCatalog,
  rankCatalogReferences,
} from "./poseCatalog";
import type { ReferenceImage } from "./referenceTypes";

export const PHOTO_COUNT = photoManifest.total;

export interface MatchDetail {
  score: PoseSimilarityScore;
  subject: PoseDescriptor;
  multiple: boolean;
}
export type DisplayReference = ReferenceImage & { detail?: MatchDetail };

export function matchedReference(reference: ReferenceImage, detail: MatchDetail): DisplayReference {
  const { score } = detail;
  const evidence =
    score.coverage < 0.7
      ? " · partial figure"
      : score.confidence < 0.65
        ? " · lower landmark confidence"
        : "";
  const reason =
    Math.round(rankPoseMatch(score) * 100) +
    "% pose similarity" +
    (score.mirrored ? " · mirrored view" : "") +
    evidence;
  return { ...reference, detail, matchReason: reason };
}

export interface CatalogQuery {
  id: number;
  descriptor: PoseDescriptor;
  breadth: number;
  priority: MatchPriority;
  pinned: string[];
}
export type CatalogRequest =
  | { type: "open"; source: CatalogSource }
  | { type: "rank"; query: CatalogQuery };
export type CatalogMessage =
  | { type: "ready"; count: number; total: number; done: boolean }
  | { type: "result"; id: number; matches: DisplayReference[]; pinned: DisplayReference[] }
  | { type: "failed"; message: string };

interface Chunk {
  file: string;
  count: number;
}
interface Manifest {
  chunks: Chunk[];
  total: number;
}

async function readChunk(name: string, source: CatalogSource, signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}reference-catalog/${name}`, {
    cache: source === "met" ? "no-cache" : "default",
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (!response.ok) throw Error("The pose library could not be loaded.");
  return parsePoseCatalog(await response.json(), source);
}

// Never count unparsed rows or combine mismatched releases. Only the first
// and last chunk trigger a rerank, so late downloads don't reshuffle the grid.
export async function readPhotos(
  signal: AbortSignal,
  starterOnly: boolean,
  onReady: (entries: CatalogReference[], done: boolean) => void,
  manifest: Manifest = photoManifest,
) {
  const entries: CatalogReference[] = [];
  const seen = new Set<string>();
  const sources = new Set<string>();
  if (
    !manifest.chunks.length ||
    !Number.isSafeInteger(manifest.total) ||
    manifest.total < 1 ||
    manifest.total > 25000 ||
    manifest.chunks.some(
      (chunk) =>
        !/^photos-[0-9a-f]{12}\.json$/.test(chunk.file) ||
        !Number.isSafeInteger(chunk.count) ||
        chunk.count > 4000 ||
        chunk.count < 1,
    ) ||
    new Set(manifest.chunks.map((chunk) => chunk.file)).size !== manifest.chunks.length ||
    manifest.chunks.reduce((n, c) => n + c.count, 0) !== manifest.total
  )
    throw Error("Invalid photo manifest.");
  for (const [index, chunk] of manifest.chunks.entries()) {
    if (signal.aborted) return;
    let part: CatalogReference[];
    try {
      part = await readChunk(chunk.file, "open-images", signal);
    } catch (error) {
      if (signal.aborted) return;
      if (!entries.length) throw error;
      // Keep all validated chunks, even if the connection drops on the
      // last download. The smaller total gives the artist a retry action.
      onReady(entries, true);
      return;
    }
    if (signal.aborted) return;
    if (part.length !== chunk.count) throw Error("Incomplete photo chunk.");
    for (const { reference } of part) {
      if (seen.has(reference.id) || !reference.landingUrl || sources.has(reference.landingUrl))
        throw Error("Repeated photo source.");
      seen.add(reference.id);
      sources.add(reference.landingUrl);
    }
    entries.push(...part);
    const done = starterOnly || index === manifest.chunks.length - 1;
    if (index === 0 || done) onReady(entries.slice(), done);
    if (done) break;
  }
}

export function present(entries: readonly CatalogReference[], query: CatalogQuery) {
  return rankCatalogReferences(entries, query.descriptor, query.breadth, query.priority).flatMap(
    ({ entry, match, personIndex }) => {
      const subject = entry.descriptors[personIndex];
      return subject
        ? [
            matchedReference(entry.reference, {
              score: match,
              subject,
              multiple: entry.descriptors.length > 1,
            }),
          ]
        : [];
    },
  );
}

// A dedicated worker owns the photo bank. The main-thread fallback keeps
// a bounded first chunk when a browser or its policy disallows workers.
export function createCatalogEngine(emit: (message: CatalogMessage) => void, starterOnly = false) {
  let entries: CatalogReference[] = [];
  const controller = new AbortController();
  const index = new Map<string, CatalogReference>();
  function ready(batch: CatalogReference[], total: number, done: boolean) {
    if (controller.signal.aborted) return;
    entries = batch;
    for (const entry of batch) index.set(entry.reference.id, entry);
    emit({ type: "ready", count: entries.length, total, done });
  }
  async function open(source: CatalogSource) {
    try {
      if (source === "met") {
        const artworks = await readChunk("met-v2.json", "met", controller.signal);
        if (!artworks.length) throw Error("No artworks.");
        ready(artworks, artworks.length, true);
      } else {
        await readPhotos(controller.signal, starterOnly, (batch, done) =>
          ready(batch, PHOTO_COUNT, done),
        );
      }
    } catch {
      if (controller.signal.aborted) return;
      if (entries.length) ready(entries, PHOTO_COUNT, true);
      else
        emit({
          type: "failed",
          message:
            source === "met"
              ? "The Met pose library could not load. Retry or choose The Met · live search."
              : "The photo library could not load. Retry or search the web.",
        });
    }
  }
  return {
    send(request: CatalogRequest) {
      if (controller.signal.aborted) return;
      if (request.type === "open") {
        void open(request.source);
        return;
      }
      const query = request.query;
      const matches = present(entries, query);
      const pinned = query.pinned.flatMap((id) => {
        const entry = index.get(id);
        return entry ? present([entry], query) : [];
      });
      emit({ type: "result", id: query.id, matches, pinned });
    },
    close() {
      controller.abort();
    },
  };
}
