import { useLayoutEffect, useRef, useState } from "react";
import { canonicalJointIds, type PoseDescriptor } from "../pose-matching";
import { Icon } from "../studio/components/Icon";
import type { DisplayReference } from "./catalogEngine";
import { canFramePreview, framePerson, visibleLandmarks } from "./framePerson";
import type { ReferenceImage } from "./referenceTypes";

const sourceNames = {
  met: "The Met",
  pexels: "Pexels",
  wikimedia: "Wikimedia Commons",
  archived: "original site",
  "open-images": "Flickr",
};

export function ReferenceCredit({ reference }: { reference: ReferenceImage }) {
  const sourceName = reference.source === "local" ? "source" : sourceNames[reference.source];
  return (
    <>
      {reference.artwork && (
        <p className="artwork-details">
          {[reference.artwork.objectName, reference.artwork.objectDate, reference.artwork.medium]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {reference.source !== "local" ? (
        <div className="credit-line">
          <span className="reference-credit" title={reference.creator}>
            {reference.creatorUrl ? (
              <a href={reference.creatorUrl} target="_blank" rel="noreferrer">
                {reference.creator}
              </a>
            ) : (
              reference.creator
            )}
          </span>
          {reference.licenseUrl ? (
            <a href={reference.licenseUrl} target="_blank" rel="noreferrer">
              {reference.licenseName}
            </a>
          ) : (
            <span>{reference.licenseName}</span>
          )}
          {reference.landingUrl && (
            <a
              className="source-link"
              href={reference.landingUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`View on ${sourceName}`}
              title={`View on ${sourceName}`}
            >
              <Icon name="external" />
              <span>View on {sourceName}</span>
            </a>
          )}
        </div>
      ) : (
        <span className="source-link">Private to this browser tab</span>
      )}
    </>
  );
}

const bones = [
  [0, 1],
  [0, 2],
  [1, 2],
  [1, 3],
  [3, 5],
  [2, 4],
  [4, 6],
  [1, 7],
  [2, 8],
  [7, 8],
  [7, 9],
  [9, 11],
  [8, 10],
  [10, 12],
] as const;

// The reference image and this SVG use the same centered "contain" fit.
// The winning person's original hip position is necessary for group photos.
export function JointGuide({ descriptor }: { descriptor: PoseDescriptor }) {
  const frame = descriptor.imageFrame;
  if (!frame) return null;
  const [, , sx, sy] = frame;
  const width = (1000 * sy) / sx;
  const points = visibleLandmarks(descriptor).map((p) => p && { x: width * p.x, y: 1000 * p.y });
  return (
    <svg aria-hidden="true" className="joint-guide" viewBox={`0 0 ${width} 1000`}>
      {bones.map(([i, j]) => {
        const a = points[i],
          b = points[j];
        return a && b ? <line key={`${i}-${j}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : null;
      })}
      {points.map(
        (p, i) =>
          p && <circle key={canonicalJointIds[i]} cx={p.x} cy={p.y} r={Math.max(6, sy * 35)} />,
      )}
    </svg>
  );
}

interface PictureProps {
  reference: DisplayReference;
  large?: boolean;
  flipped?: boolean;
  guide?: boolean;
  focusPerson?: boolean;
  onInspect?: () => void;
}

export function ReferencePicture({
  reference,
  large,
  flipped,
  guide,
  focusPerson,
  onInspect,
}: PictureProps) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [sourceAspect, setSourceAspect] = useState(0);
  const holder = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState<{ width: number; height: number }>();
  // For indexed photos start with the image that actually produced the
  // landmarks. Some historical Flickr previews no longer exist.
  const fullFirst = large || reference.source === "open-images";
  const primary = fullFirst ? reference.imageUrl : reference.thumbnailUrl;
  const backup = fullFirst ? reference.thumbnailUrl : reference.imageUrl;
  const failed = attempt > 1 || (attempt === 1 && primary === backup);
  const subject = reference.detail?.subject;
  const imageFrame = subject?.imageFrame;
  const aligned = !!(
    imageFrame &&
    sourceAspect > 0 &&
    Math.abs(imageFrame[3] / imageFrame[2] / sourceAspect - 1) < 0.02
  );
  useLayoutEffect(() => {
    const node = holder.current;
    if (!focusPerson || !node || !aligned) return;
    function update() {
      if (node) setBounds({ width: node.clientWidth, height: node.clientHeight });
    }
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [focusPerson, aligned]);
  const layout =
    focusPerson && aligned && subject && bounds
      ? framePerson(subject, bounds.width, bounds.height, flipped)
      : undefined;
  return (
    <div className="reference-image-wrap" ref={holder} data-loaded={loaded || failed}>
      {failed ? (
        <div className="image-recovery">
          <span>Image unavailable</span>
          <button
            type="button"
            onClick={() => {
              setAttempt(0);
              setLoaded(false);
            }}
          >
            <Icon name="retry" />
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="picture-frame" data-flipped={Boolean(flipped)} style={layout}>
            <img
              src={attempt === 0 ? primary : backup}
              alt={reference.alt || reference.title}
              loading={large ? "eager" : "lazy"}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={(event) => {
                const img = event.currentTarget;
                setSourceAspect(img.naturalWidth / img.naturalHeight);
                setLoaded(true);
              }}
              onError={() => {
                setLoaded(false);
                setAttempt((n) => n + 1);
              }}
            />
            {guide && loaded && subject && aligned && <JointGuide descriptor={subject} />}
          </div>
          {large && (guide || focusPerson) && loaded && imageFrame && !aligned && (
            <span className="frame-warning">
              Image proportions changed. Showing the full picture.
            </span>
          )}
          {onInspect && (
            <button
              type="button"
              className="inspect-picture"
              onClick={onInspect}
              aria-label={`Compare ${reference.title}`}
              title="Compare with mannequin"
            >
              <Icon name="expand" />
            </button>
          )}
        </>
      )}
    </div>
  );
}

interface ReferenceCardProps {
  reference: DisplayReference;
  pinned: boolean;
  onTogglePin: (reference: ReferenceImage) => void;
  onInspect?: () => void;
}

export function PinButton({
  reference,
  pinned,
  onTogglePin,
}: {
  reference: DisplayReference;
  pinned: boolean;
  onTogglePin: (reference: ReferenceImage) => void;
}) {
  function toggle() {
    // Do not persist query scores, image frames or detector data in drafts.
    const { detail: _detail, ...source } = reference;
    onTogglePin(source);
  }
  return (
    <button
      className="pin-button"
      type="button"
      aria-pressed={pinned}
      title={(pinned ? "Unpin " : "Pin ") + reference.title}
      onClick={toggle}
    >
      <Icon name={pinned ? "pinFilled" : "pin"} />
      <span>{pinned ? "Pinned" : "Pin"}</span>
    </button>
  );
}

export function ReferenceCard({ reference, pinned, onTogglePin, onInspect }: ReferenceCardProps) {
  const score = /^(\d{1,3})% pose similarity/.exec(reference.matchReason)?.[1];
  const mirrored = Boolean(reference.detail?.score.mirrored);
  return (
    <article className="inspiration-card" data-pinned={pinned}>
      <ReferencePicture
        key={reference.id}
        reference={reference}
        focusPerson={canFramePreview(reference.detail?.subject)}
        flipped={mirrored}
        {...(onInspect ? { onInspect } : {})}
      />
      <div className="inspiration-copy">
        <div className="match-line">
          {score ? (
            <div className="match-feedback">
              <span className="match-value" aria-hidden="true">
                {score}%
                {mirrored && (
                  <>
                    <Icon name="mirror" /> Flipped
                  </>
                )}
              </span>
              <span className="sr-only">{reference.matchReason}</span>
              <progress
                className="match-meter"
                value={score}
                max="100"
                aria-label={`${score}% pose match`}
              />
            </div>
          ) : (
            <span className="match-reason">{reference.matchReason}</span>
          )}
          <PinButton reference={reference} pinned={pinned} onTogglePin={onTogglePin} />
        </div>
        <h3 title={reference.title}>{reference.title}</h3>
        <ReferenceCredit reference={reference} />
      </div>
    </article>
  );
}
