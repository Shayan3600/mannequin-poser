import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from "react";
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
  ReferenceProvider,
} from "../../inspiration/referenceTypes";
import { PoseAnalysisClient, PoseAnalysisError } from "../../pose-analysis/poseAnalysisClient";
import {
  type CanonicalPose2D,
  createPoseDescriptor,
  type PoseDescriptor,
  scorePoseSimilarity,
} from "../../pose-matching";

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

type LocalAnalysis =
  | { status: "queued" | "analyzing" }
  | { status: "matched"; descriptor: PoseDescriptor; inferenceMs: number; modelVersion: string }
  | { status: "no-pose" | "error"; message: string };

interface LocalReferenceItem {
  reference: ReferenceImage;
  file: File;
  analysis: LocalAnalysis;
}

const MAX_LOCAL_REFERENCES = 12;
const MAX_LOCAL_FILE_BYTES = 25 * 1024 * 1024;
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
  const [query, setQuery] = useState(searchQuery);
  const [results, setResults] = useState<ReferenceImage[]>([]);
  const [localReferences, setLocalReferences] = useState<LocalReferenceItem[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState("");
  const [providerPreference, setProviderPreference] = useState<ProviderPreference>("auto");
  const [availability, setAvailability] = useState<ProviderAvailabilityResponse | null>(null);
  const [providerSummary, setProviderSummary] = useState("Checking image providers…");
  const [servedBy, setServedBy] = useState<ReferenceProvider>("openverse");
  const [poseAnalysisSummary, setPoseAnalysisSummary] = useState(
    "Import a full- or three-quarter-body image to compare its pose.",
  );
  const [checkingPoseAnalysis, setCheckingPoseAnalysis] = useState(false);
  const objectUrls = useRef<string[]>([]);
  const localImportSequence = useRef(0);
  const poseAnalysisClient = useRef<PoseAnalysisClient | null>(null);
  const analysisRun = useRef(0);
  const searchController = useRef<AbortController | null>(null);

  useEffect(() => setQuery(searchQuery), [searchQuery]);
  useEffect(() => {
    const controller = new AbortController();
    getProviderAvailability(controller.signal)
      .then((nextAvailability) => {
        setAvailability(nextAvailability);
        setProviderSummary(
          nextAvailability.providers.pexels.status === "available"
            ? "Pexels and Openverse are available."
            : "Openverse is ready; add a server-side Pexels key to enable Pexels.",
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setProviderSummary("Backend unavailable; direct Openverse fallback is ready.");
        }
      });
    return () => controller.abort();
  }, []);
  useEffect(
    () => () => {
      searchController.current?.abort();
      analysisRun.current += 1;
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
            const bestMatch = scorePoseSimilarity(mannequinDescriptor, item.analysis.descriptor);
            return {
              reference: {
                ...item.reference,
                matchReason: `${Math.round(bestMatch.similarity * 100)}% pose similarity${
                  bestMatch.mirrored ? " · mirrored view" : ""
                }${describePoseEvidence(bestMatch.coverage, bestMatch.confidence)}`,
              },
              similarity: bestMatch.similarity,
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
  const visibleReferences = [...rankedLocalReferences, ...results];
  const pinnedOutsideResults = pinnedReferences.filter(
    (reference) => !visibleReferences.some((visible) => visible.id === reference.id),
  );

  const runSearch = async (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setStatus("loading");
    setError("");
    try {
      const response = await searchReferences(
        query,
        breadth,
        poseLabel,
        providerPreference,
        controller.signal,
      );
      setResults(response.references);
      setAvailability({ providers: response.providers });
      setServedBy(response.servedBy);
      setProviderSummary(describeSearchResponse(response));
      setStatus("success");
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
            descriptor: result.descriptor,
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
          <p className="eyebrow">Creative references</p>
          <h2 id="inspiration-title">Inspiration</h2>
        </div>
        <span className="pinned-count">{pinnedReferences.length} pinned</span>
      </div>
      <p className="panel-intro inspiration-intro">Follow the pose, then wander toward a mood.</p>

      <form className="reference-search" onSubmit={runSearch}>
        <label htmlFor="reference-provider">Image source</label>
        <select
          id="reference-provider"
          value={providerPreference}
          onChange={(event) =>
            setProviderPreference(event.currentTarget.value as ProviderPreference)
          }
        >
          <option value="auto">Automatic</option>
          <option value="openverse">Openverse</option>
          <option
            value="pexels"
            disabled={availability?.providers.pexels.status === "unconfigured"}
          >
            Pexels
            {availability?.providers.pexels.status === "unconfigured" ? " — not configured" : ""}
          </option>
        </select>
        <label htmlFor="reference-query">Describe the image you want</label>
        <div>
          <input
            id="reference-query"
            type="search"
            value={query}
            maxLength={160}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          <button type="submit" disabled={status === "loading" || !query.trim()}>
            {status === "loading" ? "Searching…" : "Find references"}
          </button>
        </div>
      </form>
      <p className="provider-status" aria-live="polite">
        {providerSummary}
      </p>

      <label className="breadth-control">
        <span>Inspiration match breadth</span>
        <output>{breadthLabel}</output>
        <input
          type="range"
          min="0"
          max="100"
          value={breadth}
          aria-label="Inspiration match breadth"
          aria-valuetext={breadthLabel}
          onChange={(event) => onBreadthChange(event.currentTarget.valueAsNumber)}
        />
        <small>
          <span>Pose-focused</span>
          <span>Exploratory</span>
        </small>
      </label>

      <div className="source-actions">
        <div className="source-buttons">
          <label className="upload-button">
            Import private images
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={importLocalReferences}
            />
          </label>
          <button
            type="button"
            onClick={analyzeLocalReferences}
            disabled={checkingPoseAnalysis || pendingAnalysisCount === 0 || !mannequinDescriptor}
          >
            {checkingPoseAnalysis
              ? "Analyzing…"
              : `Analyze local pose${pendingAnalysisCount === 1 ? "" : "s"}`}
          </button>
        </div>
        <p>
          Image pixels stay in this browser and are not uploaded. Analysis uses MediaPipe on this
          device; Google says the library sends operational metrics. By selecting Analyze, you
          consent to those metrics.{" "}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
            Privacy details
          </a>
        </p>
        <p aria-live="polite">{poseAnalysisSummary}</p>
      </div>

      {status === "error" ? <p className="search-message error-message">{error}</p> : null}
      {status === "success" && results.length === 0 ? (
        <p className="search-message">No usable references found. Try a broader description.</p>
      ) : null}
      {status === "idle" && localReferences.length === 0 && pinnedReferences.length === 0 ? (
        <p className="search-message">
          Search Openverse or import images you already have permission to use.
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
              <ReferenceCard
                key={reference.id}
                reference={reference}
                pinned={pinnedIds.has(reference.id)}
                onTogglePin={onTogglePin}
              />
            ))}
          </div>
        </section>
      ) : null}

      <p className="provider-note">
        {servedBy === "pexels"
          ? "Pexels results remain subject to the Pexels License; follow the source link before use."
          : "Made with Openverse; license metadata is shown for review and should be verified at the source."}
      </p>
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

function updateLocalAnalysis(
  items: LocalReferenceItem[],
  referenceId: string,
  analysis: LocalAnalysis,
) {
  return items.map((item) => (item.reference.id === referenceId ? { ...item, analysis } : item));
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
