import { Euler, MathUtils, Vector3 } from "three";
import type { PoseFrame, Rotation, Side } from "./poseTypes";
import { ankleHeight, legLength, sides } from "./stance";

export const arm = { upper: 0.59, lower: 0.51, order: "ZXY" } as const;
export const spineBase = 0.112;
export const shoulderHeight = 0.728;
export const shoulderWidth = 0.41;

export function rotationEuler([x, y, z]: Rotation, order: Euler["order"] = "XYZ") {
  return new Euler(MathUtils.degToRad(x), MathUtils.degToRad(y), MathUtils.degToRad(z), order);
}

// Conservative bounds for the fingertips, palm, wrist and elbow. Work in the
// torso's local space so even a twisted, leaning figure respects the floor.
function armPoints(frame: PoseFrame, side: Side) {
  const sign = side === "left" ? -1 : 1;
  const root = new Vector3(sign * shoulderWidth, shoulderHeight, 0);
  const shoulder = rotationEuler(frame.joints[`${side}Shoulder`], arm.order);
  const elbow = rotationEuler(frame.joints[`${side}Elbow`]);
  const pivot = new Vector3(0, -arm.upper, 0).applyEuler(shoulder).add(root);
  const handPoint = (x: number, drop: number) =>
    new Vector3(x, -arm.lower - drop, 0).applyEuler(elbow).applyEuler(shoulder).add(pivot);
  return [
    { point: pivot, radius: 0.1 },
    { point: handPoint(0, 0), radius: 0.075 },
    { point: handPoint(0, 0.11), radius: 0.125 },
    { point: handPoint(sign * 0.027, 0.221), radius: 0.106 },
  ];
}

export function constrainReach(frame: PoseFrame) {
  const height = legLength + frame.rootHeight + ankleHeight + spineBase;
  const [pitch, turn, lean] = frame.joints.torso;
  const points = sides.flatMap((side) => armPoints(frame, side));
  function clearsFloor(fraction: number) {
    const torso = rotationEuler([pitch * fraction, turn, lean * fraction]);
    return points.every(
      ({ point, radius }) => point.clone().applyEuler(torso).y + height >= radius,
    );
  }
  if (clearsFloor(1)) return;
  // Limit the trunk only when the reach would pass through the floor.
  let low = 0;
  let high = 1;
  for (let step = 0; step < 14; step++) {
    const mid = (low + high) / 2;
    if (clearsFloor(mid)) low = mid;
    else high = mid;
  }
  frame.joints.torso = [pitch * low, turn, lean * low];
}
