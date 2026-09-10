import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PoseFrame } from "../features/studio/model/poseTypes";
import { STORAGE_KEY } from "../features/studio/services/localProjectStore";
import { App } from "./App";

vi.mock("../features/studio/scene/MannequinViewport", () => ({
  MannequinViewport: ({ frame }: { frame: PoseFrame }) => (
    <div
      role="img"
      aria-label="3D mannequin viewport test double"
      data-left-hip={frame.joints.leftHip[0]}
    />
  ),
}));

describe("studio shell", () => {
  it("presents the core creative workspace", async () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Pose Library" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Inspiration" })).toBeInTheDocument();
    expect(await screen.findByLabelText("3D mannequin viewport test double")).toBeInTheDocument();
  });

  it("lets the user choose a starting pose", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /seated/i }));

    expect(screen.getByText("Current pose: Seated")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /seated/i })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByLabelText("3D mannequin viewport test double")).toHaveAttribute(
      "data-left-hip",
      "-78",
    );
  });

  it("labels broader inspiration settings", () => {
    render(<App />);

    const range = screen.getByRole("slider", { name: /Inspiration match breadth/ });
    fireEvent.change(range, { target: { value: "100" } });

    expect(screen.getByText("Broad inspiration")).toBeInTheDocument();
  });

  it("edits a joint and restores the previous pose with undo", async () => {
    const user = userEvent.setup();
    render(<App />);

    const slider = screen.getByRole("slider", { name: /Raise arm/i });
    fireEvent.focus(slider);
    fireEvent.change(slider, { target: { value: "90" } });
    fireEvent.blur(slider);

    expect(screen.getByText("Current pose: Custom")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("Current pose: Neutral")).toBeInTheDocument();
  });

  it("saves the current pose locally", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Saved locally")).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"schemaVersion":1');
  });
});
