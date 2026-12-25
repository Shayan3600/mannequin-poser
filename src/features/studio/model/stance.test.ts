import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { getPosePreset, posePresets } from "./posePresets";
import type { PoseFrame, Side } from "./poseTypes";
import {
  arm,
  constrainReach,
  rotationEuler,
  shoulderHeight,
  shoulderWidth,
  spineBase,
} from "./rigGeometry";
import {
  ankleHeight,
  constrainFeet,
  hipDepth,
  leg,
  legLength,
  maximumHeight,
  minHeight,
  setHipHeight,
  sides,
  solveFoot,
  toggleFootLock,
} from "./stance";
import { createStudioState, studioReducer } from "./studioReducer";

// Reconstruct the renderer's nested transforms independently of the solver.
function ankle(frame: PoseFrame, side: Side) {
  const end = new Vector3(0, -leg.lower, 0).applyEuler(rotationEuler(frame.joints[`${side}Knee`]));
  end.y -= leg.upper;
  end.applyEuler(rotationEuler(frame.joints[`${side}Hip`], leg.order));
  end.y += legLength + frame.rootHeight;
  end.z += hipDepth(frame);
  return end;
}

describe("joint limits", () => {
  it("rejects backward bends without twisting the shoulders", () => {
    const state = createStudioState();
    for (const jointId of ["leftElbow", "rightElbow", "leftKnee", "rightKnee"] as const) {
      expect(
        studioReducer(state, {
          type: "updateJoint",
          jointId,
          value: jointId === "leftElbow" ? 20 : -20,
          updatedAt: "now",
        }),
      ).toBe(state);
    }
  });

  it("bends both relaxed forearms forward from neutral", () => {
    for (const side of sides) {
      const {
        present: { frame },
      } = studioReducer(createStudioState(), {
        type: "updateJoint",
        jointId: `${side}Elbow`,
        value: side === "left" ? -90 : 90,
        updatedAt: "now",
      });
      const forearm = new Vector3(0, -arm.lower, 0)
        .applyEuler(rotationEuler(frame.joints[`${side}Elbow`]))
        .applyEuler(rotationEuler(frame.joints[`${side}Shoulder`], arm.order));
      expect(forearm.z).toBeCloseTo(arm.lower);
    }
  });
});

describe("ground constraints", () => {
  it.each(posePresets)("grounds the supporting leg in $id", ({ id }) => {
    const frame = getPosePreset(id).frame;
    const heights = sides.map((side) => ankle(frame, side).y);
    expect(Math.min(...heights)).toBeCloseTo(0, 7);
  });

  it("holds both ankles fixed across an asymmetric squat, including a turned leg", () => {
    const frame = getPosePreset("neutral").frame;
    frame.joints.leftHip = [-28, 22, -15];
    frame.joints.rightHip = [-12, -20, 18];
    for (const side of sides) toggleFootLock(frame, side);
    const left = ankle(frame, "left");
    const right = ankle(frame, "right");
    const max = maximumHeight(frame);
    expect(max).toBeLessThan(legLength);
    for (const target of [minHeight, 1.22, max, 1.1, legLength]) {
      setHipHeight(frame, target);
      expect(ankle(frame, "left").distanceTo(left)).toBeLessThan(1e-6);
      expect(ankle(frame, "right").distanceTo(right)).toBeLessThan(1e-6);
      expect(frame.joints.leftKnee[0]).toBeGreaterThanOrEqual(0);
    }
    expect(frame.rootHeight + legLength).toBeCloseTo(max);
  });

  it("prevents a downward foot drag or a slider edit from burying the ankle", () => {
    const frame = getPosePreset("seated").frame;
    frame.joints.rightHip = [0, 0, 0];
    frame.joints.rightKnee = [0, 0, 0];
    Object.assign(frame.joints, solveFoot(frame, "left", { x: -0.24, y: -10, z: 0.38 }));
    constrainFeet(frame);
    for (const side of sides) expect(ankle(frame, side).y).toBeCloseTo(0, 7);
  });

  it("keeps the footprint stable during repeated stance changes and clamps extreme placements", () => {
    for (const yaw of [-60, 0, 60]) {
      for (const roll of [-65, 0, 65]) {
        for (const pitch of [-120, -80, 0, 45]) {
          for (const knee of [0, 55, 150]) {
            const frame = getPosePreset("neutral").frame;
            frame.joints.leftHip = [pitch, yaw, roll];
            frame.joints.leftKnee = [knee, 0, 0];
            toggleFootLock(frame, "left");
            const initial = ankle(frame, "left");
            expect(initial.y).toBeCloseTo(0, 6);
            for (const height of [minHeight, legLength, 1.27, minHeight]) {
              setHipHeight(frame, height);
              expect(ankle(frame, "left").distanceTo(initial)).toBeLessThan(1e-6);
            }
          }
        }
      }
    }
  });

  it("prevents the fingers from crossing the floor in a low forward bend", () => {
    const frame = getPosePreset("neutral").frame;
    frame.rootHeight = minHeight - legLength;
    frame.joints.torso = [75, 0, 0];
    frame.joints.rightShoulder = [-75, 0, 0];
    constrainReach(frame);
    const hand = new Vector3(0, -arm.upper - arm.lower - 0.327, 0)
      .applyEuler(rotationEuler(frame.joints.rightShoulder, arm.order))
      .add(new Vector3(shoulderWidth, shoulderHeight, 0))
      .applyEuler(rotationEuler(frame.joints.torso));
    expect(hand.y + minHeight + ankleHeight + spineBase).toBeGreaterThanOrEqual(0);
  });

  it("blocks edits to a locked leg and mirrors, undoes and restores the lock", () => {
    const locked = studioReducer(createStudioState(), {
      type: "toggleFoot",
      side: "left",
      updatedAt: "now",
    });
    expect(
      studioReducer(locked, {
        type: "updateJoint",
        jointId: "leftHip",
        value: 30,
        updatedAt: "now",
      }),
    ).toBe(locked);
    expect(solveFoot(locked.present.frame, "left", { x: 0, y: -1, z: 0 })).toEqual({});
    const mirrored = studioReducer(locked, { type: "mirror", updatedAt: "now" });
    expect(mirrored.present.frame.footLocks).toEqual({ left: false, right: true });
    const undone = studioReducer(mirrored, { type: "undo" });
    expect(undone.present.frame.footLocks).toEqual({ left: true, right: false });
    const released = studioReducer(undone, { type: "toggleFoot", side: "left", updatedAt: "now" });
    expect(released.present.frame.footLocks?.left).toBe(false);
  });
});
