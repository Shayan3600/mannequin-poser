import type { PoseFrame } from "./poseTypes";

export function describePoseForSearch(frame: PoseFrame) {
  const terms = ["full body person"];
  const averageHipPitch = (frame.joints.leftHip[0] + frame.joints.rightHip[0]) / 2;
  const raisedArms = [frame.joints.leftShoulder[2], frame.joints.rightShoulder[2]].filter(
    (angle) => Math.abs(angle) > 100,
  ).length;
  const bentElbows = [frame.joints.leftElbow[2], frame.joints.rightElbow[2]].filter(
    (angle) => Math.abs(angle) > 50,
  ).length;

  if (averageHipPitch < -55 || frame.rootHeight < -0.3) terms.push("seated");
  if (raisedArms === 1) terms.push("one arm raised reaching");
  if (raisedArms === 2) terms.push("both arms raised");
  if (bentElbows > 0) terms.push("bent elbow");
  if (Math.abs(frame.joints.torso[2]) > 10) terms.push("leaning");

  terms.push("pose reference");
  return terms.join(" ");
}
