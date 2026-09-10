import { searchOpenverse } from "./openverseClient";
import type {
  ProviderAvailabilityResponse,
  ProviderPreference,
  ReferenceSearchResponse,
} from "./referenceTypes";

class ReferenceApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ReferenceApiError";
  }
}

class ReferenceApiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReferenceApiUnavailableError";
  }
}

function isProviderAvailability(value: unknown): value is ProviderAvailabilityResponse {
  if (!value || typeof value !== "object") return false;
  const providers = (value as ProviderAvailabilityResponse).providers;
  return Boolean(providers?.openverse?.status && providers?.pexels?.status);
}

function isSearchResponse(value: unknown): value is ReferenceSearchResponse {
  if (!isProviderAvailability(value)) return false;
  const candidate = value as ReferenceSearchResponse;
  return (
    Array.isArray(candidate.references) &&
    ["openverse", "pexels"].includes(candidate.servedBy) &&
    ["auto", "openverse", "pexels"].includes(candidate.requestedProvider)
  );
}

export async function getProviderAvailability(signal?: AbortSignal) {
  const request: RequestInit = {};
  if (signal) request.signal = signal;
  const response = await fetch("/api/references/providers", request);
  if (!response.ok) throw new ReferenceApiError(response.status, "Provider status is unavailable.");
  const payload = (await response.json()) as unknown;
  if (!isProviderAvailability(payload)) throw new Error("The provider API returned invalid data.");
  return payload;
}

async function searchBackend(
  query: string,
  breadth: number,
  poseLabel: string,
  provider: ProviderPreference,
  signal?: AbortSignal,
) {
  const url = new URL("/api/references/search", window.location.origin);
  url.searchParams.set("q", query);
  url.searchParams.set("breadth", String(breadth));
  url.searchParams.set("poseLabel", poseLabel);
  url.searchParams.set("provider", provider);
  const request: RequestInit = {};
  if (signal) request.signal = signal;
  const response = await fetch(`${url.pathname}${url.search}`, request);
  if (!response.ok) {
    let message = `Reference search failed with status ${response.status}.`;
    try {
      const payload = (await response.json()) as { error?: unknown };
      if (typeof payload.error === "string") message = payload.error;
    } catch {
      // Keep the bounded status message when an error body is not JSON.
    }
    throw new ReferenceApiError(response.status, message);
  }
  const contentType = response.headers?.get("Content-Type");
  if (contentType && !contentType.toLowerCase().includes("application/json")) {
    throw new ReferenceApiUnavailableError("The reference API did not return JSON.");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ReferenceApiUnavailableError("The reference API response could not be read.");
  }
  if (!isSearchResponse(payload)) {
    throw new ReferenceApiUnavailableError("The reference API returned invalid data.");
  }
  return payload;
}

export async function searchReferences(
  query: string,
  breadth: number,
  poseLabel: string,
  provider: ProviderPreference,
  signal?: AbortSignal,
): Promise<ReferenceSearchResponse> {
  try {
    return await searchBackend(query, breadth, poseLabel, provider, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ReferenceApiError && error.status < 500 && error.status !== 404) {
      throw error;
    }
    if (
      error instanceof ReferenceApiError ||
      error instanceof ReferenceApiUnavailableError ||
      error instanceof TypeError
    ) {
      const references = await searchOpenverse(query, breadth, poseLabel, signal);
      return {
        references,
        requestedProvider: provider,
        servedBy: "openverse",
        rateLimit: null,
        fallback: { from: "backend", to: "openverse", reason: "backend-unavailable" },
        providers: {
          openverse: { status: "degraded" },
          pexels: { status: "degraded" },
        },
      };
    }
    throw error;
  }
}

export function describeSearchResponse(response: ReferenceSearchResponse) {
  const remaining = response.rateLimit?.remaining;
  const rateSummary =
    response.servedBy === "pexels" && remaining !== null && remaining !== undefined
      ? ` ${remaining} provider requests remain in the current window.`
      : "";
  if (!response.fallback) {
    return `Showing ${response.servedBy === "pexels" ? "Pexels" : "Openverse"} results.${rateSummary}`;
  }
  const reason = {
    unconfigured: "Pexels is not configured",
    "rate-limited": "Pexels is rate limited",
    timeout: "Pexels timed out",
    "provider-error": "Pexels is unavailable",
    "backend-unavailable": "the backend is unavailable",
  }[response.fallback.reason];
  return `Showing Openverse results — ${reason}.${rateSummary}`;
}
