import type { ReferenceImage } from "../../shared/referenceContract.ts";
import { buildReferenceQuery } from "../../shared/referenceQuery.ts";
import type { ReferenceProviderAdapter } from "./providerTypes.ts";
import { cleanText, requestJson, safeUrl } from "./providerUtils.ts";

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

function normalizeOpenverse(item: OpenverseImageDto, poseLabel: string): ReferenceImage | null {
  const id = cleanText(item.id, "");
  const imageUrl = safeUrl(item.url);
  const thumbnailUrl = safeUrl(item.thumbnail) ?? imageUrl;
  if (!id || !imageUrl || !thumbnailUrl) return null;

  const creator = cleanText(item.creator, "Unknown creator");
  const license = cleanText(item.license, "Unknown license").toUpperCase();
  const version = cleanText(item.license_version, "");
  const licenseName = version ? `${license} ${version}` : license;

  return {
    id: `openverse-${id}`,
    title: cleanText(item.title, "Untitled reference"),
    alt: cleanText(item.title, `Creative reference by ${creator}`),
    thumbnailUrl,
    imageUrl,
    landingUrl: safeUrl(item.foreign_landing_url),
    creator,
    creatorUrl: safeUrl(item.creator_url),
    licenseName,
    licenseUrl: safeUrl(item.license_url),
    attribution: cleanText(item.attribution, `${creator}, ${licenseName}`),
    source: "openverse",
    matchReason: `Keyword match for ${poseLabel}`,
  };
}

export function createOpenverseProvider(
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
): ReferenceProviderAdapter {
  return {
    id: "openverse",
    configured: true,
    async search(input) {
      const url = new URL("https://api.openverse.org/v1/images/");
      url.searchParams.set("q", buildReferenceQuery(input.query, input.breadth));
      url.searchParams.set("page_size", "12");
      url.searchParams.set("mature", "false");
      url.searchParams.set("filter_dead", "true");
      url.searchParams.set("license", "cc0,pdm,by");

      const response = await requestJson(
        fetchImpl,
        url,
        { headers: { Accept: "application/json" } },
        timeoutMs,
      );
      const results = (response.payload as { results?: unknown }).results;
      return {
        references: Array.isArray(results)
          ? results
              .slice(0, 12)
              .map((item) => normalizeOpenverse(item as OpenverseImageDto, input.poseLabel))
              .filter((item): item is ReferenceImage => item !== null)
          : [],
        rateLimit: response.rateLimit,
      };
    },
  };
}
