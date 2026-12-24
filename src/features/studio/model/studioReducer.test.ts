import { describe, expect, it } from "vitest";
import { createInitialDocument, createStudioState, studioReducer } from "./studioReducer";

const timestamp = "2026-09-08T12:00:00.000Z";

describe("studioReducer", () => {
  it("applies visibly different presets and restores them with history", () => {
    const initial = createStudioState(createInitialDocument(timestamp));
    const seated = studioReducer(initial, {
      type: "applyPreset",
      presetId: "seated",
      updatedAt: timestamp,
    });

    expect(seated.present.currentPresetId).toBe("seated");
    expect(seated.present.frame.joints.leftHip[0]).toBe(-78);

    const undone = studioReducer(seated, { type: "undo" });
    expect(undone.present.currentPresetId).toBe("neutral");
    expect(studioReducer(undone, { type: "redo" }).present.currentPresetId).toBe("seated");
  });

  it("clamps joint edits and records a slider gesture as one history entry", () => {
    let state = createStudioState(createInitialDocument(timestamp));
    state = studioReducer(state, { type: "startEdit" });
    state = studioReducer(state, {
      type: "updateJoint",
      jointId: "rightElbow",
      value: 999,
      updatedAt: timestamp,
    });
    state = studioReducer(state, {
      type: "updateJoint",
      jointId: "rightElbow",
      value: 88,
      updatedAt: timestamp,
    });
    state = studioReducer(state, { type: "commitEdit" });

    expect(state.present.frame.joints.rightElbow[2]).toBe(88);
    expect(state.present.currentPresetId).toBeNull();
    expect(state.past).toHaveLength(1);
  });

  it("clears redo history after a new committed edit", () => {
    const initial = createStudioState(createInitialDocument(timestamp));
    const seated = studioReducer(initial, {
      type: "applyPreset",
      presetId: "seated",
      updatedAt: timestamp,
    });
    let state = studioReducer(seated, { type: "undo" });
    state = studioReducer(state, { type: "startEdit" });
    state = studioReducer(state, {
      type: "updateJoint",
      jointId: "neck",
      value: 10,
      updatedAt: timestamp,
    });
    state = studioReducer(state, { type: "commitEdit" });

    expect(state.future).toHaveLength(0);
  });
});
