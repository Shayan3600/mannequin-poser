import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PoseAnalysisError } from "../../pose-analysis/poseAnalysisClient";
import { type CanonicalPose2D, createPoseDescriptor } from "../../pose-matching";
import { InspirationPanel } from "./InspirationPanel";

const poseAnalysisMocks = vi.hoisted(() => ({
  analyzeFile: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock("../../pose-analysis/poseAnalysisClient", () => ({
  PoseAnalysisClient: class {
    analyzeFile = poseAnalysisMocks.analyzeFile;
    dispose = poseAnalysisMocks.dispose;
  },
  PoseAnalysisError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  poseAnalysisMocks.analyzeFile.mockReset();
  poseAnalysisMocks.dispose.mockReset();
});

function stubAvailability(pexelsStatus: "available" | "unconfigured" = "unconfigured") {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        providers: {
          openverse: { status: "available" },
          pexels: { status: pexelsStatus },
        },
      }),
    }),
  );
}

function createMannequinPose(): CanonicalPose2D {
  return {
    schemaVersion: 1,
    joints: {
      head: { x: 0.5, y: 0.1, visibility: 1 },
      leftShoulder: { x: 0.4, y: 0.3, visibility: 1 },
      rightShoulder: { x: 0.6, y: 0.3, visibility: 1 },
      leftElbow: { x: 0.34, y: 0.42, visibility: 1 },
      rightElbow: { x: 0.66, y: 0.42, visibility: 1 },
      leftHip: { x: 0.43, y: 0.55, visibility: 1 },
      rightHip: { x: 0.57, y: 0.55, visibility: 1 },
      leftKnee: { x: 0.42, y: 0.75, visibility: 1 },
      rightKnee: { x: 0.58, y: 0.75, visibility: 1 },
    },
  };
}

describe("InspirationPanel", () => {
  it("keeps imported private references inside the local workflow", async () => {
    stubAvailability();
    const workerConstructor = vi.fn();
    vi.stubGlobal("Worker", workerConstructor);
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local-photo");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    const { unmount } = render(
      <InspirationPanel
        poseLabel="Seated"
        searchQuery="seated portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={createMannequinPose()}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    const file = new File(["private pose"], "gesture-study.png", { type: "image/png" });

    await userEvent.upload(screen.getByLabelText("Import private images"), file);

    expect(createObjectURL).toHaveBeenCalledWith(file);
    expect(screen.getByRole("heading", { name: "gesture-study" })).toBeInTheDocument();
    expect(screen.getByText("Ready for on-device pose analysis")).toBeInTheDocument();
    expect(screen.getByText("Private to this browser tab")).toBeInTheDocument();
    expect(workerConstructor).not.toHaveBeenCalled();

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:local-photo");
  });

  it("reports provider availability and disables an unconfigured Pexels option", async () => {
    stubAvailability();
    render(
      <InspirationPanel
        poseLabel="Standing"
        searchQuery="standing portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={createMannequinPose()}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );

    expect(
      await screen.findByText("Openverse is ready; add a server-side Pexels key to enable Pexels."),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Pexels — not configured" })).toBeDisabled();
  });

  it("analyzes imported poses sequentially and shows their current-view scores", async () => {
    stubAvailability();
    vi.spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:first-pose")
      .mockReturnValueOnce("blob:second-pose");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    poseAnalysisMocks.analyzeFile.mockResolvedValue({
      descriptor: createPoseDescriptor(createMannequinPose()),
      inferenceMs: 14,
      modelVersion: "pose_landmarker_full-float16-v1",
    });
    const user = userEvent.setup();

    render(
      <InspirationPanel
        poseLabel="Standing"
        searchQuery="standing portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={createMannequinPose()}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    const first = new File(["first"], "first-pose.jpg", { type: "image/jpeg" });
    const second = new File(["second"], "second-pose.webp", { type: "image/webp" });

    await user.upload(screen.getByLabelText("Import private images"), [first, second]);
    await user.click(screen.getByRole("button", { name: "Analyze local poses" }));

    expect(
      await screen.findByText("2 poses matched to the current mannequin view."),
    ).toBeInTheDocument();
    expect(poseAnalysisMocks.analyzeFile).toHaveBeenNthCalledWith(1, first);
    expect(poseAnalysisMocks.analyzeFile).toHaveBeenNthCalledWith(2, second);
    expect(screen.getAllByText("100% pose similarity")).toHaveLength(2);
  });

  it("continues a local batch when one image has no usable pose", async () => {
    stubAvailability();
    vi.spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:no-pose")
      .mockReturnValueOnce("blob:matched-pose");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    poseAnalysisMocks.analyzeFile
      .mockRejectedValueOnce(new PoseAnalysisError("NO_POSE", "No pose found."))
      .mockResolvedValueOnce({
        descriptor: createPoseDescriptor(createMannequinPose()),
        inferenceMs: 16,
        modelVersion: "pose_landmarker_full-float16-v1",
      });
    const user = userEvent.setup();

    render(
      <InspirationPanel
        poseLabel="Standing"
        searchQuery="standing portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={createMannequinPose()}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    await user.upload(screen.getByLabelText("Import private images"), [
      new File(["none"], "no-pose.jpg", { type: "image/jpeg" }),
      new File(["match"], "matched-pose.jpg", { type: "image/jpeg" }),
    ]);
    await user.click(screen.getByRole("button", { name: "Analyze local poses" }));

    expect(
      await screen.findByText("1 of 2 poses matched. Review each card for details."),
    ).toBeInTheDocument();
    expect(screen.getByText("No usable full-body pose found")).toBeInTheDocument();
    expect(screen.getByText("100% pose similarity")).toBeInTheDocument();
    expect(poseAnalysisMocks.analyzeFile).toHaveBeenCalledTimes(2);
  });
});
