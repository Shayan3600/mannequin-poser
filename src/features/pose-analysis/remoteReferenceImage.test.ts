import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReferenceImage } from "../inspiration/referenceTypes";
import { downloadReferenceForPoseAnalysis } from "./remoteReferenceImage";

afterEach(() => vi.unstubAllGlobals());

const reference: ReferenceImage = {
  id: "wikimedia-42",
  title: "Pose",
  alt: "Pose",
  thumbnailUrl: "https://upload.wikimedia.org/thumb.jpg",
  imageUrl: "https://upload.wikimedia.org/full.jpg",
  landingUrl: "https://commons.wikimedia.org/wiki/File:Pose.jpg",
  creator: "Artist",
  creatorUrl: null,
  licenseName: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "Artist, CC BY 4.0",
  source: "wikimedia",
  matchReason: "Keyword candidate",
};

describe("downloadReferenceForPoseAnalysis", () => {
  it("downloads a bounded supported thumbnail without credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("pixels", {
        status: 200,
        headers: { "Content-Type": "image/jpeg", "Content-Length": "6" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const file = await downloadReferenceForPoseAnalysis(reference);

    expect(file.type).toBe("image/jpeg");
    expect(file.size).toBe(6);
    expect(fetchMock).toHaveBeenCalledWith(
      reference.thumbnailUrl,
      expect.objectContaining({ credentials: "omit", mode: "cors", referrerPolicy: "no-referrer" }),
    );
  });

  it("rejects non-image responses before pose analysis", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("html", { headers: { "Content-Type": "text/html" } })),
    );

    await expect(downloadReferenceForPoseAnalysis(reference)).rejects.toMatchObject({
      code: "UNSUPPORTED_IMAGE",
    });
  });
});
