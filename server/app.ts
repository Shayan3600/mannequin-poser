import type { ProviderPreference } from "../shared/referenceContract.ts";
import type { ServerConfig } from "./config.ts";
import type { ReferenceProviders } from "./referenceService.ts";
import { describeProviders, searchReferences } from "./referenceService.ts";

function json(value: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function parseSearch(url: URL) {
  const query = url.searchParams.get("q")?.trim() ?? "";
  const poseLabel = url.searchParams.get("poseLabel")?.trim() || "Custom";
  const provider = url.searchParams.get("provider") ?? "auto";
  const breadthValue = url.searchParams.get("breadth") ?? "50";
  const breadth = Number(breadthValue);

  if (!query || query.length > 160) return { error: "Query must be between 1 and 160 characters." };
  if (poseLabel.length > 80) return { error: "Pose label must be 80 characters or fewer." };
  if (!Number.isInteger(breadth) || breadth < 0 || breadth > 100) {
    return { error: "Breadth must be an integer from 0 to 100." };
  }
  if (!(["auto", "openverse", "pexels", "met"] as string[]).includes(provider)) {
    return { error: "Provider must be auto, openverse, met, or pexels." };
  }

  return { query, poseLabel, breadth, provider: provider as ProviderPreference };
}

export function createApiHandler(config: ServerConfig, providers: ReferenceProviders) {
  return async (request: Request) => {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const corsHeaders: Record<string, string> = {};
    if (origin) {
      if (!config.allowedOrigins.has(origin)) return json({ error: "Origin is not allowed." }, 403);
      corsHeaders["Access-Control-Allow-Origin"] = origin;
      corsHeaders.Vary = "Origin";
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...corsHeaders,
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }
    if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, corsHeaders);

    if (url.pathname === "/api/health") {
      return json({ status: "ok" }, 200, corsHeaders);
    }
    if (url.pathname === "/api/references/providers") {
      return json(describeProviders(providers), 200, corsHeaders);
    }
    if (url.pathname === "/api/references/search") {
      const parsed = parseSearch(url);
      if ("error" in parsed) return json({ error: parsed.error }, 400, corsHeaders);
      try {
        return json(await searchReferences(providers, parsed), 200, corsHeaders);
      } catch {
        return json(
          { error: "Reference providers are temporarily unavailable." },
          503,
          corsHeaders,
        );
      }
    }

    return json({ error: "Not found." }, 404, corsHeaders);
  };
}
