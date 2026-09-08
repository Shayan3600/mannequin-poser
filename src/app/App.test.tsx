import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";

vi.mock("../features/studio/scene/MannequinViewport", () => ({
  MannequinViewport: () => <div role="img" aria-label="3D mannequin viewport test double" />,
}));

describe("studio shell", () => {
  it("presents the core creative workspace", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Pose Library" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Inspiration" })).toBeInTheDocument();
    expect(screen.getByLabelText("3D mannequin viewport test double")).toBeInTheDocument();
  });

  it("lets the user choose a starting pose", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /seated/i }));

    expect(screen.getByText("Current pose: Seated")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /seated/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("labels broader inspiration settings", () => {
    render(<App />);

    const range = screen.getByRole("slider", { name: /Inspiration match breadth/ });
    fireEvent.change(range, { target: { value: "100" } });

    expect(screen.getByText("Broad inspiration")).toBeInTheDocument();
  });
});
