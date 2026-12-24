import type { ReferenceImage } from "../../inspiration/referenceTypes";
import { isPersistableReference } from "../../inspiration/referenceTypes";
import { jointIds, type PoseDocument, type PosePresetId } from "../model/poseTypes";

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

function isPoseDocument(value: unknown): value is PoseDocument {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<PoseDocument>;
  const joints = candidate.frame?.joints;
  return (
    candidate.schemaVersion === 1 &&
    candidate.mannequinVersion === "procedural-v1" &&
    typeof candidate.title === "string" &&
    (candidate.currentPresetId === null || isPosePresetId(candidate.currentPresetId)) &&
    typeof candidate.updatedAt === "string" &&
    typeof candidate.frame?.rootHeight === "number" &&
    Number.isFinite(candidate.frame.rootHeight) &&
    Boolean(joints) &&
    jointIds.every((jointId) => isFiniteVector(joints?.[jointId]))
  );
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
    (candidate.source === "openverse" ||
      candidate.source === "pexels" ||
      candidate.source === "wikimedia" ||
      candidate.source === "open-images")
  );
}

export function loadProject(storage: Storage = window.localStorage): SavedProject | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<SavedProject>;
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
    return value as SavedProject;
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
