import type { ReferenceImage } from "./referenceTypes";

interface ReferenceCardProps {
  reference: ReferenceImage;
  pinned: boolean;
  onTogglePin: (reference: ReferenceImage) => void;
}

export function ReferenceCard({ reference, pinned, onTogglePin }: ReferenceCardProps) {
  const sourceName = reference.source === "pexels" ? "Pexels" : "Openverse";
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
        <p className="match-reason">{reference.matchReason}</p>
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
