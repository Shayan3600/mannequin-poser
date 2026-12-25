import {
  CANONICAL_POSE_SCHEMA_VERSION,
  type CanonicalJointId,
  type CanonicalPose2D,
  canonicalJointIds,
  POSE_ARTICULATION_LENGTH,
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
const LANDMARK_DISTANCE_WEIGHT = 0.45;
const LIMB_DIRECTION_WEIGHT = 0.35;
const BEND_DISTANCE_WEIGHT = 0.2;

const poseBones: ReadonlyArray<
  readonly [start: CanonicalJointId, end: CanonicalJointId, weight: number]
> = [
  ["leftShoulder", "leftElbow", 1.15],
  ["leftElbow", "leftWrist", 1],
  ["rightShoulder", "rightElbow", 1.15],
  ["rightElbow", "rightWrist", 1],
  ["leftHip", "leftKnee", 1.2],
  ["leftKnee", "leftAnkle", 1.1],
  ["rightHip", "rightKnee", 1.2],
  ["rightKnee", "rightAnkle", 1.1],
  ["leftHip", "leftShoulder", 0.65],
  ["rightHip", "rightShoulder", 0.65],
  ["leftShoulder", "rightShoulder", 0.65],
];

const poseBends: readonly (readonly [CanonicalJointId, CanonicalJointId, CanonicalJointId])[] = [
  ["leftShoulder", "leftElbow", "leftWrist"],
  ["rightShoulder", "rightElbow", "rightWrist"],
  ["leftHip", "leftKnee", "leftAnkle"],
  ["rightHip", "rightKnee", "rightAnkle"],
];

const boneIndices = poseBones.map(
  ([start, end, weight]) =>
    [canonicalJointIds.indexOf(start), canonicalJointIds.indexOf(end), weight] as const,
);
const bendIndices = poseBends.map(
  ([start, middle, end]) =>
    [
      canonicalJointIds.indexOf(start),
      canonicalJointIds.indexOf(middle),
      canonicalJointIds.indexOf(end),
    ] as const,
);
const mirrorCache = new WeakMap<PoseDescriptor, PoseDescriptor>();

const poseFeatures = new WeakMap<PoseDescriptor, ReturnType<typeof computePoseFeatures>>();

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
    ...(pose.articulation ? { articulation: pose.articulation } : {}),
  };
}

export function createMirroredPoseDescriptor(pose: CanonicalPose2D): PoseDescriptor {
  return mirrorPoseDescriptor(createPoseDescriptor(pose));
}

export function mirrorPoseDescriptor(descriptor: PoseDescriptor): PoseDescriptor {
  const cached = mirrorCache.get(descriptor);
  if (cached) return cached;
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

  const mirrored = {
    version: POSE_DESCRIPTOR_VERSION,
    coordinates,
    visibility,
    ...(descriptor.articulation
      ? {
          articulation: descriptor.articulation.map(
            (_, index, values) => values[index ^ 1] ?? null,
          ),
        }
      : {}),
  };
  mirrorCache.set(descriptor, mirrored);
  mirrorCache.set(mirrored, descriptor);
  return mirrored;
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

  const landmarkDistance = Math.sqrt(weightedSquaredDistance / confidenceSum);
  const limbDirectionDistance = scoreLimbDirectionDistance(first, second);
  const bendDistance = scoreBendDistance(first, second);
  const landmarkWeight =
    LANDMARK_DISTANCE_WEIGHT +
    (limbDirectionDistance === null ? LIMB_DIRECTION_WEIGHT : 0) +
    (bendDistance === null ? BEND_DISTANCE_WEIGHT : 0);
  const distance =
    landmarkDistance * landmarkWeight +
    (limbDirectionDistance ?? 0) * LIMB_DIRECTION_WEIGHT +
    (bendDistance ?? 0) * BEND_DISTANCE_WEIGHT +
    scoreWorldArticulation(first, second) +
    overheadDistance(first, second);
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

export function rankPoseMatch(score: PoseMatchScore): number {
  const coverage = clamp01(score.coverage);
  const confidence = clamp01(score.confidence);
  const evidenceWeight = coverage ** 0.7 * (0.7 + confidence * 0.3);
  return clamp01(score.similarity) * evidenceWeight;
}

export function scorePoseSimilarity(
  query: PoseDescriptor,
  candidate: PoseDescriptor,
): PoseSimilarityScore {
  let best: PoseSimilarityScore | undefined;
  for (const mirrored of [false, true]) {
    try {
      const score = scorePoseDescriptors(
        query,
        mirrored ? mirrorPoseDescriptor(candidate) : candidate,
      );
      if (!best || rankPoseMatch(score) - rankPoseMatch(best) > MIRROR_IMPROVEMENT_EPSILON) {
        best = { ...score, mirrored };
      }
    } catch (error) {
      if (!(error instanceof PoseMatchingError) || error.code !== "no_comparable_joints")
        throw error;
    }
  }
  if (best) return best;
  throw new PoseMatchingError(
    "no_comparable_joints",
    "Neither orientation has enough shared joints.",
  );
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
    descriptor.visibility.some((value) => !Number.isFinite(value) || value < 0 || value > 1) ||
    (descriptor.articulation !== undefined &&
      (descriptor.articulation.length !== POSE_ARTICULATION_LENGTH ||
        descriptor.articulation.some(
          (value) => value !== null && (!Number.isFinite(value) || value < 0 || value > 1),
        )))
  ) {
    throw new PoseMatchingError("invalid_descriptor", "Pose descriptor is invalid.");
  }
}

function scoreWorldArticulation(first: PoseDescriptor, second: PoseDescriptor) {
  if (!first.articulation || !second.articulation) return 0;
  const weights = [0.8, 0.8, 1.2, 1.2, 1.5, 1.5];
  let sum = 0;
  let evidence = 0;
  for (const [index, weight] of weights.entries()) {
    const a = first.articulation[index];
    const b = second.articulation[index];
    if (a == null || b == null) continue;
    sum += weight * (a - b) ** 2;
    evidence += weight;
  }
  // Keep the image-plane match dominant. Depth estimates supply extra evidence when the
  // same projection can hide very different limb bends, such as a seated front view.
  return evidence >= 2 ? 0.75 * Math.sqrt(sum / evidence) : 0;
}

function getRequiredValue(values: readonly number[], index: number): number {
  const value = values[index];

  if (value === undefined) {
    throw new PoseMatchingError("invalid_descriptor", "Pose descriptor is incomplete.");
  }

  return value;
}

function scoreLimbDirectionDistance(first: PoseDescriptor, second: PoseDescriptor): number | null {
  let weightedDirectionError = 0;
  let weightSum = 0;
  let strongestMismatch = 0;
  const a = getPoseFeatures(first);
  const b = getPoseFeatures(second);

  for (const [index, firstBone] of a.bones.entries()) {
    const secondBone = b.bones[index];
    if (!firstBone || !secondBone) continue;
    const commonVisibility = Math.min(firstBone.visibility, secondBone.visibility);
    const boneWeight = firstBone.weight;
    const cosine = clamp(firstBone.x * secondBone.x + firstBone.y * secondBone.y, -1, 1);
    const weight = commonVisibility * boneWeight;
    const directionError = cosine > 1 - 1e-12 ? 0 : (1 - cosine) / 2;
    weightedDirectionError += weight * directionError;
    // A wrong raised arm or bent leg can dominate the silhouette even when most joints agree.
    if (boneWeight >= 1)
      strongestMismatch = Math.max(strongestMismatch, directionError * commonVisibility);
    weightSum += weight;
  }

  return weightSum > MIN_SCALE
    ? Math.sqrt((0.7 * weightedDirectionError) / weightSum + 0.3 * strongestMismatch)
    : null;
}

function getPoseFeatures(descriptor: PoseDescriptor) {
  const cached = poseFeatures.get(descriptor);
  if (cached) return cached;
  const features = computePoseFeatures(descriptor);
  poseFeatures.set(descriptor, features);
  return features;
}

// Missing joints contribute no coordinate error. For an overhead gesture that
// can put a missing arm ahead of a visible, slightly different reach.
function overheadDistance(first: PoseDescriptor, second: PoseDescriptor) {
  const a = getPoseFeatures(first);
  const b = getPoseFeatures(second);
  return (
    0.32 * Math.max(Math.abs(a.leftReach - b.leftReach), Math.abs(a.rightReach - b.rightReach))
  );
}

function computePoseFeatures(descriptor: PoseDescriptor) {
  function reach(shoulder: CanonicalJointId, wrist: CanonicalJointId) {
    const start = canonicalJointIds.indexOf(shoulder);
    const end = canonicalJointIds.indexOf(wrist);
    const confidence = Math.min(
      getRequiredValue(descriptor.visibility, start),
      getRequiredValue(descriptor.visibility, end),
    );
    if (confidence < MIN_RELIABLE_VISIBILITY) return 0;
    const lift = -readBoneVector(descriptor, start, end).y;
    // Ramp up from shoulder height to a clear overhead reach in torso units.
    return clamp01((lift - 0.15) / 0.6) * clamp01(confidence / 0.75);
  }
  return {
    leftReach: reach("leftShoulder", "leftWrist"),
    rightReach: reach("rightShoulder", "rightWrist"),
    bones: boneIndices.map(([start, end, weight]) => {
      const visibility = Math.min(
        getRequiredValue(descriptor.visibility, start),
        getRequiredValue(descriptor.visibility, end),
      );
      if (visibility < MIN_RELIABLE_VISIBILITY) return null;
      const { x, y } = readBoneVector(descriptor, start, end);
      const length = Math.hypot(x, y);
      return length > MIN_SCALE ? { x: x / length, y: y / length, visibility, weight } : null;
    }),
    bends: bendIndices.map(([start, joint, end]) => {
      const visibility = Math.min(
        getRequiredValue(descriptor.visibility, start),
        getRequiredValue(descriptor.visibility, joint),
        getRequiredValue(descriptor.visibility, end),
      );
      if (visibility < MIN_RELIABLE_VISIBILITY) return null;
      const angle = readBendAngle(descriptor, start, joint, end);
      return angle === null ? null : { angle, visibility };
    }),
  };
}

function readBoneVector(descriptor: PoseDescriptor, startIndex: number, endIndex: number) {
  return {
    x:
      getRequiredValue(descriptor.coordinates, endIndex * 2) -
      getRequiredValue(descriptor.coordinates, startIndex * 2),
    y:
      getRequiredValue(descriptor.coordinates, endIndex * 2 + 1) -
      getRequiredValue(descriptor.coordinates, startIndex * 2 + 1),
  };
}

function scoreBendDistance(first: PoseDescriptor, second: PoseDescriptor): number | null {
  let weightedError = 0;
  let weightSum = 0;
  const a = getPoseFeatures(first);
  const b = getPoseFeatures(second);
  for (const [index, firstBend] of a.bends.entries()) {
    const secondBend = b.bends[index];
    if (!firstBend || !secondBend) continue;
    const visibility = Math.min(firstBend.visibility, secondBend.visibility);
    weightedError += visibility * ((firstBend.angle - secondBend.angle) / Math.PI) ** 2;
    weightSum += visibility;
  }
  return weightSum > MIN_SCALE ? Math.sqrt(weightedError / weightSum) : null;
}

function readBendAngle(descriptor: PoseDescriptor, start: number, joint: number, end: number) {
  const a = readBoneVector(descriptor, joint, start);
  const b = readBoneVector(descriptor, joint, end);
  if (Math.hypot(a.x, a.y) <= MIN_SCALE || Math.hypot(b.x, b.y) <= MIN_SCALE) return null;
  return Math.atan2(Math.abs(a.x * b.y - a.y * b.x), a.x * b.x + a.y * b.y);
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function midpoint(first: number, second: number): number {
  return (first + second) / 2;
}

function distance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}
