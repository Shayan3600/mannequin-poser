import { getPosePreset } from "./posePresets";
import {
  axisIndexes,
  clonePoseFrame,
  type JointId,
  jointDefinitions,
  type PoseDocument,
  type PosePresetId,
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
  | { type: "updateJoint"; jointId: JointId; value: number; updatedAt: string }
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
      const definition = jointDefinitions[action.jointId];
      const axisIndex = axisIndexes[definition.axis];
      const value = Math.min(definition.max, Math.max(definition.min, action.value));
      const rotation = [...state.present.frame.joints[action.jointId]];
      rotation[axisIndex] = value;
      return {
        ...state,
        editBaseline: state.editBaseline ?? state.present,
        present: {
          ...state.present,
          currentPresetId: null,
          updatedAt: action.updatedAt,
          frame: {
            ...state.present.frame,
            joints: {
              ...state.present.frame.joints,
              [action.jointId]: rotation,
            },
          },
        },
      };
    }
    case "commitEdit":
      if (!state.editBaseline) return state;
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
