import {
  axisIndexes,
  type JointId,
  jointDefinitions,
  jointIds,
  type PoseFrame,
  type RotationAxis,
} from "../model/poseTypes";

interface JointControlsProps {
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  onStartEdit: () => void;
  onUpdateJoint: (jointId: JointId, value: number, axis: RotationAxis) => void;
  onReset: () => void;
  onMirror: () => void;
  onCommitEdit: () => void;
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

  return (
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
            disabled={rotation.every((angle) => angle === 0)}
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

      <div className="joint-sliders">
        {definition.controls.map(({ axis, controlLabel, min, max }) => {
          const value = Math.round(rotation[axisIndexes[axis]]);
          return (
            <label className="joint-slider" key={axis}>
              <span>{controlLabel}</span>
              <output>{value}°</output>
              <input
                type="range"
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
  );
}
