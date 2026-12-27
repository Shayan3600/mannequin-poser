import { describe, expect, it } from "vitest";
import { PoseMatchingError } from "../pose-matching";
import {
  createPoseDescriptorFromMediaPipeLandmarks,
  type MediaPipePoseLandmark,
  mapMediaPipeLandmarksToCanonicalPose,
  measureArticulation,
  mediaPipeLandmarkIndices,
} from "./mediapipePose";

function makeLandmarks(): MediaPipePoseLandmark[] {
  return Array.from({ length: 33 }, (_, index) => ({
    x: index / 100,
    y: index / 50,
    visibility: 0.9,
  }));
}

describe("mapMediaPipeLandmarksToCanonicalPose", () => {
  it("uses the same elbow, knee and thigh order as the photo catalog", () => {
    const points = makeLandmarks();
    const world = points.map(() => ({ x: 0, y: 0, z: 0 }));
    for (const side of [0, 1]) {
      const x = side === 0 ? 1 : -1;
      for (const [index, y, z] of [
        [11, 0, 0],
        [13, 1, 0],
        [15, 2, 0],
        [23, 2, 0],
        [25, 2, 1],
        [27, 3, 1],
      ] as const) {
        world[index + side] = { x, y, z };
      }
    }
    const descriptor = createPoseDescriptorFromMediaPipeLandmarks(points, 1, world);
    expect(descriptor.articulation).toEqual([1, 1, 0.5, 0.5, 0.5, 0.5]);
    points[27] = { x: 1.1, y: 0.5, visibility: 1 };
    points[14] = { x: 0, y: 0.5, visibility: 0.59 };
    expect(measureArticulation(points, world)).toEqual([1, null, null, 0.5, 0.5, 0.5]);
    expect(measureArticulation(points, [])).toEqual([null, null, null, null, null, null]);
    expect(createPoseDescriptorFromMediaPipeLandmarks(points).articulation).toBeUndefined();
  });
  it("maps MediaPipe body landmarks and uses the ear midpoint for the head", () => {
    const landmarks = makeLandmarks();
    landmarks[mediaPipeLandmarkIndices.leftEar] = { x: 0.2, y: 0.1, visibility: 0.8 };
    landmarks[mediaPipeLandmarkIndices.rightEar] = { x: 0.4, y: 0.1, visibility: 0.7 };
    const pose = mapMediaPipeLandmarksToCanonicalPose(landmarks);

    expect(pose.joints.head).toMatchObject({ y: 0.1, visibility: 0.7 });
    expect(pose.joints.head?.x).toBeCloseTo(0.3);
    expect(pose.joints.leftShoulder).toEqual({ x: 0.11, y: 0.22, visibility: 0.9 });
    expect(pose.joints.rightAnkle).toEqual({ x: 0.28, y: 0.56, visibility: 0.9 });
  });

  it("falls back to the nose when it is more visible than the ears", () => {
    const landmarks = makeLandmarks();
    landmarks[mediaPipeLandmarkIndices.nose] = { x: 0.5, y: 0.2, visibility: 0.95 };
    landmarks[mediaPipeLandmarkIndices.leftEye] = { x: 0.25, y: 0.15, visibility: 0.2 };
    landmarks[mediaPipeLandmarkIndices.rightEye] = { x: 0.35, y: 0.15, visibility: 0.3 };
    landmarks[mediaPipeLandmarkIndices.leftEar] = { x: 0.2, y: 0.1, visibility: 0.2 };
    landmarks[mediaPipeLandmarkIndices.rightEar] = { x: 0.4, y: 0.1, visibility: 0.3 };

    expect(mapMediaPipeLandmarksToCanonicalPose(landmarks).joints.head).toEqual({
      x: 0.5,
      y: 0.2,
      visibility: 0.95,
    });
  });

  it("uses the strongest head fallback when every candidate is below the preferred threshold", () => {
    const landmarks = makeLandmarks();
    landmarks[mediaPipeLandmarkIndices.nose] = { x: 0.5, y: 0.2, visibility: 0.05 };
    landmarks[mediaPipeLandmarkIndices.leftEye] = { x: 0.25, y: 0.15, visibility: 0.48 };
    landmarks[mediaPipeLandmarkIndices.rightEye] = { x: 0.35, y: 0.15, visibility: 0.49 };
    landmarks[mediaPipeLandmarkIndices.leftEar] = { x: 0.2, y: 0.1, visibility: 0.2 };
    landmarks[mediaPipeLandmarkIndices.rightEar] = { x: 0.4, y: 0.1, visibility: 0.3 };

    expect(mapMediaPipeLandmarksToCanonicalPose(landmarks).joints.head).toEqual({
      x: 0.3,
      y: 0.15,
      visibility: 0.48,
    });
  });

  it("produces aspect-invariant descriptors for the same pixel-space skeleton", () => {
    const square = makeLandmarks();
    const landscape = square.map((landmark) => ({ ...landmark, x: landmark.x / 2 }));

    const { imageFrame: wide, ...wideGeometry } = createPoseDescriptorFromMediaPipeLandmarks(
      landscape,
      2,
    );
    const { imageFrame: normal, ...squareGeometry } = createPoseDescriptorFromMediaPipeLandmarks(
      square,
      1,
    );
    expect(wideGeometry).toEqual(squareGeometry);
    if (!wide || !normal) throw Error("Missing image-frame transform");
    expect(wide).toEqual([normal[0] / 2, normal[1], normal[2] / 2, normal[3]]);
  });

  it("drops invalid landmarks and clamps confidence to the descriptor range", () => {
    const landmarks = makeLandmarks();
    landmarks[mediaPipeLandmarkIndices.leftWrist] = {
      x: Number.NaN,
      y: 0.4,
      visibility: 0.9,
    };
    landmarks[mediaPipeLandmarkIndices.rightWrist] = { x: 0.4, y: 0.4, visibility: 2 };
    landmarks[mediaPipeLandmarkIndices.leftAnkle] = { x: 0.4, y: 1.25, visibility: 0.8 };
    const pose = mapMediaPipeLandmarksToCanonicalPose(landmarks);

    expect(pose.joints.leftWrist).toBeUndefined();
    expect(pose.joints.leftAnkle).toBeUndefined();
    expect(pose.joints.rightWrist?.visibility).toBe(1);
  });
});

describe("createPoseDescriptorFromMediaPipeLandmarks", () => {
  it("builds the existing versioned canonical descriptor", () => {
    const descriptor = createPoseDescriptorFromMediaPipeLandmarks(makeLandmarks());

    expect(descriptor.version).toBe("pose-2d-v2");
    expect(descriptor.coordinates).toHaveLength(26);
    expect(descriptor.visibility).toHaveLength(13);
  });

  it("rejects detections without the anchors required for normalization", () => {
    expect(() => createPoseDescriptorFromMediaPipeLandmarks([])).toThrowError(PoseMatchingError);
  });

  it("rejects invalid source aspect ratios", () => {
    expect(() => createPoseDescriptorFromMediaPipeLandmarks(makeLandmarks(), 0)).toThrowError(
      expect.objectContaining({ code: "invalid_landmark" }),
    );
  });
});
