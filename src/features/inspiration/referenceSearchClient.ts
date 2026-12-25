import { searchMet } from "../../../shared/metSearch";
import { mergeReferenceBatches, REFERENCE_POOL_SIZE } from "../../../shared/referenceQuery";
import { searchOpenverse } from "./openverseClient";
import type {
  ProviderAvailabilityResponse,
  ProviderPreference,
  ReferenceSearchResponse,
} from "./referenceTypes";
import { searchCommonsSupplement, searchWikimediaCommons } from "./wikimediaClient";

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
    ["openverse", "pexels", "wikimedia", "met"].includes(candidate.servedBy) &&
    ["auto", "openverse", "pexels", "met"].includes(candidate.requestedProvider)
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
    const response = await searchBackend(query, breadth, poseLabel, provider, signal);
    return supplementAutomaticSearch(response, query, poseLabel, signal);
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
      if (provider === "met") {
        // Static hosts lack a reference API. Never send a Met-only query to other sources.
        if (error instanceof ReferenceApiError && error.status === 503) throw error;
        const timeout = AbortSignal.timeout(12_000);
        const references = await searchMet(
          query,
          signal ? AbortSignal.any([signal, timeout]) : timeout,
        );
        return {
          references,
          requestedProvider: "met",
          servedBy: "met",
          rateLimit: null,
          fallback: { from: "backend", to: "met", reason: "backend-unavailable" },
          providers: {
            met: { status: "available" },
            openverse: { status: "degraded" },
            pexels: { status: "degraded" },
          },
        };
      }
      let references: ReferenceSearchResponse["references"];
      let servedBy: "openverse" | "wikimedia" = "openverse";
      try {
        references = await searchOpenverse(query, breadth, poseLabel, signal);
      } catch (openverseError) {
        if (signal?.aborted) throw openverseError;
        references = await searchWikimediaCommons(query, breadth, poseLabel, signal);
        servedBy = "wikimedia";
      }
      return supplementAutomaticSearch(
        {
          references,
          requestedProvider: provider,
          servedBy,
          rateLimit: null,
          fallback: { from: "backend", to: servedBy, reason: "backend-unavailable" },
          providers: {
            met: { status: "degraded" },
            openverse: { status: "degraded" },
            pexels: { status: "degraded" },
          },
        },
        query,
        poseLabel,
        signal,
      );
    }
    throw error;
  }
}

async function supplementAutomaticSearch(
  response: ReferenceSearchResponse,
  query: string,
  poseLabel: string,
  signal?: AbortSignal,
): Promise<ReferenceSearchResponse> {
  if (
    response.requestedProvider !== "auto" ||
    response.servedBy === "wikimedia" ||
    response.references.length >= REFERENCE_POOL_SIZE
  )
    return response;
  try {
    const supplemental = await searchCommonsSupplement(query, poseLabel, signal);
    const references = mergeReferenceBatches([response.references, supplemental]);
    return references.length > response.references.length
      ? { ...response, references, includesCommons: true }
      : response;
  } catch (error) {
    if (signal?.aborted) throw error;
    return response;
  }
}

export function describeSearchResponse(response: ReferenceSearchResponse) {
  if (response.servedBy === "met")
    return `The Met · ${response.references.length} open-access works from live search`;
  const remaining = response.rateLimit?.remaining;
  const rateSummary =
    response.servedBy === "pexels" && remaining !== null && remaining !== undefined
      ? ` ${remaining} provider requests remain in the current window.`
      : "";
  const primarySource =
    response.servedBy === "pexels"
      ? "Pexels"
      : response.servedBy === "wikimedia"
        ? "Wikimedia Commons"
        : "Openverse";
  const sourceName = response.includesCommons
    ? `${primarySource} + Wikimedia Commons`
    : primarySource;
  if (!response.fallback) {
    return `Showing ${sourceName} results.${rateSummary}`;
  }
  const reason = {
    unconfigured: "Pexels is not configured",
    "rate-limited": "Pexels is rate limited",
    timeout: "Pexels timed out",
    "provider-error": "Pexels is unavailable",
    "backend-unavailable": "the backend is unavailable",
  }[response.fallback.reason];
  return `Showing ${sourceName} results — ${reason}.${rateSummary}`;
}
