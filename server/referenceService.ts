import type {
  ProviderAvailabilityResponse,
  ProviderPreference,
  ReferenceSearchResponse,
} from "../shared/referenceContract.ts";
import { ProviderRequestError, type ReferenceProviderAdapter } from "./providers/providerTypes.ts";

export interface ReferenceProviders {
  openverse: ReferenceProviderAdapter;
  pexels: ReferenceProviderAdapter;
  met?: ReferenceProviderAdapter;
}

export function describeProviders(providers: ReferenceProviders): ProviderAvailabilityResponse {
  return {
    providers: {
      openverse: { status: "available" },
      met: { status: providers.met ? "available" : "unconfigured" },
      pexels: { status: providers.pexels.configured ? "available" : "unconfigured" },
    },
  };
}

export async function searchReferences(
  providers: ReferenceProviders,
  input: { query: string; breadth: number; poseLabel: string; provider: ProviderPreference },
): Promise<ReferenceSearchResponse> {
  const availability = describeProviders(providers);
  if (input.provider === "openverse" || input.provider === "met") {
    const provider = providers[input.provider];
    if (!provider) throw new ProviderRequestError("provider-error", "Provider unavailable.");
    const result = await provider.search(input);
    return {
      ...availability,
      ...result,
      requestedProvider: input.provider,
      servedBy: input.provider,
      fallback: null,
    };
  }

  if (!providers.pexels.configured) {
    const result = await providers.openverse.search(input);
    return {
      ...availability,
      ...result,
      requestedProvider: input.provider,
      servedBy: "openverse",
      fallback: { from: "pexels", to: "openverse", reason: "unconfigured" },
    };
  }

  try {
    const result = await providers.pexels.search(input);
    return {
      ...availability,
      ...result,
      requestedProvider: input.provider,
      servedBy: "pexels",
      fallback: null,
    };
  } catch (error) {
    const reason = error instanceof ProviderRequestError ? error.reason : "provider-error";
    const result = await providers.openverse.search(input);
    return {
      ...availability,
      ...result,
      requestedProvider: input.provider,
      servedBy: "openverse",
      fallback: { from: "pexels", to: "openverse", reason },
    };
  }
}
