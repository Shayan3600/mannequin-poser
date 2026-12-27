import { posePresets } from "../model/posePresets";
import type { PosePresetId } from "../model/poseTypes";

import { Icon } from "./Icon";

// Draw the presets at the same scale, using a profile view for the bent legs.
const gestures = {
  stride: {
    head: [32, 10],
    trunk: "M24 19Q32 15 40 19L34 33H24Z M23 35H35L36 42L29 45L22 41Z",
    arms: "M25 20 18 33 10 40 M39 20 44 32 52 37",
    legs: "M26 44 20 56 10 68 M33 44 42 55 47 68",
    feet: "M10 68l5 3 M47 69l5 1",
  },
  sprint: {
    head: [39, 13],
    trunk: "M28 19Q34 18 42 24L32 37L22 32Z M21 34L31 39L29 45L19 44L16 40Z",
    arms: "M29 21 16 25 6 36 M38 24 46 34 55 24",
    legs: "M20 43 16 55 5 48 M27 44 43 43 46 60",
    feet: "M5 48l-2 4 M46 61l6 2",
  },
  balance: {
    head: [31, 9],
    trunk: "M22 18Q31 15 40 18L36 33H25Z M25 35H36L38 42L31 44L23 41Z",
    arms: "M22 20 12 22 3 24 M40 20 49 21 57 22",
    legs: "M26 44 16 39 14 54 M34 44 32 57 30 69",
    feet: "M13 54l-4 1 M30 70l5 1",
  },
  squat: {
    head: [39, 23],
    trunk: "M26 28Q34 28 41 35L28 46L18 40Z M17 42L27 47L26 53L16 54L12 49Z",
    arms: "M29 30 42 31 54 31 M37 35 47 36 56 36",
    legs: "M16 53 31 51 26 67 M23 53 43 51 36 68",
    feet: "M26 68l5 1 M36 69l6 1",
  },
  overhead: {
    head: [30, 18],
    trunk: "M22 26Q30 22 38 26L35 38H25Z M25 40H35L37 46L30 49L23 46Z",
    arms: "M21 26 16 15 11 4 M39 26 44 15 49 4",
    legs: "M26 48 21 58 17 69 M34 48 39 58 43 69",
    feet: "M17 70l-4 1 M43 70l4 1",
  },
  neutral: {
    head: [30, 9],
    trunk: "M21 18 Q30 14 39 18 L35 32 H25Z M25 34H35L37 41L30 44L23 41Z",
    arms: "M20 20 17 32 16 44 M40 20 43 32 44 44",
    legs: "M25 43 24 56 23 69 M35 43 36 56 37 69",
    feet: "M23 70l-4 1 M37 70l4 1",
  },
  contrapposto: {
    head: [32, 9],
    trunk: "M21 19Q29 14 39 16L37 30L26 33Z M26 34L36 33L39 41L32 44L24 42Z",
    arms: "M20 21 15 34 21 41 M41 18 44 30 42 43",
    legs: "M26 44 20 55 16 68 M36 43 35 56 36 69",
    feet: "M16 69l-4 1 M36 70l4 1",
  },
  seated: {
    head: [23, 16],
    trunk: "M14 24 Q22 20 29 24 L26 38H16Z M16 40H26L28 47L19 49L14 47Z",
    arms: "M26 25 31 35 42 41 M14 26 15 37 27 43",
    legs: "M24 47 42 48 44 67 M18 49 35 52 32 69",
    feet: "M44 68l5 1 M32 70l5 1",
  },
  reaching: {
    head: [33, 14],
    trunk: "M21 19Q31 19 38 24L29 35L20 31Z M20 33L29 37L29 44L21 44L16 39Z",
    arms: "M21 18 19 10 13 3 M39 26 44 36 52 43",
    legs: "M19 42 15 55 11 68 M27 45 33 56 41 69",
    feet: "M11 69l-4 1 M41 70l5 1",
  },
} as const;

interface PoseLibraryProps {
  selectedPose: PosePresetId | null;
  onSelectPose: (pose: PosePresetId) => void;
}

export function PoseLibrary({ selectedPose, onSelectPose }: PoseLibraryProps) {
  return (
    <aside className="panel pose-library" aria-labelledby="pose-library-title">
      <div className="panel-heading">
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
            title={pose.description}
          >
            {pose.id === selectedPose && <Icon name="check" />}
            <PoseGlyph poseId={pose.id} />
            <span>
              <strong>{pose.label}</strong>
              <small className="sr-only">{pose.description}</small>
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}

function PoseGlyph({ poseId }: { poseId: PosePresetId }) {
  const { head, trunk, arms, legs, feet } = gestures[poseId];
  return (
    <span className="pose-card-figure" aria-hidden="true">
      <svg
        viewBox="0 0 60 76"
        focusable="false"
        fill="currentColor"
        style={{ transform: poseId === "reaching" ? "scaleX(-1)" : undefined }}
      >
        <title>{poseId} pose gesture preview</title>
        <ellipse cx={head[0]} cy={head[1]} rx="5.2" ry="6" />
        <path d={trunk} />
        <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={arms} strokeWidth="4.7" />
          <path d={legs} strokeWidth="6" />
          <path d={feet} strokeWidth="4" />
        </g>
      </svg>
    </span>
  );
}
