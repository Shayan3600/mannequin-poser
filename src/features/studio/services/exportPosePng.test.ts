import { afterEach, describe, expect, it, vi } from "vitest";
import { exportPosePng } from "./exportPosePng";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("exportPosePng", () => {
  it("downloads a PNG with a safe project filename and releases the object URL", async () => {
    const canvas = document.createElement("canvas");
    canvas.toBlob = (callback) => callback(new Blob(["pose"], { type: "image/png" }));
    const createObjectURL = vi.fn(() => "blob:pose-export");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

    const clickedAnchors: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(
      this: HTMLAnchorElement,
    ) {
      clickedAnchors.push(this);
    });

    await exportPosePng(canvas, "Gesture Study #1");

    expect(clickedAnchors[0]?.download).toBe("gesture-study-1.png");
    expect(clickedAnchors[0]?.href).toBe("blob:pose-export");
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:pose-export");
  });

  it("rejects when the browser cannot produce a PNG", async () => {
    const canvas = document.createElement("canvas");
    canvas.toBlob = (callback) => callback(null);

    await expect(exportPosePng(canvas, "Pose")).rejects.toThrow("could not be exported");
  });
});
