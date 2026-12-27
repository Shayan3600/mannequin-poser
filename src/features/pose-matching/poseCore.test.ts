import { describe, expect, it } from "vitest";
import {
  type CanonicalPose2D,
  createMannequinDescriptor,
  createMirroredPoseDescriptor,
  createPoseDescriptor,
  POSE_DESCRIPTOR_VERSION,
  PoseMatchingError,
  rankPoseMatch,
  scorePoseDescriptors,
  scorePoseSimilarity,
} from ".";
import { pairedTuck } from "./poseCore";

function createPose(overrides: CanonicalPose2D["joints"] = {}): CanonicalPose2D {
  return {
    schemaVersion: 1,
    joints: {
      head: { x: 0, y: 0, visibility: 1 },
      leftShoulder: { x: -1, y: 2, visibility: 1 },
      rightShoulder: { x: 1, y: 2, visibility: 1 },
      leftElbow: { x: -2, y: 3, visibility: 1 },
      rightElbow: { x: 2, y: 3, visibility: 1 },
      leftWrist: { x: -3, y: 4, visibility: 1 },
      rightWrist: { x: 2.5, y: 4, visibility: 1 },
      leftHip: { x: -1, y: 4, visibility: 1 },
      rightHip: { x: 1, y: 4, visibility: 1 },
      leftKnee: { x: -1, y: 6, visibility: 1 },
      rightKnee: { x: 1, y: 6, visibility: 1 },
      leftAnkle: { x: -1, y: 8, visibility: 1 },
      rightAnkle: { x: 1, y: 8, visibility: 1 },
      ...overrides,
    },
  };
}

function coordinateFor(
  descriptor: ReturnType<typeof createPoseDescriptor>,
  jointIndex: number,
): [number, number] {
  const x = descriptor.coordinates[jointIndex * 2];
  const y = descriptor.coordinates[jointIndex * 2 + 1];
  if (x === undefined || y === undefined) throw new Error("Missing test coordinate");
  return [x, y];
}

function withVisibility(pose: CanonicalPose2D, visibility: number): CanonicalPose2D {
  return {
    ...pose,
    joints: Object.fromEntries(
      Object.entries(pose.joints).map(([jointId, landmark]) => [
        jointId,
        landmark ? { ...landmark, visibility } : landmark,
      ]),
    ),
  };
}

describe("createPoseDescriptor", () => {
  it("converts editor sides into anatomical sides, preserving screen direction and depth", () => {
    const pose = {
      ...createPose({ leftWrist: { x: -1.8, y: -1, visibility: 1 } }),
      articulation: [0.4, 1, 0.6, 1, 0.3, 0],
    };
    const saved = structuredClone(pose);
    const descriptor = createMannequinDescriptor(pose);
    expect(coordinateFor(descriptor, 1)[0]).toBeGreaterThan(0);
    expect(coordinateFor(descriptor, 6)[0]).toBeLessThan(0);
    expect(coordinateFor(descriptor, 6)[1]).toBeLessThan(-1);
    expect(descriptor.articulation).toEqual([1, 0.4, 1, 0.6, 0, 0.3]);
    expect(pose).toEqual(saved);
  });
  it("normalizes around the hip midpoint using torso length", () => {
    const descriptor = createPoseDescriptor(createPose());

    expect(descriptor.version).toBe(POSE_DESCRIPTOR_VERSION);
    expect(coordinateFor(descriptor, 1)).toEqual([-0.5, -1]);
    expect(coordinateFor(descriptor, 2)).toEqual([0.5, -1]);
    expect(coordinateFor(descriptor, 7)).toEqual([-0.5, 0]);
    expect(coordinateFor(descriptor, 8)).toEqual([0.5, 0]);
  });

  it("falls back to shoulder width when torso length is degenerate", () => {
    const descriptor = createPoseDescriptor(
      createPose({
        leftHip: { x: -1, y: 0, visibility: 1 },
        rightHip: { x: 1, y: 0, visibility: 1 },
        leftShoulder: { x: -2, y: 0, visibility: 1 },
        rightShoulder: { x: 2, y: 0, visibility: 1 },
      }),
    );

    expect(coordinateFor(descriptor, 1)).toEqual([-0.5, 0]);
    expect(coordinateFor(descriptor, 7)).toEqual([-0.25, 0]);
  });

  it("produces the same fixed-length descriptor for the same input", () => {
    const pose = createPose();
    const first = createPoseDescriptor(pose);
    const second = createPoseDescriptor(pose);

    expect(first).toEqual(second);
    expect(first.coordinates).toHaveLength(26);
    expect(first.visibility).toHaveLength(13);
  });
});

describe("createMirroredPoseDescriptor", () => {
  it("reflects x coordinates and swaps left and right joints", () => {
    const mirrored = createMirroredPoseDescriptor(createPose());

    expect(coordinateFor(mirrored, 5)).toEqual([-1.25, 0]);
    expect(coordinateFor(mirrored, 6)).toEqual([1.5, 0]);
  });
});

describe("scorePoseDescriptors", () => {
  it("does not reward a missing depth estimate over the correct bend", () => {
    const pose = createPoseDescriptor(createPose());
    const query = { ...pose, articulation: [0.65, 0.65, 0.47, 0.47, 0.43, 0.43] };
    const exact = { ...pose, articulation: [0.79, 0.81, 0.47, 0.47, 0.43, 0.43] };
    const unobserved = { ...pose, articulation: [0.79, 0.81, null, null, null, null] };
    const walking = { ...pose, articulation: [0.79, 0.81, 0.89, 0.87, 0.14, 0.1] };
    const rank = (x: typeof unobserved) => rankPoseMatch(scorePoseSimilarity(query, x));
    expect(rank(exact)).toBeGreaterThan(rank(unobserved));
    expect(rank(unobserved)).toBeGreaterThan(rank(walking));
  });

  it("never rewards two identical crops as a complete match", () => {
    const full = createPoseDescriptor(createPose());
    const crop = {
      ...full,
      visibility: full.visibility.map((v, i) => (i < 9 && i !== 5 && i !== 6 ? v : 0)),
    };
    const shared = scorePoseDescriptors(crop, crop);
    expect(shared.coverage).toBeCloseTo(7 / 13);
    expect(rankPoseMatch(shared)).toBeLessThan(0.7);
    expect(rankPoseMatch(shared)).toBeLessThanOrEqual(
      rankPoseMatch(scorePoseDescriptors(crop, full)),
    );
  });

  it("prefers a profile even when the shoulders almost coincide", () => {
    const profile = (span: number) =>
      createPoseDescriptor(
        createPose({
          leftShoulder: { x: -span, y: 2, visibility: 1 },
          rightShoulder: { x: span, y: 2, visibility: 1 },
          leftHip: { x: -span, y: 4, visibility: 1 },
          rightHip: { x: span, y: 4, visibility: 1 },
        }),
      );
    const query = profile(0.001);
    expect(scorePoseSimilarity(query, profile(-0.01)).distance).toBeLessThan(
      scorePoseSimilarity(query, profile(0.7)).distance,
    );
  });
  it("returns a perfect score for identical poses", () => {
    const descriptor = createPoseDescriptor(createPose());

    expect(scorePoseDescriptors(descriptor, descriptor)).toEqual({
      similarity: 1,
      distance: 0,
      coverage: 1,
      confidence: 1,
      comparedJoints: 13,
    });
  });

  it("reports detection confidence separately from geometric similarity", () => {
    const query = createPoseDescriptor(createPose());
    const uncertain = createPoseDescriptor(withVisibility(createPose(), 0.5));
    const score = scorePoseDescriptors(query, uncertain);

    expect(score.similarity).toBe(1);
    expect(score.coverage).toBe(1);
    expect(score.confidence).toBe(0.5);
  });

  it("downweights coordinate error at a low-visibility joint", () => {
    const query = createPoseDescriptor(createPose());
    const highVisibilityMismatch = createPoseDescriptor(
      createPose({ leftWrist: { x: -30, y: 4, visibility: 1 } }),
    );
    const lowVisibilityMismatch = createPoseDescriptor(
      createPose({ leftWrist: { x: -30, y: 4, visibility: 0.1 } }),
    );

    expect(scorePoseDescriptors(query, lowVisibilityMismatch).similarity).toBeGreaterThan(
      scorePoseDescriptors(query, highVisibilityMismatch).similarity,
    );
  });

  it("penalizes limb direction changes beyond landmark drift", () => {
    const query = createPoseDescriptor(createPose());
    const bentArm = createPoseDescriptor(
      createPose({
        leftElbow: { x: -1, y: 4, visibility: 1 },
        leftWrist: { x: 0, y: 3, visibility: 1 },
      }),
    );

    expect(scorePoseDescriptors(query, bentArm).similarity).toBeLessThan(0.9);
  });

  it("rejects comparisons with too few reliable shared joints", () => {
    const descriptor = createPoseDescriptor(createPose());
    const sparse = {
      ...descriptor,
      visibility: descriptor.visibility.map((_, index) => (index < 5 ? 1 : 0)),
    };

    expect(() => scorePoseDescriptors(descriptor, sparse)).toThrowError(
      expect.objectContaining({ code: "no_comparable_joints" }),
    );
  });
});

describe("rankPoseMatch", () => {
  it("prefers evidence of an overhead reach to an undetected arm", () => {
    const query = createPoseDescriptor(
      createPose({
        leftElbow: { x: -1.4, y: 1, visibility: 1 },
        leftWrist: { x: -1.8, y: 0, visibility: 1 },
      }),
    );
    const visible = createPoseDescriptor(
      createPose({
        leftElbow: { x: -2, y: 1.25, visibility: 1 },
        leftWrist: { x: -2.1, y: 0.4, visibility: 1 },
        rightWrist: { x: 2, y: 3.6, visibility: 1 },
      }),
    );
    const missing = createPoseDescriptor(
      createPose({
        leftElbow: { x: 0, y: 0, visibility: 0 },
        leftWrist: { x: 0, y: 0, visibility: 0 },
      }),
    );
    expect(rankPoseMatch(scorePoseSimilarity(query, visible))).toBeGreaterThan(
      rankPoseMatch(scorePoseSimilarity(query, missing)),
    );
  });

  it("keeps partial or uncertain detections below equally shaped complete poses", () => {
    const complete = {
      similarity: 0.8,
      distance: 0.25,
      coverage: 1,
      confidence: 1,
      comparedJoints: 13,
    };
    const partial = {
      similarity: 0.8,
      distance: 0.25,
      coverage: 0.5,
      confidence: 0.5,
      comparedJoints: 6,
    };

    expect(rankPoseMatch(complete)).toBe(0.8);
    expect(rankPoseMatch(partial)).toBeLessThan(rankPoseMatch(complete));
  });

  it("ranks a complete, slightly different figure above a perfect torso crop", () => {
    const query = createPoseDescriptor(createPose());
    const crop = createPoseDescriptor(
      createPose({
        leftWrist: { x: 0, y: 0, visibility: 0 },
        rightWrist: { x: 0, y: 0, visibility: 0 },
        leftKnee: { x: 0, y: 0, visibility: 0 },
        rightKnee: { x: 0, y: 0, visibility: 0 },
        leftAnkle: { x: 0, y: 0, visibility: 0 },
        rightAnkle: { x: 0, y: 0, visibility: 0 },
      }),
    );
    const fullFigure = createPoseDescriptor(
      createPose({
        leftWrist: { x: -3.4, y: 4.4, visibility: 0.9 },
        rightAnkle: { x: 1.2, y: 8.2, visibility: 0.9 },
      }),
    );
    expect(rankPoseMatch(scorePoseSimilarity(query, fullFigure))).toBeGreaterThan(
      rankPoseMatch(scorePoseSimilarity(query, crop)),
    );
  });

  it("prefers the same bent knees with different proportions over straighter knees", () => {
    const seatedJoints: CanonicalPose2D["joints"] = {
      leftKnee: { x: -2, y: 5, visibility: 1 },
      rightKnee: { x: 2, y: 5, visibility: 1 },
      leftAnkle: { x: -2, y: 7, visibility: 1 },
      rightAnkle: { x: 2, y: 7, visibility: 1 },
    };
    const query = createPoseDescriptor(createPose(seatedJoints));
    const sameGesture = createPoseDescriptor(
      createPose({
        ...seatedJoints,
        leftKnee: { x: -2.4, y: 5.4, visibility: 1 },
        rightKnee: { x: 2.4, y: 5.4, visibility: 1 },
        leftAnkle: { x: -2.4, y: 7.9, visibility: 1 },
        rightAnkle: { x: 2.4, y: 7.9, visibility: 1 },
      }),
    );
    const wrongGesture = createPoseDescriptor(
      createPose({
        ...seatedJoints,
        leftAnkle: { x: -3, y: 7, visibility: 1 },
        rightAnkle: { x: 3, y: 7, visibility: 1 },
      }),
    );
    expect(rankPoseMatch(scorePoseSimilarity(query, sameGesture))).toBeGreaterThan(
      rankPoseMatch(scorePoseSimilarity(query, wrongGesture)),
    );
  });
});

describe("scorePoseSimilarity", () => {
  it("selects a mirrored candidate when it is the closer orientation", () => {
    const pose = createPose();
    const score = scorePoseSimilarity(
      createPoseDescriptor(pose),
      createMirroredPoseDescriptor(pose),
    );

    expect(score).toMatchObject({ similarity: 1, distance: 0, mirrored: true });
  });

  it("requires evidence from both hips and knees to infer a tuck", () => {
    expect(pairedTuck([1, 1, 0.32, 0.3, 0.6, 0.54])).toBeCloseTo(0.22);
    expect(pairedTuck([1, 1, 0.32, 0.82, 0.6, 0.54])).toBe(0);
    expect(pairedTuck([1, 1, 0.32, 0.3, null, 0.54])).toBe(0);
    expect(pairedTuck([1, 1, 0.32, null, 0.6, 0.54])).toBe(0);
  });

  it("distinguishes a deep crouch from a chair at identical screen coordinates", () => {
    const pose = createMannequinDescriptor(createPose());
    const depth = (knee: number, hip: number) => ({
      ...pose,
      articulation: [0.7, 0.7, knee, knee, hip, hip],
    });
    const low = depth(0.34, 0.58);
    const sitting = depth(0.46, 0.46);
    const crouching = depth(0.21, 0.71);
    const distance = (p: typeof low) => scorePoseSimilarity(low, p).distance;
    expect(distance(low)).toBe(0);
    expect(distance(crouching)).toBeLessThan(distance(sitting));
  });
  it("prefers the direct orientation when both scores are tied", () => {
    const descriptor = createPoseDescriptor(createPose());

    expect(scorePoseSimilarity(descriptor, descriptor).mirrored).toBe(false);
  });

  it("ignores insignificant mirrored-score noise", () => {
    const query = createPoseDescriptor(createPose());
    const mirrored = createMirroredPoseDescriptor(createPose());
    const almostSymmetric = {
      ...query,
      coordinates: query.coordinates.map(
        (coordinate, index) => coordinate * 0.499 + (mirrored.coordinates[index] ?? 0) * 0.501,
      ),
    };

    expect(scorePoseSimilarity(query, almostSymmetric).mirrored).toBe(false);
  });
});

describe("pose validation", () => {
  it("rejects missing or low-visibility anchors", () => {
    expect(() =>
      createPoseDescriptor(createPose({ leftHip: { x: -1, y: 4, visibility: 0.1 } })),
    ).toThrowError(PoseMatchingError);

    try {
      createPoseDescriptor(createPose({ leftHip: { x: -1, y: 4, visibility: 0.1 } }));
    } catch (error) {
      expect(error).toMatchObject({ code: "missing_anchor" });
    }
  });

  it("rejects invalid landmarks and poses with no usable scale", () => {
    expect(() =>
      createPoseDescriptor(createPose({ head: { x: Number.NaN, y: 0, visibility: 1 } })),
    ).toThrowError(expect.objectContaining({ code: "invalid_landmark" }));

    expect(() =>
      createPoseDescriptor(
        createPose({
          leftHip: { x: 0, y: 0, visibility: 1 },
          rightHip: { x: 0, y: 0, visibility: 1 },
          leftShoulder: { x: 0, y: 0, visibility: 1 },
          rightShoulder: { x: 0, y: 0, visibility: 1 },
        }),
      ),
    ).toThrowError(expect.objectContaining({ code: "degenerate_pose" }));
  });

  it("keeps near-foreshortened torso coordinates bounded by shoulder width", () => {
    const descriptor = createPoseDescriptor(
      createPose({
        leftShoulder: { x: -1, y: 4.000_001, visibility: 1 },
        rightShoulder: { x: 1, y: 4.000_001, visibility: 1 },
      }),
    );

    expect(Math.max(...descriptor.coordinates.map(Math.abs))).toBeLessThan(5);
  });
});
