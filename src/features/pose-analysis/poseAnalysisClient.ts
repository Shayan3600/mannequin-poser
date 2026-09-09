import type {
  PoseAnalysisCapabilitiesResponse,
  PoseAnalysisWorkerResponse,
} from "./poseAnalysisProtocol";

interface WorkerClient {
  postMessage(message: unknown): void;
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<PoseAnalysisWorkerResponse>) => void,
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: MessageEvent<PoseAnalysisWorkerResponse>) => void,
  ): void;
  terminate(): void;
}

type WorkerFactory = () => WorkerClient;

const createWorker: WorkerFactory = () =>
  new Worker(new URL("./poseAnalysis.worker.ts", import.meta.url), { type: "module" });

export function getPoseAnalysisCapabilities(
  workerFactory: WorkerFactory = createWorker,
  timeoutMs = 2_000,
) {
  return new Promise<PoseAnalysisCapabilitiesResponse>((resolve, reject) => {
    const worker = workerFactory();
    const requestId = crypto.randomUUID();
    const timeout = window.setTimeout(() => {
      worker.terminate();
      reject(new Error("Pose analysis capability check timed out."));
    }, timeoutMs);
    const onMessage = (event: MessageEvent<PoseAnalysisWorkerResponse>) => {
      if (event.data.type !== "capabilities" || event.data.requestId !== requestId) return;
      window.clearTimeout(timeout);
      worker.removeEventListener("message", onMessage);
      worker.terminate();
      resolve(event.data);
    };
    worker.addEventListener("message", onMessage);
    worker.postMessage({ type: "getCapabilities", requestId });
  });
}
