import { describe, expect, it, vi } from "vitest";
import type { ReferenceImage } from "../shared/referenceContract.ts";
import { createApiHandler } from "./app.ts";
import type { ServerConfig } from "./config.ts";
import { ProviderRequestError, type ReferenceProviderAdapter } from "./providers/providerTypes.ts";

const reference = (source: "wikimedia" | "pexels"): ReferenceImage => ({
  id: `${source}-1`,
  title: "Reference",
  alt: "Pose reference",
  thumbnailUrl: "https://images.example.com/thumb.jpg",
  imageUrl: "https://images.example.com/image.jpg",
  landingUrl: "https://example.com/reference",
  creator: "Creator",
  creatorUrl: null,
  licenseName: source === "pexels" ? "Pexels License" : "CC0",
  licenseUrl: null,
  attribution: "Creator",
  source,
  matchReason: "Keyword match",
});

function adapter(
  id: "wikimedia" | "pexels",
  configured: boolean,
  search = vi.fn(async () => ({ references: [reference(id)], rateLimit: null })),
): ReferenceProviderAdapter {
  return { id, configured, search };
}

const config: ServerConfig = {
  host: "127.0.0.1",
  port: 8787,
  pexelsApiKey: null,
  providerTimeoutMs: 100,
  allowedOrigins: new Set(["http://localhost:5173"]),
};

function searchUrl(provider = "auto", breadth = "50", query = "seated portrait") {
  const url = new URL("http://localhost/api/references/search");
  url.searchParams.set("q", query);
  url.searchParams.set("breadth", breadth);
  url.searchParams.set("poseLabel", "Seated");
  url.searchParams.set("provider", provider);
  return url;
}

describe("reference API", () => {
  it("rejects the retired provider without invoking another service", async () => {
    const wikimedia = adapter("wikimedia", true);
    const pexels = adapter("pexels", false);
    const response = await createApiHandler(config, { wikimedia, pexels })(
      new Request(searchUrl("openverse")),
    );
    expect(response.status).toBe(400);
    expect(wikimedia.search).not.toHaveBeenCalled();
  });
  it("routes a Met request only to The Met", async () => {
    const met = {
      id: "met",
      configured: true,
      search: vi.fn(async () => ({ references: [], rateLimit: null })),
    } as const;
    const wikimedia = adapter("wikimedia", true);
    const pexels = adapter("pexels", true);
    const response = await createApiHandler(config, { wikimedia, pexels, met })(
      new Request(searchUrl("met")),
    );
    expect(await response.json()).toMatchObject({
      servedBy: "met",
      requestedProvider: "met",
      fallback: null,
    });
    expect(met.search).toHaveBeenCalledOnce();
    expect(wikimedia.search).not.toHaveBeenCalled();
    expect(pexels.search).not.toHaveBeenCalled();
  });

  it("uses Pexels for automatic search when it is configured", async () => {
    const wikimedia = adapter("wikimedia", true);
    const pexels = adapter("pexels", true);
    const response = await createApiHandler(config, { wikimedia, pexels })(
      new Request(searchUrl()),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      requestedProvider: "auto",
      servedBy: "pexels",
      fallback: null,
    });
    expect(pexels.search).toHaveBeenCalledOnce();
    expect(wikimedia.search).not.toHaveBeenCalled();
  });

  it("reports the unconfigured fallback without exposing credentials", async () => {
    const wikimedia = adapter("wikimedia", true);
    const pexels = adapter("pexels", false);
    const response = await createApiHandler(config, { wikimedia, pexels })(
      new Request(searchUrl()),
    );
    const payload = await response.json();

    expect(payload).toMatchObject({
      servedBy: "wikimedia",
      fallback: { from: "pexels", to: "wikimedia", reason: "unconfigured" },
      providers: { pexels: { status: "unconfigured" } },
    });
    expect(JSON.stringify(payload)).not.toContain("API_KEY");
  });

  it("falls back once when Pexels is rate limited", async () => {
    const wikimedia = adapter("wikimedia", true);
    const pexelsSearch = vi.fn(async () => {
      throw new ProviderRequestError("rate-limited", "rate limit");
    });
    const response = await createApiHandler(config, {
      wikimedia,
      pexels: adapter("pexels", true, pexelsSearch),
    })(new Request(searchUrl("pexels")));

    expect(await response.json()).toMatchObject({
      requestedProvider: "pexels",
      servedBy: "wikimedia",
      fallback: { reason: "rate-limited" },
    });
    expect(wikimedia.search).toHaveBeenCalledOnce();
    expect(pexelsSearch).toHaveBeenCalledOnce();
  });

  it("never invokes Pexels for an explicit Wikimedia Commons request", async () => {
    const wikimedia = adapter("wikimedia", true);
    const pexels = adapter("pexels", true);
    await createApiHandler(config, { wikimedia, pexels })(new Request(searchUrl("wikimedia")));

    expect(wikimedia.search).toHaveBeenCalledOnce();
    expect(pexels.search).not.toHaveBeenCalled();
  });

  it("rejects invalid inputs before invoking a provider", async () => {
    const wikimedia = adapter("wikimedia", true);
    const pexels = adapter("pexels", true);
    const response = await createApiHandler(config, { wikimedia, pexels })(
      new Request(searchUrl("unknown", "120")),
    );

    expect(response.status).toBe(400);
    expect(wikimedia.search).not.toHaveBeenCalled();
    expect(pexels.search).not.toHaveBeenCalled();
  });

  it("returns a bounded service error when both providers fail", async () => {
    const fail = () =>
      vi.fn(async () => {
        throw new ProviderRequestError("provider-error", "upstream details");
      });
    const response = await createApiHandler(config, {
      wikimedia: adapter("wikimedia", true, fail()),
      pexels: adapter("pexels", true, fail()),
    })(new Request(searchUrl()));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Reference providers are temporarily unavailable.",
    });
  });

  it("allows configured local origins and rejects unknown origins", async () => {
    const providers = {
      wikimedia: adapter("wikimedia", true),
      pexels: adapter("pexels", false),
    };
    const allowed = await createApiHandler(
      config,
      providers,
    )(new Request("http://localhost/api/health", { headers: { Origin: "http://localhost:5173" } }));
    const rejected = await createApiHandler(
      config,
      providers,
    )(new Request("http://localhost/api/health", { headers: { Origin: "https://unknown.test" } }));

    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173");
    expect(rejected.status).toBe(403);
  });
});
