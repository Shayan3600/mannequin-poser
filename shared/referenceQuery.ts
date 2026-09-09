export function buildReferenceQuery(query: string, breadth: number) {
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
