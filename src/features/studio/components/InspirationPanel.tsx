import {
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { REFERENCE_POOL_SIZE } from "../../../../shared/referenceQuery";
import { useReducedMotion } from "../../../shared/useReducedMotion";
import {
  type CatalogReference,
  loadPoseCatalog,
  rankCatalogReferences,
} from "../../inspiration/poseCatalog";
import { ReferenceCard } from "../../inspiration/ReferenceCard";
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
import { PoseAnalysisClient, PoseAnalysisError } from "../../pose-analysis/poseAnalysisClient";
import { downloadReferenceForPoseAnalysis } from "../../pose-analysis/remoteReferenceImage";
import {
  type CanonicalPose2D,
  createPoseDescriptor,
  type PoseDescriptor,
  type PoseSimilarityScore,
  rankPoseMatch,
  scorePoseSimilarity,
} from "../../pose-matching";

import { Icon } from "./Icon";
import { PosePreview } from "./PosePreview";

interface InspirationPanelProps {
  poseLabel: string;
  searchQuery: string;
  breadth: number;
  breadthLabel: string;
  mannequinPose: CanonicalPose2D | null;
  pinnedReferences: ReferenceImage[];
  onBreadthChange: (value: number) => void;
  onTogglePin: (reference: ReferenceImage) => void;
}

type SearchStatus = "idle" | "loading" | "success" | "error";
type SourceChoice = ProviderPreference | "met-index";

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
const COLLAPSED_RESULT_COUNT = 18;
const THUMBNAIL_PREFETCH_COUNT = 3;
const supportedLocalImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export function InspirationPanel({
  poseLabel,
  searchQuery,
  breadth,
  breadthLabel,
  mannequinPose,
  pinnedReferences,
  onBreadthChange,
  onTogglePin,
}: InspirationPanelProps) {
  const reducedMotion = useReducedMotion();
  const [query, setQuery] = useState(searchQuery);
  const [remoteReferences, setRemoteReferences] = useState<RemoteReferenceItem[]>([]);
  const [showAllResults, setShowAllResults] = useState(false);
  const [catalog, setCatalog] = useState<CatalogReference[] | null>(null);
  const [catalogVisibleCount, setCatalogVisibleCount] = useState(COLLAPSED_RESULT_COUNT);
  const [localReferences, setLocalReferences] = useState<LocalReferenceItem[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState("");
  const [providerPreference, setProviderPreference] = useState<SourceChoice>("auto");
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
  const motionItems = useRef(new Map<string, HTMLElement>());
  const previousMotionPositions = useRef(new Map<string, DOMRect>());

  useEffect(() => setQuery(searchQuery), [searchQuery]);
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
      return createPoseDescriptor(mannequinPose);
    } catch {
      return null;
    }
  }, [mannequinPose]);
  const deferredDescriptor = useDeferredValue(mannequinDescriptor);
  const catalogResults = useMemo(() => {
    if (!catalog || !deferredDescriptor) return [];
    return rankCatalogReferences(catalog, deferredDescriptor, breadth).map(({ entry, match }) => ({
      ...entry.reference,
      matchReason: describePoseMatch(match),
    }));
  }, [breadth, catalog, deferredDescriptor]);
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
            const bestMatch = scoreBestDetectedPose(mannequinDescriptor, item.analysis.descriptors);
            return {
              reference: {
                ...item.reference,
                matchReason: describePoseMatch(bestMatch),
              },
              similarity: rankPoseMatch(bestMatch),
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
    [localReferences, mannequinDescriptor],
  );
  const rankedRemoteReferences = useMemo(
    () =>
      remoteReferences
        .map((item) => {
          if (item.analysis.status !== "matched" || !mannequinDescriptor) {
            return {
              reference: {
                ...item.reference,
                matchReason: describeRemoteAnalysis(item.analysis, poseLabel),
              },
              rank: -1,
              originalIndex: item.originalIndex,
            };
          }

          try {
            const match = scoreBestDetectedPose(mannequinDescriptor, item.analysis.descriptors);
            return {
              reference: {
                ...item.reference,
                matchReason: describePoseMatch(match),
              },
              rank: rankPoseMatch(match),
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
    [mannequinDescriptor, poseLabel, remoteReferences],
  );
  const displayedRemoteReferences = catalog
    ? catalogResults.slice(0, catalogVisibleCount)
    : showAllResults
      ? rankedRemoteReferences
      : rankedRemoteReferences.slice(0, COLLAPSED_RESULT_COUNT);
  const visibleReferences = [...rankedLocalReferences, ...displayedRemoteReferences];
  const visibleReferenceOrder = visibleReferences.map((reference) => reference.id).join("|");
  const pinnedOutsideResults = pinnedReferences
    .filter((reference) => !visibleReferences.some((visible) => visible.id === reference.id))
    .map((reference) => {
      // A saved score only described the camera and pose at the time of pinning.
      const current = rankedRemoteReferences.find((item) => item.id === reference.id);
      if (current) return current;
      const entry = catalog?.find((item) => item.reference.id === reference.id);
      if (entry && mannequinDescriptor) {
        try {
          const match = scoreBestDetectedPose(mannequinDescriptor, entry.descriptors);
          return { ...reference, matchReason: describePoseMatch(match) };
        } catch {
          return { ...reference, matchReason: "Current view cannot be compared" };
        }
      }
      return { ...reference, matchReason: "Pinned reference" };
    });

  useLayoutEffect(() => {
    if (!visibleReferenceOrder) {
      previousMotionPositions.current.clear();
      return;
    }
    const nextPositions = new Map<string, DOMRect>();
    for (const [id, element] of motionItems.current) {
      const nextPosition = element.getBoundingClientRect();
      nextPositions.set(id, nextPosition);
      const previousPosition = previousMotionPositions.current.get(id);
      if (!previousPosition || reducedMotion) continue;
      if (typeof element.getAnimations !== "function" || typeof element.animate !== "function") {
        continue;
      }
      const deltaX = previousPosition.left - nextPosition.left;
      const deltaY = previousPosition.top - nextPosition.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) continue;
      element.getAnimations().forEach((animation) => {
        animation.cancel();
      });
      element.animate(
        [{ transform: `translate(${deltaX}px, ${deltaY}px)` }, { transform: "translate(0, 0)" }],
        { duration: 240, easing: "cubic-bezier(0, 0, 0.32, 1)" },
      );
    }
    previousMotionPositions.current = nextPositions;
  }, [reducedMotion, visibleReferenceOrder]);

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

  const photoLibrary = providerPreference === "auto" && query.trim() === searchQuery.trim();
  const runSearch = async (event: FormEvent) => {
    event.preventDefault();
    if (!isMetIndex && !searchText.trim()) return;
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setStatus("loading");
    setError("");
    setRemoteReferences([]);
    setProviderSummary("");
    setRemoteAnalysisSummary("");
    if (providerPreference === "met-index" || photoLibrary) {
      try {
        const source = isMetIndex ? "met" : "open-images";
        const entries =
          catalog?.[0]?.reference.source === source
            ? catalog
            : await loadPoseCatalog(controller.signal, source);
        if (controller.signal.aborted) return;
        setCatalog(entries);
        setCatalogVisibleCount(COLLAPSED_RESULT_COUNT);
        setRemoteReferences([]);
        setProviderSummary(
          isMetIndex
            ? `Matching against ${entries.length.toLocaleString()} indexed Met artworks`
            : `Matching against ${entries.length.toLocaleString()} indexed photos`,
        );
        setStatus("success");
        return;
      } catch {
        if (controller.signal.aborted) return;
        if (providerPreference === "met-index") {
          setError("The Met pose library could not load. Retry or choose The Met · live search.");
          setStatus("error");
          return;
        }
      }
    }
    setCatalog(null);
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
  };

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
    let matchedCount = 0;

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
        matchedCount += 1;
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
      matchedCount === targets.length
        ? `${matchedCount} pose${matchedCount === 1 ? "" : "s"} matched to the current mannequin view.`
        : `${matchedCount} of ${targets.length} poses matched. Review each card for details.`,
    );
    setCheckingPoseAnalysis(false);
  };

  const pendingAnalysisCount = localReferences.filter(
    (item) => item.analysis.status !== "matched" && item.analysis.status !== "analyzing",
  ).length;

  return (
    <aside className="panel inspiration-panel" aria-labelledby="inspiration-title">
      <div className="panel-heading inspiration-heading">
        <div>
          <h2 id="inspiration-title">References</h2>
        </div>
        <span className="pinned-count">
          <Icon name="pin" />
          {pinnedReferences.length} pinned
        </span>
      </div>
      {status === "idle" && !visibleReferences.length && !pinnedReferences.length && (
        <div className="match-preview">
          <div className="match-figure">
            {mannequinPose && <PosePreview pose={mannequinPose} />}
          </div>
          <div>
            <strong>Match this view</strong>
            <p>Find similar poses in photos or art from The Met. Matches follow your camera.</p>
          </div>
        </div>
      )}
      <form className="reference-search" onSubmit={runSearch}>
        <label htmlFor="reference-provider">Image source</label>
        <select
          id="reference-provider"
          value={providerPreference}
          onChange={(event) => {
            const next = event.currentTarget.value as SourceChoice;
            searchController.current?.abort();
            setCatalog(null);
            setRemoteReferences([]);
            setRemoteAnalysisSummary("");
            setStatus("idle");
            setProviderSummary("");
            if (next === "met" && !metQuery) setMetQuery(metSuggestion);
            setProviderPreference(next);
          }}
        >
          <option value="auto">Automatic</option>
          <option value="met-index">The Met · pose matches</option>
          <option value="met">The Met · live search</option>
          <option value="wikimedia">Wikimedia Commons</option>
          <option
            value="pexels"
            disabled={availability?.providers.pexels.status === "unconfigured"}
          >
            Pexels
            {availability?.providers.pexels.status === "unconfigured" ? " — not configured" : ""}
          </option>
        </select>
        {!isMetIndex && (
          <>
            <label htmlFor="reference-query">
              {isMetLive ? "Artwork, artist or subject" : "Search terms"}
            </label>
            <input
              id="reference-query"
              type="search"
              value={searchText}
              maxLength={160}
              onChange={(event) => (isMetLive ? setMetQuery : setQuery)(event.currentTarget.value)}
            />
          </>
        )}
        <p className="search-disclosure" id="search-disclosure">
          {isMetIndex
            ? "Compare this pose with 297 artworks from The Met on this device."
            : isMetLive
              ? "Search The Met’s Open Access collection and compare poses in the previews."
              : photoLibrary
                ? "Search 2,000 photos by pose. Edit the terms to search the web instead."
                : `Search the web and compare up to ${REFERENCE_POOL_SIZE} previews on this device.`}
        </p>
        <label className="breadth-control">
          <span>Match range</span>
          <output>{breadthLabel}</output>
          <input
            type="range"
            min="0"
            max="100"
            value={breadth}
            style={{ "--fill": `${breadth}%` } as CSSProperties}
            aria-label="Inspiration match breadth"
            aria-valuetext={breadthLabel}
            onChange={(event) => onBreadthChange(event.currentTarget.valueAsNumber)}
          />
          <small>
            <span>Closer poses</span>
            <span>More variety</span>
          </small>
        </label>
        <button
          type="submit"
          aria-describedby="search-disclosure"
          className="primary-action"
          disabled={status === "loading" || (!isMetIndex && !searchText.trim())}
        >
          <Icon name="search" />
          {status === "loading"
            ? "Searching…"
            : isMetIndex
              ? "Match pose with The Met"
              : isMetLive
                ? "Search The Met"
                : "Find matches"}
        </button>
      </form>
      <p className={status === "idle" ? "sr-only" : "provider-status"} aria-live="polite">
        {providerSummary}
      </p>

      <section
        className={
          status === "success" && !localReferences.length
            ? "source-actions is-compact"
            : "source-actions"
        }
        aria-labelledby="private-title"
      >
        <h3 id="private-title">Your images</h3>
        <p id="file-hint">
          Private to this tab. Import up to {MAX_LOCAL_REFERENCES} JPEG, PNG or WebP files,{" "}
          {MAX_LOCAL_FILE_BYTES / (1024 * 1024)} MB each.
        </p>
        <label className="upload-button">
          <Icon name="upload" /> Import private images
          <input
            type="file"
            aria-describedby="file-hint"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={importLocalReferences}
          />
        </label>
        <p aria-live="polite">{poseAnalysisSummary}</p>
        {localReferences.length > 0 && (
          <>
            <p id="analysis-privacy">
              Images stay on this device. By selecting Analyze, you agree to MediaPipe sending
              operational metrics to Google.{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
                Privacy details
              </a>
            </p>
            <button
              type="button"
              onClick={analyzeLocalReferences}
              aria-describedby="analysis-privacy"
              disabled={checkingPoseAnalysis || pendingAnalysisCount === 0 || !mannequinDescriptor}
            >
              {checkingPoseAnalysis
                ? "Analyzing…"
                : `Analyze local pose${pendingAnalysisCount === 1 ? "" : "s"}`}
            </button>
          </>
        )}
      </section>

      {status === "error" ? <p className="search-message error-message">{error}</p> : null}
      {status === "success" && catalog && catalogResults.length === 0 ? (
        <p className="search-message">
          {mannequinDescriptor
            ? "No comparable poses for this view. Try reframing the figure."
            : "Waiting for the mannequin view…"}
        </p>
      ) : null}
      {status === "success" && !catalog && remoteReferences.length === 0 ? (
        <p className="search-message">No usable references found. Try a broader description.</p>
      ) : null}
      {remoteAnalysisSummary ? (
        <p className="ranking-status" aria-live="polite">
          <span
            className={
              remoteReferences.some((item) => item.analysis.status === "analyzing")
                ? "is-scanning"
                : ""
            }
          />
          {remoteAnalysisSummary}
        </p>
      ) : null}

      {pinnedOutsideResults.length ? (
        <section className="reference-section" aria-labelledby="pinned-references-title">
          <h3 id="pinned-references-title">Pinned references</h3>
          <div className="inspiration-grid">
            {pinnedOutsideResults.map((reference) => (
              <ReferenceCard
                key={reference.id}
                reference={reference}
                pinned
                onTogglePin={onTogglePin}
              />
            ))}
          </div>
        </section>
      ) : null}

      {visibleReferences.length ? (
        <section className="reference-section" aria-labelledby="reference-results-title">
          <h3 id="reference-results-title">Reference results</h3>
          <div className="inspiration-grid" aria-live="polite">
            {visibleReferences.map((reference) => (
              <div
                className="reference-motion-item"
                key={reference.id}
                ref={(element) => {
                  if (element) motionItems.current.set(reference.id, element);
                  else motionItems.current.delete(reference.id);
                }}
              >
                <ReferenceCard
                  reference={reference}
                  pinned={pinnedIds.has(reference.id)}
                  onTogglePin={onTogglePin}
                />
              </div>
            ))}
          </div>
          {catalog && catalogResults.length > catalogVisibleCount ? (
            <button
              className="show-results-button"
              type="button"
              onClick={() => setCatalogVisibleCount((current) => current + COLLAPSED_RESULT_COUNT)}
            >
              Show more matches
            </button>
          ) : null}
          {!catalog && rankedRemoteReferences.length > COLLAPSED_RESULT_COUNT ? (
            <button
              className="show-results-button"
              type="button"
              onClick={() => setShowAllResults((current) => !current)}
            >
              {showAllResults
                ? `Show best ${COLLAPSED_RESULT_COUNT}`
                : `Show all ${rankedRemoteReferences.length} candidates`}
            </button>
          ) : null}
        </section>
      ) : null}

      {status === "success" && (
        <p className="provider-note">
          {isMetIndex || isMetLive
            ? "The Met · Open Access (CC0). Open an artwork for its full record and image."
            : catalog
              ? "Photo credits are provided by Open Images. Check each photo’s source before reuse."
              : servedBy === "pexels"
                ? "Check the license on each photo’s source page before use."
                : "Verify the license on the Wikimedia Commons file page before reuse."}
        </p>
      )}
    </aside>
  );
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

function describeRemoteAnalysis(analysis: RemoteAnalysis, poseLabel: string) {
  switch (analysis.status) {
    case "queued":
      return `Candidate for ${poseLabel} · pose scan queued`;
    case "analyzing":
      return "Scanning pose on this device…";
    case "matched":
      return "Pose scanned · preparing current-view score";
    case "unavailable":
      return `Keyword result for ${poseLabel} · pose scan unavailable`;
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

function describePoseEvidence(coverage: number, confidence: number) {
  if (coverage < 0.7) return " · partial figure";
  if (confidence < 0.65) return " · lower landmark confidence";
  return "";
}

function describePoseMatch(match: PoseSimilarityScore) {
  return `${Math.round(rankPoseMatch(match) * 100)}% pose similarity${
    match.mirrored ? " · mirrored view" : ""
  }${describePoseEvidence(match.coverage, match.confidence)}`;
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
) {
  let best: PoseSimilarityScore | undefined;
  let bestRank = -1;

  for (const candidate of candidates) {
    try {
      const score = scorePoseSimilarity(mannequinDescriptor, candidate);
      const rank = rankPoseMatch(score);
      if (rank > bestRank) {
        bestRank = rank;
        best = score;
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
