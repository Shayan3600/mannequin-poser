import {
  axisIndexes,
  type JointId,
  jointDefinitions,
  jointIds,
  type PoseFrame,
} from "../model/poseTypes";

interface JointControlsProps {
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  onStartEdit: () => void;
  onUpdateJoint: (jointId: JointId, value: number) => void;
  onCommitEdit: () => void;
}

export function JointControls({
  frame,
  selectedJoint,
  onSelectJoint,
  onStartEdit,
  onUpdateJoint,
  onCommitEdit,
}: JointControlsProps) {
  const definition = jointDefinitions[selectedJoint];
  const value = Math.round(frame.joints[selectedJoint][axisIndexes[definition.axis]] ?? 0);

  const resetJoint = () => {
    onStartEdit();
    onUpdateJoint(selectedJoint, 0);
    onCommitEdit();
  };

  return (
    <section className="joint-controls" aria-labelledby="joint-controls-title">
      <div className="joint-controls-heading">
        <div>
          <p className="eyebrow">Fine tune</p>
          <h3 id="joint-controls-title">Joint controls</h3>
        </div>
        <button type="button" className="text-button" onClick={resetJoint} disabled={value === 0}>
          Reset
        </button>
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

      <label className="joint-slider">
        <span>{definition.controlLabel}</span>
        <output>{value}°</output>
        <input
          type="range"
          min={definition.min}
          max={definition.max}
          value={value}
          aria-label={`${definition.controlLabel} for ${definition.label}`}
          aria-valuetext={`${value} degrees`}
          onFocus={onStartEdit}
          onPointerDown={onStartEdit}
          onChange={(event) => onUpdateJoint(selectedJoint, event.currentTarget.valueAsNumber)}
          onBlur={onCommitEdit}
          onPointerUp={onCommitEdit}
        />
        <small>
          {definition.min}° <span>{definition.label}</span> {definition.max}°
        </small>
      </label>

      <p className="control-summary" aria-live="polite">
        {definition.label}: {value} degrees.
      </p>
    </section>
  );
}
