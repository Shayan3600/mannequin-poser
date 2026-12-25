import type { ReferenceImage } from "./referenceContract.ts";
import {
  buildReferenceQueries,
  mergeReferenceBatches,
  REFERENCE_POOL_SIZE,
} from "./referenceQuery.ts";

const WIKIMEDIA_SEARCH_URL = "https://commons.wikimedia.org/w/api.php";
const COMMONS_PAGE_SIZE = 40;

interface WikimediaMetadataValue {
  value?: unknown;
}

interface WikimediaImageInfo {
  url?: unknown;
  thumburl?: unknown;
  descriptionurl?: unknown;
  mime?: unknown;
  extmetadata?: Record<string, WikimediaMetadataValue>;
}

interface WikimediaPage {
  pageid?: unknown;
  index?: number;
  title?: unknown;
  imageinfo?: WikimediaImageInfo[];
}

function cleanText(value: unknown, fallback: string) {
  if (typeof value !== "string") return fallback;
  const normalized = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
  return normalized || fallback;
}

function safeUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function metadataText(
  metadata: Record<string, WikimediaMetadataValue> | undefined,
  key: string,
  fallback: string,
) {
  return cleanText(metadata?.[key]?.value, fallback);
}

function normalizeWikimediaPage(page: WikimediaPage, poseLabel: string): ReferenceImage | null {
  const id = typeof page.pageid === "number" ? String(page.pageid) : "";
  const info = page.imageinfo?.[0];
  const imageUrl = safeUrl(info?.url);
  const thumbnailUrl = safeUrl(info?.thumburl) ?? imageUrl;
  const landingUrl = safeUrl(info?.descriptionurl);
  if (!id || !info || !imageUrl || !thumbnailUrl || !landingUrl) return null;
  if (info.mime && !["image/jpeg", "image/png", "image/webp"].includes(String(info.mime))) {
    return null;
  }

  const rawTitle = cleanText(page.title, "Untitled reference").replace(/^File:/i, "");
  const description = metadataText(info.extmetadata, "ImageDescription", rawTitle);
  const creator = metadataText(
    info.extmetadata,
    "Artist",
    metadataText(info.extmetadata, "Credit", "Unknown creator"),
  );
  const licenseName = metadataText(
    info.extmetadata,
    "LicenseShortName",
    metadataText(info.extmetadata, "UsageTerms", "See source license"),
  );

  return {
    id: `wikimedia-${id}`,
    title: rawTitle,
    alt: description.slice(0, 240),
    thumbnailUrl,
    imageUrl,
    landingUrl,
    creator,
    creatorUrl: null,
    licenseName,
    licenseUrl: safeUrl(info.extmetadata?.LicenseUrl?.value),
    attribution: `${creator}, ${licenseName}`,
    source: "wikimedia",
    matchReason: `Keyword candidate for ${poseLabel}`,
  };
}

class CommonsSearchError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Wikimedia Commons search failed with status ${status}.`);
    this.status = status;
  }
}

async function searchCommonsPage(query: string, poseLabel: string, signal?: AbortSignal) {
  const url = new URL(WIKIMEDIA_SEARCH_URL);
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", `${query} filetype:bitmap`);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", String(COMMONS_PAGE_SIZE));
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|mime|extmetadata");
  url.searchParams.set(
    "iiextmetadatafilter",
    "ImageDescription|Artist|Credit|LicenseShortName|UsageTerms|LicenseUrl",
  );
  url.searchParams.set("iiurlwidth", "640");
  url.searchParams.set("format", "json");
  url.searchParams.set("formatversion", "2");
  url.searchParams.set("origin", "*");

  const timeout = AbortSignal.timeout(5_000);
  const request: RequestInit = {
    headers: {
      Accept: "application/json",
      "Api-User-Agent": "MannequinPoser/1.0 (https://github.com/Shayan3600/mannequin-poser)",
    },
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    credentials: "omit",
  };
  const response = await fetch(url, request);
  if (!response.ok) throw new CommonsSearchError(response.status);

  const payload = (await response.json()) as {
    query?: { pages?: WikimediaPage[] };
    error?: unknown;
  };
  if (payload.error) throw new Error("Wikimedia Commons could not complete this search.");
  const pages = payload.query?.pages;
  if (!Array.isArray(pages)) return [];
  return pages
    .sort((first, second) => (first.index ?? 0) - (second.index ?? 0))
    .map((page) => normalizeWikimediaPage(page, poseLabel))
    .filter((reference): reference is ReferenceImage => reference !== null)
    .slice(0, COMMONS_PAGE_SIZE);
}

export async function searchCommonsSupplement(
  query: string,
  poseLabel: string,
  signal?: AbortSignal,
) {
  const [fullFigureQuery] = buildReferenceQueries(query, 50);
  return fullFigureQuery ? searchCommonsPage(fullFigureQuery, poseLabel, signal) : [];
}

export async function searchWikimediaCommons(
  query: string,
  breadth: number,
  poseLabel: string,
  signal?: AbortSignal,
) {
  const batches: ReferenceImage[][] = [];
  let firstError: unknown;
  for (const variant of buildReferenceQueries(query, breadth)) {
    try {
      batches.push(await searchCommonsPage(variant, poseLabel, signal));
    } catch (error) {
      if (signal?.aborted) throw error;
      firstError ??= error;
      if (error instanceof CommonsSearchError && error.status === 429) break;
    }
    const merged = mergeReferenceBatches(batches);
    if (merged.length >= REFERENCE_POOL_SIZE) return merged;
  }
  if (batches.length === 0 && firstError) throw firstError;
  return mergeReferenceBatches(batches);
}
