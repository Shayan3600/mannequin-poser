import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import {
  type JointChanges,
  jointDefinitions,
  type PoseFrame,
  type Rotation,
} from "../model/poseTypes";

import { arm, rotationEuler } from "../model/rigGeometry";
import { solveFoot } from "../model/stance";

export { leg } from "../model/stance";
export { arm, rotationEuler };

export const limbs = {
  leftHand: { root: "leftShoulder", hinge: "leftElbow", tip: "leftWrist", label: "Left hand" },
  rightHand: { root: "rightShoulder", hinge: "rightElbow", tip: "rightWrist", label: "Right hand" },
  leftFoot: { root: "leftHip", hinge: "leftKnee", tip: "leftAnkle", label: "Left foot" },
  rightFoot: { root: "rightHip", hinge: "rightKnee", tip: "rightAnkle", label: "Right foot" },
} as const;

export type LimbId = keyof typeof limbs;

// The target is relative to the shoulder or hip, in its parent's coordinate system.
export function solveLimb(id: LimbId, frame: PoseFrame, target: Vector3): JointChanges {
  const { root, hinge } = limbs[id];
  const { upper, lower, order } = arm;
  const distanceSq = target.lengthSq();
  if (!Number.isFinite(distanceSq) || distanceSq < 1e-10) return {};

  if (id === "leftFoot" || id === "rightFoot") {
    return solveFoot(frame, id === "leftFoot" ? "left" : "right", target);
  }

  // Law of cosines, measuring flexion from the straight limb.
  const cosine = (distanceSq - upper ** 2 - lower ** 2) / (2 * upper * lower);
  const limit = jointDefinitions[hinge].controls[0];
  const sign = id === "leftHand" ? -1 : 1;
  const flexion = Math.min(
    Math.acos(MathUtils.clamp(cosine, -1, 1)),
    MathUtils.degToRad(sign < 0 ? -limit.min : limit.max),
  );
  const bend = MathUtils.radToDeg(flexion) * sign;
  const hingeRotation: Rotation = [0, 0, bend];

  // Preserve the starting bend plane. A straight, untwisted arm has no preferred
  // plane yet, so point the forearm forward as the elbow starts bending.
  const start = rotationEuler(frame.joints[root], order);
  if (start.y === 0 && frame.joints[hinge][2] === 0) start.y = (-sign * Math.PI) / 2;
  const reach = new Vector3(0, -lower, 0).applyEuler(rotationEuler(hingeRotation));
  reach.y -= upper;
  reach.applyEuler(start);
  const alignment = new Quaternion().setFromUnitVectors(
    reach.normalize(),
    target.clone().normalize(),
  );
  const orientation = alignment.multiply(new Quaternion().setFromEuler(start));
  // Roll around the reach axis toward a relaxed elbow pole. A bent arm
  // retains its original plane for small edits, including manual twists.
  const direction = target.clone().normalize();
  const pole = new Vector3(sign * 0.38, -1, -0.58).projectOnPlane(direction);
  const current = new Vector3(-sign, 0, 0).applyQuaternion(orientation).projectOnPlane(direction);
  const oldWrist = new Vector3(0, -lower, 0).applyEuler(rotationEuler(frame.joints[hinge]));
  oldWrist.y -= upper;
  const travel = oldWrist.applyEuler(start).distanceTo(target);
  const blend = frame.joints[hinge][2] === 0 ? 1 : MathUtils.smoothstep(travel, 0, upper);
  const weight = blend * MathUtils.smoothstep(pole.length(), 0.05, 0.4);
  const roll = Math.atan2(direction.dot(current.clone().cross(pole)), current.dot(pole));
  orientation.premultiply(new Quaternion().setFromAxisAngle(direction, weight * roll));
  const angles = new Euler().setFromQuaternion(orientation, order);
  const rootRotation: Rotation = [
    MathUtils.radToDeg(angles.x),
    MathUtils.radToDeg(angles.y),
    MathUtils.radToDeg(angles.z),
  ];
  return { [root]: rootRotation, [hinge]: hingeRotation };
}
