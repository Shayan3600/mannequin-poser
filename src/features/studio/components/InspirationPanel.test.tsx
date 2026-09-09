import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspirationPanel } from "./InspirationPanel";

afterEach(() => vi.restoreAllMocks());

describe("InspirationPanel", () => {
  it("keeps imported private references inside the local workflow", async () => {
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
});
