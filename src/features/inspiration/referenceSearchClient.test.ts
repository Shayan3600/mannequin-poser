import { afterEach, describe, expect, it, vi } from "vitest";
import { searchReferences } from "./referenceSearchClient";

afterEach(() => vi.unstubAllGlobals());

const backendPayload = {
  references: [],
  requestedProvider: "auto",
  servedBy: "pexels",
  rateLimit: { limit: 200, remaining: 199, resetAt: null },
  fallback: null,
  providers: {
    wikimedia: { status: "available" },
    pexels: { status: "available" },
  },
};

describe("referenceSearchClient", () => {
  it("keeps explicit Met searches on The Met on a static host", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response("<html/>", { headers: { "content-type": "text/html" } }))
      .mockResolvedValueOnce(Response.json({ total: 0, objectIDs: null }));
    vi.stubGlobal("fetch", request);
    const results = await searchReferences("Degas", 50, "Custom", "met");
    expect(results.servedBy).toBe("met");
    expect(String(request.mock.calls[1]?.[0])).toContain("collectionapi.metmuseum.org");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("uses a valid backend response without a direct provider request", async () => {
    const explicitPayload = { ...backendPayload, requestedProvider: "pexels" };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => explicitPayload });
    vi.stubGlobal("fetch", fetchMock);

    expect(await searchReferences("seated portrait", 50, "Seated", "pexels")).toEqual(
      explicitPayload,
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/references/search");
  });

  it.each([404, 502, "html", "offline"])(
    "uses Commons directly on a %s backend failure",
    async (status) => {
      const request = vi.fn();
      if (status === "offline") request.mockRejectedValueOnce(new TypeError("offline"));
      else if (status === "html")
        request.mockResolvedValueOnce(
          new Response("<html/>", { headers: { "Content-Type": "text/html" } }),
        );
      else request.mockResolvedValueOnce(new Response(null, { status: Number(status) }));
      request.mockImplementation(async () => Response.json({ query: { pages: [] } }));
      vi.stubGlobal("fetch", request);
      const result = await searchReferences("seated portrait", 50, "Standing", "auto");
      expect(result).toMatchObject({
        servedBy: "wikimedia",
        fallback: { from: "backend", to: "wikimedia", reason: "backend-unavailable" },
      });
      expect(request.mock.calls.slice(1).map(([url]) => new URL(url).hostname)).toEqual(
        Array(3).fill("commons.wikimedia.org"),
      );
    },
  );

  it("adds Commons photographs to an automatic provider search and identifies both sources", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => backendPayload })
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              query: {
                pages: [
                  {
                    pageid: 7,
                    title: "File:Standing artist.jpg",
                    imageinfo: [
                      {
                        url: "https://upload.wikimedia.org/full.jpg",
                        descriptionurl:
                          "https://commons.wikimedia.org/wiki/File:Standing_artist.jpg",
                        mime: "image/jpeg",
                      },
                    ],
                  },
                ],
              },
            }),
          ),
        ),
    );

    const result = await searchReferences("standing portrait", 50, "Standing", "auto");
    expect(result).toMatchObject({ includesCommons: true, references: [{ id: "wikimedia-7" }] });
  });

  it("does not hide backend validation errors behind a fallback", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: "Invalid search." }),
      }),
    );

    await expect(searchReferences("bad", 50, "Custom", "auto")).rejects.toThrow("Invalid search");
  });
});
