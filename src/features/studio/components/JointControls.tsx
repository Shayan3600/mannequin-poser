import type { CSSProperties } from "react";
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
              {label}
            </button>
          );
        })}
      </fieldset>
      <label className="height-control">
        Hip height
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
        {jointOrder.map((jointId) => (
          <button
            type="button"
            key={jointId}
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
            <label className="joint-slider" key={axis}>
              <span>{controlLabel}</span>
              <output>{value}°</output>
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
            </label>
          );
        })}
      </div>
    </section>
  );
}
