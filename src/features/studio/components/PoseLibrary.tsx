import { posePresets } from "../model/posePresets";
import type { PosePresetId } from "../model/poseTypes";

type GlyphPoint = readonly [number, number];

interface PoseGlyphDefinition {
  head: GlyphPoint;
  shoulders: readonly [GlyphPoint, GlyphPoint];
  hips: readonly [GlyphPoint, GlyphPoint];
  leftArm: readonly [GlyphPoint, GlyphPoint, GlyphPoint];
  rightArm: readonly [GlyphPoint, GlyphPoint, GlyphPoint];
  leftLeg: readonly [GlyphPoint, GlyphPoint, GlyphPoint];
  rightLeg: readonly [GlyphPoint, GlyphPoint, GlyphPoint];
}

const poseGlyphs: Record<PosePresetId, PoseGlyphDefinition> = {
  neutral: {
    head: [28, 10],
    shoulders: [
      [20, 23],
      [36, 23],
    ],
    hips: [
      [23, 41],
      [33, 41],
    ],
    leftArm: [
      [20, 23],
      [17, 38],
      [16, 53],
    ],
    rightArm: [
      [36, 23],
      [39, 38],
      [40, 53],
    ],
    leftLeg: [
      [23, 41],
      [23, 56],
      [21, 69],
    ],
    rightLeg: [
      [33, 41],
      [33, 56],
      [35, 69],
    ],
  },
  contrapposto: {
    head: [29, 10],
    shoulders: [
      [19, 25],
      [37, 21],
    ],
    hips: [
      [23, 42],
      [34, 39],
    ],
    leftArm: [
      [19, 25],
      [15, 39],
      [19, 51],
    ],
    rightArm: [
      [37, 21],
      [41, 35],
      [38, 49],
    ],
    leftLeg: [
      [23, 42],
      [20, 57],
      [17, 69],
    ],
    rightLeg: [
      [34, 39],
      [38, 54],
      [40, 68],
    ],
  },
  seated: {
    head: [28, 10],
    shoulders: [
      [20, 23],
      [36, 23],
    ],
    hips: [
      [23, 41],
      [33, 41],
    ],
    leftArm: [
      [20, 23],
      [17, 36],
      [23, 45],
    ],
    rightArm: [
      [36, 23],
      [39, 36],
      [33, 45],
    ],
    leftLeg: [
      [23, 41],
      [12, 50],
      [14, 68],
    ],
    rightLeg: [
      [33, 41],
      [44, 50],
      [42, 68],
    ],
  },
  reaching: {
    head: [28, 12],
    shoulders: [
      [19, 25],
      [36, 23],
    ],
    hips: [
      [23, 42],
      [34, 41],
    ],
    leftArm: [
      [19, 25],
      [11, 15],
      [5, 5],
    ],
    rightArm: [
      [36, 23],
      [44, 36],
      [50, 50],
    ],
    leftLeg: [
      [23, 42],
      [18, 56],
      [12, 68],
    ],
    rightLeg: [
      [34, 41],
      [37, 56],
      [43, 68],
    ],
  },
};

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
        <p className="panel-intro">Pick a gesture. Make it yours.</p>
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
            <PoseGlyph poseId={pose.id} />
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

function PoseGlyph({ poseId }: { poseId: PosePresetId }) {
  const pose = poseGlyphs[poseId];
  const segments = [
    ["shoulders", pose.shoulders],
    ["spine", [midpoint(pose.shoulders), midpoint(pose.hips)] as const],
    ["hips", pose.hips],
    ["left-arm", pose.leftArm],
    ["right-arm", pose.rightArm],
    ["left-leg", pose.leftLeg],
    ["right-leg", pose.rightLeg],
  ] as const;

  return (
    <span className="pose-card-figure" aria-hidden="true">
      <svg viewBox="0 0 56 74" focusable="false">
        <title>{poseId} pose gesture preview</title>
        <circle cx={pose.head[0]} cy={pose.head[1]} r="4.5" />
        {segments.map(([segmentId, points]) => (
          <polyline key={segmentId} points={points.map((point) => point.join(",")).join(" ")} />
        ))}
      </svg>
    </span>
  );
}

function midpoint(points: readonly [GlyphPoint, GlyphPoint]): GlyphPoint {
  return [(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2];
}
