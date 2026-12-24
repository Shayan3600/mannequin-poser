import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import {
  type JointChanges,
  jointDefinitions,
  type PoseFrame,
  type Rotation,
} from "../model/poseTypes";

export const limbs = {
  leftHand: { root: "leftShoulder", hinge: "leftElbow", tip: "leftWrist", label: "Left hand" },
  rightHand: { root: "rightShoulder", hinge: "rightElbow", tip: "rightWrist", label: "Right hand" },
  leftFoot: { root: "leftHip", hinge: "leftKnee", tip: "leftAnkle", label: "Left foot" },
  rightFoot: { root: "rightHip", hinge: "rightKnee", tip: "rightAnkle", label: "Right foot" },
} as const;

export type LimbId = keyof typeof limbs;
export const arm = { upper: 0.68, lower: 0.62, order: "ZXY" } as const;
export const leg = { upper: 0.82, lower: 0.76, order: "XYZ" } as const;

export function rotationEuler([x, y, z]: Rotation, order: Euler["order"] = "XYZ") {
  return new Euler(MathUtils.degToRad(x), MathUtils.degToRad(y), MathUtils.degToRad(z), order);
}

// The target is relative to the shoulder or hip, in its parent's coordinate system.
export function solveLimb(id: LimbId, frame: PoseFrame, target: Vector3): JointChanges {
  const { root, hinge } = limbs[id];
  const isArm = id === "leftHand" || id === "rightHand";
  const { upper, lower, order } = isArm ? arm : leg;
  const distanceSq = target.lengthSq();
  if (!Number.isFinite(distanceSq) || distanceSq < 1e-10) return {};

  // Law of cosines, measuring flexion from the straight limb.
  const cosine = (distanceSq - upper ** 2 - lower ** 2) / (2 * upper * lower);
  const limit = jointDefinitions[hinge].controls[0];
  const sign = id === "leftHand" ? -1 : 1;
  const flexion = Math.min(
    Math.acos(MathUtils.clamp(cosine, -1, 1)),
    MathUtils.degToRad(sign < 0 ? -limit.min : limit.max),
  );
  const bend = MathUtils.radToDeg(flexion) * sign;
  const hingeRotation: Rotation = isArm ? [0, 0, bend] : [bend, 0, 0];

  // Preserve the starting bend plane. A straight, untwisted arm has no preferred
  // plane yet, so point the forearm forward as the elbow starts bending.
  const start = rotationEuler(frame.joints[root], order);
  if (isArm && start.y === 0 && frame.joints[hinge][2] === 0) start.y = (-sign * Math.PI) / 2;
  const reach = new Vector3(0, -lower, 0).applyEuler(rotationEuler(hingeRotation));
  reach.y -= upper;
  reach.applyEuler(start);
  const alignment = new Quaternion().setFromUnitVectors(
    reach.normalize(),
    target.clone().normalize(),
  );
  const orientation = alignment.multiply(new Quaternion().setFromEuler(start));
  const angles = new Euler().setFromQuaternion(orientation, order);
  const rootRotation: Rotation = [
    MathUtils.radToDeg(angles.x),
    MathUtils.radToDeg(angles.y),
    MathUtils.radToDeg(angles.z),
  ];
  return { [root]: rootRotation, [hinge]: hingeRotation };
}
