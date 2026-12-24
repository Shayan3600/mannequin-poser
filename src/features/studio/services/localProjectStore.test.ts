import { describe, expect, it } from "vitest";
import type { ReferenceImage } from "../../inspiration/referenceTypes";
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
        reference("openverse"),
        reference("pexels"),
        reference("wikimedia"),
        reference("open-images"),
        reference("local"),
      ],
    });

    const restored = loadProject();
    expect(restored?.pose.currentPresetId).toBe("neutral");
    expect(restored?.pinnedReferences.map((item) => item.source)).toEqual([
      "openverse",
      "pexels",
      "wikimedia",
      "open-images",
    ]);
  });

  it("falls back safely when stored data is corrupt", () => {
    localStorage.setItem(STORAGE_KEY, "{not-json");
    expect(loadProject()).toBeNull();
  });
});
