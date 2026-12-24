import type { ReferenceImage } from "./referenceContract.ts";

export const REFERENCE_POOL_SIZE = 96;
export const OPENVERSE_PAGE_SIZE = 20;
export const OPENVERSE_MAX_PAGES = 3;

export function buildReferenceQuery(query: string, breadth: number) {
  const trimmed = query.trim().slice(0, 160);
  if (breadth < 67) return trimmed;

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

  return poseTerm ? `${poseTerm} full body portrait` : "full body portrait person";
}

export function buildReferenceQueries(query: string, breadth: number): string[] {
  const original = query.trim().slice(0, 160);
  const action = original
    .replace(/\bfull[- ](?:body|length)\b/gi, "")
    .replace(/\s+(?:portrait|photograph|pose reference)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const alternate = action
    .replace(/\breaching upward\b/i, "arm raised")
    .replace(/\bseated\b/i, "sitting")
    .replace(/\bcontrapposto\b/i, "weight on one leg");
  const fullFigure = action ? `${action.slice(0, 140)} full body` : "full body person";
  const photo = alternate ? `${alternate.slice(0, 145)} photograph` : "person photograph";
  const variants = breadth < 33 ? [original, fullFigure, photo] : [fullFigure, original, photo];
  return [...new Set(variants)];
}

export function mergeReferenceBatches(batches: readonly ReferenceImage[][]): ReferenceImage[] {
  const references: ReferenceImage[] = [];
  const ids = new Set<string>();
  const urls = new Set<string>();
  const largestBatch = Math.max(0, ...batches.map((batch) => batch.length));
  for (let index = 0; index < largestBatch && references.length < REFERENCE_POOL_SIZE; index += 1) {
    for (const batch of batches) {
      const reference = batch[index];
      if (!reference || ids.has(reference.id) || urls.has(reference.imageUrl)) continue;
      ids.add(reference.id);
      urls.add(reference.imageUrl);
      references.push(reference);
      if (references.length === REFERENCE_POOL_SIZE) return references;
    }
  }
  return references;
}
