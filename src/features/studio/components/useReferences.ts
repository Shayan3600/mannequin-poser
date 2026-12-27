import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  type DisplayReference,
  type MatchDetail,
  matchedReference,
} from "../../inspiration/catalogEngine";
import {
  describeSearchResponse,
  getProviderAvailability,
  searchReferences,
} from "../../inspiration/referenceSearchClient";
import type {
  ProviderAvailabilityResponse,
  ProviderPreference,
  ReferenceImage,
  ReferenceSearchSource,
} from "../../inspiration/referenceTypes";
import { useCatalog } from "../../inspiration/useCatalog";
import { PoseAnalysisClient, PoseAnalysisError } from "../../pose-analysis/poseAnalysisClient";
import { downloadReferenceForPoseAnalysis } from "../../pose-analysis/remoteReferenceImage";
import {
  type CanonicalPose2D,
  createMannequinDescriptor,
  type MatchPriority,
  type PoseDescriptor,
  rankPoseMatch,
  scorePoseSimilarity,
} from "../../pose-matching";

export interface InspirationPanelProps {
  poseLabel: string;
  searchQuery: string;
  breadth: number;
  breadthLabel: string;
  mannequinPose: CanonicalPose2D | null;
  pinnedReferences: ReferenceImage[];
  onBreadthChange: (value: number) => void;
  capture?: () => string | undefined;
  onTogglePin: (reference: ReferenceImage) => void;
}

type SearchStatus = "idle" | "loading" | "success" | "error";
export type SourceChoice = ProviderPreference | "met-index" | "photos";

type LocalAnalysis =
  | { status: "queued" | "analyzing" }
  | {
      status: "matched";
      descriptors: readonly PoseDescriptor[];
      inferenceMs: number;
      modelVersion: string;
    }
  | { status: "no-pose" | "error"; message: string };

interface LocalReferenceItem {
  reference: ReferenceImage;
  file: File;
  analysis: LocalAnalysis;
}

type RemoteAnalysis =
  | { status: "queued" | "analyzing" }
  | { status: "matched"; descriptors: readonly PoseDescriptor[] }
  | { status: "unavailable" };

interface RemoteReferenceItem {
  reference: ReferenceImage;
  analysis: RemoteAnalysis;
  originalIndex: number;
}

const MAX_LOCAL_REFERENCES = 12;
const MAX_LOCAL_FILE_BYTES = 25 * 1024 * 1024;
export const COLLAPSED_RESULT_COUNT = 18;
const THUMBNAIL_PREFETCH_COUNT = 3;
const supportedLocalImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export function useReferences({
  poseLabel,
  searchQuery,
  breadth,
  mannequinPose,
  pinnedReferences,
}: InspirationPanelProps) {
  // Null follows the mannequin. Once the artist types, keep the exact text
  // until they choose to follow the pose again.
  const [priority, setPriority] = useState<MatchPriority>("balanced");
  const [customQuery, setCustomQuery] = useState<string | null>(null);
  const query = customQuery ?? searchQuery;
  const [remoteReferences, setRemoteReferences] = useState<RemoteReferenceItem[]>([]);
  const [showAllResults, setShowAllResults] = useState(false);
  const [catalogVisibleCount, setCatalogVisibleCount] = useState(COLLAPSED_RESULT_COUNT);
  const [localReferences, setLocalReferences] = useState<LocalReferenceItem[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState("");
  const [providerPreference, setProviderPreference] = useState<SourceChoice>("photos");
  const [metQuery, setMetQuery] = useState("");
  const isMetIndex = providerPreference === "met-index";
  const isMetLive = providerPreference === "met";
  const metSuggestion = /seated|sitting/i.test(searchQuery)
    ? "seated figure"
    : /crouching/i.test(searchQuery)
      ? "crouching"
      : /raised|reaching/i.test(searchQuery)
        ? "dancer"
        : "standing figure";
  const searchText = isMetLive ? metQuery : query;
  const [availability, setAvailability] = useState<ProviderAvailabilityResponse | null>(null);
  const [providerSummary, setProviderSummary] = useState("Checking image providers…");
  const [servedBy, setServedBy] = useState<ReferenceSearchSource>("wikimedia");
  const [poseAnalysisSummary, setPoseAnalysisSummary] = useState("");
  const [checkingPoseAnalysis, setCheckingPoseAnalysis] = useState(false);
  const [remoteAnalysisSummary, setRemoteAnalysisSummary] = useState("");
  const objectUrls = useRef<string[]>([]);
  const localImportSequence = useRef(0);
  const poseAnalysisClient = useRef<PoseAnalysisClient | null>(null);
  const analysisRun = useRef(0);
  const remoteAnalysisRun = useRef(0);
  const searchController = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getProviderAvailability(controller.signal)
      .then((nextAvailability) => {
        setAvailability(nextAvailability);
        if (searchController.current) return;
        setProviderSummary(
          nextAvailability.providers.pexels.status === "available"
            ? "Pexels and Wikimedia Commons are available."
            : "The Met and Wikimedia Commons are available.",
        );
      })
      .catch(() => {
        if (!controller.signal.aborted && !searchController.current) {
          setProviderSummary("The Met and Wikimedia Commons are available directly.");
        }
      });
    return () => controller.abort();
  }, []);
  useEffect(
    () => () => {
      searchController.current?.abort();
      analysisRun.current += 1;
      remoteAnalysisRun.current += 1;
      poseAnalysisClient.current?.dispose();
      objectUrls.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    },
    [],
  );

  const pinnedIds = useMemo(
    () => new Set(pinnedReferences.map((reference) => reference.id)),
    [pinnedReferences],
  );
  const mannequinDescriptor = useMemo(() => {
    if (!mannequinPose) return null;
    try {
      return createMannequinDescriptor(mannequinPose);
    } catch {
      return null;
    }
  }, [mannequinPose]);
  const index = useCatalog(mannequinDescriptor, breadth, pinnedIds, priority);
  const catalog = index.source;
  const catalogResults = index.matches;
  const rankedLocalReferences = useMemo(
    () =>
      localReferences
        .map((item, originalIndex) => {
          if (item.analysis.status !== "matched" || !mannequinDescriptor) {
            return {
              reference: {
                ...item.reference,
                matchReason: describeLocalAnalysis(item.analysis, Boolean(mannequinDescriptor)),
              },
              similarity: -1,
              originalIndex,
            };
          }

          try {
            const bestMatch = scoreBestDetectedPose(
              mannequinDescriptor,
              item.analysis.descriptors,
              priority,
            );
            return {
              reference: matchedReference(item.reference, bestMatch),
              similarity: rankPoseMatch(bestMatch.score),
              originalIndex,
            };
          } catch {
            return {
              reference: {
                ...item.reference,
                matchReason: "Pose analyzed · current view cannot be compared",
              },
              similarity: -1,
              originalIndex,
            };
          }
        })
        .sort(
          (first, second) =>
            second.similarity - first.similarity || first.originalIndex - second.originalIndex,
        )
        .map(({ reference }) => reference),
    [localReferences, mannequinDescriptor, priority],
  );
  const rankedRemoteReferences = useMemo(
    () =>
      remoteReferences
        .map((item) => {
          if (item.analysis.status !== "matched" || !mannequinDescriptor) {
            return {
              reference: {
                ...item.reference,
                matchReason: describeRemoteAnalysis(item.analysis),
              },
              rank: -1,
              originalIndex: item.originalIndex,
            };
          }

          try {
            const match = scoreBestDetectedPose(
              mannequinDescriptor,
              item.analysis.descriptors,
              priority,
            );
            return {
              reference: matchedReference(item.reference, match),
              rank: rankPoseMatch(match.score),
              originalIndex: item.originalIndex,
            };
          } catch {
            return {
              reference: { ...item.reference, matchReason: "Pose scan could not be compared" },
              rank: -1,
              originalIndex: item.originalIndex,
            };
          }
        })
        .sort(
          (first, second) => second.rank - first.rank || first.originalIndex - second.originalIndex,
        )
        .map(({ reference }) => reference),
    [mannequinDescriptor, remoteReferences, priority],
  );
  const displayedRemoteReferences = catalog
    ? catalogResults.slice(0, catalogVisibleCount)
    : showAllResults
      ? rankedRemoteReferences
      : rankedRemoteReferences.slice(0, COLLAPSED_RESULT_COUNT);
  const visibleReferences: DisplayReference[] = [
    ...rankedLocalReferences,
    ...displayedRemoteReferences,
  ];
  const pinnedResults: DisplayReference[] = pinnedReferences.map((reference) => {
    const current =
      visibleReferences.find((item) => item.id === reference.id) ??
      index.pinned.find((item) => item.id === reference.id) ??
      rankedRemoteReferences.find((item) => item.id === reference.id);
    return current ?? { ...reference, matchReason: "Pinned reference" };
  });

  const analyzeRemoteReferences = async (
    references: ReferenceImage[],
    controller: AbortController,
  ) => {
    const runId = remoteAnalysisRun.current + 1;
    remoteAnalysisRun.current = runId;
    const client = poseAnalysisClient.current ?? new PoseAnalysisClient();
    poseAnalysisClient.current = client;
    let matchedCount = 0;
    let unavailableCount = 0;
    const downloads = new Map<number, ReturnType<typeof prefetchThumbnail>>();
    const prefetch = (index: number) => {
      const reference = references[index];
      if (reference) downloads.set(index, prefetchThumbnail(reference, controller.signal));
    };
    for (let index = 0; index < THUMBNAIL_PREFETCH_COUNT; index += 1) prefetch(index);

    setRemoteAnalysisSummary(`Scanning 0 of ${references.length} candidates on this device…`);
    for (const [index, reference] of references.entries()) {
      if (controller.signal.aborted || remoteAnalysisRun.current !== runId) return;
      setRemoteReferences((current) =>
        updateRemoteAnalysis(current, reference.id, { status: "analyzing" }),
      );

      try {
        const downloaded = await downloads.get(index);
        if (!downloaded || controller.signal.aborted || remoteAnalysisRun.current !== runId) return;
        downloads.delete(index);
        prefetch(index + THUMBNAIL_PREFETCH_COUNT);
        if (downloaded.status === "error") throw downloaded.error;
        const result = await client.analyzeFile(downloaded.file);
        if (controller.signal.aborted || remoteAnalysisRun.current !== runId) return;
        matchedCount += 1;
        setRemoteReferences((current) =>
          updateRemoteAnalysis(current, reference.id, {
            status: "matched",
            descriptors: result.descriptors,
          }),
        );
      } catch (analysisError) {
        if (controller.signal.aborted || remoteAnalysisRun.current !== runId) return;
        unavailableCount += 1;
        setRemoteReferences((current) =>
          updateRemoteAnalysis(current, reference.id, { status: "unavailable" }),
        );
        if (isRemoteBatchStoppingError(analysisError)) {
          const remainingIds = new Set(references.slice(index + 1).map((item) => item.id));
          setRemoteReferences((current) =>
            current.map((item) =>
              remainingIds.has(item.reference.id)
                ? { ...item, analysis: { status: "unavailable" } }
                : item,
            ),
          );
          unavailableCount += references.length - index - 1;
          break;
        }
      }

      setRemoteAnalysisSummary(
        `Scanning ${index + 1} of ${references.length} candidates · ${matchedCount} usable poses`,
      );
    }

    if (controller.signal.aborted || remoteAnalysisRun.current !== runId) return;
    setRemoteAnalysisSummary(
      `${matchedCount} pose${matchedCount === 1 ? "" : "s"} detected from ${references.length} candidates${
        unavailableCount ? ` · ${unavailableCount} kept as keyword-only results` : ""
      }`,
    );
  };

  const photoLibrary = providerPreference === "photos";

  function changeSource(next: SourceChoice) {
    searchController.current?.abort();
    index.open(null);
    setRemoteReferences([]);
    setRemoteAnalysisSummary("");
    setError("");
    setProviderSummary("");
    setStatus("idle");
    if (next === "met" && !metQuery) setMetQuery(metSuggestion);
    setProviderPreference(next);
  }

  async function runSearch() {
    if (!isMetIndex && !photoLibrary && !searchText.trim()) return;
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setStatus("loading");
    setError("");
    setRemoteReferences([]);
    setProviderSummary("");
    setRemoteAnalysisSummary("");
    if (isMetIndex || photoLibrary) {
      index.open(isMetIndex ? "met" : "open-images");
      setCatalogVisibleCount(COLLAPSED_RESULT_COUNT);
      setStatus("success");
      return;
    }
    index.open(null);
    try {
      const response = await searchReferences(
        searchText,
        breadth,
        poseLabel,
        providerPreference,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const nextRemoteReferences = response.references.map((reference, originalIndex) => ({
        reference,
        originalIndex,
        analysis: { status: "queued" } as const,
      }));
      setRemoteReferences(nextRemoteReferences);
      setShowAllResults(false);
      setAvailability({ providers: response.providers });
      setServedBy(response.servedBy);
      setProviderSummary(describeSearchResponse(response));
      setStatus("success");
      if (response.references.length) void analyzeRemoteReferences(response.references, controller);
    } catch (searchError) {
      if (controller.signal.aborted) return;
      setError(searchError instanceof Error ? searchError.message : "Reference search failed.");
      setStatus("error");
    }
  }

  const importLocalReferences = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    const availableSlots = Math.max(0, MAX_LOCAL_REFERENCES - localReferences.length);
    const acceptedFiles = files
      .filter(
        (file) => supportedLocalImageTypes.has(file.type) && file.size <= MAX_LOCAL_FILE_BYTES,
      )
      .slice(0, availableSlots);
    const rejectedCount = files.length - acceptedFiles.length;
    const imported = acceptedFiles.map((file) => {
      const imageUrl = URL.createObjectURL(file);
      objectUrls.current.push(imageUrl);
      localImportSequence.current += 1;
      return {
        file,
        analysis: { status: "queued" } as const,
        reference: {
          id: `local-${file.name}-${file.size}-${file.lastModified}-${localImportSequence.current}`,
          title: file.name.replace(/\.[^.]+$/, ""),
          alt: `Private reference imported from ${file.name}`,
          thumbnailUrl: imageUrl,
          imageUrl,
          landingUrl: null,
          creator: "Your local file",
          creatorUrl: null,
          licenseName: "Rights not recorded",
          licenseUrl: null,
          attribution: "Private local reference",
          source: "local",
          matchReason: "Ready for on-device pose analysis",
        } satisfies ReferenceImage,
      } satisfies LocalReferenceItem;
    });
    if (imported.length > 0) {
      setLocalReferences((current) => [...imported, ...current]);
      setPoseAnalysisSummary(
        `${imported.length} private image${imported.length === 1 ? " is" : "s are"} ready to analyze.${
          rejectedCount > 0
            ? ` ${rejectedCount} file${rejectedCount === 1 ? " was" : "s were"} skipped.`
            : ""
        }`,
      );
    } else if (files.length > 0) {
      setPoseAnalysisSummary(
        "No files were imported. Use JPEG, PNG, or WebP images up to 25 MB (12 per tab).",
      );
    }
    event.currentTarget.value = "";
  };

  function removePrivateImage(id: string) {
    if (checkingPoseAnalysis) return;
    const existing = localReferences.find((item) => item.reference.id === id);
    if (!existing) return;
    URL.revokeObjectURL(existing.reference.imageUrl);
    objectUrls.current = objectUrls.current.filter((url) => url !== existing.reference.imageUrl);
    setLocalReferences((current) => current.filter((item) => item.reference.id !== id));
    setPoseAnalysisSummary("");
  }

  const analyzeLocalReferences = async () => {
    if (!mannequinDescriptor) {
      setPoseAnalysisSummary("The mannequin must be visible before poses can be compared.");
      return;
    }
    const targets = localReferences.filter(
      (item) => item.analysis.status !== "matched" && item.analysis.status !== "analyzing",
    );
    if (targets.length === 0) return;

    const runId = analysisRun.current + 1;
    analysisRun.current = runId;
    const client = poseAnalysisClient.current ?? new PoseAnalysisClient();
    poseAnalysisClient.current = client;
    setCheckingPoseAnalysis(true);
    let detectedCount = 0;

    for (const [index, target] of targets.entries()) {
      if (analysisRun.current !== runId) return;
      setLocalReferences((current) =>
        updateLocalAnalysis(current, target.reference.id, { status: "analyzing" }),
      );
      setPoseAnalysisSummary(
        `Analyzing private image ${index + 1} of ${targets.length} on this device…`,
      );

      try {
        const result = await client.analyzeFile(target.file);
        if (analysisRun.current !== runId) return;
        detectedCount += 1;
        setLocalReferences((current) =>
          updateLocalAnalysis(current, target.reference.id, {
            status: "matched",
            descriptors: result.descriptors,
            inferenceMs: result.inferenceMs,
            modelVersion: result.modelVersion,
          }),
        );
      } catch (analysisError) {
        if (analysisRun.current !== runId) return;
        const isNoPose =
          analysisError instanceof PoseAnalysisError &&
          (analysisError.code === "NO_POSE" || analysisError.code === "INSUFFICIENT_LANDMARKS");
        const stopsBatch = isBatchStoppingError(analysisError);
        setLocalReferences((current) =>
          updateLocalAnalysis(current, target.reference.id, {
            status: isNoPose ? "no-pose" : "error",
            message: isNoPose
              ? "No usable full-body pose found"
              : stopsBatch
                ? "Pose-analysis engine could not start — try again"
                : "Pose analysis failed — try this image again",
          }),
        );
        if (stopsBatch) {
          const remainingIds = new Set(targets.slice(index + 1).map((item) => item.reference.id));
          setLocalReferences((current) =>
            current.map((item) =>
              remainingIds.has(item.reference.id)
                ? {
                    ...item,
                    analysis: {
                      status: "error",
                      message: "Not analyzed because the pose engine could not start",
                    },
                  }
                : item,
            ),
          );
          await client.dispose();
          if (poseAnalysisClient.current === client) poseAnalysisClient.current = null;
          break;
        }
      }
    }

    if (analysisRun.current !== runId) return;
    setPoseAnalysisSummary(
      detectedCount === targets.length
        ? `${detectedCount} image${detectedCount === 1 ? "" : "s"} analyzed on this device.`
        : targets.length === 1
          ? "No pose available. Review the image for details."
          : `Pose detected in ${detectedCount} of ${targets.length} images. Review each card for details.`,
    );
    setCheckingPoseAnalysis(false);
  };

  const pendingAnalysisCount = localReferences.filter(
    (item) => item.analysis.status !== "matched" && item.analysis.status !== "analyzing",
  ).length;

  const summary = index.ready
    ? "Matching against " +
      index.ready.count.toLocaleString() +
      (index.source === "met" ? " indexed Met artworks" : " indexed photos")
    : providerSummary;

  return {
    priority,
    setPriority,
    catalog,
    catalogResults,
    catalogVisibleCount,
    setCatalogVisibleCount,
    ready: index.ready,
    ranking: index.ranking,
    pinnedIds,
    pinnedResults,
    visibleReferences,
    rankedRemoteReferences,
    showAllResults,
    setShowAllResults,
    status: index.failure ? "error" : catalog && !index.ready ? "loading" : status,
    error: index.failure || error,
    providerPreference,
    changeSource,
    photoLibrary,
    isMetIndex,
    isMetLive,
    searchText,
    setSearchText: isMetLive ? setMetQuery : setCustomQuery,
    resetTerms: () => setCustomQuery(null),
    usingCustomTerms: customQuery !== null && !isMetLive,
    availability,
    runSearch,
    summary,
    remoteAnalysisSummary,
    servedBy,
    importLocalReferences,
    removePrivateImage,
    analyzeLocalReferences,
    pendingAnalysisCount,
    checkingPoseAnalysis,
    poseAnalysisSummary,
    localCount: localReferences.length,
    mannequinDescriptor,
  };
}

function describeLocalAnalysis(analysis: LocalAnalysis, hasMannequinPose: boolean) {
  switch (analysis.status) {
    case "queued":
      return "Ready for on-device pose analysis";
    case "analyzing":
      return "Analyzing pose on this device…";
    case "matched":
      return hasMannequinPose
        ? "Pose analyzed · preparing current-view score"
        : "Pose analyzed · move the mannequin into view to compare";
    case "no-pose":
    case "error":
      return analysis.message;
  }
}

function describeRemoteAnalysis(analysis: RemoteAnalysis) {
  switch (analysis.status) {
    case "queued":
      return "Keyword result · pose scan queued";
    case "analyzing":
      return "Scanning pose on this device…";
    case "matched":
      return "Pose scanned · preparing current-view score";
    case "unavailable":
      return "Keyword result · pose scan unavailable";
  }
}

function updateLocalAnalysis(
  items: LocalReferenceItem[],
  referenceId: string,
  analysis: LocalAnalysis,
) {
  return items.map((item) => (item.reference.id === referenceId ? { ...item, analysis } : item));
}

function updateRemoteAnalysis(
  items: RemoteReferenceItem[],
  referenceId: string,
  analysis: RemoteAnalysis,
) {
  return items.map((item) => (item.reference.id === referenceId ? { ...item, analysis } : item));
}

function isRemoteBatchStoppingError(error: unknown) {
  return error instanceof PoseAnalysisError && isBatchStoppingError(error);
}

function isBatchStoppingError(error: unknown) {
  if (!(error instanceof PoseAnalysisError)) return true;
  return [
    "INVALID_ASSET_URL",
    "MODEL_INITIALIZATION_FAILED",
    "MODEL_LOAD_FAILED",
    "TIMEOUT",
    "UNSUPPORTED_BROWSER",
    "WORKER_ERROR",
  ].includes(error.code);
}

async function prefetchThumbnail(reference: ReferenceImage, signal: AbortSignal) {
  try {
    const file = await downloadReferenceForPoseAnalysis(reference, signal);
    return { status: "ready", file } as const;
  } catch (error) {
    return { status: "error", error } as const;
  }
}

function scoreBestDetectedPose(
  mannequinDescriptor: PoseDescriptor,
  candidates: readonly PoseDescriptor[],
  priority: MatchPriority,
) {
  let best: MatchDetail | undefined;
  let bestRank = -1;

  for (const candidate of candidates) {
    try {
      const score = scorePoseSimilarity(mannequinDescriptor, candidate, priority);
      const rank = rankPoseMatch(score);
      if (rank > bestRank) {
        bestRank = rank;
        best = { score, subject: candidate, multiple: candidates.length > 1 };
      }
    } catch {
      // Skip people without enough reliable shared joints.
    }
  }

  if (!best) {
    throw new PoseAnalysisError(
      "INSUFFICIENT_LANDMARKS",
      "No detected person had enough visible joints to compare.",
    );
  }
  return best;
}
