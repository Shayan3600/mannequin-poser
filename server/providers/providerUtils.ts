import type { ProviderRateLimit } from "../../shared/referenceContract.ts";
import { ProviderRequestError } from "./providerTypes.ts";

export function cleanText(value: unknown, fallback: string) {
  if (typeof value !== "string") return fallback;
  const normalized = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized || fallback;
}

export function safeUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function requestJson(
  fetchImpl: typeof fetch,
  url: URL,
  init: RequestInit,
  timeoutMs: number,
) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(url, { ...init, signal: timeoutSignal });
  } catch (error) {
    if (timeoutSignal.aborted) {
      throw new ProviderRequestError("timeout", "The image provider timed out.");
    }
    throw new ProviderRequestError(
      "provider-error",
      error instanceof Error ? error.message : "The image provider request failed.",
    );
  }

  if (response.status === 429) {
    throw new ProviderRequestError("rate-limited", "The image provider is rate limited.");
  }
  if (!response.ok) {
    throw new ProviderRequestError(
      "provider-error",
      `The image provider returned status ${response.status}.`,
    );
  }

  try {
    return {
      payload: (await response.json()) as unknown,
      rateLimit: readRateLimit(response.headers),
    };
  } catch {
    throw new ProviderRequestError("provider-error", "The image provider returned invalid JSON.");
  }
}

function parseNonNegativeInteger(value: string | null) {
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseResetAt(value: string | null) {
  const epochSeconds = parseNonNegativeInteger(value);
  if (epochSeconds === null) return null;
  const date = new Date(epochSeconds * 1_000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function readRateLimit(headers: Headers): ProviderRateLimit | null {
  const limit = parseNonNegativeInteger(headers.get("x-ratelimit-limit"));
  const remaining = parseNonNegativeInteger(headers.get("x-ratelimit-remaining"));
  const resetAt = parseResetAt(headers.get("x-ratelimit-reset"));
  return limit === null && remaining === null && resetAt === null
    ? null
    : { limit, remaining, resetAt };
}
