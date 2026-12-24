import { describe, expect, it, vi } from "vitest";
import { createOpenverseProvider } from "./openverseProvider.ts";
import { createPexelsProvider } from "./pexelsProvider.ts";

const input = { query: "seated portrait", breadth: 20, poseLabel: "Seated" };

describe("reference provider adapters", () => {
  it("normalizes Pexels results, preserves attribution, and reads quota headers", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            photos: [
              {
                id: 42,
                alt: "Artist seated near a window",
                url: "https://www.pexels.com/photo/42/",
                photographer: "Ada Lens",
                photographer_url: "https://www.pexels.com/@ada-lens",
                src: {
                  medium: "https://images.pexels.com/photos/42/medium.jpg",
                  large2x: "https://images.pexels.com/photos/42/large.jpg",
                },
              },
            ],
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "X-Ratelimit-Limit": "20000",
              "X-Ratelimit-Remaining": "19999",
              "X-Ratelimit-Reset": "1893456000",
            },
          },
        ),
    );

    const result = await createPexelsProvider("server-secret", 1_000, fetchImpl).search(input);

    expect(result.references[0]).toMatchObject({
      id: "pexels-42",
      source: "pexels",
      creator: "Ada Lens",
      licenseName: "Pexels License",
      attribution: "Photo by Ada Lens on Pexels",
    });
    expect(result.rateLimit).toEqual({
      limit: 20000,
      remaining: 19999,
      resetAt: "2030-01-01T00:00:00.000Z",
    });
    const [url, request] = fetchImpl.mock.calls[0] ?? [];
    expect(String(url)).toContain("query=seated+portrait");
    expect(String(url)).toContain("per_page=80");
    expect(String(url)).not.toContain("orientation=");
    expect(request?.headers).toMatchObject({ Authorization: "server-secret" });
  });

  it("does not call Pexels when no server key is configured", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const provider = createPexelsProvider(null, 1_000, fetchImpl);

    expect(provider.configured).toBe(false);
    expect(await provider.search(input)).toEqual({ references: [], rateLimit: null });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("normalizes usable Openverse results and drops unsafe records", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                id: "ov-1",
                title: "<b>Gesture</b> study",
                thumbnail: "https://images.example.com/thumb.jpg",
                url: "https://images.example.com/full.jpg",
                foreign_landing_url: "https://example.com/work",
                creator: "Open Artist",
                license: "by",
                license_version: "4.0",
              },
              { id: "bad", url: "javascript:alert(1)" },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );

    const result = await createOpenverseProvider(1_000, fetchImpl).search(input);

    expect(result.rateLimit).toBeNull();
    expect(result.references).toHaveLength(1);
    expect(result.references[0]).toMatchObject({
      id: "openverse-ov-1",
      title: "Gesture study",
      licenseName: "BY 4.0",
      source: "openverse",
    });
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("page_size=20");
  });
});
