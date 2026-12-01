import type { PoseDescriptor } from "../pose-matching";

export const POSE_ANALYSIS_ENGINE = "mediapipe-pose-landmarker" as const;
export const POSE_LANDMARKER_MODEL_VERSION = "pose_landmarker_full-float16-v1" as const;
export const POSE_LANDMARKER_MODEL_SIZE_BYTES = 9_398_198;
export const POSE_LANDMARKER_MODEL_SHA256 =
  "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1";

export type PoseAnalysisErrorCode =
  | "ANALYSIS_FAILED"
  | "DISPOSED"
  | "IMAGE_DECODE_FAILED"
  | "INSUFFICIENT_LANDMARKS"
  | "IMAGE_TOO_LARGE"
  | "INVALID_ASSET_URL"
  | "INVALID_RESPONSE"
  | "MODEL_INITIALIZATION_FAILED"
  | "MODEL_LOAD_FAILED"
  | "NO_POSE"
  | "TIMEOUT"
  | "UNSUPPORTED_BROWSER"
  | "UNSUPPORTED_IMAGE"
  | "WORKER_ERROR";

export interface PoseAnalysisAssets {
  wasmBaseUrl: string;
  modelAssetUrl: string;
  modelVersion: string;
}

export interface PoseAnalysisInitializeRequest {
  type: "initialize";
  requestId: string;
  assets: PoseAnalysisAssets;
}

export interface PoseAnalysisAnalyzeRequest {
  type: "analyzeImage";
  requestId: string;
  image: ImageBitmap;
}

export interface PoseAnalysisDisposeRequest {
  type: "dispose";
  requestId: string;
}

export type PoseAnalysisWorkerRequest =
  | PoseAnalysisInitializeRequest
  | PoseAnalysisAnalyzeRequest
  | PoseAnalysisDisposeRequest;

export interface PoseAnalysisCapabilitiesResponse {
  type: "initialized";
  requestId: string;
  engine: typeof POSE_ANALYSIS_ENGINE;
  status: "ready";
  modelVersion: string;
}

export interface PoseAnalysisResultResponse {
  type: "analysisResult";
  requestId: string;
  descriptors: readonly PoseDescriptor[];
  inferenceMs: number;
  modelVersion: string;
}

export interface PoseAnalysisDisposedResponse {
  type: "disposed";
  requestId: string;
}

export interface PoseAnalysisErrorResponse {
  type: "error";
  requestId: string;
  code: PoseAnalysisErrorCode;
  message: string;
}

export type PoseAnalysisWorkerResponse =
  | PoseAnalysisCapabilitiesResponse
  | PoseAnalysisResultResponse
  | PoseAnalysisDisposedResponse
  | PoseAnalysisErrorResponse;

export interface PoseAnalysisResult {
  descriptor: PoseDescriptor;
  descriptors: readonly PoseDescriptor[];
  inferenceMs: number;
  modelVersion: string;
}
