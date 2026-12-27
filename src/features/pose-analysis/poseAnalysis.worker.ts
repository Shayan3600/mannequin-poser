import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { PoseMatchingError } from "../pose-matching";
import { createPoseDescriptorFromMediaPipeLandmarks } from "./mediapipePose";
import {
  POSE_ANALYSIS_ENGINE,
  POSE_LANDMARKER_MODEL_SHA256,
  POSE_LANDMARKER_MODEL_SIZE_BYTES,
  POSE_LANDMARKER_MODEL_VERSION,
  type PoseAnalysisAssets,
  type PoseAnalysisErrorCode,
  type PoseAnalysisWorkerRequest,
  type PoseAnalysisWorkerResponse,
} from "./poseAnalysisProtocol";

interface PoseWorkerScope {
  location: Location;
  crypto: Crypto;
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<PoseAnalysisWorkerRequest>) => void,
  ): void;
  postMessage(message: PoseAnalysisWorkerResponse): void;
  close(): void;
}

const workerScope = self as unknown as PoseWorkerScope;
let landmarker: PoseLandmarker | null = null;
let activeAssets: PoseAnalysisAssets | null = null;
let workQueue: Promise<void> = Promise.resolve();

workerScope.addEventListener("message", (event) => {
  const request = event.data;
  workQueue = workQueue
    .then(() => handleRequest(request))
    .catch((error) => {
      postError(
        request.requestId,
        "ANALYSIS_FAILED",
        error instanceof Error ? error.message : "Pose analysis failed unexpectedly.",
      );
    });
});

async function handleRequest(request: PoseAnalysisWorkerRequest): Promise<void> {
  switch (request.type) {
    case "initialize":
      await initialize(request.requestId, request.assets);
      return;
    case "analyzeImage":
      analyzeImage(request.requestId, request.image);
      return;
    case "dispose":
      landmarker?.close();
      landmarker = null;
      activeAssets = null;
      workerScope.postMessage({ type: "disposed", requestId: request.requestId });
      workerScope.close();
  }
}

async function initialize(requestId: string, assets: PoseAnalysisAssets): Promise<void> {
  try {
    validateAssets(assets);
  } catch (error) {
    postError(
      requestId,
      "INVALID_ASSET_URL",
      error instanceof Error ? error.message : "Pose-analysis asset URLs are invalid.",
    );
    return;
  }

  if (landmarker && activeAssets && sameAssets(activeAssets, assets)) {
    postInitialized(requestId);
    return;
  }

  landmarker?.close();
  landmarker = null;
  activeAssets = null;

  let modelBytes: Uint8Array;
  try {
    modelBytes = await loadVerifiedModel(assets.modelAssetUrl);
  } catch (error) {
    postError(
      requestId,
      "MODEL_LOAD_FAILED",
      error instanceof Error ? error.message : "The pose model could not be loaded.",
    );
    return;
  }

  try {
    const vision = await FilesetResolver.forVisionTasks(assets.wasmBaseUrl, true);
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetBuffer: modelBytes, delegate: "CPU" },
      runningMode: "IMAGE",
      numPoses: 3,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      outputSegmentationMasks: false,
    });
    activeAssets = assets;
    postInitialized(requestId);
  } catch (error) {
    landmarker?.close();
    landmarker = null;
    postError(
      requestId,
      "MODEL_INITIALIZATION_FAILED",
      error instanceof Error ? error.message : "The pose model could not be initialized.",
    );
  }
}

function analyzeImage(requestId: string, image: ImageBitmap): void {
  try {
    if (!landmarker) {
      postError(requestId, "MODEL_INITIALIZATION_FAILED", "Pose analysis is not initialized.");
      return;
    }

    const startedAt = performance.now();
    const result = landmarker.detect(image);
    try {
      const inferenceMs = performance.now() - startedAt;
      const detectedPose = result.landmarks[0];

      if (!detectedPose) {
        postError(requestId, "NO_POSE", "No person pose was detected in this image.");
        return;
      }

      const descriptors = result.landmarks.flatMap((poseLandmarks, person) => {
        try {
          return [
            createPoseDescriptorFromMediaPipeLandmarks(
              poseLandmarks.map((landmark) => ({
                x: landmark.x,
                y: landmark.y,
                visibility: landmark.visibility ?? 0,
              })),
              image.width / image.height,
              result.worldLandmarks[person],
            ),
          ];
        } catch (error) {
          if (error instanceof PoseMatchingError) return [];
          throw error;
        }
      });
      if (descriptors.length === 0) {
        postError(
          requestId,
          "INSUFFICIENT_LANDMARKS",
          "People were found, but their shoulders and hips were not visible enough to compare.",
        );
        return;
      }
      workerScope.postMessage({
        type: "analysisResult",
        requestId,
        descriptors,
        inferenceMs,
        modelVersion: POSE_LANDMARKER_MODEL_VERSION,
      });
    } finally {
      result.close();
    }
  } catch (error) {
    postError(
      requestId,
      "ANALYSIS_FAILED",
      error instanceof Error ? error.message : "This image could not be analyzed.",
    );
  } finally {
    image.close();
  }
}

function validateAssets(assets: PoseAnalysisAssets): void {
  if (assets.modelVersion !== POSE_LANDMARKER_MODEL_VERSION) {
    throw new Error(`Unsupported pose model version: ${assets.modelVersion}.`);
  }
  for (const value of [assets.wasmBaseUrl, assets.modelAssetUrl]) {
    const url = new URL(value, workerScope.location.href);
    if (url.origin !== workerScope.location.origin) {
      throw new Error("Pose-analysis assets must be served from this application's origin.");
    }
  }
}

async function loadVerifiedModel(modelAssetUrl: string): Promise<Uint8Array> {
  const response = await fetch(modelAssetUrl, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`Pose model request failed with HTTP ${response.status}.`);
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength !== POSE_LANDMARKER_MODEL_SIZE_BYTES) {
    throw new Error(
      `Pose model has ${buffer.byteLength} bytes; expected ${POSE_LANDMARKER_MODEL_SIZE_BYTES}.`,
    );
  }

  const digest = await workerScope.crypto.subtle.digest("SHA-256", buffer);
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== POSE_LANDMARKER_MODEL_SHA256) {
    throw new Error("Pose model checksum verification failed.");
  }
  return new Uint8Array(buffer);
}

function sameAssets(first: PoseAnalysisAssets, second: PoseAnalysisAssets): boolean {
  return (
    first.wasmBaseUrl === second.wasmBaseUrl &&
    first.modelAssetUrl === second.modelAssetUrl &&
    first.modelVersion === second.modelVersion
  );
}

function postInitialized(requestId: string): void {
  workerScope.postMessage({
    type: "initialized",
    requestId,
    engine: POSE_ANALYSIS_ENGINE,
    status: "ready",
    modelVersion: POSE_LANDMARKER_MODEL_VERSION,
  });
}

function postError(requestId: string, code: PoseAnalysisErrorCode, message: string): void {
  workerScope.postMessage({ type: "error", requestId, code, message });
}
