import { getPosePreset } from "./posePresets";
import {
  axisIndexes,
  clonePoseFrame,
  type JointChanges,
  type JointId,
  jointDefinitions,
  jointIds,
  type PoseDocument,
  type PosePresetId,
  type Rotation,
  type RotationAxis,
} from "./poseTypes";

export interface StudioState {
  past: PoseDocument[];
  present: PoseDocument;
  future: PoseDocument[];
  editBaseline: PoseDocument | null;
  selectedJoint: JointId;
}

export type StudioAction =
  | { type: "applyPreset"; presetId: PosePresetId; updatedAt: string }
  | { type: "selectJoint"; jointId: JointId }
  | { type: "startEdit" }
  | { type: "updateJoint"; jointId: JointId; axis?: RotationAxis; value: number; updatedAt: string }
  | { type: "previewJoints"; changes: JointChanges; updatedAt: string }
  | { type: "mirror"; updatedAt: string }
  | { type: "cancelEdit" }
  | { type: "commitEdit" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "renameProject"; title: string; updatedAt: string };

export function createInitialDocument(updatedAt = new Date(0).toISOString()): PoseDocument {
  const preset = getPosePreset("neutral");
  return {
    schemaVersion: 1,
    mannequinVersion: "procedural-v1",
    title: "Untitled pose",
    currentPresetId: preset.id,
    frame: preset.frame,
    updatedAt,
  };
}

export function createStudioState(document = createInitialDocument()): StudioState {
  return {
    past: [],
    present: { ...document, frame: clonePoseFrame(document.frame) },
    future: [],
    editBaseline: null,
    selectedJoint: "rightShoulder",
  };
}

function pushPresent(state: StudioState, present: PoseDocument): StudioState {
  return {
    ...state,
    past: [...state.past, state.present],
    present,
    future: [],
    editBaseline: null,
  };
}

const opposite: Record<JointId, JointId> = {
  torso: "torso",
  neck: "neck",
  leftShoulder: "rightShoulder",
  rightShoulder: "leftShoulder",
  leftElbow: "rightElbow",
  rightElbow: "leftElbow",
  leftHip: "rightHip",
  rightHip: "leftHip",
  leftKnee: "rightKnee",
  rightKnee: "leftKnee",
};

function previewJoints(state: StudioState, changes: JointChanges, updatedAt: string): StudioState {
  const frame = clonePoseFrame(state.present.frame);
  let changed = false;
  for (const id of jointIds) {
    const rotation = changes[id];
    if (!rotation) continue;
    if (!rotation.every(Number.isFinite)) return state;
    const next: Rotation = [...rotation];
    for (const { axis, min, max } of jointDefinitions[id].controls) {
      const index = axisIndexes[axis];
      next[index] = Math.min(max, Math.max(min, next[index]));
    }
    if (next.some((v, i) => v !== frame.joints[id][i])) changed = true;
    frame.joints[id] = next;
  }
  if (!changed) return state;
  return {
    ...state,
    editBaseline: state.editBaseline ?? state.present,
    present: { ...state.present, currentPresetId: null, updatedAt, frame },
  };
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case "applyPreset": {
      const preset = getPosePreset(action.presetId);
      return pushPresent(state, {
        ...state.present,
        currentPresetId: preset.id,
        frame: preset.frame,
        updatedAt: action.updatedAt,
      });
    }
    case "selectJoint":
      return { ...state, selectedJoint: action.jointId };
    case "startEdit":
      return state.editBaseline ? state : { ...state, editBaseline: state.present };
    case "updateJoint": {
      const controls = jointDefinitions[action.jointId].controls;
      const axis = action.axis ?? controls[0].axis;
      if (!controls.some((control) => control.axis === axis)) return state;
      const rotation: Rotation = [...state.present.frame.joints[action.jointId]];
      rotation[axisIndexes[axis]] = action.value;
      return previewJoints(state, { [action.jointId]: rotation }, action.updatedAt);
    }
    case "previewJoints":
      return previewJoints(state, action.changes, action.updatedAt);
    case "cancelEdit":
      return state.editBaseline
        ? { ...state, present: state.editBaseline, editBaseline: null }
        : state;
    case "mirror": {
      const frame = clonePoseFrame(state.present.frame);
      for (const id of jointIds) {
        const [x, y, z] = state.present.frame.joints[opposite[id]];
        frame.joints[id] = [x, -y, -z];
      }
      return pushPresent(state, {
        ...state.present,
        frame,
        currentPresetId: null,
        updatedAt: action.updatedAt,
      });
    }
    case "commitEdit":
      if (!state.editBaseline) return state;
      if (state.present === state.editBaseline) return { ...state, editBaseline: null };
      return {
        ...state,
        past: [...state.past, state.editBaseline],
        future: [],
        editBaseline: null,
      };
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return {
        ...state,
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
        editBaseline: null,
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        past: [...state.past, state.present],
        present: next,
        future: state.future.slice(1),
        editBaseline: null,
      };
    }
    case "renameProject":
      return {
        ...state,
        present: {
          ...state.present,
          title: action.title.slice(0, 80),
          updatedAt: action.updatedAt,
        },
      };
  }
}
