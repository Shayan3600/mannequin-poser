import {
  CANONICAL_POSE_SCHEMA_VERSION,
  type CanonicalJointId,
  type CanonicalPose2D,
  createPoseDescriptor,
  type PoseDescriptor,
  type PoseLandmark2D,
  PoseMatchingError,
} from "../pose-matching";

export interface MediaPipePoseLandmark {
  x: number;
  y: number;
  visibility: number;
}

type WorldLandmark = { x: number; y: number; z: number };

export const mediaPipeLandmarkIndices = {
  nose: 0,
  leftEye: 2,
  rightEye: 5,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const;

const MIN_HEAD_PAIR_VISIBILITY = 0.5;

const directJointIndices: Readonly<Partial<Record<CanonicalJointId, number>>> = {
  leftShoulder: mediaPipeLandmarkIndices.leftShoulder,
  rightShoulder: mediaPipeLandmarkIndices.rightShoulder,
  leftElbow: mediaPipeLandmarkIndices.leftElbow,
  rightElbow: mediaPipeLandmarkIndices.rightElbow,
  leftWrist: mediaPipeLandmarkIndices.leftWrist,
  rightWrist: mediaPipeLandmarkIndices.rightWrist,
  leftHip: mediaPipeLandmarkIndices.leftHip,
  rightHip: mediaPipeLandmarkIndices.rightHip,
  leftKnee: mediaPipeLandmarkIndices.leftKnee,
  rightKnee: mediaPipeLandmarkIndices.rightKnee,
  leftAnkle: mediaPipeLandmarkIndices.leftAnkle,
  rightAnkle: mediaPipeLandmarkIndices.rightAnkle,
};

export function mapMediaPipeLandmarksToCanonicalPose(
  landmarks: readonly MediaPipePoseLandmark[],
  imageAspectRatio = 1,
): CanonicalPose2D {
  assertAspectRatio(imageAspectRatio);
  const joints: CanonicalPose2D["joints"] = {};
  const head = getHeadLandmark(landmarks, imageAspectRatio);
  if (head) joints.head = head;

  for (const [jointId, landmarkIndex] of Object.entries(directJointIndices) as Array<
    [CanonicalJointId, number]
  >) {
    const landmark = readLandmark(landmarks, landmarkIndex, imageAspectRatio);
    if (landmark) joints[jointId] = landmark;
  }

  return {
    schemaVersion: CANONICAL_POSE_SCHEMA_VERSION,
    joints,
  };
}

export function createPoseDescriptorFromMediaPipeLandmarks(
  landmarks: readonly MediaPipePoseLandmark[],
  imageAspectRatio = 1,
  world?: readonly WorldLandmark[],
): PoseDescriptor {
  const pose = mapMediaPipeLandmarksToCanonicalPose(landmarks, imageAspectRatio);
  if (world) pose.articulation = measureArticulation(landmarks, world);
  return createPoseDescriptor(pose, imageAspectRatio);
}

// Same order, visibility threshold and angle units as the offline indexer.
// Do not infer depth from 2D or transfer measurements between people.
export function measureArticulation(
  landmarks: readonly MediaPipePoseLandmark[],
  world: readonly WorldLandmark[],
) {
  function vector(start: number, end: number) {
    const a = world[start];
    const b = world[end];
    if (
      !a ||
      !b ||
      (readLandmark(landmarks, start, 1)?.visibility ?? 0) < 0.6 ||
      (readLandmark(landmarks, end, 1)?.visibility ?? 0) < 0.6
    )
      return null;
    return { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  }
  function angle(a: WorldLandmark | null, b: WorldLandmark | null) {
    if (!a || !b) return null;
    const scale = Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z);
    if (!Number.isFinite(scale) || scale < 0.0001) return null;
    const dot = (a.x * b.x + a.y * b.y + a.z * b.z) / scale;
    return Math.acos(Math.max(-1, Math.min(1, dot))) / Math.PI;
  }
  const left = vector(11, 23);
  const right = vector(12, 24);
  const torso =
    left && right
      ? {
          x: (left.x + right.x) / 2,
          y: (left.y + right.y) / 2,
          z: (left.z + right.z) / 2,
        }
      : null;
  return [
    angle(vector(13, 11), vector(13, 15)),
    angle(vector(14, 12), vector(14, 16)),
    angle(vector(25, 23), vector(25, 27)),
    angle(vector(26, 24), vector(26, 28)),
    angle(torso, vector(23, 25)),
    angle(torso, vector(24, 26)),
  ];
}

function getHeadLandmark(
  landmarks: readonly MediaPipePoseLandmark[],
  imageAspectRatio: number,
): PoseLandmark2D | undefined {
  const nose = readLandmark(landmarks, mediaPipeLandmarkIndices.nose, imageAspectRatio);
  const leftEar = readLandmark(landmarks, mediaPipeLandmarkIndices.leftEar, imageAspectRatio);
  const rightEar = readLandmark(landmarks, mediaPipeLandmarkIndices.rightEar, imageAspectRatio);
  const earMidpoint = midpointLandmarks(leftEar, rightEar);
  if (earMidpoint && earMidpoint.visibility >= MIN_HEAD_PAIR_VISIBILITY) return earMidpoint;

  const leftEye = readLandmark(landmarks, mediaPipeLandmarkIndices.leftEye, imageAspectRatio);
  const rightEye = readLandmark(landmarks, mediaPipeLandmarkIndices.rightEye, imageAspectRatio);
  const eyeMidpoint = midpointLandmarks(leftEye, rightEye);
  if (eyeMidpoint && eyeMidpoint.visibility >= MIN_HEAD_PAIR_VISIBILITY) return eyeMidpoint;
  return [nose, earMidpoint, eyeMidpoint]
    .filter((landmark): landmark is PoseLandmark2D => landmark !== undefined)
    .sort((first, second) => second.visibility - first.visibility)[0];
}

function midpointLandmarks(
  first: PoseLandmark2D | undefined,
  second: PoseLandmark2D | undefined,
): PoseLandmark2D | undefined {
  if (!first || !second) return undefined;
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    visibility: Math.min(first.visibility, second.visibility),
  };
}

function readLandmark(
  landmarks: readonly MediaPipePoseLandmark[],
  index: number,
  imageAspectRatio: number,
): PoseLandmark2D | undefined {
  const landmark = landmarks[index];
  if (
    !landmark ||
    !Number.isFinite(landmark.x) ||
    !Number.isFinite(landmark.y) ||
    !Number.isFinite(landmark.visibility) ||
    landmark.x < 0 ||
    landmark.x > 1 ||
    landmark.y < 0 ||
    landmark.y > 1
  ) {
    return undefined;
  }

  return {
    x: landmark.x * imageAspectRatio,
    y: landmark.y,
    visibility: Math.min(1, Math.max(0, landmark.visibility)),
  };
}

function assertAspectRatio(imageAspectRatio: number): void {
  if (!Number.isFinite(imageAspectRatio) || imageAspectRatio <= 0) {
    throw new PoseMatchingError(
      "invalid_landmark",
      "Image aspect ratio must be positive and finite.",
    );
  }
}
