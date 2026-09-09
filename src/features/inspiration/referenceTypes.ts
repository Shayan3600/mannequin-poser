export type ReferenceSource = "openverse" | "local";

export interface ReferenceImage {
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
  source: ReferenceSource;
  matchReason: string;
}

export function isPersistableReference(reference: ReferenceImage) {
  return reference.source !== "local";
}
