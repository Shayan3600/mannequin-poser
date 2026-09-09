export interface PoseAnalysisCapabilitiesRequest {
  type: "getCapabilities";
  requestId: string;
}

export interface PoseAnalysisCapabilitiesResponse {
  type: "capabilities";
  requestId: string;
  engine: "mediapipe-pose-landmarker";
  status: "unavailable";
  code: "MODEL_ASSETS_UNAVAILABLE";
}

export type PoseAnalysisWorkerRequest = PoseAnalysisCapabilitiesRequest;
export type PoseAnalysisWorkerResponse = PoseAnalysisCapabilitiesResponse;
