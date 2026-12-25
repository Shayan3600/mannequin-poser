export type ReferenceProvider = "openverse" | "pexels" | "met";
export type ReferenceSearchSource = ReferenceProvider | "wikimedia";
export type ReferenceSource = ReferenceSearchSource | "open-images" | "local";
export type ProviderPreference = "auto" | ReferenceProvider;
export type ProviderStatus = "available" | "unconfigured" | "degraded";
export type FallbackReason =
  | "unconfigured"
  | "rate-limited"
  | "timeout"
  | "provider-error"
  | "backend-unavailable";

export interface ReferenceImage {
  id: string;
  title: string;
  alt: string;
  thumbnailUrl: string;
  imageUrl: string;
  landingUrl: string | null;
  creator: string;
  creatorUrl: string | null;
  licenseName: string;
  licenseUrl: string | null;
  attribution: string;
  source: ReferenceSource;
  matchReason: string;
  artwork?: { objectName: string; objectDate: string; medium: string };
}

export interface ProviderAvailability {
  status: ProviderStatus;
}

export interface ProviderAvailabilityResponse {
  providers: Record<ReferenceProvider, ProviderAvailability>;
}

export interface ProviderRateLimit {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
}

export interface ReferenceSearchResponse extends ProviderAvailabilityResponse {
  references: ReferenceImage[];
  requestedProvider: ProviderPreference;
  servedBy: ReferenceSearchSource;
  includesCommons?: boolean;
  rateLimit: ProviderRateLimit | null;
  fallback: {
    from: "backend" | ReferenceProvider;
    to: "openverse" | "wikimedia" | "met";
    reason: FallbackReason;
  } | null;
}
