import { describe, expect, it, vi } from "vitest";
import { searchMet } from "../../shared/metSearch.ts";

const work = {
  objectID: 23,
  title: "A dancer",
  isPublicDomain: true,
  primaryImage: "https://images.metmuseum.org/CRDImages/ep/original/a.jpg",
  primaryImageSmall: "https://images.metmuseum.org/CRDImages/ep/web-large/a.jpg",
  artistDisplayName: "Artist",
  medium: "Oil",
  objectDate: "1920",
};

describe("Met Open Access", () => {
  it("screens miniature and fragmentary sculptures without dropping prints or recumbent statues", async () => {
    const bronze = { ...work, objectName: "Statuette", medium: "Bronze" };
    const records = [
      { ...bronze, dimensions: "H. 6.5 × W. 2.8 × D. 5.6 cm" },
      { ...bronze, dimensions: "9 x 8 x 6 in. (22.9 x 20.3 x 15.2 cm)" },
      { ...bronze, dimensions: "12 × 84.2 cm" },
      { ...bronze, title: "Fragment of a statue", dimensions: "H. 99 cm" },
      { ...bronze, classification: "Drawings", dimensions: "H. 18 cm" },
      bronze,
    ];
    const request = async (url: RequestInfo | URL) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/search"))
        return Response.json({ objectIDs: records.map((_, i) => i + 1) });
      const objectID = Number(path.split("/").pop());
      return Response.json({ ...records[objectID - 1], objectID });
    };
    const results = await searchMet("figure", new AbortController().signal, request);
    expect(results.map((r) => r.id)).toEqual(["met-3", "met-5"]);
  });
  it("validates image rights, ids and hosts and preserves the original ranking", async () => {
    const records = [
      work,
      { ...work, objectID: 24, isPublicDomain: false },
      { ...work, objectID: 25, primaryImage: "" },
      { ...work, objectID: 26, primaryImageSmall: "https://images.metmuseum.org.evil.test/a.jpg" },
      { ...work, objectID: 27, artistDisplayName: "", culture: "Greek" },
      { ...work, objectID: 99 },
    ];
    const request = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/search"))
        return Response.json({ total: 6, objectIDs: [23, 24, 25, 26, 27, 28, 23, "../"] });
      return Response.json(records[Number(url.pathname.split("/").pop()) - 23]);
    });
    const results = await searchMet("dancer & music", new AbortController().signal, request);
    expect(request).toHaveBeenCalledTimes(7);
    const url = new URL(String(request.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/public/collection/v1.1/search");
    expect(url.searchParams.get("hasImages")).toBe("true");
    expect(url.searchParams.get("q")).toBe("dancer & music");
    expect(results.map((r) => r.id)).toEqual(["met-23", "met-27"]);
    expect(results[0]).toMatchObject({
      creator: "Artist",
      licenseName: "CC0",
      artwork: { medium: "Oil", objectDate: "1920" },
    });
    expect(results[1]?.creator).toBe("Greek");
  });
  it("handles zero matches and rate limits without switching providers", async () => {
    const signal = new AbortController().signal;
    await expect(
      searchMet("missing", signal, async () => Response.json({ total: 0, objectIDs: null })),
    ).resolves.toEqual([]);
    await expect(
      searchMet("busy", signal, async () => new Response(null, { status: 429 })),
    ).rejects.toThrow(/rate limiting/);
  });
});
