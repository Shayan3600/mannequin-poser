import { render, screen, within } from "@testing-library/react";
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
          wikimedia: { status: "available" },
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
  it("explains the change from indexed matching to web search before submission", async () => {
    stubAvailability();
    const user = userEvent.setup();
    render(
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
    const find = screen.getByRole("button", { name: "Find matches" });
    expect(find).toHaveAccessibleDescription(/2,000 photos/);
    await user.type(screen.getByRole("searchbox"), " in profile");
    expect(find).toHaveAccessibleDescription(/Search the web/);
    await user.selectOptions(screen.getByLabelText("Image source"), "met-index");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Match pose with The Met" }),
    ).toHaveAccessibleDescription(/297 artworks/);
  });

  it("matches the Met index locally and keeps live search separate", async () => {
    const user = userEvent.setup();
    const mannequinPose = createMannequinPose();
    const pose = createPoseDescriptor({
      ...mannequinPose,
      joints: {
        ...mannequinPose.joints,
        leftWrist: { x: 0.3, y: 0.54, visibility: 1 },
        leftAnkle: { x: 0.43, y: 0.95, visibility: 1 },
      },
    });
    const row = {
      id: "23",
      title: "A seated figure",
      creator: "Artist",
      objectDate: "1840",
      medium: "Ink",
      thumbnailUrl: "https://images.metmuseum.org/CRDImages/dp/web-large/a.jpg",
      imageUrl: "https://images.metmuseum.org/CRDImages/dp/original/a.jpg",
      poses: [[pose.coordinates, pose.visibility]],
    };
    const request = vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith("met-v2.json")
        ? Response.json({
            schema: 1,
            descriptor: "pose-2d-v2",
            source: "met",
            images: [row, row, { ...row, id: "24", imageUrl: "https://example.com/a.jpg" }],
          })
        : Response.json({
            providers: {
              wikimedia: { status: "available" },
              pexels: { status: "unconfigured" },
              met: { status: "available" },
            },
          }),
    );
    vi.stubGlobal("fetch", request);
    const pin = vi.fn();
    render(
      <InspirationPanel
        poseLabel="Seated"
        searchQuery="seated portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={mannequinPose}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={pin}
      />,
    );
    const source = screen.getByLabelText("Image source");
    await user.selectOptions(source, "met-index");
    await user.click(screen.getByRole("button", { name: "Match pose with The Met" }));
    expect(await screen.findByText("A seated figure")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "View on The Met" })).toHaveAttribute(
      "href",
      "https://www.metmuseum.org/art/collection/search/23",
    );
    expect(screen.getByText(/1840 · Ink/)).toBeInTheDocument();
    expect(poseAnalysisMocks.analyzeFile).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Pin" }));
    expect(pin).toHaveBeenCalledWith(
      expect.objectContaining({ id: "met-23", source: "met", licenseName: "CC0" }),
    );
    await user.selectOptions(source, "met");
    expect(screen.getByRole("searchbox")).toHaveValue("seated figure");
    expect(screen.queryByRole("article")).toBeNull();
  });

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

    expect(screen.getByRole("button", { name: "Analyze local pose" })).toHaveAccessibleDescription(
      /operational metrics to Google/,
    );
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
      await screen.findByText("The Met and Wikimedia Commons are available."),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Pexels — not configured" })).toBeDisabled();
  });

  it("analyzes imported poses sequentially and shows their current-view scores", async () => {
    stubAvailability();
    vi.spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:first-pose")
      .mockReturnValueOnce("blob:second-pose");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const matchedDescriptor = createPoseDescriptor(createMannequinPose());
    poseAnalysisMocks.analyzeFile.mockResolvedValue({
      descriptor: matchedDescriptor,
      descriptors: [matchedDescriptor],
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
        descriptors: [createPoseDescriptor(createMannequinPose())],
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

  it("pose-scans provider candidates and moves the strongest match first", async () => {
    const mannequinPose = createMannequinPose();
    const poorPose: CanonicalPose2D = {
      ...mannequinPose,
      joints: {
        ...mannequinPose.joints,
        leftElbow: { x: 0.7, y: 0.22, visibility: 1 },
        rightElbow: { x: 0.3, y: 0.22, visibility: 1 },
        leftKnee: { x: 0.72, y: 0.58, visibility: 1 },
        rightKnee: { x: 0.28, y: 0.58, visibility: 1 },
      },
    };
    const providerResult = (id: string, title: string) => ({
      id,
      title,
      alt: title,
      thumbnailUrl: `https://images.example.com/${id}.jpg`,
      imageUrl: `https://images.example.com/${id}-full.jpg`,
      landingUrl: `https://example.com/${id}`,
      creator: "Test artist",
      creatorUrl: null,
      licenseName: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      attribution: "Test artist, CC BY 4.0",
      source: "wikimedia" as const,
      matchReason: "Keyword candidate",
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/references/providers")) {
        return new Response(
          JSON.stringify({
            providers: {
              wikimedia: { status: "available" },
              pexels: { status: "unconfigured" },
            },
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/references/search")) {
        return new Response(
          JSON.stringify({
            references: [
              providerResult("poor", "Keyword first"),
              providerResult("strong", "Pose first"),
            ],
            requestedProvider: "auto",
            servedBy: "wikimedia",
            rateLimit: null,
            fallback: null,
            providers: {
              wikimedia: { status: "available" },
              pexels: { status: "unconfigured" },
            },
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("commons.wikimedia.org/w/api.php")) {
        return new Response(JSON.stringify({ query: { pages: [] } }));
      }
      return new Response(new Blob(["pixels"], { type: "image/jpeg" }), {
        headers: { "Content-Type": "image/jpeg" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    poseAnalysisMocks.analyzeFile
      .mockResolvedValueOnce({
        descriptor: createPoseDescriptor(poorPose),
        descriptors: [createPoseDescriptor(poorPose)],
        inferenceMs: 12,
        modelVersion: "pose_landmarker_full-float16-v1",
      })
      .mockResolvedValueOnce({
        descriptor: createPoseDescriptor(poorPose),
        descriptors: [createPoseDescriptor(poorPose), createPoseDescriptor(mannequinPose)],
        inferenceMs: 12,
        modelVersion: "pose_landmarker_full-float16-v1",
      });

    const { rerender } = render(
      <InspirationPanel
        poseLabel="Standing"
        searchQuery="standing portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={null}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Find matches" }));

    expect(await screen.findByText("2 poses detected from 2 candidates")).toBeInTheDocument();
    expect(screen.queryByText("100% pose similarity")).not.toBeInTheDocument();
    rerender(
      <InspirationPanel
        poseLabel="Standing"
        searchQuery="standing portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={mannequinPose}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    const cards = screen.getAllByRole("article");
    expect(within(cards[0] as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent(
      "Pose first",
    );
    expect(screen.getByText("100% pose similarity")).toBeInTheDocument();

    rerender(
      <InspirationPanel
        poseLabel="Standing"
        searchQuery="standing portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        mannequinPose={poorPose}
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    expect(screen.getAllByText("100% pose similarity")).toHaveLength(2);
  });
});
