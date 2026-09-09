import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspirationPanel } from "./InspirationPanel";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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

describe("InspirationPanel", () => {
  it("keeps imported private references inside the local workflow", async () => {
    stubAvailability();
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local-photo");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    const { unmount } = render(
      <InspirationPanel
        poseLabel="Seated"
        searchQuery="seated portrait"
        breadth={50}
        breadthLabel="Balanced matches"
        pinnedReferences={[]}
        onBreadthChange={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    const file = new File(["private pose"], "gesture-study.png", { type: "image/png" });

    await userEvent.upload(screen.getByLabelText("Import private images"), file);

    expect(createObjectURL).toHaveBeenCalledWith(file);
    expect(screen.getByRole("heading", { name: "gesture-study" })).toBeInTheDocument();
    expect(screen.getByText("Private reference — never uploaded")).toBeInTheDocument();
    expect(screen.getByText("Private to this browser tab")).toBeInTheDocument();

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
});
