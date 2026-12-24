import {
  hipControls,
  type JointChanges,
  type JointId,
  jointDefinitions,
  type PoseFrame,
  type Side,
} from "./poseTypes";

export const leg = { upper: 0.87, lower: 0.81, order: "YZX" } as const;
export const legLength = leg.upper + leg.lower;
export const floorY = -0.8;
export const ankleHeight = 0.13;
export const minHeight = 0.93;
export const sides = ["left", "right"] as const;
const rad = Math.PI / 180;
const epsilon = 1e-7;
const squatSlope = 0.5;

export function hipDepth(frame: PoseFrame) {
  return frame.rootHeight * squatSlope;
}

export function isLocked(frame: PoseFrame, id: JointId) {
  return sides.some(
    (side) => frame.footLocks?.[side] && (id === `${side}Hip` || id === `${side}Knee`),
  );
}

// Horizontal coordinates in the hip's yaw frame. Yaw stays fixed while the
// knee bends so the kneecap and toes keep pointing in the same direction.
export function ankleOffset(frame: PoseFrame, side: Side) {
  const [pitch, , roll] = frame.joints[`${side}Hip`];
  const knee = frame.joints[`${side}Knee`][0];
  const thigh = pitch * rad;
  const shin = (pitch + knee) * rad;
  const drop = leg.upper * Math.cos(thigh) + leg.lower * Math.cos(shin);
  return {
    x: drop * Math.sin(roll * rad),
    y: -drop * Math.cos(roll * rad),
    z: -leg.upper * Math.sin(thigh) - leg.lower * Math.sin(shin),
  };
}

function limit(value: number, { min, max }: { min: number; max: number }) {
  return Math.max(min, Math.min(max, value));
}

function legAngles(side: Side, yaw: number, x: number, y: number, z: number): JointChanges {
  const hip = `${side}Hip` as const;
  const knee = `${side}Knee` as const;
  const { upper, lower } = leg;
  const cosine = (x * x + y * y + z * z - upper * upper - lower * lower) / (2 * upper * lower);
  const bend = limit(
    Math.acos(Math.min(1, Math.max(-1, cosine))) / rad,
    jointDefinitions[knee].controls[0],
  );
  const offset = Math.atan2(lower * Math.sin(bend * rad), upper + lower * Math.cos(bend * rad));
  const pitch = (Math.atan2(-z, Math.hypot(x, y)) - offset) / rad;
  const roll = Math.atan2(x, -y) / rad;
  return {
    [hip]: [limit(pitch, hipControls[0]), yaw, limit(roll, hipControls[1])],
    [knee]: [bend, 0, 0],
  };
}

export function solveFoot(
  frame: PoseFrame,
  side: Side,
  target: { x: number; y: number; z: number },
): JointChanges {
  if (frame.footLocks?.[side]) return {};
  const yaw = frame.joints[`${side}Hip`][1];
  const angle = yaw * rad;
  const x = target.x * Math.cos(angle) - target.z * Math.sin(angle);
  const z = target.z * Math.cos(angle) + target.x * Math.sin(angle);
  const y = limit(target.y, { min: -(legLength + frame.rootHeight), max: -0.001 });
  return legAngles(side, yaw, x, y, z);
}

// Solve for the maximum height along the sloped hip path where a straight
// leg can still reach the stationary footprint (in world coordinates).
function reachHeight(frame: PoseFrame, side: Side) {
  const yaw = frame.joints[`${side}Hip`][1] * rad;
  const { x, z } = ankleOffset(frame, side);
  const across = x * Math.cos(yaw) + z * Math.sin(yaw);
  const forward =
    z * Math.cos(yaw) - x * Math.sin(yaw) + squatSlope * (legLength + frame.rootHeight);
  const a = 1 + squatSlope ** 2;
  const discriminant = a * (legLength ** 2 - across ** 2) - forward ** 2;
  return (forward * squatSlope + Math.sqrt(Math.max(0, discriminant))) / a;
}

export function maximumHeight(frame: PoseFrame) {
  let max = legLength;
  for (const side of sides) {
    if (!frame.footLocks?.[side]) continue;
    max = Math.min(max, reachHeight(frame, side));
  }
  return Math.max(minHeight, max);
}

// Project a sole onto the floor. Preserve the footprint when reachable. For
// raised or extreme poses, place it at the nearest supported stance width.
function plant(frame: PoseFrame, side: Side, x: number, z: number) {
  const height = legLength + frame.rootHeight;
  const reach = Math.sqrt(Math.max(0, legLength ** 2 - height ** 2));
  const forward = frame.footLocks?.[side] ? z : Math.max(-minHeight, z);
  const scale = Math.min(1, reach / Math.max(epsilon, Math.hypot(x, forward)));
  const yaw = frame.joints[`${side}Hip`][1];
  Object.assign(frame.joints, legAngles(side, yaw, x * scale, -height, forward * scale));
}

export function constrainFeet(frame: PoseFrame) {
  frame.rootHeight = limit(frame.rootHeight, { min: minHeight - legLength, max: 0 });
  for (const side of sides) {
    const { x, y, z } = ankleOffset(frame, side);
    const clearance = y + legLength + frame.rootHeight;
    if (clearance < -epsilon || (frame.footLocks?.[side] && clearance > epsilon)) {
      plant(frame, side, x, z);
    }
  }
}

export function setHipHeight(frame: PoseFrame, height: number) {
  const previous = legLength + frame.rootHeight;
  frame.rootHeight = limit(height, { min: minHeight, max: maximumHeight(frame) }) - legLength;
  const delta = previous - (legLength + frame.rootHeight);
  const shift = delta * squatSlope;
  frame.joints.torso[0] = limit(frame.joints.torso[0] + delta * 30, { min: -35, max: 75 });
  for (const side of sides) {
    const { x, y, z } = ankleOffset(frame, side);
    if (
      frame.footLocks?.[side] ||
      previous + y <= epsilon ||
      legLength + frame.rootHeight + y < 0
    ) {
      const yaw = frame.joints[`${side}Hip`][1] * rad;
      plant(frame, side, x - shift * Math.sin(yaw), z + shift * Math.cos(yaw));
    }
  }
}

export function toggleFootLock(frame: PoseFrame, side: Side) {
  const locks = frame.footLocks ?? { left: false, right: false };
  if (!locks[side]) {
    const previous = hipDepth(frame);
    const { x, z } = ankleOffset(frame, side);
    const yaw = frame.joints[`${side}Hip`][1] * rad;
    setHipHeight(frame, Math.min(legLength + frame.rootHeight, reachHeight(frame, side)));
    const shift = previous - hipDepth(frame);
    plant(frame, side, x - shift * Math.sin(yaw), z + shift * Math.cos(yaw));
  }
  frame.footLocks = { ...locks, [side]: !locks[side] };
}

export function restOnFloor(frame: PoseFrame) {
  const height = Math.max(...sides.map((side) => -ankleOffset(frame, side).y));
  frame.rootHeight = Math.max(minHeight, height) - legLength;
  return frame;
}
