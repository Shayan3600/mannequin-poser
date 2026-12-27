import { useEffect, useRef, useState } from "react";
import type { MatchPriority, PoseDescriptor } from "../pose-matching";
import {
  type CatalogMessage,
  type CatalogQuery,
  type CatalogRequest,
  createCatalogEngine,
  type DisplayReference,
} from "./catalogEngine";
import type { CatalogSource } from "./poseCatalog";

type Ready = Extract<CatalogMessage, { type: "ready" }>;
type Result = Extract<CatalogMessage, { type: "result" }> &
  Pick<CatalogQuery, "descriptor" | "priority">;
interface Connection {
  send(command: CatalogRequest): void;
  close(): void;
}

function connect(source: CatalogSource, receive: (message: CatalogMessage) => void): Connection {
  if (source === "met" || typeof Worker === "undefined") return createCatalogEngine(receive, true);
  try {
    const worker = new Worker(new URL("./catalog.worker.ts", import.meta.url), { type: "module" });
    let startup = true;
    let fallback: Connection | undefined;
    let active = true;
    worker.onmessage = (event: MessageEvent<CatalogMessage>) => {
      if (!active || fallback) return;
      startup = false;
      receive(event.data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (!active || fallback) return;
      worker.terminate();
      // A blocked worker script can fail after a successful constructor.
      // Fall back once, and only before the first real worker response.
      if (startup) {
        fallback = createCatalogEngine(receive, true);
        fallback.send({ type: "open", source });
      } else
        receive({ type: "failed", message: "Photo matching stopped. Retry or search the web." });
    };
    return {
      send: (request) => (fallback ? fallback.send(request) : worker.postMessage(request)),
      close: () => {
        active = false;
        worker.terminate();
        fallback?.close();
      },
    };
  } catch {
    return createCatalogEngine(receive, true);
  }
}

// While the camera moves, at most one query runs and only the latest queued
// request survives. A reply to an older pose must never replace newer results.
export function latestOnly(deliver: (query: CatalogQuery) => void) {
  let inFlight = false;
  let queued: CatalogQuery | undefined;
  function request(query: CatalogQuery) {
    if (inFlight) {
      queued = query;
      return;
    }
    inFlight = true;
    deliver(query);
  }
  return {
    request,
    finish() {
      inFlight = false;
      if (!queued) return;
      const next = queued;
      queued = undefined;
      request(next);
    },
    clear() {
      queued = undefined;
    },
  };
}

const empty: DisplayReference[] = [];

// During a drag keep the same photos mounted, but don't snapshot an old
// person's guide, flip or score beside a newly captured mannequin in Compare.
function previewOnly({ detail: _detail, ...reference }: DisplayReference): DisplayReference {
  return { ...reference, matchReason: "Unscored preview" };
}

export function useCatalog(
  descriptor: PoseDescriptor | null,
  breadth: number,
  pinnedIds: Set<string>,
  priority: MatchPriority,
) {
  const [session, setSession] = useState<{ source: CatalogSource } | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [failure, setFailure] = useState("");
  const [ranking, setRanking] = useState(false);
  const revision = useRef(0);
  const lastReady = useRef<Ready | null>(null);
  const queue = useRef<ReturnType<typeof latestOnly> | null>(null);

  useEffect(() => {
    if (!session) return;
    let active = true;
    let running: CatalogQuery | undefined;
    const source = session.source;
    const channel = connect(source, (message) => {
      if (!active) return;
      if (message.type === "ready") {
        setReady(message);
      } else if (message.type === "failed") {
        setFailure(message.message);
        setRanking(false);
      } else {
        if (message.id !== running?.id) return;
        if (message.id === revision.current) {
          setResult({ ...message, descriptor: running.descriptor, priority: running.priority });
          setRanking(false);
        }
        running = undefined;
        queue.current?.finish();
      }
    });
    queue.current = latestOnly((query) => {
      running = query;
      channel.send({ type: "rank", query });
    });
    channel.send({ type: "open", source });
    return () => {
      active = false;
      queue.current = null;
      channel.close();
    };
  }, [session]);

  useEffect(() => {
    const id = ++revision.current;
    queue.current?.clear();
    if (!ready || !descriptor || failure) {
      setResult(null);
      setRanking(false);
      return;
    }
    setRanking(true);
    const query = { id, descriptor, breadth, priority, pinned: Array.from(pinnedIds) };
    // Pause only during editing. First search and a completed catalog open immediately.
    if (lastReady.current !== ready) {
      lastReady.current = ready;
      queue.current?.request(query);
      return;
    }
    const handle = window.setTimeout(() => queue.current?.request(query), 65);
    return () => window.clearTimeout(handle);
  }, [ready, descriptor, breadth, pinnedIds, failure, priority]);

  function open(source: CatalogSource | null) {
    ++revision.current;
    lastReady.current = null;
    setSession(source ? { source } : null);
    setReady(null);
    setResult(null);
    setRanking(false);
    setFailure("");
  }

  // Check identity in render, before the debounced ranking effect runs.
  // Changing the pin set or creator variety alone doesn't change a score.
  function visible(items: DisplayReference[] | undefined) {
    if (!descriptor || !result || !items) return empty;
    return descriptor === result.descriptor && priority === result.priority
      ? items
      : items.map(previewOnly);
  }
  return {
    open,
    source: session?.source,
    ready,
    failure,
    ranking,
    matches: visible(result?.matches),
    pinned: visible(result?.pinned),
  };
}
