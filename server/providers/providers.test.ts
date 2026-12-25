import { describe, expect, it, vi } from "vitest";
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
});
