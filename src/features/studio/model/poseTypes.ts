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
export type PosePresetId = "neutral" | "contrapposto" | "seated" | "reaching";
export type Rotation = [number, number, number];
export type RotationAxis = "x" | "y" | "z";

export interface PoseFrame {
  rootHeight: number;
  joints: Record<JointId, Rotation>;
}

export interface PoseDocument {
  schemaVersion: 1;
  mannequinVersion: "procedural-v1";
  title: string;
  currentPresetId: PosePresetId | null;
  frame: PoseFrame;
  updatedAt: string;
}

export interface JointDefinition {
  label: string;
  controlLabel: string;
  axis: RotationAxis;
  min: number;
  max: number;
}

export const jointDefinitions: Record<JointId, JointDefinition> = {
  torso: { label: "Torso", controlLabel: "Lean", axis: "z", min: -35, max: 35 },
  neck: { label: "Head", controlLabel: "Tilt", axis: "z", min: -35, max: 35 },
  leftShoulder: {
    label: "Left shoulder",
    controlLabel: "Raise arm",
    axis: "z",
    min: -170,
    max: 170,
  },
  leftElbow: {
    label: "Left elbow",
    controlLabel: "Bend",
    axis: "z",
    min: -150,
    max: 20,
  },
  rightShoulder: {
    label: "Right shoulder",
    controlLabel: "Raise arm",
    axis: "z",
    min: -170,
    max: 170,
  },
  rightElbow: {
    label: "Right elbow",
    controlLabel: "Bend",
    axis: "z",
    min: -20,
    max: 150,
  },
  leftHip: {
    label: "Left hip",
    controlLabel: "Leg angle",
    axis: "x",
    min: -100,
    max: 45,
  },
  leftKnee: {
    label: "Left knee",
    controlLabel: "Bend",
    axis: "x",
    min: -10,
    max: 150,
  },
  rightHip: {
    label: "Right hip",
    controlLabel: "Leg angle",
    axis: "x",
    min: -100,
    max: 45,
  },
  rightKnee: {
    label: "Right knee",
    controlLabel: "Bend",
    axis: "x",
    min: -10,
    max: 150,
  },
};

export const axisIndexes: Record<RotationAxis, number> = { x: 0, y: 1, z: 2 };

export function clonePoseFrame(frame: PoseFrame): PoseFrame {
  return {
    rootHeight: frame.rootHeight,
    joints: Object.fromEntries(
      jointIds.map((jointId) => [jointId, [...frame.joints[jointId]] as Rotation]),
    ) as Record<JointId, Rotation>,
  };
}
