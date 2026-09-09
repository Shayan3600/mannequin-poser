import { describe, expect, it, vi } from "vitest";
import { getPoseAnalysisCapabilities } from "./poseAnalysisClient";
import type { PoseAnalysisWorkerResponse } from "./poseAnalysisProtocol";

describe("poseAnalysisClient", () => {
  it("creates a worker only when capabilities are explicitly requested", async () => {
    let listener: ((event: MessageEvent<PoseAnalysisWorkerResponse>) => void) | null = null;
    const terminate = vi.fn();
    const factory = vi.fn(() => ({
      addEventListener: (_type: "message", next: typeof listener) => {
        listener = next;
      },
      removeEventListener: vi.fn(),
      terminate,
      postMessage: (message: unknown) => {
        const request = message as { requestId: string };
        listener?.({
          data: {
            type: "capabilities",
            requestId: request.requestId,
            engine: "mediapipe-pose-landmarker",
            status: "unavailable",
            code: "MODEL_ASSETS_UNAVAILABLE",
          },
        } as MessageEvent<PoseAnalysisWorkerResponse>);
      },
    }));

    expect(factory).not.toHaveBeenCalled();
    await expect(getPoseAnalysisCapabilities(factory)).resolves.toMatchObject({
      status: "unavailable",
      code: "MODEL_ASSETS_UNAVAILABLE",
    });
    expect(factory).toHaveBeenCalledOnce();
    expect(terminate).toHaveBeenCalledOnce();
  });
});
