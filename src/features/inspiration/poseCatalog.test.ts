import { describe, expect, it } from "vitest";
import { type CanonicalPose2D, createPoseDescriptor } from "../pose-matching";
import { parsePoseCatalog, rankCatalogReferences } from "./poseCatalog";

function figure(raised: boolean, variation = 0): CanonicalPose2D {
  const joint = (x: number, y: number) => ({ x, y, visibility: 1 });
  return {
    schemaVersion: 1,
    joints: {
      head: joint(0, -1.6),
      leftShoulder: joint(-0.45, -1),
      rightShoulder: joint(0.45, -1),
      leftElbow: joint(-0.65, raised ? -1.5 : -0.45),
      rightElbow: joint(0.55, -0.5),
      leftWrist: joint(-0.6, raised ? -2.05 - variation : 0.1),
      rightWrist: joint(0.7, 0),
      leftHip: joint(-0.35, 0),
      rightHip: joint(0.35, 0),
      leftKnee: joint(-0.35, 0.95 + variation),
      rightKnee: joint(0.4, 0.95 + variation),
      leftAnkle: joint(-0.35, 1.7 + variation),
      rightAnkle: joint(0.4, 1.7 + variation),
    },
  };
}

function row(id: number, raised: boolean, variation = 0) {
  const pose = createPoseDescriptor(figure(raised, variation));
  return {
    id: id.toString(16).padStart(16, "0"),
    title: `Figure ${id}`,
    creator: `Artist ${id}`,
    landingUrl: `https://www.flickr.com/photos/test/${id}`,
    creatorUrl: "https://www.flickr.com/people/test/",
    thumbnailUrl: "https://live.staticflickr.com/test.jpg",
    poses: [[pose.coordinates, pose.visibility]],
  };
}

describe("indexed photo matching", () => {
  it("keeps training photos on the correct mirror and validates the source frame", () => {
    const old = row(1, false);
    const newer = {
      ...old,
      split: "train",
      poses: old.poses.map((p) => [...p, [1, 1, 1, 1, 0, 0], [0.46, 0.5, 0.15, 0.19]]),
    };
    const parse = (item: unknown) =>
      parsePoseCatalog({ schema: 2, descriptor: "pose-2d-v2", images: [item] });
    const [photo] = parse(newer);
    expect(photo?.reference.imageUrl).toBe(
      "https://open-images-dataset.s3.amazonaws.com/train/0000000000000001.jpg",
    );
    expect(photo?.descriptors[0]?.imageFrame).toEqual([0.46, 0.5, 0.15, 0.19]);
    expect(parse({ ...newer, split: "../test" })).toHaveLength(0);
    expect(parse({ ...newer, poses: old.poses })).toHaveLength(0);
    expect(
      parse({ ...newer, poses: newer.poses.map((p) => [...p.slice(0, 3), [1, 1, 0, 0]]) }),
    ).toHaveLength(0);
    expect(parse({ ...newer, landingUrl: "https://example.org@flickr.com/unsafe" })).toHaveLength(
      0,
    );
  });
  it("returns the winning person and never lets a chair outweigh straight legs", () => {
    const pose = createPoseDescriptor(figure(false));
    const seated = [0.6, 0.6, 0.47, 0.47, 0.45, 0.45];
    const standing = [0.8, 0.8, 0.92, 0.95, 0.12, 0.08];
    const person = (depth: number[]) => [pose.coordinates, pose.visibility, depth];
    const entries = parsePoseCatalog({
      schema: 1,
      descriptor: "pose-2d-v2",
      images: [
        { ...row(1, false), tags: ["chair"], poses: [person(standing)] },
        { ...row(2, false), poses: [person(standing), person(seated)] },
      ],
    });
    const [winner, other] = rankCatalogReferences(entries, { ...pose, articulation: seated });
    expect(winner?.personIndex).toBe(1);
    expect(winner?.entry.reference.title).toBe("Figure 2");
    expect(other?.order).toBe(other?.score);
  });
  it("reserves the furniture tie-break for seat-like leg angles", () => {
    const pose = createPoseDescriptor(figure(false));
    function chairBonus(knee: number, hip: number) {
      const articulation = [0.7, 0.7, knee, knee, hip, hip];
      const candidate = { ...pose, articulation };
      const entries = parsePoseCatalog({
        schema: 1,
        descriptor: "pose-2d-v2",
        images: [
          {
            ...row(1, false),
            tags: ["chair"],
            poses: [[pose.coordinates, pose.visibility, articulation]],
          },
        ],
      });
      const [result] = rankCatalogReferences(entries, candidate);
      if (!result) throw new Error("Missing chair candidate");
      return result.order - result.score;
    }
    expect(chairBonus(0.47, 0.43)).toBeGreaterThan(0);
    expect(chairBonus(0.43, 0.53)).toBe(0);
    expect(chairBonus(0.34, 0.58)).toBe(0);
  });
  it("validates catalog entries without losing attribution or accepting duplicates", () => {
    const entry = row(1, false);
    const results = parsePoseCatalog({
      schema: 1,
      descriptor: "pose-2d-v2",
      images: [
        entry,
        entry,
        { ...row(2, true), landingUrl: "https://example.test/file" },
        { ...row(3, true), poses: [[[], []]] },
      ],
    });
    expect(results).toHaveLength(1);
    expect(results[0]?.reference).toMatchObject({
      source: "open-images",
      creator: "Artist 1",
      licenseName: "CC BY 2.0",
    });
  });

  it("finds the raised arm on a different figure and reranks for a neutral query", () => {
    const entries = parsePoseCatalog({
      schema: 1,
      descriptor: "pose-2d-v2",
      images: [row(1, false), row(2, true, 0.18)],
    });
    expect(
      rankCatalogReferences(entries, createPoseDescriptor(figure(true)))[0]?.entry.reference.title,
    ).toBe("Figure 2");
    expect(
      rankCatalogReferences(entries, createPoseDescriptor(figure(false)))[0]?.entry.reference.title,
    ).toBe("Figure 1");
  });

  it("separates two similar projections when knee and thigh depth differ", () => {
    const standing = [0.9, 0.9, 0.95, 0.95, 0.05, 0.05];
    const seated = [0.6, 0.6, 0.5, 0.5, 0.48, 0.48];
    const withAngles = (id: number, angles: number[]) => {
      const item = row(id, false);
      return { ...item, poses: item.poses.map((pose) => [...pose, angles]) };
    };
    const entries = parsePoseCatalog({
      schema: 1,
      descriptor: "pose-2d-v2",
      images: [withAngles(1, standing), withAngles(2, seated)],
    });
    const query = createPoseDescriptor({ ...figure(false), articulation: seated });
    const results = rankCatalogReferences(entries, query);
    expect(results.map(({ entry }) => entry.reference.title)).toEqual(["Figure 2", "Figure 1"]);
    expect(results[0]?.score).toBe(1);
    expect(results[1]?.score).toBeLessThan(0.8);
  });
});
