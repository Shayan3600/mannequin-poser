import { Object3D, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import type { CanonicalPose2D } from "../../pose-matching";
import {
  type CanonicalJointObjects,
  createPoseProjectionSignature,
  hasAllCanonicalJoints,
  PoseProjectionGate,
  projectCanonicalPose,
} from "./poseProjection";

function createCamera() {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  return camera;
}

function poseAt(x: number): CanonicalPose2D {
  return {
    schemaVersion: 1,
    joints: {
      head: { x, y: 0.2, visibility: 1 },
    },
  };
}

describe("projectCanonicalPose", () => {
  it("projects world positions into top-left-origin normalized coordinates", () => {
    const center = new Object3D();
    const left = new Object3D();
    const above = new Object3D();
    left.position.x = -1;
    above.position.y = 1;

    const pose = projectCanonicalPose(
      { head: center, leftShoulder: left, rightShoulder: above },
      createCamera(),
    );

    expect(pose.joints.head).toEqual({ x: 0.5, y: 0.5, visibility: 1 });
    expect(pose.joints.leftShoulder?.x).toBeLessThan(0.5);
    expect(pose.joints.rightShoulder?.y).toBeLessThan(0.5);
  });

  it("uses the rig hierarchy's current world transform and marks clipped joints invisible", () => {
    const parent = new Object3D();
    const joint = new Object3D();
    parent.add(joint);
    parent.position.x = 1;

    const first = projectCanonicalPose({ leftWrist: joint }, createCamera());
    parent.position.x = 100;
    const clipped = projectCanonicalPose({ leftWrist: joint }, createCamera());

    expect(first.joints.leftWrist?.x).toBeGreaterThan(0.5);
    expect(clipped.joints.leftWrist?.visibility).toBe(0);
  });

  it("converts horizontal coordinates into height-relative units", () => {
    const center = new Object3D();
    const projected = projectCanonicalPose({ head: center }, createCamera(), 2);

    expect(projected.joints.head).toEqual({ x: 1, y: 0.5, visibility: 1 });
  });

  it("hides only the far limb when a profile projection overlaps both sides", () => {
    const jointAt = (x: number, y: number, z: number) => {
      const joint = new Object3D();
      joint.position.set(x, y, z);
      return joint;
    };
    const rig = {
      leftShoulder: jointAt(-0.5, 1, 0),
      rightShoulder: jointAt(0.5, 1, 0),
      leftHip: jointAt(-0.5, -1, 0),
      rightHip: jointAt(0.5, -1, 0),
      leftWrist: jointAt(-0.5, 0, 0),
      rightWrist: jointAt(0.5, 0, 0),
    };
    const camera = createCamera();
    const front = projectCanonicalPose(rig, camera);
    expect(front.joints.leftWrist?.visibility).toBe(1);
    expect(front.joints.rightWrist?.visibility).toBe(1);
    camera.position.set(10, 0, 0);
    camera.lookAt(0, 0, 0);
    const profile = projectCanonicalPose(rig, camera);
    expect(profile.joints.leftWrist?.visibility).toBe(0);
    expect(profile.joints.rightWrist?.visibility).toBe(1);
    expect(profile.joints.leftShoulder?.visibility).toBe(1);
  });

  it("retains real knee flexion when camera projection hides the bend", () => {
    const hip = new Object3D();
    const knee = new Object3D();
    const ankle = new Object3D();
    knee.position.set(0, 0, 1);
    ankle.position.set(0, -1, 1);
    const joints = { leftHip: hip, leftKnee: knee, leftAnkle: ankle };
    const camera = createCamera();
    expect(projectCanonicalPose(joints, camera).articulation?.[2]).toBeCloseTo(0.5);
    camera.position.set(10, 0, 0);
    camera.lookAt(0, 0, 0);
    expect(projectCanonicalPose(joints, camera).articulation?.[2]).toBeCloseTo(0.5);
  });

  it("keeps projected landmarks finite when a joint reaches the camera plane", () => {
    const joint = new Object3D();
    joint.position.z = 10;

    expect(projectCanonicalPose({ head: joint }, createCamera()).joints.head).toEqual({
      x: 0,
      y: 0,
      visibility: 0,
    });
  });

  it("reports whether all thirteen canonical rig joints are registered", () => {
    const partial: CanonicalJointObjects = { head: new Object3D() };
    expect(hasAllCanonicalJoints(partial)).toBe(false);

    const complete = Object.fromEntries(
      [
        "head",
        "leftShoulder",
        "rightShoulder",
        "leftElbow",
        "rightElbow",
        "leftWrist",
        "rightWrist",
        "leftHip",
        "rightHip",
        "leftKnee",
        "rightKnee",
        "leftAnkle",
        "rightAnkle",
      ].map((jointId) => [jointId, new Object3D()]),
    ) as CanonicalJointObjects;
    expect(hasAllCanonicalJoints(complete)).toBe(true);
  });
});

describe("PoseProjectionGate", () => {
  it("throttles changed poses and deduplicates equivalent projections", () => {
    const gate = new PoseProjectionGate(100);
    const first = poseAt(0.1);
    const changed = poseAt(0.2);

    expect(gate.shouldEmit(first, 0)).toBe(true);
    expect(gate.shouldEmit(changed, 50)).toBe(false);
    expect(gate.pendingMs).toBe(50);
    expect(gate.shouldEmit(changed, 100)).toBe(true);
    expect(gate.pendingMs).toBe(0);
    expect(gate.shouldEmit(changed, 1_000)).toBe(false);
  });

  it("cancels the deferred frame if a hand moves back to the last projection", () => {
    const gate = new PoseProjectionGate(100);
    gate.shouldEmit(poseAt(0.2), 0);
    gate.shouldEmit(poseAt(0.4), 80);
    expect(gate.pendingMs).toBe(20);
    expect(gate.shouldEmit(poseAt(0.2), 95)).toBe(false);
    expect(gate.pendingMs).toBe(0);
  });

  it("deduplicates sub-pixel projection noise at four decimal places", () => {
    expect(createPoseProjectionSignature(poseAt(0.1))).toBe(
      createPoseProjectionSignature(poseAt(0.100_001)),
    );
  });
});
