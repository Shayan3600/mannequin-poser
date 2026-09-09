import type { ReferenceImage } from "./referenceTypes";

const OPENVERSE_SEARCH_URL = "https://api.openverse.org/v1/images/";

interface OpenverseImageDto {
  id?: unknown;
  title?: unknown;
  thumbnail?: unknown;
  url?: unknown;
  foreign_landing_url?: unknown;
  creator?: unknown;
  creator_url?: unknown;
  license?: unknown;
  license_version?: unknown;
  license_url?: unknown;
  attribution?: unknown;
}

interface OpenverseResponseDto {
  results?: unknown;
}

function text(value: unknown, fallback: string) {
  if (typeof value !== "string") return fallback;
  const normalized = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized || fallback;
}

function optionalUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function normalizeResult(result: OpenverseImageDto, poseLabel: string): ReferenceImage | null {
  const id = text(result.id, "");
  const imageUrl = optionalUrl(result.url);
  const thumbnailUrl = optionalUrl(result.thumbnail) ?? imageUrl;
  if (!id || !imageUrl || !thumbnailUrl) return null;

  const creator = text(result.creator, "Unknown creator");
  const license = text(result.license, "Unknown license").toUpperCase();
  const licenseVersion = text(result.license_version, "");
  const licenseName = licenseVersion ? `${license} ${licenseVersion}` : license;

  return {
    id: `openverse-${id}`,
    title: text(result.title, "Untitled reference"),
    alt: text(result.title, `Creative reference by ${creator}`),
    thumbnailUrl,
    imageUrl,
    landingUrl: optionalUrl(result.foreign_landing_url),
    creator,
    creatorUrl: optionalUrl(result.creator_url),
    licenseName,
    licenseUrl: optionalUrl(result.license_url),
    attribution: text(result.attribution, `${creator}, ${licenseName}`),
    source: "openverse",
    matchReason: `Keyword match for ${poseLabel}`,
  };
}

export function buildOpenverseQuery(query: string, breadth: number) {
  const trimmed = query.trim().slice(0, 160);
  if (breadth < 34) return trimmed;
  if (breadth >= 67) return "portrait people";

  const genericTerms = new Set([
    "arm",
    "body",
    "both",
    "candid",
    "dynamic",
    "full",
    "movement",
    "one",
    "people",
    "person",
    "photography",
    "portrait",
    "pose",
    "reference",
    "relaxed",
  ]);
  const poseTerm = trimmed
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/[^a-z-]/g, ""))
    .find((term) => term && !genericTerms.has(term));

  return poseTerm ? `${poseTerm} portrait` : "portrait people";
}

export async function searchOpenverse(
  query: string,
  breadth: number,
  poseLabel: string,
  signal?: AbortSignal,
) {
  const url = new URL(OPENVERSE_SEARCH_URL);
  url.searchParams.set("q", buildOpenverseQuery(query, breadth));
  url.searchParams.set("page_size", "12");
  url.searchParams.set("mature", "false");
  url.searchParams.set("filter_dead", "true");
  url.searchParams.set("license", "cc0,pdm,by");

  const request: RequestInit = { headers: { Accept: "application/json" } };
  if (signal) request.signal = signal;
  const response = await fetch(url, request);
  if (!response.ok) {
    throw new Error(`Openverse search failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as OpenverseResponseDto;
  if (!Array.isArray(payload.results)) {
    throw new Error("Openverse returned an unexpected response.");
  }

  return payload.results
    .map((item) => normalizeResult(item as OpenverseImageDto, poseLabel))
    .filter((item): item is ReferenceImage => item !== null);
}
