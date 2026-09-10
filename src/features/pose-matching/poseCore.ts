import {
  CANONICAL_POSE_SCHEMA_VERSION,
  type CanonicalJointId,
  type CanonicalPose2D,
  canonicalJointIds,
  POSE_DESCRIPTOR_VERSION,
  type PoseDescriptor,
  type PoseLandmark2D,
  PoseMatchingError,
  type PoseMatchScore,
  type PoseSimilarityScore,
} from "./poseTypes";

const MIN_ANCHOR_VISIBILITY = 0.4;
const MIN_RELIABLE_VISIBILITY = 0.4;
const MIN_COMPARABLE_JOINTS = 6;
const MIRROR_IMPROVEMENT_EPSILON = 0.005;
const MIN_SCALE = 1e-8;

const mirroredJoint: Record<CanonicalJointId, CanonicalJointId> = {
  head: "head",
  leftShoulder: "rightShoulder",
  rightShoulder: "leftShoulder",
  leftElbow: "rightElbow",
  rightElbow: "leftElbow",
  leftWrist: "rightWrist",
  rightWrist: "leftWrist",
  leftHip: "rightHip",
  rightHip: "leftHip",
  leftKnee: "rightKnee",
  rightKnee: "leftKnee",
  leftAnkle: "rightAnkle",
  rightAnkle: "leftAnkle",
};

interface PoseNormalization {
  centerX: number;
  centerY: number;
  scale: number;
}

export function createPoseDescriptor(pose: CanonicalPose2D): PoseDescriptor {
  const normalization = getNormalization(pose);
  const coordinates: number[] = [];
  const visibility: number[] = [];

  for (const jointId of canonicalJointIds) {
    const landmark = pose.joints[jointId];

    if (landmark === undefined) {
      coordinates.push(0, 0);
      visibility.push(0);
      continue;
    }

    coordinates.push(
      (landmark.x - normalization.centerX) / normalization.scale,
      (landmark.y - normalization.centerY) / normalization.scale,
    );
    visibility.push(landmark.visibility);
  }

  return {
    version: POSE_DESCRIPTOR_VERSION,
    coordinates,
    visibility,
  };
}

export function createMirroredPoseDescriptor(pose: CanonicalPose2D): PoseDescriptor {
  return mirrorPoseDescriptor(createPoseDescriptor(pose));
}

export function mirrorPoseDescriptor(descriptor: PoseDescriptor): PoseDescriptor {
  validateDescriptor(descriptor);
  const coordinates: number[] = [];
  const visibility: number[] = [];

  for (const jointId of canonicalJointIds) {
    const sourceIndex = canonicalJointIds.indexOf(mirroredJoint[jointId]);
    const sourceCoordinateIndex = sourceIndex * 2;
    coordinates.push(
      -getRequiredValue(descriptor.coordinates, sourceCoordinateIndex),
      getRequiredValue(descriptor.coordinates, sourceCoordinateIndex + 1),
    );
    visibility.push(getRequiredValue(descriptor.visibility, sourceIndex));
  }

  return {
    version: POSE_DESCRIPTOR_VERSION,
    coordinates,
    visibility,
  };
}

export function scorePoseDescriptors(
  first: PoseDescriptor,
  second: PoseDescriptor,
): PoseMatchScore {
  validateDescriptor(first);
  validateDescriptor(second);

  let weightedSquaredDistance = 0;
  let confidenceSum = 0;
  let unionJointCount = 0;
  let comparedJoints = 0;

  for (let jointIndex = 0; jointIndex < canonicalJointIds.length; jointIndex += 1) {
    const firstVisibility = getRequiredValue(first.visibility, jointIndex);
    const secondVisibility = getRequiredValue(second.visibility, jointIndex);
    const firstReliable = firstVisibility >= MIN_RELIABLE_VISIBILITY;
    const secondReliable = secondVisibility >= MIN_RELIABLE_VISIBILITY;
    if (firstReliable || secondReliable) unionJointCount += 1;

    if (!firstReliable || !secondReliable) continue;
    const commonWeight = Math.min(firstVisibility, secondVisibility);

    const coordinateIndex = jointIndex * 2;
    const deltaX =
      getRequiredValue(first.coordinates, coordinateIndex) -
      getRequiredValue(second.coordinates, coordinateIndex);
    const deltaY =
      getRequiredValue(first.coordinates, coordinateIndex + 1) -
      getRequiredValue(second.coordinates, coordinateIndex + 1);

    weightedSquaredDistance += commonWeight * (deltaX * deltaX + deltaY * deltaY);
    confidenceSum += commonWeight;
    comparedJoints += 1;
  }

  if (comparedJoints < MIN_COMPARABLE_JOINTS || confidenceSum <= MIN_SCALE) {
    throw new PoseMatchingError(
      "no_comparable_joints",
      `Pose descriptors require at least ${MIN_COMPARABLE_JOINTS} reliable shared joints.`,
    );
  }

  const distance = Math.sqrt(weightedSquaredDistance / confidenceSum);
  const coverage = unionJointCount === 0 ? 0 : comparedJoints / unionJointCount;
  const confidence = confidenceSum / comparedJoints;

  return {
    similarity: 1 / (1 + distance),
    distance,
    coverage,
    confidence,
    comparedJoints,
  };
}

export function scorePoseSimilarity(
  query: PoseDescriptor,
  candidate: PoseDescriptor,
): PoseSimilarityScore {
  const direct = scorePoseDescriptors(query, candidate);
  const mirrored = scorePoseDescriptors(query, mirrorPoseDescriptor(candidate));

  if (mirrored.similarity - direct.similarity > MIRROR_IMPROVEMENT_EPSILON) {
    return { ...mirrored, mirrored: true };
  }

  return { ...direct, mirrored: false };
}

function getNormalization(pose: CanonicalPose2D): PoseNormalization {
  validatePose(pose);
  const leftHip = requireAnchor(pose, "leftHip");
  const rightHip = requireAnchor(pose, "rightHip");
  const leftShoulder = requireAnchor(pose, "leftShoulder");
  const rightShoulder = requireAnchor(pose, "rightShoulder");
  const centerX = midpoint(leftHip.x, rightHip.x);
  const centerY = midpoint(leftHip.y, rightHip.y);
  const shoulderCenterX = midpoint(leftShoulder.x, rightShoulder.x);
  const shoulderCenterY = midpoint(leftShoulder.y, rightShoulder.y);
  const torsoScale = distance(centerX, centerY, shoulderCenterX, shoulderCenterY);
  const shoulderScale = distance(leftShoulder.x, leftShoulder.y, rightShoulder.x, rightShoulder.y);
  const scale = Math.max(torsoScale, shoulderScale);

  if (scale <= MIN_SCALE) {
    throw new PoseMatchingError(
      "degenerate_pose",
      "Hip and shoulder anchors cannot determine a usable pose scale.",
    );
  }

  return { centerX, centerY, scale };
}

function validatePose(pose: CanonicalPose2D): void {
  if (pose.schemaVersion !== CANONICAL_POSE_SCHEMA_VERSION) {
    throw new PoseMatchingError(
      "unsupported_version",
      `Unsupported canonical pose schema version: ${String(pose.schemaVersion)}.`,
    );
  }

  for (const jointId of canonicalJointIds) {
    const landmark = pose.joints[jointId];
    if (landmark === undefined) continue;

    if (
      !Number.isFinite(landmark.x) ||
      !Number.isFinite(landmark.y) ||
      !Number.isFinite(landmark.visibility) ||
      landmark.visibility < 0 ||
      landmark.visibility > 1
    ) {
      throw new PoseMatchingError(
        "invalid_landmark",
        `Landmark ${jointId} must contain finite coordinates and visibility from 0 to 1.`,
      );
    }
  }
}

function requireAnchor(pose: CanonicalPose2D, jointId: CanonicalJointId): PoseLandmark2D {
  const landmark = pose.joints[jointId];

  if (landmark === undefined || landmark.visibility < MIN_ANCHOR_VISIBILITY) {
    throw new PoseMatchingError(
      "missing_anchor",
      `Pose requires a visible ${jointId} landmark for normalization.`,
    );
  }

  return landmark;
}

function validateDescriptor(descriptor: PoseDescriptor): void {
  const expectedCoordinateCount = canonicalJointIds.length * 2;

  if (
    descriptor.version !== POSE_DESCRIPTOR_VERSION ||
    descriptor.coordinates.length !== expectedCoordinateCount ||
    descriptor.visibility.length !== canonicalJointIds.length ||
    descriptor.coordinates.some((value) => !Number.isFinite(value)) ||
    descriptor.visibility.some((value) => !Number.isFinite(value) || value < 0 || value > 1)
  ) {
    throw new PoseMatchingError("invalid_descriptor", "Pose descriptor is invalid.");
  }
}

function getRequiredValue(values: readonly number[], index: number): number {
  const value = values[index];

  if (value === undefined) {
    throw new PoseMatchingError("invalid_descriptor", "Pose descriptor is incomplete.");
  }

  return value;
}

function midpoint(first: number, second: number): number {
  return (first + second) / 2;
}

function distance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}
