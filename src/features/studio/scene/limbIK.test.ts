import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { getPosePreset } from "../model/posePresets";
import { createStudioState, studioReducer } from "../model/studioReducer";
import { arm, type LimbId, leg, limbs, rotationEuler, solveLimb } from "./limbIK";

function drag(id: LimbId, target: Vector3, pose: "neutral" | "seated" = "neutral") {
  const initial = createStudioState();
  const frame = getPosePreset(pose).frame;
  const { root, hinge } = limbs[id];
  const { upper, lower, order } = id.endsWith("Hand") ? arm : leg;
  const state = studioReducer(initial, {
    type: "previewJoints",
    changes: solveLimb(id, frame, target),
    updatedAt: "now",
  });
  const joints = state.present.frame.joints;
  const end = new Vector3(0, -lower, 0).applyEuler(rotationEuler(joints[hinge]));
  end.y -= upper;
  end.applyEuler(rotationEuler(joints[root], order));
  return { end, joints };
}

describe("limb dragging", () => {
  it.each(["leftHand", "rightHand", "leftFoot", "rightFoot"] as const)(
    "reaches a target in depth with the %s",
    (id) => {
      const target = new Vector3(id.startsWith("left") ? -0.4 : 0.4, -0.87, 0.45);
      expect(drag(id, target).end.distanceTo(target)).toBeLessThan(1e-6);
    },
  );

  it("preserves a seated knee's bend direction when pulling the foot forward", () => {
    const target = new Vector3(0.1, -0.88, 0.9);
    const { end, joints } = drag("rightFoot", target, "seated");
    expect(end.distanceTo(target)).toBeLessThan(1e-6);
    expect(joints.rightKnee[0]).toBeGreaterThan(0);
    expect(joints.rightHip[0]).toBeLessThan(0);
  });

  it("respects reach and flexion limits at both extremes", () => {
    const far = drag("rightHand", new Vector3(4, 0, 0));
    expect(far.end.x).toBeCloseTo(arm.upper + arm.lower);
    expect(far.joints.rightElbow[2]).toBeCloseTo(0);
    expect(drag("leftHand", new Vector3(0, -0.01, 0)).joints.leftElbow[2]).toBeCloseTo(-150);
    expect(solveLimb("leftFoot", getPosePreset("neutral").frame, new Vector3())).toEqual({});
  });
});
