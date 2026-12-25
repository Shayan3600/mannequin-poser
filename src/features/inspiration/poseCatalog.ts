import { metReference } from "../../../shared/metReference";
import {
  canonicalJointIds,
  POSE_ARTICULATION_LENGTH,
  POSE_DESCRIPTOR_VERSION,
  type PoseDescriptor,
  rankPoseMatch,
  scorePoseSimilarity,
} from "../pose-matching";
import type { ReferenceImage } from "./referenceTypes";

const LICENSE_URL = "https://creativecommons.org/licenses/by/2.0/";
const OPEN_IMAGES_URL = "https://open-images-dataset.s3.amazonaws.com/test/";
const CATALOG_PATH = `${import.meta.env.BASE_URL}reference-catalog/open-images-v1.json`;
const MET_PATH = `${import.meta.env.BASE_URL}reference-catalog/met-v2.json`;
export const CATALOG_BROWSE_LIMIT = 72;
export const MIN_CATALOG_SIZE = 1_200;

export interface CatalogReference {
  reference: ReferenceImage;
  descriptors: readonly PoseDescriptor[];
  seatedContext: boolean;
}

interface CatalogRow {
  id: string;
  title: string;
  creator: string;
  creatorUrl: string | null;
  landingUrl: string;
  thumbnailUrl: string;
  tags: string[];
  poses: unknown[];
}

function sourceUrl(value: unknown, domain: string) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === domain || url.hostname.endsWith(`.${domain}`))
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function decodePose(value: unknown): PoseDescriptor | null {
  if (!Array.isArray(value) || (value.length !== 2 && value.length !== 3)) return null;
  const [coordinates, visibility, articulation] = value;
  if (
    !Array.isArray(coordinates) ||
    coordinates.length !== canonicalJointIds.length * 2 ||
    !coordinates.every((v: unknown) => typeof v === "number" && Number.isFinite(v)) ||
    !Array.isArray(visibility) ||
    visibility.length !== canonicalJointIds.length ||
    !visibility.every(
      (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1,
    ) ||
    visibility.filter((v) => v >= 0.4).length < 11
  )
    return null;
  const angles: unknown = articulation;
  if (
    angles !== undefined &&
    (!Array.isArray(angles) ||
      angles.length !== POSE_ARTICULATION_LENGTH ||
      !angles.every(
        (angle: unknown) =>
          angle === null ||
          (typeof angle === "number" && Number.isFinite(angle) && angle >= 0 && angle <= 1),
      ))
  )
    return null;
  return {
    version: POSE_DESCRIPTOR_VERSION,
    coordinates,
    visibility,
    ...(Array.isArray(angles) ? { articulation: angles } : {}),
  };
}

export type CatalogSource = "open-images" | "met";

export function parsePoseCatalog(
  payload: unknown,
  source: CatalogSource = "open-images",
): CatalogReference[] {
  if (!payload || typeof payload !== "object") throw new Error("Invalid pose library.");
  const {
    schema,
    descriptor,
    images,
    source: declaredSource,
  } = payload as {
    source?: unknown;
    schema?: unknown;
    descriptor?: unknown;
    images?: unknown;
  };
  if (
    schema !== 1 ||
    (declaredSource ?? "open-images") !== source ||
    descriptor !== POSE_DESCRIPTOR_VERSION ||
    !Array.isArray(images) ||
    images.length > 10_000
  ) {
    throw new Error("Unsupported pose library.");
  }

  const entries: CatalogReference[] = [];
  const ids = new Set<string>();
  const sources = new Set<string>();
  for (const row of images as Array<Partial<CatalogRow> | null>) {
    if (
      !row ||
      typeof row.id !== "string" ||
      ids.has(row.id) ||
      typeof row.title !== "string" ||
      typeof row.creator !== "string" ||
      !row.creator.trim() ||
      !Array.isArray(row.poses) ||
      row.poses.length > 2
    )
      continue;
    const descriptors = row.poses.map(decodePose).filter((pose) => pose !== null);
    if (descriptors.length === 0) continue;
    if (source === "met") {
      const reference = metReference(row);
      if (!reference || sources.has(reference.imageUrl)) continue;
      ids.add(row.id);
      sources.add(reference.imageUrl);
      entries.push({
        reference,
        descriptors,
        seatedContext: /\b(?:seated|sitting)\b/i.test(row.title),
      });
      continue;
    }
    const landingUrl = sourceUrl(row.landingUrl, "flickr.com");
    if (!/^[0-9a-f]{16}$/.test(row.id) || !landingUrl || sources.has(landingUrl)) continue;
    const imageUrl = `${OPEN_IMAGES_URL}${row.id}.jpg`;
    const thumbnailUrl = sourceUrl(row.thumbnailUrl, "staticflickr.com") ?? imageUrl;
    ids.add(row.id);
    sources.add(landingUrl);
    entries.push({
      reference: {
        id: `open-images-${row.id}`,
        title: row.title,
        alt: row.title,
        imageUrl,
        thumbnailUrl,
        landingUrl,
        creator: row.creator,
        creatorUrl: sourceUrl(row.creatorUrl, "flickr.com"),
        licenseName: "CC BY 2.0",
        licenseUrl: LICENSE_URL,
        attribution: `${row.creator} · CC BY 2.0 · Open Images`,
        source: "open-images",
        matchReason: "Indexed pose reference",
      },
      descriptors,
      seatedContext:
        (Array.isArray(row.tags) && row.tags.some((tag) => tag === "chair" || tag === "bench")) ||
        /\b(?:sitting|seated|sits)\b/i.test(row.title),
    });
  }
  return entries;
}

export async function loadPoseCatalog(signal: AbortSignal, source: CatalogSource = "open-images") {
  const response = await fetch(source === "met" ? MET_PATH : CATALOG_PATH, {
    cache: "no-cache",
    signal: AbortSignal.any([signal, AbortSignal.timeout(7_000)]),
  });
  if (!response.ok) throw new Error("The pose library could not be loaded.");
  const entries = parsePoseCatalog(await response.json(), source);
  if (entries.length < (source === "met" ? 1 : MIN_CATALOG_SIZE))
    throw new Error("The pose library is incomplete.");
  return entries;
}

// Artworks have no depth estimates. Compare projected support as well as individual
// joints. A folded shin can put the ankle near knee height even with an upright
// torso. Paired averages also work for profiles with one occluded leg.
function projectedStance(pose: PoseDescriptor) {
  const pair = (id: "leftShoulder" | "leftKnee" | "leftAnkle", axis: 0 | 1) => {
    const left = canonicalJointIds.indexOf(id);
    const values = [left, left + 1].flatMap((i) =>
      (pose.visibility[i] ?? 0) >= 0.4 ? [pose.coordinates[2 * i + axis] ?? 0] : [],
    );
    return values.length ? values.reduce((a, b) => a + b) / values.length : undefined;
  };
  const shoulder = pair("leftShoulder", 0);
  const knee = pair("leftKnee", 1);
  const ankle = pair("leftAnkle", 1);
  return [
    shoulder === undefined ? undefined : Math.abs(shoulder),
    knee,
    ankle,
    ankle === undefined || knee === undefined ? undefined : ankle - knee,
  ];
}

function stanceDistance(
  a: ReturnType<typeof projectedStance>,
  b: ReturnType<typeof projectedStance>,
) {
  return (
    a.reduce<number>((sum, x, i) => {
      const y = b[i];
      return x === undefined || y === undefined ? sum : sum + Math.min(1, Math.abs(x - y));
    }, 0) / a.length
  );
}

export function rankCatalogReferences(
  entries: readonly CatalogReference[],
  query: PoseDescriptor,
  breadth = 50,
) {
  const angles = query.articulation;
  const stance = projectedStance(query);
  const seatedQuery =
    angles &&
    [2, 3].every((index) => (angles[index] ?? 1) < 0.7) &&
    [4, 5].every((index) => (angles[index] ?? 0) > 0.28);
  const ranked = entries
    .flatMap((entry) => {
      const match = entry.descriptors.reduce<ReturnType<typeof scorePoseSimilarity> | undefined>(
        (best, pose) => {
          try {
            let next = scorePoseSimilarity(query, pose);
            if (entry.reference.source === "met" && !pose.articulation) {
              const distance = next.distance + 0.65 * stanceDistance(stance, projectedStance(pose));
              next = { ...next, distance, similarity: 1 / (1 + distance) };
            }
            return !best || rankPoseMatch(next) > rankPoseMatch(best) ? next : best;
          } catch {
            return best;
          }
        },
        undefined,
      );
      if (!match || match.coverage < 0.55) return [];
      const score = rankPoseMatch(match);
      // Similar-looking crouches and jumps can score well against a seated silhouette.
      // Use furniture context to break near matches, after the geometry has passed.
      const preference = seatedQuery && entry.seatedContext && score >= 0.48 ? 0.12 : 0;
      return [{ entry, match, score, order: score + preference }];
    })
    .sort((a, b) => b.order - a.order);

  // Keep near-identical shoots from crowding the top of the list.
  const selected: typeof ranked = [];
  const deferred: typeof ranked = [];
  const artists = new Map<string, number>();
  const photographerLimit = breadth < 33 ? 6 : breadth < 67 ? 3 : 2;
  for (const item of ranked) {
    const { creator, creatorUrl } = item.entry.reference;
    const key = creator === "Unknown artist" ? item.entry.reference.id : (creatorUrl ?? creator);
    const count = artists.get(key) ?? 0;
    if (count >= photographerLimit) deferred.push(item);
    else {
      artists.set(key, count + 1);
      selected.push(item);
    }
    if (selected.length >= CATALOG_BROWSE_LIMIT) break;
  }
  return [...selected, ...deferred].slice(0, CATALOG_BROWSE_LIMIT);
}
