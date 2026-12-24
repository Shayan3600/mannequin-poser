import { describe, expect, it, vi } from "vitest";
import { PoseAnalysisClient, type PoseAnalysisError } from "./poseAnalysisClient";
import type { PoseAnalysisWorkerRequest, PoseAnalysisWorkerResponse } from "./poseAnalysisProtocol";

const testAssets = {
  wasmBaseUrl: "https://example.test/vendor/mediapipe/wasm/",
  modelAssetUrl: "https://example.test/vendor/mediapipe/models/pose_landmarker_full.task",
  modelVersion: "pose_landmarker_full-float16-v1",
};

const descriptor = {
  version: "pose-2d-v2" as const,
  coordinates: Array.from({ length: 26 }, () => 0),
  visibility: Array.from({ length: 13 }, () => 1),
};

class FakeWorker {
  onmessage: ((event: MessageEvent<PoseAnalysisWorkerResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  readonly messages: Array<{
    request: PoseAnalysisWorkerRequest;
    transfer: Transferable[];
  }> = [];
  readonly terminate = vi.fn();

  postMessage(request: PoseAnalysisWorkerRequest, transfer: Transferable[] = []) {
    this.messages.push({ request, transfer });
  }

  respond(response: PoseAnalysisWorkerResponse) {
    this.onmessage?.({ data: response } as MessageEvent<PoseAnalysisWorkerResponse>);
  }
}

function createBitmap(width = 640, height = 480) {
  return {
    width,
    height,
    close: vi.fn(),
  } as unknown as ImageBitmap;
}

function createFile(name = "pose.jpg", type = "image/jpeg") {
  return new File(["pose"], name, { type });
}

async function nextMicrotask() {
  await Promise.resolve();
  await Promise.resolve();
}

describe("PoseAnalysisClient", () => {
  it("starts lazily, reuses one worker, transfers bitmaps, and serializes analysis", async () => {
    const worker = new FakeWorker();
    const firstBitmap = createBitmap();
    const secondBitmap = createBitmap();
    const bitmapFactory = vi
      .fn()
      .mockResolvedValueOnce(firstBitmap)
      .mockResolvedValueOnce(secondBitmap);
    const workerFactory = vi.fn(() => worker);
    const client = new PoseAnalysisClient({ assets: testAssets, workerFactory, bitmapFactory });

    const firstResult = client.analyzeFile(createFile("first.jpg"));
    const secondResult = client.analyzeFile(createFile("second.jpg"));
    expect(workerFactory).not.toHaveBeenCalled();

    await nextMicrotask();
    const initialization = worker.messages[0]?.request;
    expect(initialization?.type).toBe("initialize");
    if (initialization?.type !== "initialize") throw new Error("Missing init");
    worker.respond({
      type: "initialized",
      requestId: initialization.requestId,
      engine: "mediapipe-pose-landmarker",
      status: "ready",
      modelVersion: testAssets.modelVersion,
    });

    await nextMicrotask();
    const firstAnalysis = worker.messages[1];
    expect(firstAnalysis?.request.type).toBe("analyzeImage");
    expect(firstAnalysis?.transfer).toEqual([firstBitmap]);
    expect(worker.messages).toHaveLength(2);
    if (firstAnalysis?.request.type !== "analyzeImage") {
      throw new Error("Missing first analysis");
    }
    worker.respond({
      type: "analysisResult",
      requestId: firstAnalysis.request.requestId,
      descriptors: [descriptor],
      inferenceMs: 18,
      modelVersion: testAssets.modelVersion,
    });

    await expect(firstResult).resolves.toMatchObject({ inferenceMs: 18 });
    await nextMicrotask();
    const secondAnalysis = worker.messages[2];
    expect(secondAnalysis?.request.type).toBe("analyzeImage");
    expect(secondAnalysis?.transfer).toEqual([secondBitmap]);
    if (secondAnalysis?.request.type !== "analyzeImage") {
      throw new Error("Missing second analysis");
    }
    worker.respond({
      type: "analysisResult",
      requestId: secondAnalysis.request.requestId,
      descriptors: [descriptor],
      inferenceMs: 21,
      modelVersion: testAssets.modelVersion,
    });

    await expect(secondResult).resolves.toMatchObject({ inferenceMs: 21 });
    expect(workerFactory).toHaveBeenCalledOnce();
    expect(bitmapFactory).toHaveBeenCalledTimes(2);
  });

  it("rejects unsupported and oversized files before creating a worker", async () => {
    const workerFactory = vi.fn(() => new FakeWorker());
    const client = new PoseAnalysisClient({ assets: testAssets, workerFactory });
    const oversized = new File(["pose"], "huge.jpg", { type: "image/jpeg" });
    Object.defineProperty(oversized, "size", { value: 26 * 1024 * 1024 });

    await expect(client.analyzeFile(createFile("pose.gif", "image/gif"))).rejects.toMatchObject({
      code: "UNSUPPORTED_IMAGE",
    });
    await expect(client.analyzeFile(oversized)).rejects.toMatchObject({
      code: "IMAGE_TOO_LARGE",
    });
    expect(workerFactory).not.toHaveBeenCalled();
  });

  it("returns structured worker failures and releases a decoded bitmap", async () => {
    const worker = new FakeWorker();
    const bitmap = createBitmap();
    const client = new PoseAnalysisClient({
      assets: testAssets,
      workerFactory: () => worker,
      bitmapFactory: async () => bitmap,
    });
    const result = client.analyzeFile(createFile());
    await nextMicrotask();
    const initialization = worker.messages[0]?.request;
    if (initialization?.type !== "initialize") throw new Error("Missing init");
    worker.respond({
      type: "initialized",
      requestId: initialization.requestId,
      engine: "mediapipe-pose-landmarker",
      status: "ready",
      modelVersion: testAssets.modelVersion,
    });
    await nextMicrotask();
    const analysis = worker.messages[1]?.request;
    if (analysis?.type !== "analyzeImage") throw new Error("Missing analysis");
    worker.respond({
      type: "error",
      requestId: analysis.requestId,
      code: "NO_POSE",
      message: "No pose found.",
    });

    await expect(result).rejects.toMatchObject({ code: "NO_POSE" });
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it("rejects invalid responses and times out a stalled worker", async () => {
    vi.useFakeTimers();
    try {
      const worker = new FakeWorker();
      const client = new PoseAnalysisClient({
        assets: testAssets,
        timeoutMs: 25,
        workerFactory: () => worker,
      });
      const capabilities = client.getCapabilities();
      const initialization = worker.messages[0]?.request;
      if (!initialization) throw new Error("Missing init");
      worker.respond({ type: "disposed", requestId: initialization.requestId });
      await expect(capabilities).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

      const stalledWorker = new FakeWorker();
      const stalledClient = new PoseAnalysisClient({
        assets: testAssets,
        timeoutMs: 25,
        workerFactory: () => stalledWorker,
      });
      const stalled = stalledClient.getCapabilities();
      const stalledExpectation = expect(stalled).rejects.toEqual(
        expect.objectContaining<Partial<PoseAnalysisError>>({ code: "TIMEOUT" }),
      );
      await vi.advanceTimersByTimeAsync(25);
      await stalledExpectation;
      expect(stalledWorker.terminate).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("disposes the worker and rejects queued work", async () => {
    const worker = new FakeWorker();
    const client = new PoseAnalysisClient({ assets: testAssets, workerFactory: () => worker });
    const pending = client.getCapabilities();
    const disposal = client.dispose();
    const disposeRequest = worker.messages.at(-1)?.request;
    if (disposeRequest?.type !== "dispose") throw new Error("Missing dispose");
    worker.respond({ type: "disposed", requestId: disposeRequest.requestId });

    await expect(pending).rejects.toMatchObject({ code: "DISPOSED" });
    await expect(disposal).resolves.toBeUndefined();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
