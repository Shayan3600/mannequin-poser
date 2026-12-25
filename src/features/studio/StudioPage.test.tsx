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
    await user.click(await screen.findByRole("button", { name: "Emit projected pose" }));
    expect(screen.getByLabelText("Projected mannequin pose")).toHaveTextContent("0.5");
  });

  it("keeps the chosen mobile panel and pose through focus mode", async () => {
    const user = userEvent.setup();
    render(<StudioPage />);
    await user.click(screen.getByRole("button", { name: /seated/i }));
    // jsdom applies desktop styles and does not resolve the mobile media query.
    const joints = screen.getByRole("button", { name: "Joints", hidden: true });
    await user.click(joints);
    await user.click(screen.getByRole("button", { name: "Focus view" }));
    await user.click(screen.getByRole("button", { name: "Panels" }));
    expect(joints).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /seated/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles a distraction-free workspace without losing the panels", async () => {
    const user = userEvent.setup();
    const { container } = render(<StudioPage />);
    const layout = container.querySelector("main");

    expect(layout).not.toHaveClass("is-focus-mode");
    expect(screen.getByRole("complementary", { name: "Pose Library" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Focus view" }));
    expect(layout).toHaveClass("is-focus-mode");
    expect(screen.getByRole("button", { name: "Panels" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Panels" }));
    expect(layout).not.toHaveClass("is-focus-mode");
  });
});
