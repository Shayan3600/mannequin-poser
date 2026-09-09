import { posePresets } from "../model/posePresets";
import type { PosePresetId } from "../model/poseTypes";

interface PoseLibraryProps {
  selectedPose: PosePresetId | null;
  onSelectPose: (pose: PosePresetId) => void;
}

export function PoseLibrary({ selectedPose, onSelectPose }: PoseLibraryProps) {
  return (
    <aside className="panel pose-library" aria-labelledby="pose-library-title">
      <div className="panel-heading">
        <p className="eyebrow">Starting points</p>
        <h2 id="pose-library-title">Pose Library</h2>
      </div>

      <div className="pose-list">
        {posePresets.map((pose) => (
          <button
            className="pose-card"
            type="button"
            key={pose.id}
            aria-pressed={pose.id === selectedPose}
            onClick={() => onSelectPose(pose.id)}
          >
            <span className="pose-card-figure" aria-hidden="true" />
            <span>
              <strong>{pose.label}</strong>
              <small>{pose.description}</small>
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
