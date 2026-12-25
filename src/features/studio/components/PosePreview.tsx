import { type CanonicalPose2D, canonicalJointIds } from "../../pose-matching";

// The same screen-space landmarks that the matcher sees, including any crop.
export function PosePreview({ pose }: { pose: CanonicalPose2D }) {
  const { joints } = pose;
  const points = canonicalJointIds.flatMap((id) => {
    const point = joints[id];
    return point?.visibility ? [{ id, x: point.x * 100, y: point.y * 100 }] : [];
  });
  if (points.length < 2) return null;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const width = Math.max(...xs) - x;
  const height = Math.max(...ys) - y;
  const unit = Math.max(width, height, 1) / 36;
  const pad = unit * 4;
  const chains = [
    ["leftWrist", "leftElbow", "leftShoulder", "rightShoulder", "rightElbow", "rightWrist"],
    ["leftAnkle", "leftKnee", "leftHip", "rightHip", "rightKnee", "rightAnkle"],
    ["leftHip", "leftShoulder", "head", "rightShoulder", "rightHip"],
  ] as const;
  return (
    <svg
      viewBox={`${x - pad} ${y - pad} ${width + 2 * pad} ${height + 2 * pad}`}
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth={unit}
    >
      {chains.map((chain) =>
        chain.map((id, i) => {
          const next = chain[i + 1];
          const a = joints[id];
          const b = next && joints[next];
          if (!a?.visibility || !b?.visibility) return null;
          return <line key={id} x1={a.x * 100} y1={a.y * 100} x2={b.x * 100} y2={b.y * 100} />;
        }),
      )}
      {points.map(({ id, x, y }) => (
        <circle
          key={id}
          cx={x}
          cy={y}
          r={id === "head" ? 2.6 * unit : unit}
          fill={id === "head" ? "currentColor" : "white"}
        />
      ))}
    </svg>
  );
}
