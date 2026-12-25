import {
  axisIndexes,
  type JointId,
  jointDefinitions,
  jointIds,
  type PoseFrame,
  type RotationAxis,
  type Side,
} from "../model/poseTypes";
import { isLocked, legLength, maximumHeight, minHeight, sides } from "../model/stance";

interface JointControlsProps {
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  onStartEdit: () => void;
  onUpdateJoint: (jointId: JointId, value: number, axis: RotationAxis) => void;
  onReset: () => void;
  onMirror: () => void;
  onCommitEdit: () => void;
  onToggleFoot: (side: Side) => void;
  onHeight: (height: number) => void;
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
  onToggleFoot,
  onHeight,
}: JointControlsProps) {
  const definition = jointDefinitions[selectedJoint];
  const rotation = frame.joints[selectedJoint];
  const locked = isLocked(frame, selectedJoint);
  const height = Math.round((legLength + frame.rootHeight) * 1000);
  const heightMax = Math.round(maximumHeight(frame) * 1000);

  return (
    <>
      <div className="stance-bar">
        <div className="foot-locks">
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
        </div>
        <label className="height-control">
          Hip height
          <input
            type="range"
            aria-label="Hip height"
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
      <section className="joint-controls" aria-labelledby="joint-controls-title">
        <div className="joint-controls-heading">
          <div>
            <p className="eyebrow">Fine tune</p>
            <h3 id="joint-controls-title">{definition.label}</h3>
          </div>
          <div className="joint-actions">
            <button type="button" className="text-button" onClick={onMirror}>
              Mirror pose
            </button>
            <button
              type="button"
              className="text-button"
              onClick={onReset}
              disabled={locked || rotation.every((angle) => angle === 0)}
            >
              Reset joint
            </button>
          </div>
        </div>

        <fieldset className="joint-picker">
          <legend className="sr-only">Choose a body part</legend>
          {jointIds.map((jointId) => (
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
                <small>
                  {min}° <span>{max}°</span>
                </small>
              </label>
            );
          })}
        </div>
      </section>
    </>
  );
}
