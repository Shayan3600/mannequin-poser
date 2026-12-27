import { describe, expect, it } from "vitest";
import type { PoseDescriptor } from "../pose-matching";
import { canFramePreview, framePerson, visibleLandmarks } from "./framePerson";

const person: PoseDescriptor = {
  version: "pose-2d-v2",
  imageFrame: [0.76, 0.58, 0.085, 0.165],
  visibility: Array(13).fill(0.98),
  coordinates: [
    0, -1.5, -0.4, -1, 0.4, -1, -0.5, -0.5, 0.5, -0.5, -2, -0.1, 0.7, -1.2, -0.3, 0, 0.3, 0, -0.2,
    0.7, 0.2, 0.7, -0.2, 1.4, 0.2, 1.4,
  ],
};
describe("Matched-person study", () => {
  it("only auto-frames complete extremities in the small cards", () => {
    expect(canFramePreview(person)).toBe(true);
    expect(canFramePreview()).toBe(false);
    for (const index of [0, 5, 6, 11, 12]) {
      const visibility = [...person.visibility];
      visibility[index] = 0.39;
      expect(canFramePreview({ ...person, visibility })).toBe(false);
    }
  });
  it("maps normalized points back into the original, leaving hidden ones out", () => {
    expect(visibleLandmarks(person)[0]?.x).toBeCloseTo(0.76);
    expect(visibleLandmarks(person)[0]?.y).toBeCloseTo(0.58 - 1.5 * 0.165);
    expect(
      visibleLandmarks({ ...person, visibility: [0, ...person.visibility.slice(1)] })[0],
    ).toBeNull();
  });
  it.each([
    [700, 625],
    [330, 520],
    [258, 150],
    [160, 204],
  ])("keeps real visible joints in a %d by %d pane in both orientations", (width, height) => {
    const left = framePerson(person, width, height);
    const right = framePerson(person, width, height, true);
    if (!left || !right) throw Error();
    expect(left.width).toBeCloseTo(right.width);
    expect(left.width + left.left + right.left).toBeCloseTo(width);
    for (const point of visibleLandmarks(person)) {
      if (!point) continue;
      for (const [x, y] of [
        [left.left + left.width * point.x, left.top + left.height * point.y],
        [right.left + right.width * (1 - point.x), right.top + right.height * point.y],
      ] as const) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);
      }
    }
  });
  it("falls back to contain when measurements are unavailable", () => {
    const { imageFrame: _frame, ...old } = person;
    expect(framePerson(old, 300, 350)).toBeUndefined();
    expect(framePerson(person, 0, 35)).toBeUndefined();
    expect(framePerson({ ...person, visibility: Array(13).fill(0.2) }, 500, 400)).toBeUndefined();
  });
});
