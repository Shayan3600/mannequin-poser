export const jointIds = [
  "torso",
  "neck",
  "leftShoulder",
  "leftElbow",
  "rightShoulder",
  "rightElbow",
  "leftHip",
  "leftKnee",
  "rightHip",
  "rightKnee",
] as const;

export type JointId = (typeof jointIds)[number];
export type PosePresetId =
  | "neutral"
  | "contrapposto"
  | "seated"
  | "reaching"
  | "stride"
  | "sprint"
  | "balance"
  | "squat"
  | "overhead";
export type Rotation = [number, number, number];
export type RotationAxis = "x" | "y" | "z";
export type Side = "left" | "right";

export interface PoseFrame {
  rootHeight: number;
  footLocks?: Record<Side, boolean>;
  joints: Record<JointId, Rotation>;
}

export interface PoseDocument {
  schemaVersion: 1;
  mannequinVersion: "procedural-v2";
  title: string;
  currentPresetId: PosePresetId | null;
  frame: PoseFrame;
  updatedAt: string;
}

interface AxisControl {
  axis: RotationAxis;
  controlLabel: string;
  min: number;
  max: number;
}

interface JointDefinition {
  label: string;
  controls: readonly [AxisControl, ...AxisControl[]];
}

function control(axis: RotationAxis, controlLabel: string, min: number, max: number): AxisControl {
  return { axis, controlLabel, min, max };
}

const shoulderControls = [
  control("z", "Raise arm", -170, 170),
  control("x", "Swing", -90, 90),
  control("y", "Twist", -180, 180),
] as const;

export const hipControls = [
  control("x", "Leg angle", -120, 45),
  control("z", "Side lift", -65, 65),
  control("y", "Turn", -60, 60),
] as const;

const kneeControls = [control("x", "Bend", 0, 150)] as const;

export const jointDefinitions: Record<JointId, JointDefinition> = {
  torso: {
    label: "Torso",
    controls: [
      control("z", "Lean", -35, 35),
      control("x", "Bend", -35, 75),
      control("y", "Twist", -65, 65),
    ],
  },
  neck: {
    label: "Head",
    controls: [
      control("z", "Tilt", -35, 35),
      control("x", "Nod", -45, 55),
      control("y", "Turn", -80, 80),
    ],
  },
  leftShoulder: { label: "Left shoulder", controls: shoulderControls },
  leftElbow: { label: "Left elbow", controls: [control("z", "Bend", -150, 0)] },
  rightShoulder: { label: "Right shoulder", controls: shoulderControls },
  rightElbow: { label: "Right elbow", controls: [control("z", "Bend", 0, 150)] },
  leftHip: { label: "Left hip", controls: hipControls },
  leftKnee: { label: "Left knee", controls: kneeControls },
  rightHip: { label: "Right hip", controls: hipControls },
  rightKnee: { label: "Right knee", controls: kneeControls },
};

export type JointChanges = Partial<Record<JointId, Rotation>>;

export const axisIndexes = { x: 0, y: 1, z: 2 } as const;

export function clonePoseFrame(frame: PoseFrame): PoseFrame {
  return {
    rootHeight: frame.rootHeight,
    ...(frame.footLocks && { footLocks: { ...frame.footLocks } }),
    joints: Object.fromEntries(
      jointIds.map((jointId) => [jointId, [...frame.joints[jointId]] as Rotation]),
    ) as Record<JointId, Rotation>,
  };
}
