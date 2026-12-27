import { type CSSProperties, useState } from "react";
import {
  axisIndexes,
  type JointId,
  jointDefinitions,
  type PoseFrame,
  type RotationAxis,
  type Side,
} from "../model/poseTypes";
import { isLocked, legLength, maximumHeight, minHeight, sides } from "../model/stance";

import { Icon } from "./Icon";

interface EditProps {
  frame: PoseFrame;
  onStartEdit: () => void;
  onCommitEdit: () => void;
}

interface StanceControlsProps extends EditProps {
  onToggleFoot: (side: Side) => void;
  onHeight: (height: number) => void;
}

export function StanceControls({
  frame,
  onStartEdit,
  onCommitEdit,
  onToggleFoot,
  onHeight,
}: StanceControlsProps) {
  const height = Math.round((legLength + frame.rootHeight) * 1000);
  const heightMax = Math.round(maximumHeight(frame) * 1000);

  return (
    <div className="stance-bar">
      <fieldset className="foot-locks" aria-label="Plant feet on the floor">
        {sides.map((side) => {
          const active = frame.footLocks?.[side] ?? false;
          const label = side === "left" ? "Left foot" : "Right foot";
          return (
            <button
              type="button"
              key={side}
              aria-pressed={active}
              aria-label={`Lock ${label.toLowerCase()}`}
              title={
                active
                  ? `Unlock ${label.toLowerCase()} to move it`
                  : `Plant ${label.toLowerCase()} on the floor`
              }
              onClick={() => onToggleFoot(side)}
            >
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <rect x="4" y="9" width="12" height="9" rx="2" />
                <path d={active ? "M6 9V6a4 4 0 0 1 8 0v3" : "M6 9V6a4 4 0 0 1 8 0"} />
                <path d="M10 12v3" />
              </svg>
              <span>{label}</span>
              <span aria-hidden="true" className="foot-letter">
                {label.slice(0, 1)}
              </span>
            </button>
          );
        })}
      </fieldset>
      <label className="height-control">
        <span className="hip-label">Hip height</span>
        <span className="hip-short" aria-hidden="true">
          Hips
        </span>
        <input
          type="range"
          aria-label="Hip height"
          style={
            {
              "--fill": `${(100 * (height - minHeight * 1000)) / Math.max(1, heightMax - minHeight * 1000)}%`,
            } as CSSProperties
          }
          min={minHeight * 1000}
          max={heightMax}
          value={height}
          disabled={heightMax <= minHeight * 1000}
          aria-valuetext={`${Math.round(height / (10 * legLength))}% of standing height`}
          onPointerDown={onStartEdit}
          onChange={(event) => onHeight(event.currentTarget.valueAsNumber / 1000)}
          onBlur={onCommitEdit}
          onKeyUp={onCommitEdit}
          onPointerUp={onCommitEdit}
          onPointerCancel={onCommitEdit}
        />
        <output>{Math.round(height / (10 * legLength))}%</output>
      </label>
    </div>
  );
}

interface JointControlsProps extends EditProps {
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  onUpdateJoint: (jointId: JointId, value: number, axis: RotationAxis) => void;
  onReset: () => void;
  onMirror: () => void;
}

const jointOrder = [
  "torso",
  "neck",
  "leftShoulder",
  "rightShoulder",
  "leftElbow",
  "rightElbow",
  "leftHip",
  "rightHip",
  "leftKnee",
  "rightKnee",
] as const;

// The locator follows the rig's own left and right controls in front view.
// The key names remain available to assistive technology at every size.
const jointMap: Record<JointId, [number, number]> = {
  neck: [40, 15],
  torso: [40, 72],
  leftShoulder: [24, 42],
  rightShoulder: [56, 42],
  leftElbow: [15, 76],
  rightElbow: [65, 76],
  leftHip: [30, 99],
  rightHip: [50, 99],
  leftKnee: [27, 135],
  rightKnee: [53, 135],
};

function JointLocator({ joint }: { joint: JointId }) {
  const [x, y] = jointMap[joint];
  return (
    <svg className="joint-locator" viewBox="0 0 80 176" fill="currentColor" aria-hidden="true">
      <ellipse cx="40" cy="15" rx="10" ry="13" />
      <path d="M37 25h6v12h-6zM24 37Q40 31 56 37L55 54L49 77Q40 81 31 77L25 54Z M31 81Q40 84 49 81L55 97L40 107L25 97Z" />
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M25 41L15 76L8 108M55 41L65 76L72 108" strokeWidth="8" />
        <path d="M30 98L27 135L24 166 M50 98L53 135L56 166" strokeWidth="11" />
        <path d="M24 169L18 171M56 169L62 171" strokeWidth="7" />
      </g>
      {Object.entries(jointMap).map(([id, [cx, cy]]) => (
        <circle
          key={id}
          cx={cx}
          cy={cy}
          r="3.7"
          fill="white"
          stroke="var(--locator-ink)"
          strokeWidth="1.6"
        />
      ))}
      <circle cx={x} cy={y} r="12" fill="var(--color-accent)" opacity=".16" />
      <circle cx={x} cy={y} r="6.8" fill="var(--color-accent)" stroke="white" strokeWidth="2" />
    </svg>
  );
}

// Keep a partial negative number local. One accepted value is one undo step.
function AngleField({
  label,
  value,
  min,
  max,
  disabled,
  accept,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  accept: (angle: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="joint-angle">
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        aria-label={`${label} in degrees`}
        title={`Enter ${min}° to ${max}°`}
        value={draft ?? value}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={(event) => {
          const angle = event.currentTarget.valueAsNumber;
          setDraft(null);
          if (draft === null || !Number.isFinite(angle)) return;
          const next = Math.max(min, Math.min(max, Math.round(angle)));
          if (next !== value) accept(next);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.currentTarget.value = String(value);
            setDraft(null);
            event.currentTarget.blur();
          } else if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      <span aria-hidden="true">°</span>
    </span>
  );
}

export function JointControls({
  frame,
  selectedJoint,
  onSelectJoint,
  onStartEdit,
  onUpdateJoint,
  onCommitEdit,
  onReset,
  onMirror,
}: JointControlsProps) {
  const definition = jointDefinitions[selectedJoint];
  const rotation = frame.joints[selectedJoint];
  const locked = isLocked(frame, selectedJoint);

  return (
    <section className="joint-controls" aria-labelledby="joint-controls-title">
      <div className="panel-heading">
        <h2 id="joint-controls-title">Joints</h2>
        <button type="button" className="text-button" onClick={onMirror}>
          <Icon name="mirror" /> Mirror pose
        </button>
      </div>
      <fieldset className="joint-picker">
        <legend className="sr-only">Choose a body part</legend>
        <JointLocator joint={selectedJoint} />
        {jointOrder.map((jointId) => (
          <button
            type="button"
            key={jointId}
            data-joint={jointId}
            aria-pressed={jointId === selectedJoint}
            onClick={() => onSelectJoint(jointId)}
          >
            {jointDefinitions[jointId].label}
          </button>
        ))}
      </fieldset>

      <div className="joint-controls-heading">
        <h3>{definition.label}</h3>
        <button
          type="button"
          className="text-button"
          onClick={onReset}
          disabled={locked || rotation.every((angle) => angle === 0)}
        >
          <Icon name="reset" /> Reset joint
        </button>
      </div>
      {locked && (
        <p className="lock-note">
          Unlock the {selectedJoint.startsWith("left") ? "left" : "right"} foot to edit this leg.
          Adjust hip height to bend the knees with feet planted.
        </p>
      )}
      <div className="joint-sliders">
        {definition.controls.map(({ axis, controlLabel, min, max }) => {
          const value = Math.round(rotation[axisIndexes[axis]]);
          return (
            <div className="joint-slider" key={selectedJoint + axis}>
              <span>{controlLabel}</span>
              <AngleField
                value={value}
                min={min}
                max={max}
                disabled={locked}
                label={`${controlLabel} for ${definition.label}`}
                accept={(angle) => {
                  onStartEdit();
                  onUpdateJoint(selectedJoint, angle, axis);
                  onCommitEdit();
                }}
              />
              <input
                type="range"
                disabled={locked}
                min={min}
                max={max}
                value={value}
                aria-label={`${controlLabel} for ${definition.label}`}
                aria-valuetext={`${value} degrees`}
                title={`${min}° to ${max}°`}
                style={{ "--fill": `${(100 * (value - min)) / (max - min)}%` } as CSSProperties}
                onFocus={onStartEdit}
                onPointerDown={onStartEdit}
                onChange={(event) =>
                  onUpdateJoint(selectedJoint, event.currentTarget.valueAsNumber, axis)
                }
                onBlur={onCommitEdit}
                onPointerUp={onCommitEdit}
                onPointerCancel={onCommitEdit}
                onKeyUp={onCommitEdit}
              />
              <small className="sr-only">
                {min}° <span>{max}°</span>
              </small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
