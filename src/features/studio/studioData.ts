export const posePresets = ["Neutral", "Contrapposto", "Seated", "Reaching"] as const;

export type PosePreset = (typeof posePresets)[number];

export const inspirationCards = [
  { id: "silhouette", label: "Quiet portrait", reason: "Similar silhouette" },
  { id: "camera", label: "Low-angle study", reason: "Low camera angle" },
  { id: "gesture", label: "Candid pause", reason: "Related gesture" },
  { id: "light", label: "Window light", reason: "Complementary lighting" },
] as const;

export function describeBreadth(value: number) {
  if (value < 34) return "Exact pose";
  if (value < 67) return "Balanced matches";
  return "Broad inspiration";
}
