import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CanonicalPose2D } from "../pose-matching";
import { StudioPage } from "./StudioPage";

vi.mock("./scene/MannequinViewport", () => ({
  MannequinViewport: ({
    onPoseProjected,
  }: {
    onPoseProjected: (pose: CanonicalPose2D) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onPoseProjected({
          schemaVersion: 1,
          joints: { head: { x: 0.5, y: 0.25, visibility: 1 } },
        })
      }
    >
      Emit projected pose
    </button>
  ),
}));

vi.mock("./components/InspirationPanel", () => ({
  InspirationPanel: ({ mannequinPose }: { mannequinPose: CanonicalPose2D | null }) => (
    <output aria-label="Projected mannequin pose">{mannequinPose?.joints.head?.x ?? "none"}</output>
  ),
}));

describe("StudioPage pose projection wiring", () => {
  it("forwards the latest viewport projection to inspiration", async () => {
    const user = userEvent.setup();
    render(<StudioPage />);

    expect(screen.getByLabelText("Projected mannequin pose")).toHaveTextContent("none");
    await user.click(screen.getByRole("button", { name: "Emit projected pose" }));
    expect(screen.getByLabelText("Projected mannequin pose")).toHaveTextContent("0.5");
  });
});
