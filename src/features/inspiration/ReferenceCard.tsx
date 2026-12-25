import type { ReferenceImage } from "./referenceTypes";

const sourceNames = {
  met: "The Met",
  pexels: "Pexels",
  wikimedia: "Wikimedia Commons",
  archived: "original site",
  "open-images": "Flickr",
};

interface ReferenceCardProps {
  reference: ReferenceImage;
  pinned: boolean;
  onTogglePin: (reference: ReferenceImage) => void;
}

export function ReferenceCard({ reference, pinned, onTogglePin }: ReferenceCardProps) {
  const sourceName = reference.source === "local" ? "source" : sourceNames[reference.source];
  const poseScore = readPoseScore(reference.matchReason);
  return (
    <article className="inspiration-card">
      <div className="reference-image-wrap">
        <img
          src={reference.thumbnailUrl}
          alt={reference.alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(event) => {
            if (event.currentTarget.src !== reference.imageUrl) {
              event.currentTarget.src = reference.imageUrl;
            }
          }}
        />
        <button
          className="pin-button"
          type="button"
          aria-pressed={pinned}
          onClick={() => onTogglePin(reference)}
        >
          {pinned ? "Pinned" : "Pin"}
        </button>
      </div>
      <div className="inspiration-copy">
        <h3>{reference.title}</h3>
        {reference.artwork && (
          <p className="artwork-details">
            {[reference.artwork.objectName, reference.artwork.objectDate, reference.artwork.medium]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        <div className="match-feedback">
          <p className="match-reason">{reference.matchReason}</p>
          {poseScore === null ? null : (
            <progress
              className="match-meter"
              value={poseScore}
              max="100"
              aria-label={`${poseScore}% pose match`}
            />
          )}
        </div>
        <p className="reference-credit">
          {reference.creatorUrl ? (
            <a href={reference.creatorUrl} target="_blank" rel="noreferrer">
              {reference.creator}
            </a>
          ) : (
            reference.creator
          )}
          {" · "}
          {reference.licenseUrl ? (
            <a href={reference.licenseUrl} target="_blank" rel="noreferrer">
              {reference.licenseName}
            </a>
          ) : (
            reference.licenseName
          )}
        </p>
        {reference.landingUrl ? (
          <a className="source-link" href={reference.landingUrl} target="_blank" rel="noreferrer">
            View on {sourceName}
          </a>
        ) : (
          <span className="source-link">Private to this browser tab</span>
        )}
      </div>
    </article>
  );
}

function readPoseScore(matchReason: string): number | null {
  const match = /^(\d{1,3})% pose similarity/.exec(matchReason);
  if (!match?.[1]) return null;
  return Math.min(100, Math.max(0, Number(match[1])));
}
