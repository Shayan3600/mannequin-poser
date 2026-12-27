import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { REFERENCE_POOL_SIZE } from "../../../../shared/referenceQuery";
import { useReducedMotion } from "../../../shared/useReducedMotion";
import { PHOTO_COUNT } from "../../inspiration/catalogEngine";
import { ReferenceCard } from "../../inspiration/ReferenceCard";
import { type Comparison, ReferenceStudy } from "../../inspiration/ReferenceStudy";
import type { MatchPriority } from "../../pose-matching";
import { Icon } from "./Icon";
import { PosePreview } from "./PosePreview";
import {
  COLLAPSED_RESULT_COUNT,
  type InspirationPanelProps,
  type SourceChoice,
  useReferences,
} from "./useReferences";

const priorities = [
  {
    id: "gesture",
    label: "Gesture",
    help: "Favor the bend and reach of the limbs, even from another angle.",
  },
  { id: "balanced", label: "Balanced", help: "Match the gesture and the camera angle together." },
  { id: "view", label: "Angle", help: "Favor this camera angle, even if the gesture varies." },
] as const;

function MatchChoices({
  value,
  select,
  compact = false,
}: {
  value: MatchPriority;
  select: (value: MatchPriority) => void;
  compact?: boolean;
}) {
  return (
    <fieldset className={compact ? "match-choice compact" : "match-choice"}>
      <legend className={compact ? "sr-only" : undefined}>Match priority</legend>
      <div className="priority-switch">
        {priorities.map((item) => (
          <button
            key={item.id}
            type="button"
            title={item.help}
            aria-pressed={value === item.id}
            aria-describedby={compact ? undefined : "priority-help"}
            onClick={() => select(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {!compact && <p id="priority-help">{priorities.find((p) => p.id === value)?.help}</p>}
    </fieldset>
  );
}

export function InspirationPanel(props: InspirationPanelProps) {
  const {
    priority,
    setPriority,
    usingCustomTerms,
    removePrivateImage,
    catalog,
    ready,
    ranking,
    catalogResults,
    catalogVisibleCount,
    setCatalogVisibleCount,
    visibleReferences,
    pinnedResults,
    pinnedIds,
    showAllResults,
    setShowAllResults,
    rankedRemoteReferences,
    status,
    error,
    changeSource,
    providerPreference,
    photoLibrary,
    isMetIndex,
    isMetLive,
    searchText,
    setSearchText,
    resetTerms,
    availability,
    runSearch,
    summary,
    remoteAnalysisSummary,
    servedBy,
    importLocalReferences,
    analyzeLocalReferences,
    pendingAnalysisCount,
    checkingPoseAnalysis,
    poseAnalysisSummary,
    localCount,
    mannequinDescriptor,
  } = useReferences(props);
  const { breadth, breadthLabel, mannequinPose, onBreadthChange, onTogglePin } = props;
  const reducedMotion = useReducedMotion();
  const motionItems = useRef(new Map<string, HTMLElement>());
  const previousMotionPositions = useRef(new Map<string, DOMRect>());
  const panel = useRef<HTMLElement>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [pinsOnly, setPinsOnly] = useState(false);
  const [settings, setSettings] = useState(false);
  const [large, setLarge] = useState(false);
  const showResults = status === "success" || status === "loading";
  const expanded = !showResults || settings;
  const display = pinsOnly ? pinnedResults : visibleReferences;
  const visibleReferenceOrder = display.map((r) => r.id).join("|");
  const count = PHOTO_COUNT.toLocaleString("en-US");
  const matchesName = isMetIndex
    ? "Match pose with The Met"
    : isMetLive
      ? "Search The Met"
      : "Find matches";
  const partial = ready?.done && ready.count < ready.total;
  const busy = status === "loading" || (ranking && !display.length);
  const isIdle = !pinsOnly && !showResults && !localCount;
  const inView = Object.values(mannequinPose?.joints ?? {}).filter(
    (j) => j && j.visibility >= 0.4,
  ).length;
  const showChoice = photoLibrary || isMetIndex;
  const variety = showChoice
    ? breadth < 33
      ? "Up to 6 per creator"
      : breadth < 67
        ? "Up to 3 per creator"
        : "Up to 2 per creator"
    : breadthLabel;
  const opened = !!(catalog && ready && !partial && showResults);
  const menuNames = {
    photos: "Photo library",
    auto: "Web search",
    "met-index": "The Met",
    met: "The Met · live",
    wikimedia: "Wikimedia",
    pexels: "Pexels",
  };
  const optionsName = menuNames[providerPreference];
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

  const choose = (value: MatchPriority) => {
    setPriority(value);
    top();
  };
  const top = () => {
    if (panel.current) panel.current.scrollTop = 0;
  };
  return (
    <aside
      ref={panel}
      className="panel inspiration-panel"
      id="references"
      aria-labelledby="inspiration-title"
      tabIndex={-1}
      data-searching={showResults && !pinsOnly}
      data-populated={display.length > 0}
      data-filter={pinsOnly ? "pins" : showResults && !settings ? "results" : "setup"}
    >
      <div className="panel-heading inspiration-heading">
        <h2 id="inspiration-title">References</h2>
        <div className="result-actions">
          {display.length > 0 && (
            <button
              type="button"
              className="layout-button"
              title={large ? "Show grid" : "Larger images"}
              aria-label="Larger images"
              aria-pressed={large}
              onClick={() => setLarge(!large)}
            >
              <Icon name={large ? "tiles" : "photo"} />
            </button>
          )}
          <button
            type="button"
            className="pinned-count"
            aria-pressed={pinsOnly}
            onClick={() => {
              setPinsOnly(!pinsOnly);
              top();
            }}
          >
            <Icon name="pin" />
            {pinnedIds.size} pinned
          </button>
        </div>
      </div>
      {pinsOnly ? (
        <div className="shelf-bar">
          <button type="button" className="text-button" onClick={() => setPinsOnly(false)}>
            <Icon name="prev" />
            All references
          </button>
          {!display.length && <p>No pins yet. Pin a photo or artwork to keep it here.</p>}
          {display.some((item) => item.source === "local") && (
            <p>Private pins clear when you reload or close this tab.</p>
          )}
        </div>
      ) : (
        <>
          {isIdle && showChoice && (
            <div className="match-preview">
              <div className="match-figure">
                {mannequinPose && <PosePreview pose={mannequinPose} />}
              </div>
              <div>
                <strong>{props.poseLabel}</strong>
                <p>
                  {mannequinPose
                    ? mannequinDescriptor
                      ? `${inView} joints in view. Move the figure or orbit to change the match.`
                      : "Show the shoulders and hips to compare this pose."
                    : "Preparing your pose…"}
                </p>
              </div>
            </div>
          )}
          {showResults && (
            <div className="search-tools">
              <button
                type="button"
                className="search-options"
                aria-expanded={settings}
                aria-controls="reference-form"
                onClick={() => setSettings(!settings)}
              >
                <Icon name="adjust" />
                {settings ? (
                  "Hide options"
                ) : showChoice ? (
                  <>
                    <span className="options-source">{optionsName}</span>
                    <span className="options-priority">
                      {isMetIndex ? "Met" : "Photos"} ·{" "}
                      {priorities.find((item) => item.id === priority)?.label}
                    </span>
                  </>
                ) : (
                  optionsName
                )}
              </button>
              <span className="status-count" aria-live="polite">
                {status === "loading"
                  ? "Loading…"
                  : ranking
                    ? "Updating…"
                    : ready
                      ? ready.count.toLocaleString("en-US") +
                        (catalog === "met" ? " artworks" : " photos")
                      : `${rankedRemoteReferences.length} results`}
              </span>
            </div>
          )}
          {showResults && !settings && showChoice && (
            <MatchChoices compact value={priority} select={choose} />
          )}
          <form
            id="reference-form"
            className="reference-search"
            data-custom={!photoLibrary && !isMetIndex}
            hidden={!expanded}
            onSubmit={(event) => {
              event.preventDefault();
              setSettings(false);
              top();
              if (!opened) void runSearch();
            }}
          >
            <label className="source-choice">
              <span>Image source</span>
              <select
                id="reference-provider"
                value={providerPreference}
                onChange={(event) => {
                  changeSource(event.currentTarget.value as SourceChoice);
                  setSettings(false);
                }}
              >
                <option value="photos">Photo library</option>
                <option value="met-index">The Met · pose matches</option>
                <option value="auto">Web search · automatic</option>
                <option value="met">The Met · live search</option>
                <option value="wikimedia">Wikimedia Commons</option>
                <option
                  value="pexels"
                  disabled={availability?.providers.pexels.status === "unconfigured"}
                >
                  Pexels
                  {availability?.providers.pexels.status === "unconfigured"
                    ? " — not configured"
                    : ""}
                </option>
              </select>
            </label>
            {expanded && showChoice && <MatchChoices value={priority} select={choose} />}
            <button
              type="submit"
              aria-describedby="search-disclosure"
              className="primary-action ts-button"
              disabled={status === "loading" || (!showChoice && !searchText.trim())}
            >
              <Icon name={opened ? "check" : "search"} />
              {status === "loading" ? "Searching…" : opened ? "View matches" : matchesName}
            </button>
            <p id="search-disclosure" className="search-disclosure">
              {isMetIndex
                ? "Compare this pose with 297 artworks from The Met on this device."
                : isMetLive
                  ? "Search The Met’s Open Access collection and compare the previews."
                  : photoLibrary
                    ? `Search ${count} photos by pose on this device. Photo previews load online.`
                    : `Search the web and compare up to ${REFERENCE_POOL_SIZE} previews on this device.`}
            </p>
            {!showChoice && (
              <div className="search-terms">
                <div className="field-label">
                  <label htmlFor="reference-query">
                    {isMetLive ? "Artwork, artist or subject" : "Search terms"}
                  </label>
                  {usingCustomTerms && (
                    <button className="text-button" type="button" onClick={resetTerms}>
                      Use pose
                    </button>
                  )}
                </div>
                <input
                  id="reference-query"
                  type="search"
                  value={searchText}
                  maxLength={160}
                  onChange={(event) => setSearchText(event.currentTarget.value)}
                />
              </div>
            )}
            <label className="breadth-control">
              <span>{isMetIndex || photoLibrary ? "Creator variety" : "Match range"}</span>
              <output>{variety}</output>
              <input
                type="range"
                min="0"
                max="100"
                value={breadth}
                style={{ "--fill": `${breadth}%` } as CSSProperties}
                aria-label="Inspiration match breadth"
                aria-valuetext={variety}
                onChange={(event) => onBreadthChange(event.currentTarget.valueAsNumber)}
              />
              <small>
                <span>{showChoice ? "Repeat creators" : "Closer poses"}</span>
                <span>{showChoice ? "More creators" : "More variety"}</span>
              </small>
            </label>
          </form>
          <p className="sr-only" aria-live="polite">
            {summary}
          </p>
          {status === "error" && (
            <p role="alert" className="search-message error-message">
              {error}
            </p>
          )}
          {status === "loading" && (
            <button
              type="button"
              className="text-button cancel-search"
              onClick={() => changeSource(providerPreference)}
            >
              Cancel search
            </button>
          )}
          {partial && (
            <p className="search-message">
              Only part of the library loaded.{" "}
              <button type="button" className="text-button" onClick={() => void runSearch()}>
                Retry
              </button>
            </p>
          )}
          {ready && !ready.done && <p className="loading-more">Loading more poses…</p>}
          {status === "success" && catalog && !catalogResults.length && !ranking && (
            <p className="search-message">
              {mannequinDescriptor
                ? "No comparable poses for this view. Try reframing the figure."
                : mannequinPose
                  ? "Bring the hips and shoulders into view to compare."
                  : "Waiting for the mannequin view…"}
            </p>
          )}
          {status === "success" && !catalog && !rankedRemoteReferences.length && (
            <p className="search-message">No usable references found. Try broader terms.</p>
          )}
          {remoteAnalysisSummary && (
            <p className="ranking-status" aria-live="polite">
              {remoteAnalysisSummary}
            </p>
          )}
          <section
            hidden={!expanded && !localCount}
            className={showResults && !localCount ? "source-actions is-compact" : "source-actions"}
            aria-labelledby="private-title"
          >
            <h3 id="private-title">Your images</h3>
            <p id="file-hint">
              Private images and pins clear on reload. Up to 12 JPEG, PNG or WebP files, 25 MB each.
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
            {localCount > 0 && (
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
                  disabled={checkingPoseAnalysis || !pendingAnalysisCount || !mannequinDescriptor}
                >
                  {checkingPoseAnalysis
                    ? "Analyzing…"
                    : `Analyze local pose${pendingAnalysisCount === 1 ? "" : "s"}`}
                </button>
              </>
            )}
          </section>
        </>
      )}
      {busy && !pinsOnly && !display.length && (
        <div className="result-wait" role="status">
          <span className="sr-only">Finding pose matches</span>
          <div />
          <div />
        </div>
      )}
      {display.length > 0 && (
        <section
          className="reference-section"
          aria-labelledby="reference-results-title"
          aria-busy={busy}
        >
          <h3 className="sr-only" id="reference-results-title">
            {pinsOnly ? "Pinned references" : "Reference results"}
          </h3>
          <div className="inspiration-grid" data-large={large}>
            {display.map((reference, i) => (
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
                  onInspect={() => {
                    returnTo.current =
                      document.activeElement instanceof HTMLElement ? document.activeElement : null;
                    setComparison({
                      references: display,
                      index: i,
                      still: props.capture?.(),
                      poseLabel: props.poseLabel,
                    });
                  }}
                />
                {reference.source === "local" && (
                  <button
                    className="remove-private text-button"
                    type="button"
                    disabled={checkingPoseAnalysis}
                    aria-label={`Remove ${reference.title}`}
                    onClick={() => {
                      if (pinnedIds.has(reference.id)) onTogglePin(reference);
                      removePrivateImage(reference.id);
                    }}
                  >
                    <Icon name="close" />
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
          {!pinsOnly && catalog && catalogResults.length > catalogVisibleCount && (
            <button
              className="show-results-button"
              type="button"
              onClick={() => setCatalogVisibleCount((current) => current + COLLAPSED_RESULT_COUNT)}
            >
              Show more matches
            </button>
          )}
          {!pinsOnly && !catalog && rankedRemoteReferences.length > COLLAPSED_RESULT_COUNT && (
            <button
              className="show-results-button"
              type="button"
              onClick={() => setShowAllResults((current) => !current)}
            >
              {showAllResults
                ? `Show best ${COLLAPSED_RESULT_COUNT}`
                : `Show all ${rankedRemoteReferences.length} candidates`}
            </button>
          )}
        </section>
      )}
      {!pinsOnly && status === "success" && (
        <p className="provider-note">
          {isMetIndex || isMetLive
            ? "The Met · Open Access (CC0). Open an artwork to inspect its record."
            : catalog
              ? "Open Images credits are historical. Check the source before reuse."
              : servedBy === "pexels"
                ? "Check each photo’s license at the source."
                : "Check the license on the Wikimedia Commons file page."}
        </p>
      )}
      {comparison && (
        <ReferenceStudy
          comparison={comparison}
          pinnedIds={pinnedIds}
          onTogglePin={onTogglePin}
          onClose={() => {
            setComparison(null);
            requestAnimationFrame(() => {
              (returnTo.current?.isConnected ? returnTo.current : panel.current)?.focus({
                preventScroll: true,
              });
            });
          }}
        />
      )}
    </aside>
  );
}
