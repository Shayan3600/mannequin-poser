import { useEffect, useRef, useState } from "react";
import { Icon } from "../studio/components/Icon";
import type { DisplayReference } from "./catalogEngine";
import { PinButton, ReferenceCredit, ReferencePicture } from "./ReferenceCard";
import type { ReferenceImage } from "./referenceTypes";

export interface Comparison {
  references: DisplayReference[];
  index: number;
  still: string | undefined;
  poseLabel: string;
}

interface Props {
  comparison: Comparison;
  pinnedIds: Set<string>;
  onClose: () => void;
  onTogglePin: (reference: ReferenceImage) => void;
}

export function ReferenceStudy({ comparison, pinnedIds, onClose, onTogglePin }: Props) {
  const { references, still, poseLabel } = comparison;
  const [index, setIndex] = useState(comparison.index);
  const [original, setOriginal] = useState(false);
  const [guides, setGuides] = useState(false);
  const [solo, setSolo] = useState(false);
  const [focusPerson, setFocusPerson] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = references[index];
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  if (!active) return null;
  const detail = active.detail;
  const mirrored = Boolean(detail?.score.mirrored);
  const hasGuide = Boolean(detail?.subject.imageFrame);
  function step(delta: number) {
    setIndex((current) => (current + delta + references.length) % references.length);
    setOriginal(false);
  }
  return (
    <dialog
      className="reference-study"
      aria-label="Compare reference"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          step(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div className="study-body">
        <div className="study-header">
          <h2>Compare</h2>
          <div className="study-navigation">
            <button
              type="button"
              aria-label="Previous reference"
              onClick={() => step(-1)}
              disabled={references.length < 2}
            >
              <Icon name="prev" />
            </button>
            <span aria-live="polite">
              {index + 1} / {references.length}
            </span>
            <button
              type="button"
              aria-label="Next reference"
              onClick={() => step(1)}
              disabled={references.length < 2}
            >
              <Icon name="next" />
            </button>
          </div>
          <button
            className="close-study"
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="study-frames" data-solo={!still || solo}>
          {still && !solo && (
            <div className="study-model">
              <img src={still} alt={`${poseLabel} mannequin at the selected camera angle`} />
            </div>
          )}
          <ReferencePicture
            key={active.id}
            large
            reference={active}
            flipped={mirrored ? !original : original}
            guide={guides && hasGuide}
            focusPerson={focusPerson && hasGuide}
          />
        </div>
        <div className="study-controls">
          {still && (
            <button type="button" aria-pressed={solo} onClick={() => setSolo((v) => !v)}>
              <Icon name="expand" />
              Image only
            </button>
          )}
          {hasGuide && (
            <button
              type="button"
              aria-pressed={focusPerson}
              onClick={() => setFocusPerson((v) => !v)}
            >
              <Icon name="center" />
              Frame person
            </button>
          )}
          {hasGuide && (
            <button type="button" aria-pressed={guides} onClick={() => setGuides((v) => !v)}>
              <Icon name="joints" />
              Joint guide
            </button>
          )}
          <button
            type="button"
            aria-pressed={mirrored ? !original : original}
            onClick={() => setOriginal((v) => !v)}
          >
            <Icon name="mirror" />
            Flip
          </button>
          <PinButton
            reference={active}
            pinned={pinnedIds.has(active.id)}
            onTogglePin={onTogglePin}
          />
        </div>
        <div className="study-info">
          <div>
            <h3>{active.title}</h3>
            <ReferenceCredit reference={active} />
          </div>
          <div className="study-evidence">
            <strong>
              {active.matchReason.split(" · ")[0]}
              {mirrored
                ? original
                  ? " · Original orientation"
                  : " · Flipped to match"
                : original
                  ? " · Flipped"
                  : ""}
            </strong>
            {detail && (
              <p>
                {detail.score.comparedJoints} of 13 joints compared
                {detail.multiple ? " · Closest person in the image" : ""}. Similarity measures shape
                and viewing angle.
              </p>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
