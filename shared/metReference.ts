import type { ReferenceImage } from "./referenceContract.ts";

function imageUrl(value: unknown) {
  if (typeof value !== "string" || !/^https:\/\/images2?\.metmuseum\.org\/CRDImages\//i.test(value))
    return null;
  try {
    return new URL(value).href;
  } catch {
    return null;
  }
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

// The builder checks public-domain status before writing a catalog entry.
// Live results must pass the same check in the search adapter.
export function metReference(row: Record<string, unknown>): ReferenceImage | null {
  const image = imageUrl(row.imageUrl);
  const thumbnail = imageUrl(row.thumbnailUrl);
  if (!image || !thumbnail || typeof row.id !== "string" || !/^[1-9]\d{0,9}$/.test(row.id))
    return null;
  const creator = text(row.creator) || "Unknown artist";
  const title = text(row.title) || "Untitled";
  return {
    id: `met-${row.id}`,
    title,
    alt: title,
    creator,
    creatorUrl: null,
    thumbnailUrl: thumbnail,
    imageUrl: image,
    landingUrl: `https://www.metmuseum.org/art/collection/search/${row.id}`,
    licenseName: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    attribution: [creator, title, "The Metropolitan Museum of Art", "CC0"].join(" · "),
    source: "met",
    matchReason: "The Met collection search",
    artwork: {
      objectName: text(row.objectName),
      objectDate: text(row.objectDate),
      medium: text(row.medium),
    },
  };
}
