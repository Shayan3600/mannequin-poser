import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { searchOpenverse } from "../../inspiration/openverseClient";
import { ReferenceCard } from "../../inspiration/ReferenceCard";
import type { ReferenceImage } from "../../inspiration/referenceTypes";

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
  const objectUrls = useRef<string[]>([]);
  const searchController = useRef<AbortController | null>(null);

  useEffect(() => setQuery(searchQuery), [searchQuery]);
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
      const nextResults = await searchOpenverse(query, breadth, poseLabel, controller.signal);
      setResults(nextResults);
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
        <label className="upload-button">
          Import private images
          <input type="file" accept="image/*" multiple onChange={importLocalReferences} />
        </label>
        <p>Local images stay in this tab. Web results come from openly licensed sources.</p>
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
        Made with Openverse; license metadata is shown for review and should be verified at the
        source.
      </p>
    </aside>
  );
}
