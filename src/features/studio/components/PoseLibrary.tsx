import type { PosePreset } from "../studioData";
import { posePresets } from "../studioData";

interface PoseLibraryProps {
  selectedPose: PosePreset;
  onSelectPose: (pose: PosePreset) => void;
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
            key={pose}
            aria-pressed={pose === selectedPose}
            onClick={() => onSelectPose(pose)}
          >
            <span className="pose-card-figure" aria-hidden="true" />
            <span>{pose}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
