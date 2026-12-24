import type {
  FallbackReason,
  ProviderRateLimit,
  ReferenceImage,
  ReferenceProvider,
} from "../../shared/referenceContract.ts";

export interface ProviderSearchInput {
  query: string;
  breadth: number;
  poseLabel: string;
}

export interface ReferenceProviderAdapter {
  id: ReferenceProvider;
  configured: boolean;
  search(input: ProviderSearchInput): Promise<ProviderSearchResult>;
}

export interface ProviderSearchResult {
  references: ReferenceImage[];
  rateLimit: ProviderRateLimit | null;
}

export class ProviderRequestError extends Error {
  readonly reason: Exclude<FallbackReason, "backend-unavailable" | "unconfigured">;

  constructor(
    reason: Exclude<FallbackReason, "backend-unavailable" | "unconfigured">,
    message: string,
  ) {
    super(message);
    this.name = "ProviderRequestError";
    this.reason = reason;
  }
}
