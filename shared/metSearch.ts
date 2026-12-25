import { metReference } from "./metReference.ts";
import type { ReferenceImage } from "./referenceContract.ts";

const endpoint = "https://collectionapi.metmuseum.org/public/collection/";
const maxRecords = 48;
const maxResults = 18;

// Share a start-rate ceiling between concurrent searches in this process.
let nextRequest = 0;

export async function searchMet(query: string, signal: AbortSignal, request = fetch) {
  async function read(path: string) {
    signal.throwIfAborted();
    const start = Math.max(nextRequest, Date.now());
    nextRequest = start + 40;
    const delay = start - Date.now();
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    signal.throwIfAborted();
    const response = await request(endpoint + path, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (response.status === 429)
      throw new Error("The Met is rate limiting searches. Try again later.");
    if (!response.ok) return null;
    return (await response.json()) as Record<string, unknown>;
  }

  const params = new URLSearchParams({
    q: query.trim(),
    hasImages: "true",
    limit: String(maxRecords),
  });
  const page = await read(`v1.1/search?${params}`);
  if (page?.total === 0) return [];
  if (!Array.isArray(page?.objectIDs)) throw new Error("The Met search is unavailable.");
  const ids = [
    ...new Set(page.objectIDs.filter((id): id is number => Number.isSafeInteger(id) && id > 0)),
  ].slice(0, maxRecords);
  const results = new Map<number, ReferenceImage>();
  let received = 0;
  let cursor = 0;
  async function worker() {
    while (cursor < ids.length && results.size < maxResults) {
      const id = ids[cursor++];
      if (!id) continue;
      const work = await read(`v1/objects/${id}`);
      if (work?.objectID !== id) continue;
      received++;
      if (work.isPublicDomain !== true) continue;
      const reference = metReference({
        id: String(id),
        title: work.title,
        creator: work.artistDisplayName || work.culture,
        imageUrl: work.primaryImage,
        thumbnailUrl: work.primaryImageSmall,
        objectDate: work.objectDate,
        medium: work.medium,
        objectName: work.objectName,
      });
      if (reference) results.set(id, reference);
    }
  }
  try {
    await Promise.all(Array.from({ length: 5 }, worker));
  } catch (error) {
    cursor = ids.length;
    if (signal.aborted && signal.reason?.name !== "TimeoutError") throw error;
    if (!results.size) throw error;
  }
  if (ids.length && !received) throw new Error("The Met artwork records are unavailable.");
  return ids.flatMap((id) => results.get(id) ?? []).slice(0, maxResults);
}
