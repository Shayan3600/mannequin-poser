import type { ReferenceImage } from "../inspiration/referenceTypes";
import { PoseAnalysisError } from "./poseAnalysisClient";

const MAX_REMOTE_IMAGE_BYTES = 12 * 1024 * 1024;
const REMOTE_IMAGE_TIMEOUT_MS = 8_000;
const supportedRemoteImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function downloadReferenceForPoseAnalysis(
  reference: ReferenceImage,
  signal?: AbortSignal,
): Promise<File> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, REMOTE_IMAGE_TIMEOUT_MS);

  try {
    // The Met's first redirect lacks CORS headers. The final image host allows pixel access.
    const thumbnail =
      reference.source === "met"
        ? reference.thumbnailUrl.replace(
            "https://images.metmuseum.org/",
            "https://images2.metmuseum.org/",
          )
        : reference.thumbnailUrl;
    const response = await fetch(thumbnail, {
      credentials: "omit",
      mode: "cors",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new PoseAnalysisError(
        "IMAGE_DECODE_FAILED",
        `Reference thumbnail returned HTTP ${response.status}.`,
      );
    }

    const declaredLength = Number(response.headers.get("Content-Length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REMOTE_IMAGE_BYTES) {
      throw new PoseAnalysisError("IMAGE_TOO_LARGE", "Reference thumbnail is too large to scan.");
    }

    const blob = await response.blob();
    const mediaType = blob.type.toLowerCase().split(";")[0] ?? "";
    if (!supportedRemoteImageTypes.has(mediaType)) {
      throw new PoseAnalysisError(
        "UNSUPPORTED_IMAGE",
        "Reference host did not provide a supported image format.",
      );
    }
    if (blob.size <= 0 || blob.size > MAX_REMOTE_IMAGE_BYTES) {
      throw new PoseAnalysisError("IMAGE_TOO_LARGE", "Reference thumbnail is too large to scan.");
    }

    const extension =
      mediaType === "image/png" ? "png" : mediaType === "image/webp" ? "webp" : "jpg";
    return new File([blob], `reference-${reference.id}.${extension}`, { type: mediaType });
  } catch (error) {
    if (signal?.aborted) throw new DOMException("Reference analysis was cancelled.", "AbortError");
    if (error instanceof PoseAnalysisError) throw error;
    throw new PoseAnalysisError(
      "IMAGE_DECODE_FAILED",
      error instanceof Error ? error.message : "Reference thumbnail could not be downloaded.",
    );
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
