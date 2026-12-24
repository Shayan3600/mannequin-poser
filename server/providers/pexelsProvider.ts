import type { ReferenceImage } from "../../shared/referenceContract.ts";
import { buildReferenceQuery } from "../../shared/referenceQuery.ts";
import type { ReferenceProviderAdapter } from "./providerTypes.ts";
import { cleanText, requestJson, safeUrl } from "./providerUtils.ts";

const PEXELS_PAGE_SIZE = 80;

interface PexelsPhotoDto {
  id?: unknown;
  alt?: unknown;
  url?: unknown;
  photographer?: unknown;
  photographer_url?: unknown;
  src?: { medium?: unknown; large2x?: unknown; original?: unknown };
}

function normalizePexels(item: PexelsPhotoDto, poseLabel: string): ReferenceImage | null {
  const id = typeof item.id === "number" || typeof item.id === "string" ? String(item.id) : "";
  const imageUrl = safeUrl(item.src?.large2x) ?? safeUrl(item.src?.original);
  const thumbnailUrl = safeUrl(item.src?.medium) ?? imageUrl;
  const landingUrl = safeUrl(item.url);
  if (!id || !imageUrl || !thumbnailUrl || !landingUrl) return null;

  const creator = cleanText(item.photographer, "Unknown photographer");
  const title = cleanText(item.alt, `Photo by ${creator}`);
  return {
    id: `pexels-${id}`,
    title,
    alt: title,
    thumbnailUrl,
    imageUrl,
    landingUrl,
    creator,
    creatorUrl: safeUrl(item.photographer_url),
    licenseName: "Pexels License",
    licenseUrl: "https://www.pexels.com/license/",
    attribution: `Photo by ${creator} on Pexels`,
    source: "pexels",
    matchReason: `Keyword match for ${poseLabel}`,
  };
}

export function createPexelsProvider(
  apiKey: string | null,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
): ReferenceProviderAdapter {
  return {
    id: "pexels",
    configured: Boolean(apiKey),
    async search(input) {
      if (!apiKey) return { references: [], rateLimit: null };
      const url = new URL("https://api.pexels.com/v1/search");
      url.searchParams.set("query", buildReferenceQuery(input.query, input.breadth));
      url.searchParams.set("per_page", String(PEXELS_PAGE_SIZE));

      const response = await requestJson(
        fetchImpl,
        url,
        { headers: { Accept: "application/json", Authorization: apiKey } },
        timeoutMs,
      );
      const photos = (response.payload as { photos?: unknown }).photos;
      return {
        references: Array.isArray(photos)
          ? photos
              .slice(0, PEXELS_PAGE_SIZE)
              .map((item) => normalizePexels(item as PexelsPhotoDto, input.poseLabel))
              .filter((item): item is ReferenceImage => item !== null)
          : [],
        rateLimit: response.rateLimit,
      };
    },
  };
}
