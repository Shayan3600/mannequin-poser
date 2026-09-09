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
import { getPoseAnalysisCapabilities } from "../../pose-analysis/poseAnalysisClient";

interface InspirationPanelProps {
  poseLabel: string;
  searchQuery: string;
  breadth: number;
  breadthLabel: string;
  pinnedReferences: ReferenceImage[];
  onBreadthChange: (value: number) => void;
  onTogglePin: (reference: ReferenceImage) => void;
}

type SearchStatus = "idle" | "loading" | "success" | "error";

export function InspirationPanel({
  poseLabel,
  searchQuery,
  breadth,
  breadthLabel,
  pinnedReferences,
  onBreadthChange,
  onTogglePin,
}: InspirationPanelProps) {
  const [query, setQuery] = useState(searchQuery);
  const [results, setResults] = useState<ReferenceImage[]>([]);
  const [localReferences, setLocalReferences] = useState<ReferenceImage[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState("");
  const [providerPreference, setProviderPreference] = useState<ProviderPreference>("auto");
  const [availability, setAvailability] = useState<ProviderAvailabilityResponse | null>(null);
  const [providerSummary, setProviderSummary] = useState("Checking image providers…");
  const [servedBy, setServedBy] = useState<ReferenceProvider>("openverse");
  const [poseAnalysisSummary, setPoseAnalysisSummary] = useState(
    "On-device pose matching is not loaded.",
  );
  const [checkingPoseAnalysis, setCheckingPoseAnalysis] = useState(false);
  const objectUrls = useRef<string[]>([]);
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
  const visibleReferences = [...localReferences, ...results];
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
    const files = Array.from(event.currentTarget.files ?? [])
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, 12);
    const imported = files.map((file) => {
      const imageUrl = URL.createObjectURL(file);
      objectUrls.current.push(imageUrl);
      return {
        id: `local-${file.name}-${file.size}-${file.lastModified}`,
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
        matchReason: "Private reference — never uploaded",
      } satisfies ReferenceImage;
    });
    setLocalReferences((current) => [...imported, ...current].slice(0, 12));
    event.currentTarget.value = "";
  };

  const checkPoseAnalysis = async () => {
    setCheckingPoseAnalysis(true);
    try {
      const capability = await getPoseAnalysisCapabilities();
      setPoseAnalysisSummary(
        capability.status === "unavailable"
          ? "On-device pose matching is staged, but model assets are not installed. No image was sent."
          : "On-device pose matching is ready.",
      );
    } catch {
      setPoseAnalysisSummary("Pose matching could not start. No image was sent.");
    } finally {
      setCheckingPoseAnalysis(false);
    }
  };

  return (
    <aside className="panel inspiration-panel" aria-labelledby="inspiration-title">
      <div className="panel-heading inspiration-heading">
        <div>
          <p className="eyebrow">Creative references</p>
          <h2 id="inspiration-title">Inspiration</h2>
        </div>
        <span className="pinned-count">{pinnedReferences.length} pinned</span>
      </div>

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
            <input type="file" accept="image/*" multiple onChange={importLocalReferences} />
          </label>
          <button type="button" onClick={checkPoseAnalysis} disabled={checkingPoseAnalysis}>
            {checkingPoseAnalysis ? "Checking…" : "Check pose matching"}
          </button>
        </div>
        <p>Local images stay in this tab. Web results keep their provider and usage details.</p>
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
