import { Quaternion } from "three";
import { describe, expect, it, vi } from "vitest";
import type { ReferenceImage } from "../../inspiration/referenceTypes";
import { rotationEuler } from "../model/rigGeometry";
import { leg } from "../model/stance";
import { createInitialDocument } from "../model/studioReducer";
import { loadProject, STORAGE_KEY, saveProject } from "./localProjectStore";

function reference(source: ReferenceImage["source"]): ReferenceImage {
  return {
    id: `${source}-1`,
    title: "Reference",
    alt: "Reference pose",
    thumbnailUrl: "https://example.com/thumb.jpg",
    imageUrl: "https://example.com/image.jpg",
    landingUrl: source === "local" ? null : "https://example.com/source",
    creator: "Creator",
    creatorUrl: null,
    licenseName: "CC0",
    licenseUrl: null,
    attribution: "Creator, CC0",
    source,
    matchReason: "Similar pose",
  };
}

describe("localProjectStore", () => {
  it("migrates retired provider pins without contacting the old thumbnail proxy", () => {
    const pin = {
      ...reference("archived"),
      source: "openverse",
      thumbnailUrl: "https://proxy.example.com/retired.jpg",
    };
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: 1, pose: createInitialDocument(), pinnedReferences: [pin] }),
    );
    expect(loadProject()?.pinnedReferences[0]).toMatchObject({
      source: "archived",
      thumbnailUrl: pin.imageUrl,
      creator: pin.creator,
    });
  });
  it("preserves a custom legacy hip orientation and removes backward bends", () => {
    const pose = createInitialDocument();
    pose.frame.joints.leftHip = [-32, 15, -8];
    pose.frame.joints.leftKnee = [-8, 0, 0];
    pose.frame.joints.rightElbow = [0, 0, -10];
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        pose: { ...pose, mannequinVersion: "procedural-v1", currentPresetId: null },
        pinnedReferences: [],
      }),
    );
    const joints = loadProject()?.pose.frame.joints;
    if (!joints) throw new Error("Custom legacy draft failed to load");
    const before = new Quaternion().setFromEuler(rotationEuler(pose.frame.joints.leftHip));
    const after = new Quaternion().setFromEuler(rotationEuler(joints.leftHip, leg.order));
    expect(before.angleTo(after)).toBeCloseTo(0, 6);
    expect(joints.leftKnee[0]).toBe(0);
    expect(joints.rightElbow[2]).toBe(0);
  });

  it("keeps foot locks and upgrades a legacy seated draft", () => {
    const pose = createInitialDocument();
    pose.frame.footLocks = { left: true, right: false };
    saveProject({ schemaVersion: 1, pose, pinnedReferences: [] });
    expect(loadProject()?.pose.frame.footLocks).toEqual(pose.frame.footLocks);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        pose: { ...pose, mannequinVersion: "procedural-v1", currentPresetId: "seated" },
        pinnedReferences: [],
      }),
    );
    const restored = loadProject();
    expect(restored?.pose.mannequinVersion).toBe("procedural-v2");
    expect(restored?.pose.frame.joints.leftKnee[0]).toBe(96);
    expect(restored?.pose.frame.footLocks).toBeUndefined();
  });

  it("restores orbit and pan without presenting a saved match score as live", () => {
    const camera = { view: "free", position: [1.2, 2.2, 5], target: [0, 1.1, 0] } as const;
    saveProject({
      schemaVersion: 1,
      pose: createInitialDocument(),
      camera: { view: camera.view, position: [...camera.position], target: [...camera.target] },
      pinnedReferences: [{ ...reference("open-images"), matchReason: "91% pose similarity" }],
    });
    const saved = loadProject();
    expect(saved?.camera).toEqual(camera);
    expect(saved?.pinnedReferences[0]?.matchReason).toBe("Pinned reference");
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...saved, camera: { ...camera, position: [2, 3] } }),
    );
    expect(loadProject()?.camera).toBeUndefined();
    expect(loadProject()?.pose).toEqual(saved?.pose);
  });

  it("restores a valid project and excludes session-only local files", () => {
    saveProject({
      schemaVersion: 1,
      pose: createInitialDocument("2026-09-08T12:00:00.000Z"),
      pinnedReferences: [
        reference("archived"),
        reference("pexels"),
        reference("wikimedia"),
        reference("open-images"),
        reference("met"),
        reference("local"),
      ],
    });

    const restored = loadProject();
    expect(restored?.pose.currentPresetId).toBe("neutral");
    expect(restored?.pinnedReferences.map((item) => item.source)).toEqual([
      "archived",
      "pexels",
      "wikimedia",
      "open-images",
      "met",
    ]);
  });

  it("falls back safely when stored data is corrupt", () => {
    localStorage.setItem(STORAGE_KEY, "{not-json");
    expect(loadProject()).toBeNull();
  });

  it("opens an empty project when the browser blocks local storage", () => {
    const getter = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage disabled", "SecurityError");
    });
    try {
      expect(loadProject()).toBeNull();
    } finally {
      getter.mockRestore();
    }
  });
});
