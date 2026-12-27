import {
  clonePoseFrame,
  type JointId,
  jointIds,
  type PoseFrame,
  type PosePresetId,
  type Rotation,
} from "./poseTypes";
import { restOnFloor } from "./stance";

export interface PosePreset {
  id: PosePresetId;
  label: string;
  description: string;
  searchQuery: string;
  frame: PoseFrame;
}

function makeJoints(overrides: Partial<Record<JointId, Rotation>> = {}) {
  return Object.fromEntries(
    jointIds.map((jointId) => [jointId, overrides[jointId] ?? [0, 0, 0]]),
  ) as Record<JointId, Rotation>;
}

export const posePresets: PosePreset[] = [
  {
    id: "neutral",
    label: "Neutral",
    description: "Balanced standing figure",
    searchQuery: "full body standing portrait",
    frame: { rootHeight: 0, joints: makeJoints() },
  },
  {
    id: "contrapposto",
    label: "Contrapposto",
    description: "Relaxed weight shift",
    searchQuery: "contrapposto standing portrait",
    frame: {
      rootHeight: 0,
      joints: makeJoints({
        torso: [0, 0, -7],
        neck: [0, 0, 8],
        leftShoulder: [0, 0, -12],
        rightShoulder: [0, 0, 10],
        leftHip: [0, 0, -7],
        rightHip: [0, 0, 9],
        rightKnee: [12, 0, 0],
      }),
    },
  },
  {
    id: "seated",
    label: "Seated",
    description: "Forward-facing seated pose",
    searchQuery: "seated portrait",
    frame: {
      rootHeight: -0.5,
      joints: makeJoints({
        torso: [4, 0, 1],
        neck: [-4, 0, -1],
        leftShoulder: [-14, 114, -5],
        rightShoulder: [-14, -114, 5],
        leftElbow: [0, 0, -68],
        rightElbow: [0, 0, 68],
        leftHip: [-80, 0, -5],
        rightHip: [-80, 0, 5],
        leftKnee: [89, 0, 0],
        rightKnee: [89, 0, 0],
      }),
    },
  },
  {
    id: "reaching",
    label: "Reaching",
    description: "Extended line of action",
    searchQuery: "reaching upward portrait",
    frame: {
      rootHeight: 0,
      joints: makeJoints({
        torso: [0, 0, -12],
        neck: [0, 0, 8],
        leftShoulder: [8, 100, -18],
        leftElbow: [0, 0, -38],
        rightShoulder: [0, 0, 154],
        rightElbow: [0, 0, 18],
        leftHip: [0, 0, -8],
        rightHip: [0, 0, 10],
      }),
    },
  },
  {
    id: "stride",
    label: "Stride",
    description: "Walking with opposite arm swing",
    searchQuery: "full body walking stride",
    frame: {
      rootHeight: 0,
      joints: makeJoints({
        torso: [6, 12, 0],
        neck: [-4, -12, 0],
        leftShoulder: [29, 65, -11],
        rightShoulder: [-24, -82, 11],
        leftElbow: [0, 0, -13],
        rightElbow: [0, 0, 28],
        leftHip: [-29, 0, -3],
        leftKnee: [11, 0, 0],
        rightHip: [13, 0, 4],
        rightKnee: [24, 0, 0],
      }),
    },
  },
  {
    id: "sprint",
    label: "Sprint",
    description: "Drive a knee forward",
    searchQuery: "runner sprinting full body",
    frame: {
      rootHeight: 0,
      joints: makeJoints({
        torso: [23, -10, 0],
        neck: [-17, 10, 0],
        leftShoulder: [42, 78, -6],
        rightShoulder: [-53, -95, 9],
        leftElbow: [0, 0, -67],
        rightElbow: [0, 0, 98],
        leftHip: [-59, 0, -4],
        leftKnee: [57, 0, 0],
        rightHip: [18, 0, 5],
        rightKnee: [88, 0, 0],
      }),
    },
  },
  {
    id: "balance",
    label: "Balance",
    description: "Arms out with a lifted knee",
    searchQuery: "standing on one leg arms outstretched",
    frame: {
      rootHeight: 0,
      joints: makeJoints({
        torso: [0, 0, -6],
        neck: [0, 0, 6],
        leftHip: [-82, -12, -12],
        leftKnee: [84, 0, 0],
        rightShoulder: [0, 0, 82],
        leftShoulder: [0, 0, -72],
        rightHip: [0, 0, -7],
      }),
    },
  },
  {
    id: "squat",
    label: "Squat",
    description: "Weight low with hands forward",
    searchQuery: "low crouch full body squat",
    frame: {
      rootHeight: 0,
      joints: makeJoints({
        leftHip: [-68, -12, -17],
        rightHip: [-68, 12, 17],
        leftKnee: [103, 0, 0],
        rightKnee: [103, 0, 0],
        torso: [32, 0, 0],
        neck: [-20, 0, 0],
        leftShoulder: [-88, 90, -10],
        rightShoulder: [-88, -90, 10],
        leftElbow: [0, 0, -35],
        rightElbow: [0, 0, 35],
      }),
    },
  },
  {
    id: "overhead",
    label: "Arms up",
    description: "Both arms overhead",
    searchQuery: "full length person both arms raised",
    frame: {
      rootHeight: 0,
      joints: makeJoints({
        leftShoulder: [0, 0, -152],
        rightShoulder: [0, 0, 152],
        leftHip: [0, 0, -18],
        rightHip: [0, 0, 18],
      }),
    },
  },
];

export function getPosePreset(id: PosePresetId) {
  const preset = posePresets.find((candidate) => candidate.id === id);
  if (!preset) throw new Error(`Unknown pose preset: ${id}`);
  return { ...preset, frame: restOnFloor(clonePoseFrame(preset.frame)) };
}
