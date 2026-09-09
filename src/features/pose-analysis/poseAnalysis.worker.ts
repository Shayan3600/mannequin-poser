import type { PoseAnalysisWorkerRequest, PoseAnalysisWorkerResponse } from "./poseAnalysisProtocol";

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<PoseAnalysisWorkerRequest>) => void) | null;
  postMessage(message: PoseAnalysisWorkerResponse): void;
};

workerScope.onmessage = (event) => {
  if (event.data.type !== "getCapabilities") return;
  workerScope.postMessage({
    type: "capabilities",
    requestId: event.data.requestId,
    engine: "mediapipe-pose-landmarker",
    status: "unavailable",
    code: "MODEL_ASSETS_UNAVAILABLE",
  });
};
