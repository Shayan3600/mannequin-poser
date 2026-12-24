import type { ReferenceImage } from "../../inspiration/referenceTypes";
import { isPersistableReference } from "../../inspiration/referenceTypes";
import { jointIds, type PoseDocument, type PosePresetId } from "../model/poseTypes";

const STORAGE_KEY = "mannequin-poser.project.v1";

export interface SavedProject {
  schemaVersion: 1;
  pose: PoseDocument;
  pinnedReferences: ReferenceImage[];
}

function isFiniteRotation(value: unknown) {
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
    jointIds.every((jointId) => isFiniteRotation(joints?.[jointId]))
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

export function loadProject(storage?: Storage): SavedProject | null {
  try {
    const raw = (storage ?? window.localStorage).getItem(STORAGE_KEY);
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
    return value as SavedProject;
  } catch {
    return null;
  }
}

export function saveProject(project: SavedProject, storage: Storage = window.localStorage) {
  const persistableProject = {
    ...project,
    pinnedReferences: project.pinnedReferences.filter(isPersistableReference),
  };
  storage.setItem(STORAGE_KEY, JSON.stringify(persistableProject));
}

export { STORAGE_KEY };
