import { afterEach, describe, expect, it, vi } from "vitest";
import { buildOpenverseQuery, searchOpenverse } from "./openverseClient";

afterEach(() => vi.unstubAllGlobals());

describe("openverseClient", () => {
  it("changes the query as inspiration breadth grows", () => {
    expect(buildOpenverseQuery("seated person", 10)).toBe("seated person");
    expect(buildOpenverseQuery("full body seated pose reference", 50)).toBe(
      "full body seated pose reference",
    );
    expect(buildOpenverseQuery("seated person", 100)).toBe("seated full body portrait");
  });

  it("normalizes attributed, restricted-license search results", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          {
            id: "photo-1",
            title: "<div class='fn'>Seated portrait</div>",
            thumbnail: "https://images.example.com/thumb.jpg",
            url: "https://images.example.com/full.jpg",
            foreign_landing_url: "https://source.example.com/photo-1",
            creator: "A. Artist",
            license: "by",
            license_version: "4.0",
            license_url: "https://creativecommons.org/licenses/by/4.0/",
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await searchOpenverse("seated person", 20, "Seated");
    const requestUrl = String(fetchMock.mock.calls[0]?.[0]);

    expect(requestUrl).toContain("license=cc0%2Cpdm%2Cby");
    expect(requestUrl).toContain("mature=false");
    expect(requestUrl).toContain("page_size=20");
    expect(results[0]).toMatchObject({
      title: "Seated portrait",
      creator: "A. Artist",
      licenseName: "BY 4.0",
      matchReason: "Keyword match for Seated",
    });
  });

  it("reports provider failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    await expect(searchOpenverse("portrait", 50, "Neutral")).rejects.toThrow("status 429");
  });
});
