import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { posePresets } from "../model/posePresets";
import { PoseLibrary } from "./PoseLibrary";

describe("PoseLibrary", () => {
  it("renders a distinct gesture preview for every preset", () => {
    const { container } = render(<PoseLibrary selectedPose="neutral" onSelectPose={vi.fn()} />);
    const previewShapes = Array.from(container.querySelectorAll(".pose-card-figure svg")).map(
      (preview) => preview.innerHTML,
    );

    expect(previewShapes).toHaveLength(posePresets.length);
    expect(new Set(previewShapes).size).toBe(posePresets.length);
  });

  it("announces selection and sends the selected preset", async () => {
    const user = userEvent.setup();
    const onSelectPose = vi.fn();
    render(<PoseLibrary selectedPose="neutral" onSelectPose={onSelectPose} />);

    expect(screen.getByRole("button", { name: /neutral/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: /reaching/i }));
    expect(onSelectPose).toHaveBeenCalledWith("reaching");
  });
});
