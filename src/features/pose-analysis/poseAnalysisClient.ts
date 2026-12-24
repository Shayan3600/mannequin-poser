import type {
  PoseAnalysisAssets,
  PoseAnalysisCapabilitiesResponse,
  PoseAnalysisDisposedResponse,
  PoseAnalysisErrorCode,
  PoseAnalysisResult,
  PoseAnalysisResultResponse,
  PoseAnalysisWorkerRequest,
  PoseAnalysisWorkerResponse,
} from "./poseAnalysisProtocol";
import { POSE_LANDMARKER_MODEL_VERSION } from "./poseAnalysisProtocol";

interface WorkerClient {
  onmessage: ((event: MessageEvent<PoseAnalysisWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: PoseAnalysisWorkerRequest, transfer?: Transferable[]): void;
  terminate(): void;
}

type WorkerFactory = () => WorkerClient;
type BitmapFactory = (file: File) => Promise<ImageBitmap>;

export interface PoseAnalysisClientOptions {
  assets?: PoseAnalysisAssets;
  timeoutMs?: number;
  workerFactory?: WorkerFactory;
  bitmapFactory?: BitmapFactory;
}

interface PendingRequest {
  resolve: (response: PoseAnalysisWorkerResponse) => void;
  reject: (error: PoseAnalysisError) => void;
  timeout: ReturnType<typeof setTimeout>;
  expectedType: PoseAnalysisWorkerResponse["type"];
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DISPOSE_TIMEOUT_MS = 1_000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40_000_000;
const supportedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

const defaultWorkerFactory: WorkerFactory = () => {
  if (typeof Worker === "undefined") {
    throw new PoseAnalysisError(
      "UNSUPPORTED_BROWSER",
      "This browser does not support on-device pose-analysis workers.",
    );
  }
  return new Worker(new URL("./poseAnalysis.worker.ts", import.meta.url), {
    type: "module",
  });
};

const defaultBitmapFactory: BitmapFactory = (file) => {
  if (typeof createImageBitmap === "undefined") {
    throw new PoseAnalysisError(
      "UNSUPPORTED_BROWSER",
      "This browser cannot decode images for on-device pose analysis.",
    );
  }
  return createImageBitmap(file);
};

export class PoseAnalysisError extends Error {
  readonly code: PoseAnalysisErrorCode;

  constructor(code: PoseAnalysisErrorCode, message: string) {
    super(message);
    this.name = "PoseAnalysisError";
    this.code = code;
  }
}

export function getDefaultPoseAnalysisAssets(): PoseAnalysisAssets {
  const appBaseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  return {
    wasmBaseUrl: new URL("vendor/mediapipe/wasm/", appBaseUrl).href,
    modelAssetUrl: new URL("vendor/mediapipe/models/pose_landmarker_full.task", appBaseUrl).href,
    modelVersion: POSE_LANDMARKER_MODEL_VERSION,
  };
}

export class PoseAnalysisClient {
  private readonly configuredAssets: PoseAnalysisAssets | undefined;
  private readonly timeoutMs: number;
  private readonly workerFactory: WorkerFactory;
  private readonly bitmapFactory: BitmapFactory;
  private worker: WorkerClient | null = null;
  private initialization: Promise<PoseAnalysisCapabilitiesResponse> | null = null;
  private analysisTail: Promise<void> = Promise.resolve();
  private pending = new Map<string, PendingRequest>();
  private disposed = false;
  private disposal: Promise<void> | null = null;

  constructor(options: PoseAnalysisClientOptions = {}) {
    this.configuredAssets = options.assets;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.workerFactory = options.workerFactory ?? defaultWorkerFactory;
    this.bitmapFactory = options.bitmapFactory ?? defaultBitmapFactory;
  }

  getCapabilities(): Promise<PoseAnalysisCapabilitiesResponse> {
    if (this.disposed) return Promise.reject(this.disposedError());
    if (!this.initialization) {
      const assets = this.configuredAssets ?? getDefaultPoseAnalysisAssets();
      this.initialization = this.request<PoseAnalysisCapabilitiesResponse>(
        {
          type: "initialize",
          requestId: crypto.randomUUID(),
          assets,
        },
        "initialized",
      ).catch((error) => {
        this.initialization = null;
        throw error;
      });
    }
    return this.initialization;
  }

  analyzeFile(file: File): Promise<PoseAnalysisResult> {
    if (this.disposed) return Promise.reject(this.disposedError());
    const analysis = this.analysisTail.then(() => this.analyzeFileNow(file));
    this.analysisTail = analysis.then(
      () => undefined,
      () => undefined,
    );
    return analysis;
  }

  dispose(): Promise<void> {
    if (this.disposal) return this.disposal;
    this.disposed = true;
    const worker = this.worker;

    if (!worker) {
      this.disposal = Promise.resolve();
      return this.disposal;
    }

    this.rejectAll(this.disposedError());
    this.disposal = this.request<PoseAnalysisDisposedResponse>(
      { type: "dispose", requestId: crypto.randomUUID() },
      "disposed",
      [],
      true,
      Math.min(this.timeoutMs, DISPOSE_TIMEOUT_MS),
    )
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        worker.terminate();
        if (this.worker === worker) this.worker = null;
      });
    return this.disposal;
  }

  private async analyzeFileNow(file: File): Promise<PoseAnalysisResult> {
    if (this.disposed) throw this.disposedError();
    validateFile(file);
    await this.getCapabilities();
    if (this.disposed) throw this.disposedError();

    let image: ImageBitmap;
    try {
      image = await this.bitmapFactory(file);
    } catch (error) {
      if (error instanceof PoseAnalysisError) throw error;
      throw new PoseAnalysisError(
        "IMAGE_DECODE_FAILED",
        error instanceof Error ? error.message : "The selected image could not be decoded.",
      );
    }

    if (image.width * image.height > MAX_IMAGE_PIXELS) {
      image.close();
      throw new PoseAnalysisError(
        "IMAGE_TOO_LARGE",
        "Images larger than 40 megapixels are not supported for pose analysis.",
      );
    }
    if (this.disposed) {
      image.close();
      throw this.disposedError();
    }

    try {
      const response = await this.request<PoseAnalysisResultResponse>(
        { type: "analyzeImage", requestId: crypto.randomUUID(), image },
        "analysisResult",
        [image],
      );
      const descriptor = response.descriptors[0];
      if (!descriptor) {
        throw new PoseAnalysisError("INVALID_RESPONSE", "Pose analysis returned no descriptors.");
      }
      return {
        descriptor,
        descriptors: response.descriptors,
        inferenceMs: response.inferenceMs,
        modelVersion: response.modelVersion,
      };
    } catch (error) {
      image.close();
      throw error;
    }
  }

  private request<TResponse extends PoseAnalysisWorkerResponse>(
    request: PoseAnalysisWorkerRequest,
    expectedType: TResponse["type"],
    transfer: Transferable[] = [],
    allowDisposed = false,
    timeoutMs = this.timeoutMs,
  ): Promise<TResponse> {
    if (this.disposed && !allowDisposed) return Promise.reject(this.disposedError());

    let worker: WorkerClient;
    try {
      worker = this.ensureWorker();
    } catch (error) {
      return Promise.reject(
        error instanceof PoseAnalysisError
          ? error
          : new PoseAnalysisError("WORKER_ERROR", "Pose analysis could not start."),
      );
    }

    return new Promise<TResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(request.requestId);
        const timeoutError = new PoseAnalysisError("TIMEOUT", "On-device pose analysis timed out.");
        reject(timeoutError);
        if (request.type !== "dispose") this.resetWorker(timeoutError);
      }, timeoutMs);
      this.pending.set(request.requestId, {
        resolve: (response) => resolve(response as TResponse),
        reject,
        timeout,
        expectedType,
      });

      try {
        worker.postMessage(request, transfer);
      } catch (error) {
        clearTimeout(timeout);
        this.pending.delete(request.requestId);
        const workerError = new PoseAnalysisError(
          "WORKER_ERROR",
          error instanceof Error ? error.message : "Pose analysis request failed.",
        );
        reject(workerError);
        if (request.type !== "dispose") this.resetWorker(workerError);
      }
    });
  }

  private ensureWorker(): WorkerClient {
    if (this.worker) return this.worker;
    const worker = this.workerFactory();
    worker.onmessage = (event) => this.handleMessage(event.data);
    worker.onerror = (event) => {
      this.resetWorker(
        new PoseAnalysisError("WORKER_ERROR", event.message || "Pose-analysis worker failed."),
      );
    };
    this.worker = worker;
    return worker;
  }

  private handleMessage(response: PoseAnalysisWorkerResponse): void {
    const pending = this.pending.get(response.requestId);
    if (!pending) return;
    clearTimeout(pending.timeout);
    this.pending.delete(response.requestId);

    if (response.type === "error") {
      pending.reject(new PoseAnalysisError(response.code, response.message));
      return;
    }
    if (response.type !== pending.expectedType) {
      pending.reject(
        new PoseAnalysisError(
          "INVALID_RESPONSE",
          `Pose-analysis worker returned ${response.type}; expected ${pending.expectedType}.`,
        ),
      );
      return;
    }
    pending.resolve(response);
  }

  private resetWorker(error: PoseAnalysisError): void {
    const worker = this.worker;
    this.worker = null;
    this.initialization = null;
    this.rejectAll(error);
    worker?.terminate();
  }

  private rejectAll(error: PoseAnalysisError): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private disposedError(): PoseAnalysisError {
    return new PoseAnalysisError("DISPOSED", "Pose analysis has been disposed.");
  }
}

function validateFile(file: File): void {
  if (!supportedImageTypes.has(file.type)) {
    throw new PoseAnalysisError(
      "UNSUPPORTED_IMAGE",
      "Pose analysis supports JPEG, PNG, and WebP images.",
    );
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new PoseAnalysisError(
      "IMAGE_TOO_LARGE",
      "Pose-analysis images must be between 1 byte and 25 MB.",
    );
  }
}

export async function getPoseAnalysisCapabilities(
  options: PoseAnalysisClientOptions = {},
): Promise<PoseAnalysisCapabilitiesResponse> {
  const client = new PoseAnalysisClient(options);
  try {
    return await client.getCapabilities();
  } finally {
    await client.dispose();
  }
}
