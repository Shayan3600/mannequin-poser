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
  it("plants a foot and undoes a crouch in one gesture", async () => {
    const user = userEvent.setup();
    render(<App />);
    const lock = screen.getByRole("button", { name: "Lock left foot" });
    await user.click(lock);
    await user.click(screen.getByRole("button", { name: "Left knee" }));
    expect(screen.getByRole("slider", { name: "Bend for Left knee" })).toBeDisabled();
    expect(
      screen.getByRole("spinbutton", { name: "Bend for Left knee in degrees" }),
    ).toBeDisabled();
    const height = screen.getByRole("slider", { name: "Hip height" });
    fireEvent.pointerDown(height);
    fireEvent.change(height, { target: { value: "1400" } });
    fireEvent.change(height, { target: { value: "1100" } });
    fireEvent.pointerUp(height);
    expect(height).toHaveValue("1100");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(height).toHaveValue("1680");
    expect(lock).toHaveAttribute("aria-pressed", "true");
    await user.click(lock);
    expect(screen.getByRole("slider", { name: "Bend for Left knee" })).toBeEnabled();
  });

  it("saves a secondary axis and undoes a full joint reset", async () => {
    const user = userEvent.setup();
    render(<App />);
    const swing = screen.getByRole("slider", { name: "Swing for Right shoulder" });
    fireEvent.change(swing, { target: { value: "-45" } });
    fireEvent.blur(swing);
    await user.click(screen.getByRole("button", { name: "Reset joint" }));
    expect(swing).toHaveValue("0");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(swing).toHaveValue("-45");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").pose.frame.joints.rightShoulder,
    ).toEqual([-45, 0, 0]);
  });

  it("presents the core creative workspace", async () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Pose Library" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "References" })).toBeInTheDocument();
    expect(await screen.findByLabelText("3D mannequin viewport test double")).toBeInTheDocument();
  });

  it("lets the user choose a starting pose", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /seated/i }));

    expect(screen.getByText("Pose / Seated")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /seated/i })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByLabelText("3D mannequin viewport test double")).toHaveAttribute(
      "data-left-hip",
      "-80",
    );
  });

  it("labels broader inspiration settings", () => {
    render(<App />);

    const range = screen.getByRole("slider", { name: /Inspiration match breadth/ });
    fireEvent.change(range, { target: { value: "100" } });

    expect(screen.getByText("Up to 2 per creator")).toBeInTheDocument();
  });

  it("edits a joint and restores the previous pose with undo", async () => {
    const user = userEvent.setup();
    render(<App />);

    const slider = screen.getByRole("slider", { name: /Raise arm/i });
    fireEvent.focus(slider);
    fireEvent.change(slider, { target: { value: "90" } });
    fireEvent.blur(slider);

    expect(screen.getByText("Pose / Custom")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("Pose / Neutral")).toBeInTheDocument();
  });

  it("accepts signed angles as one undoable edit and discards cancelled or empty values", async () => {
    const user = userEvent.setup();
    render(<App />);
    const angle = screen.getByRole("spinbutton", { name: "Swing for Right shoulder in degrees" });
    const slider = screen.getByRole("slider", { name: "Swing for Right shoulder" });
    await user.click(angle);
    fireEvent.change(angle, { target: { value: "-23" } });
    expect(slider).toHaveValue("0");
    await user.keyboard("{Enter}");
    expect(slider).toHaveValue("-23");
    await user.click(angle);
    fireEvent.change(angle, { target: { value: "84" } });
    await user.keyboard("{Escape}");
    expect(angle).toHaveValue(-23);
    await user.clear(angle);
    await user.tab();
    expect(angle).toHaveValue(-23);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(angle).toHaveValue(0);
    await user.click(angle);
    fireEvent.change(angle, { target: { value: "-230" } });
    await user.tab();
    expect(angle).toHaveValue(-90);
    expect(slider).toHaveValue("-90");
  });

  it("saves the current pose locally", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Saved locally")).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"schemaVersion":1');
  });
});
