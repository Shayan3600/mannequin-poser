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
        torso: [0, 0, 4],
        neck: [0, 0, -4],
        leftShoulder: [-12, 100, -10],
        rightShoulder: [-12, -100, 10],
        leftElbow: [0, 0, -62],
        rightElbow: [0, 0, 62],
        leftHip: [-78, 0, -7],
        rightHip: [-78, 0, 7],
        leftKnee: [96, 0, 0],
        rightKnee: [96, 0, 0],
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
];

export function getPosePreset(id: PosePresetId) {
  const preset = posePresets.find((candidate) => candidate.id === id);
  if (!preset) throw new Error(`Unknown pose preset: ${id}`);
  return { ...preset, frame: restOnFloor(clonePoseFrame(preset.frame)) };
}
