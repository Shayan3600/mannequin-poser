import type { Camera, Object3D } from "three";
import { Vector3 } from "three";
import {
  CANONICAL_POSE_SCHEMA_VERSION,
  type CanonicalJointId,
  type CanonicalPose2D,
  canonicalJointIds,
} from "../../pose-matching";

export const POSE_PROJECTION_INTERVAL_MS = 100;

export type CanonicalJointObjects = Partial<Record<CanonicalJointId, Object3D>>;

const SIGNATURE_PRECISION = 10_000;

export function projectCanonicalPose(
  jointObjects: CanonicalJointObjects,
  camera: Camera,
  viewportAspectRatio = 1,
): CanonicalPose2D {
  if (!Number.isFinite(viewportAspectRatio) || viewportAspectRatio <= 0) {
    throw new Error("Viewport aspect ratio must be positive and finite.");
  }
  camera.updateMatrixWorld();
  const worldPosition = new Vector3();
  const joints: CanonicalPose2D["joints"] = {};

  for (const jointId of canonicalJointIds) {
    const joint = jointObjects[jointId];
    if (!joint) continue;

    joint.updateWorldMatrix(true, false);
    joint.getWorldPosition(worldPosition).project(camera);
    if (
      !Number.isFinite(worldPosition.x) ||
      !Number.isFinite(worldPosition.y) ||
      !Number.isFinite(worldPosition.z)
    ) {
      joints[jointId] = { x: 0, y: 0, visibility: 0 };
      continue;
    }

    const isVisible =
      worldPosition.x >= -1 &&
      worldPosition.x <= 1 &&
      worldPosition.y >= -1 &&
      worldPosition.y <= 1 &&
      worldPosition.z >= -1 &&
      worldPosition.z <= 1;

    joints[jointId] = {
      x: ((worldPosition.x + 1) / 2) * viewportAspectRatio,
      y: (1 - worldPosition.y) / 2,
      visibility: isVisible ? 1 : 0,
    };
  }

  return { schemaVersion: CANONICAL_POSE_SCHEMA_VERSION, joints };
}

export function hasAllCanonicalJoints(jointObjects: CanonicalJointObjects) {
  return canonicalJointIds.every((jointId) => jointObjects[jointId] !== undefined);
}

export function createPoseProjectionSignature(pose: CanonicalPose2D) {
  return canonicalJointIds
    .map((jointId) => {
      const joint = pose.joints[jointId];
      if (!joint) return "missing";
      return [joint.x, joint.y, joint.visibility]
        .map((value) => Math.round(value * SIGNATURE_PRECISION))
        .join(":");
    })
    .join("|");
}

export class PoseProjectionGate {
  private lastEmissionTime = Number.NEGATIVE_INFINITY;
  private lastSignature = "";

  constructor(private readonly intervalMs = POSE_PROJECTION_INTERVAL_MS) {}

  shouldEmit(pose: CanonicalPose2D, timestampMs: number) {
    const signature = createPoseProjectionSignature(pose);
    if (signature === this.lastSignature || timestampMs - this.lastEmissionTime < this.intervalMs) {
      return false;
    }

    this.lastSignature = signature;
    this.lastEmissionTime = timestampMs;
    return true;
  }
}
