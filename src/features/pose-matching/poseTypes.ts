export const CANONICAL_POSE_SCHEMA_VERSION = 1 as const;
export const POSE_DESCRIPTOR_VERSION = "pose-2d-v2" as const;
// Left/right elbows, left/right knees, left/right thighs relative to the torso.
export const POSE_ARTICULATION_LENGTH = 6;

export const canonicalJointIds = [
  "head",
  "leftShoulder",
  "rightShoulder",
  "leftElbow",
  "rightElbow",
  "leftWrist",
  "rightWrist",
  "leftHip",
  "rightHip",
  "leftKnee",
  "rightKnee",
  "leftAnkle",
  "rightAnkle",
] as const;

export type CanonicalJointId = (typeof canonicalJointIds)[number];

export interface PoseLandmark2D {
  x: number;
  y: number;
  visibility: number;
}

export interface CanonicalPose2D {
  schemaVersion: typeof CANONICAL_POSE_SCHEMA_VERSION;
  joints: Partial<Record<CanonicalJointId, PoseLandmark2D>>;
  articulation?: readonly (number | null)[];
}

export interface PoseDescriptor {
  version: typeof POSE_DESCRIPTOR_VERSION;
  /** Only an authored rig has known rotations, including joints behind the figure. */
  source?: "mannequin";
  /** Original source coordinates of the hip center and one torso unit on each axis. */
  imageFrame?: readonly [number, number, number, number];
  coordinates: readonly number[];
  visibility: readonly number[];
  articulation?: readonly (number | null)[];
}

export interface PoseMatchScore {
  similarity: number;
  distance: number;
  coverage: number;
  confidence: number;
  comparedJoints: number;
}

export interface PoseSimilarityScore extends PoseMatchScore {
  mirrored: boolean;
}

export type PoseMatchingErrorCode =
  | "unsupported_version"
  | "invalid_landmark"
  | "missing_anchor"
  | "degenerate_pose"
  | "invalid_descriptor"
  | "no_comparable_joints";

export class PoseMatchingError extends Error {
  readonly code: PoseMatchingErrorCode;

  constructor(code: PoseMatchingErrorCode, message: string) {
    super(message);
    this.name = "PoseMatchingError";
    this.code = code;
  }
}
