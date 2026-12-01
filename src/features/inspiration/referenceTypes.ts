export type {
  FallbackReason,
  ProviderAvailability,
  ProviderAvailabilityResponse,
  ProviderPreference,
  ProviderStatus,
  ReferenceImage,
  ReferenceProvider,
  ReferenceSearchResponse,
  ReferenceSearchSource,
  ReferenceSource,
} from "../../../shared/referenceContract";

import type { ReferenceImage } from "../../../shared/referenceContract";

export function isPersistableReference(reference: ReferenceImage) {
  return reference.source !== "local";
}
