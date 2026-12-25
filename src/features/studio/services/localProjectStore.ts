import type { ReferenceImage } from "../../inspiration/referenceTypes";
import { isPersistableReference } from "../../inspiration/referenceTypes";
import { getPosePreset } from "../model/posePresets";
import { jointIds, type PoseDocument, type PosePresetId } from "../model/poseTypes";
import { rotationEuler } from "../model/rigGeometry";
import { leg, sides } from "../model/stance";

const STORAGE_KEY = "mannequin-poser.project.v1";

export interface CameraSnapshot {
  view: "front" | "three-quarter" | "side" | "free";
  position: [number, number, number];
  target: [number, number, number];
}

export interface SavedProject {
  schemaVersion: 1;
  pose: PoseDocument;
  pinnedReferences: ReferenceImage[];
  camera?: CameraSnapshot;
}

function isFiniteVector(value: unknown) {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
  );
}

function isPosePresetId(value: unknown): value is PosePresetId {
  return ["neutral", "contrapposto", "seated", "reaching"].includes(String(value));
}

type StoredPose = Omit<PoseDocument, "mannequinVersion"> & {
  mannequinVersion: PoseDocument["mannequinVersion"] | "procedural-v1";
};

function isPoseDocument(value: unknown): value is StoredPose {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StoredPose>;
  const joints = candidate.frame?.joints;
  const locks = candidate.frame?.footLocks;
  return (
    candidate.schemaVersion === 1 &&
    (candidate.mannequinVersion === "procedural-v1" ||
      candidate.mannequinVersion === "procedural-v2") &&
    typeof candidate.title === "string" &&
    (candidate.currentPresetId === null || isPosePresetId(candidate.currentPresetId)) &&
    typeof candidate.updatedAt === "string" &&
    typeof candidate.frame?.rootHeight === "number" &&
    Number.isFinite(candidate.frame.rootHeight) &&
    (locks === undefined ||
      (typeof locks?.left === "boolean" && typeof locks.right === "boolean")) &&
    Boolean(joints) &&
    jointIds.every((jointId) => isFiniteVector(joints?.[jointId]))
  );
}

function upgradePose(pose: StoredPose): PoseDocument {
  if (pose.mannequinVersion === "procedural-v1") {
    if (pose.currentPresetId) pose.frame = getPosePreset(pose.currentPresetId).frame;
    else {
      // Preserve authored hip orientations when moving to the knee tracking rig.
      const { joints } = pose.frame;
      for (const side of sides) {
        const hip = `${side}Hip` as const;
        const angle = rotationEuler(joints[hip]).reorder(leg.order);
        const deg = 180 / Math.PI;
        joints[hip] = [angle.x * deg, angle.y * deg, angle.z * deg];
        joints[`${side}Knee`] = [Math.max(0, joints[`${side}Knee`][0]), 0, 0];
      }
      joints.leftElbow[2] = Math.min(0, joints.leftElbow[2]);
      joints.rightElbow[2] = Math.max(0, joints.rightElbow[2]);
    }
  }
  return { ...pose, mannequinVersion: "procedural-v2" };
}

function isReferenceImage(value: unknown): value is ReferenceImage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ReferenceImage>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.thumbnailUrl === "string" &&
    typeof candidate.imageUrl === "string" &&
    typeof candidate.creator === "string" &&
    typeof candidate.licenseName === "string" &&
    (candidate.artwork === undefined ||
      (typeof candidate.artwork?.objectName === "string" &&
        typeof candidate.artwork.objectDate === "string" &&
        typeof candidate.artwork.medium === "string")) &&
    (candidate.source === "archived" ||
      candidate.source === "pexels" ||
      candidate.source === "wikimedia" ||
      candidate.source === "met" ||
      candidate.source === "open-images")
  );
}

export function loadProject(storage?: Storage): SavedProject | null {
  try {
    const raw = (storage ?? window.localStorage).getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Omit<SavedProject, "pose"> & { pose: StoredPose }>;
    // Old pins can keep their original image and credit without the retired proxy.
    if (Array.isArray(value.pinnedReferences)) {
      for (const pin of value.pinnedReferences) {
        if (String(pin?.source) === "openverse") {
          pin.source = "archived";
          pin.thumbnailUrl = pin.imageUrl;
        }
      }
    }
    if (
      value.schemaVersion !== 1 ||
      !isPoseDocument(value.pose) ||
      !Array.isArray(value.pinnedReferences) ||
      !value.pinnedReferences.every(isReferenceImage)
    ) {
      return null;
    }
    const camera = value.camera;
    if (
      camera &&
      (!["front", "three-quarter", "side", "free"].includes(camera.view) ||
        !isFiniteVector(camera.position) ||
        !isFiniteVector(camera.target) ||
        camera.position.every((coordinate, index) => coordinate === camera.target[index]))
    )
      delete value.camera;
    return {
      schemaVersion: 1,
      pose: upgradePose(value.pose),
      pinnedReferences: value.pinnedReferences,
      ...(value.camera ? { camera: value.camera } : {}),
    };
  } catch {
    return null;
  }
}

export function saveProject(project: SavedProject, storage: Storage = window.localStorage) {
  const persistableProject = {
    ...project,
    pinnedReferences: project.pinnedReferences.filter(isPersistableReference).map((reference) => ({
      ...reference,
      matchReason: "Pinned reference",
    })),
  };
  storage.setItem(STORAGE_KEY, JSON.stringify(persistableProject));
}

export { STORAGE_KEY };
