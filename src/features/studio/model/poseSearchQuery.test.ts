import { describe, expect, it } from "vitest";
import { getPosePreset } from "./posePresets";
import { describePoseForSearch } from "./poseSearchQuery";
import { minHeight, setHipHeight, toggleFootLock } from "./stance";

describe("describePoseForSearch", () => {
  it("distinguishes a deep planted squat from sitting", () => {
    const frame = getPosePreset("neutral").frame;
    toggleFootLock(frame, "left");
    toggleFootLock(frame, "right");
    setHipHeight(frame, minHeight);
    expect(describePoseForSearch(frame)).toContain("crouching");
    expect(describePoseForSearch(frame)).not.toContain("seated");
  });

  it("turns custom joint state into useful image-search language", () => {
    expect(describePoseForSearch(getPosePreset("seated").frame)).toContain("seated");
    expect(describePoseForSearch(getPosePreset("reaching").frame)).toContain(
      "one arm raised reaching",
    );
  });
});
