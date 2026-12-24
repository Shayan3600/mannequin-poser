import { describe, expect, it } from "vitest";
import { getPosePreset } from "./posePresets";
import { describePoseForSearch } from "./poseSearchQuery";

describe("describePoseForSearch", () => {
  it("turns custom joint state into useful image-search language", () => {
    expect(describePoseForSearch(getPosePreset("seated").frame)).toContain("seated");
    expect(describePoseForSearch(getPosePreset("reaching").frame)).toContain(
      "one arm raised reaching",
    );
  });
});
