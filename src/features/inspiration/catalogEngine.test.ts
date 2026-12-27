import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PoseDescriptor } from "../pose-matching";
import {
  type CatalogMessage,
  type CatalogQuery,
  type CatalogRequest,
  createCatalogEngine,
  PHOTO_COUNT,
  present,
  readPhotos,
} from "./catalogEngine";
import manifest from "./photoManifest.json";
import { parsePoseCatalog } from "./poseCatalog";
import { latestOnly, useCatalog } from "./useCatalog";

const descriptor: PoseDescriptor = {
  version: "pose-2d-v2",
  coordinates: [
    0, -1.5, 0.4, -1, -0.4, -1, 0.6, -0.5, -0.6, -0.5, 0.65, 0, -0.65, 0, 0.2, 0, -0.2, 0, 0.2, 0.7,
    -0.2, 0.7, 0.2, 1.5, -0.2, 1.5,
  ],
  visibility: Array(13).fill(0.96),
  articulation: [1, 1, 1, 1, 0, 0],
  source: "mannequin",
};
const query = (id: number): CatalogQuery => ({
  descriptor,
  id,
  priority: "balanced",
  breadth: 50,
  pinned: [],
});
const chunk = (n: number) => ({ file: `photos-${String(n).padStart(12, "0")}.json`, count: 1 });
const index = { chunks: [chunk(1), chunk(2), chunk(3)], total: 3 };
function photo(n: number) {
  return {
    id: n.toString(16).padStart(16, "0"),
    split: "test",
    title: "Standing",
    creator: `Artist ${n}`,
    landingUrl: `https://www.flickr.com/photos/artist/${n}`,
    poses: [
      [
        descriptor.coordinates,
        descriptor.visibility,
        descriptor.articulation,
        [0.5, 0.5, 0.2, 0.2],
      ],
    ],
  };
}
const photoResponse = (...ids: number[]) => ({
  ok: true,
  json: async () => ({ schema: 2, descriptor: descriptor.version, images: ids.map(photo) }),
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("Incremental pose library", () => {
  it("shows a stable starter set, then one complete bank", async () => {
    let id = 0;
    const fetcher = vi.fn(async () => photoResponse(++id));
    vi.stubGlobal("fetch", fetcher);
    const snapshots: Array<[number, boolean]> = [],
      first = vi.fn();
    await readPhotos(
      new AbortController().signal,
      false,
      (entries, done) => {
        snapshots.push([entries.length, done]);
        if (!done) first(entries);
      },
      index,
    );
    expect(snapshots).toEqual([
      [1, false],
      [3, true],
    ]);
    expect(first.mock.calls[0]?.[0]).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("limits fallback work to one chunk and never reads after cancellation", async () => {
    const fetcher = vi.fn().mockResolvedValue(photoResponse(1));
    vi.stubGlobal("fetch", fetcher);
    const callback = vi.fn();
    const controller = new AbortController();
    await readPhotos(controller.signal, true, callback, index);
    expect(callback).toHaveBeenCalledWith(expect.any(Array), true);
    controller.abort();
    await readPhotos(controller.signal, false, callback, index);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(callback).toHaveBeenCalledOnce();
  });
  it("rejects inconsistent manifests without contacting any source", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    for (const bad of [
      { ...index, total: 4 },
      { chunks: [chunk(1), chunk(1)], total: 2 },
      { chunks: [{ file: "../bad", count: 1 }], total: 1 },
      { chunks: [{ ...chunk(1), count: 4001 }], total: 4001 },
    ]) {
      await expect(readPhotos(new AbortController().signal, false, vi.fn(), bad)).rejects.toThrow(
        "manifest",
      );
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects a repeated source or a chunk that silently drops rows", async () => {
    const fetcher = vi.fn().mockResolvedValue(photoResponse(1));
    vi.stubGlobal("fetch", fetcher);
    const callback = vi.fn();
    await expect(readPhotos(new AbortController().signal, false, callback, index)).rejects.toThrow(
      "Repeated",
    );
    expect(callback).toHaveBeenCalledTimes(1);
    fetcher.mockResolvedValue(photoResponse());
    await expect(readPhotos(new AbortController().signal, false, callback, index)).rejects.toThrow(
      "Incomplete",
    );
  });
  it("keeps every verified chunk after a late network failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(photoResponse(1))
        .mockResolvedValueOnce(photoResponse(2))
        .mockRejectedValue(Error("offline")),
    );
    const snapshots: number[] = [];
    await readPhotos(
      new AbortController().signal,
      false,
      (entries) => snapshots.push(entries.length),
      index,
    );
    expect(snapshots).toEqual([1, 2]);
  });

  it("keeps partial results useful when the next download fails and re-scores a pinned person", async () => {
    const count = manifest.chunks[0]?.count ?? 0;
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(photoResponse(...Array.from({ length: count }, (_, n) => n + 1)))
        .mockRejectedValue(Error("offline")),
    );
    const seen: CatalogMessage[] = [];
    const engine = createCatalogEngine((message) => seen.push(message));
    engine.send({ type: "open", source: "open-images" });
    await waitFor(() =>
      expect(seen.at(-1)).toEqual({ type: "ready", count, total: PHOTO_COUNT, done: true }),
    );
    const id = `open-images-${photo(count).id}`;
    engine.send({ type: "rank", query: { ...query(9), pinned: [id] } });
    const last = seen.at(-1);
    if (last?.type !== "result") throw Error("missing reply");
    expect(last.matches).toHaveLength(72);
    expect(last.pinned[0]?.id).toEqual(id);
    expect(last.pinned[0]?.detail?.subject.imageFrame).toEqual([0.5, 0.5, 0.2, 0.2]);
    engine.close();
    engine.send({ type: "rank", query: query(10) });
    expect(seen.at(-1)).toBe(last);
  });
});

class FakeWorker {
  static latest: FakeWorker;
  onmessage?: (event: { data: CatalogMessage }) => void;
  onerror?: (event: Event) => void;
  postMessage = vi.fn<(message: CatalogRequest) => void>();
  terminate = vi.fn();
  constructor() {
    FakeWorker.latest = this;
  }
  answer(data: CatalogMessage) {
    this.onmessage?.({ data });
  }
  latestQuery() {
    const request = this.postMessage.mock.calls.at(-1)?.[0];
    if (request?.type !== "rank") throw Error("No rank request");
    return request.query;
  }
}

describe("Latest pose scheduling", () => {
  it("keeps photos and pins visible without carrying old scores or flips into a new comparison", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    const entries = parsePoseCatalog(await photoResponse(1, 2).json());
    const [original, second] = present(entries, query(1));
    if (!original?.detail || !second?.detail) throw Error("Missing test matches");
    const first = {
      ...original,
      matchReason: "90% pose similarity · mirrored view",
      detail: { ...original.detail, score: { ...original.detail.score, mirrored: true } },
    };
    const pins = new Set([second.id]);
    const { result, rerender, unmount } = renderHook(
      ({ pose, priority }: { pose: PoseDescriptor; priority: CatalogQuery["priority"] }) =>
        useCatalog(pose, 50, pins, priority),
      { initialProps: { pose: descriptor, priority: "balanced" as CatalogQuery["priority"] } },
    );
    act(() => result.current.open("open-images"));
    const worker = FakeWorker.latest;
    act(() => worker.answer({ type: "ready", count: 2, total: 2, done: true }));
    const answer = (id: number) =>
      act(() =>
        worker.answer({
          type: "result",
          id,
          matches: [first],
          pinned: [second],
        }),
      );
    const initial = worker.latestQuery();
    answer(initial.id);
    expect(result.current.matches).toEqual([first]);
    expect(result.current.pinned).toEqual([second]);

    const changed = {
      ...descriptor,
      coordinates: descriptor.coordinates.map((n, i) => (i === 10 ? n + 0.5 : n)),
    };
    rerender({ pose: changed, priority: "balanced" });
    const expectPreview = () => {
      expect(result.current.matches.map((item) => item.id)).toEqual([first.id]);
      expect(result.current.pinned.map((item) => item.id)).toEqual([second.id]);
      for (const ref of [...result.current.matches, ...result.current.pinned]) {
        expect(ref.detail).toBeUndefined();
        expect(ref.matchReason).not.toContain("%");
      }
    };
    expectPreview();
    act(() => vi.advanceTimersByTime(80));
    const delayed = worker.latestQuery();
    rerender({ pose: changed, priority: "view" });
    act(() => vi.advanceTimersByTime(80));
    // An old duplicate reply cannot finish a different request or drain the queue.
    answer(initial.id);
    expect(worker.latestQuery().id).toBe(delayed.id);
    answer(delayed.id);
    expectPreview();
    const latest = worker.latestQuery();
    expect(latest.priority).toBe("view");
    expect(latest.id).toBeGreaterThan(delayed.id);
    const updated = present(entries, latest);
    const [freshMatch, freshPin] = updated;
    if (!freshMatch || !freshPin) throw Error("Missing updated matches");
    act(() =>
      worker.answer({ type: "result", id: latest.id, matches: [freshMatch], pinned: [freshPin] }),
    );
    expect(result.current.ranking).toBe(false);
    expect(result.current.matches).toEqual([freshMatch]);
    expect(result.current.pinned).toEqual([freshPin]);
    expect(freshMatch.matchReason).not.toEqual(first.matchReason);
    rerender({ pose: changed, priority: "gesture" });
    expectPreview();
    unmount();
  });
  it("keeps one active and one pending query, or discards the queue", () => {
    const jobs: number[] = [];
    const queue = latestOnly((req) => jobs.push(req.id));
    for (const id of [1, 2, 3, 4]) queue.request(query(id));
    expect(jobs).toEqual([1]);
    queue.finish();
    expect(jobs).toEqual([1, 4]);
    queue.request(query(5));
    queue.clear();
    queue.finish();
    expect(jobs).toEqual([1, 4]);
  });
  it("never displays a delayed reply after editing, choosing a new source, or closing", () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    const pins = new Set<string>();
    const { result, rerender, unmount } = renderHook(
      ({ p }: { p: PoseDescriptor | null }) => useCatalog(p, 50, pins, "balanced"),
      { initialProps: { p: descriptor as PoseDescriptor | null } },
    );
    act(() => result.current.open("open-images"));
    const worker = FakeWorker.latest;
    act(() => worker.answer({ type: "ready", count: 2000, total: 2000, done: true }));
    const first = worker.latestQuery();
    rerender({ p: { ...descriptor } });
    act(() => vi.advanceTimersByTime(80));
    expect(worker.latestQuery().id).toBe(first.id);
    act(() => worker.answer({ type: "result", id: first.id, matches: [], pinned: [] }));
    expect(result.current.ranking).toBe(true);
    const latest = worker.latestQuery();
    expect(latest.id).toBeGreaterThan(first.id);
    act(() => worker.answer({ type: "result", id: latest.id, matches: [], pinned: [] }));
    expect(result.current.ranking).toBe(false);
    rerender({ p: null });
    expect(result.current.matches).toEqual([]);
    act(() => result.current.open(null));
    expect(worker.terminate).toHaveBeenCalled();
    act(() => worker.answer({ type: "failed", message: "Late failure" }));
    expect(result.current.failure).toBe("");
    unmount();
  });
  it("uses a bounded fallback if a worker script is blocked after construction", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const count = manifest.chunks[0]?.count ?? 0;
    const fetcher = vi
      .fn()
      .mockResolvedValue(photoResponse(...Array.from({ length: count }, (_, n) => n)));
    vi.stubGlobal("fetch", fetcher);
    const pins = new Set<string>();
    const { result, unmount } = renderHook(() => useCatalog(null, 50, pins, "balanced"));
    act(() => result.current.open("open-images"));
    act(() => FakeWorker.latest.onerror?.(new Event("error")));
    await waitFor(() => expect(result.current.ready?.done).toBe(true));
    expect(result.current.ready?.count).toBe(count);
    expect(fetcher).toHaveBeenCalledOnce();
    unmount();
  });
});
