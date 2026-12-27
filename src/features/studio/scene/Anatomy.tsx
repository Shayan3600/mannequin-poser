import { useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, Quaternion, Vector3 } from "three";
import type { PoseFrame, Side } from "../model/poseTypes";
import { ankleHeight, ankleOffset, leg, legLength } from "../model/stance";
import { rotationEuler } from "./limbIK";

import { Timber } from "./Timber";

const maple = "#dfb17c";
const accent = "#ad6e40";
const socket = "#804829";
type Section = readonly [height: number, width: number, depth: number, forward?: number];

// Rings are ordered from bottom to top. Independent front/back offsets give
// the chin, rib cage, calves and toe box a different silhouette in profile.
function loft(sections: readonly Section[]) {
  const segments = 56;
  const vertices: number[] = [];
  const indices: number[] = [];
  sections.forEach(([y, width, depth, z = 0], row) => {
    for (let i = 0; i < segments; i++) {
      const angle = (i * 2 * Math.PI) / segments;
      vertices.push(Math.sin(angle) * width, y, z + Math.cos(angle) * depth);
      if (!row) continue;
      const a = (row - 1) * segments + i;
      const b = (row - 1) * segments + ((i + 1) % segments);
      indices.push(a, b, a + segments, b, b + segments, a + segments);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Form({
  sections,
  color = maple,
  scaleY = 1,
}: {
  sections: readonly Section[];
  color?: string;
  scaleY?: number;
}) {
  const geometry = useMemo(() => loft(sections), [sections]);
  return (
    <mesh geometry={geometry} scale={[1, scaleY, 1]} castShadow receiveShadow>
      <Timber color={color} />
    </mesh>
  );
}

function Oval({
  position,
  scale,
  color = maple,
}: {
  position: [number, number, number];
  scale: [number, number, number];
  color?: string;
}) {
  return (
    <mesh position={position} scale={scale} castShadow>
      <sphereGeometry args={[1, 32, 22]} />
      <meshStandardMaterial color={color} roughness={0.64} />
    </mesh>
  );
}

const pelvis: Section[] = [
  [-0.155, 0, 0],
  [-0.13, 0.14, 0.104],
  [-0.07, 0.241, 0.16, -0.024],
  [0.015, 0.294, 0.19, -0.025],
  [0.11, 0.296, 0.189, -0.015],
  [0.193, 0.255, 0.167],
  [0.21, 0.234, 0.156],
  [0.21, 0, 0],
];
const chest: Section[] = [
  [0.187, 0, 0],
  [0.19, 0.199, 0.136],
  [0.196, 0.218, 0.143],
  [0.23, 0.243, 0.164],
  [0.36, 0.289, 0.194, 0.01],
  [0.46, 0.328, 0.21, 0.017],
  [0.54, 0.351, 0.22, 0.018],
  [0.63, 0.371, 0.224, 0.015],
  [0.716, 0.378, 0.202],
  [0.785, 0.354, 0.178, -0.01],
  [0.821, 0.31, 0.164, -0.014],
  [0.855, 0.218, 0.133, -0.014],
  [0.882, 0.157, 0.116, -0.01],
  [0.886, 0, 0],
];
const head: Section[] = [
  [-0.237, 0, 0, 0.096],
  [-0.228, 0.063, 0.064, 0.094],
  [-0.191, 0.103, 0.12, 0.053],
  [-0.135, 0.139, 0.16, 0.019],
  [-0.066, 0.166, 0.198, 0.003],
  [0.025, 0.181, 0.213, -0.004],
  [0.104, 0.175, 0.205, -0.01],
  [0.164, 0.148, 0.18, -0.015],
  [0.209, 0.105, 0.126, -0.019],
  [0.235, 0.05, 0.064, -0.02],
  [0.241, 0, 0, -0.02],
];

export function Pelvis() {
  return <Form sections={pelvis} color="#cc9059" />;
}

export function Trunk() {
  return (
    <>
      <Oval position={[0, 0.146, 0]} scale={[0.218, 0.19, 0.145]} color={socket} />
      <Form sections={chest} color="#daa369" />
      <Oval position={[0, 0.916, -0.008]} scale={[0.109, 0.158, 0.106]} color={accent} />
    </>
  );
}

const nose: Section[] = [
  [-0.096, 0, 0, 0.189],
  [-0.09, 0.026, 0.017, 0.199],
  [-0.079, 0.036, 0.026, 0.209],
  [-0.063, 0.032, 0.033, 0.212],
  [-0.012, 0.019, 0.019, 0.209],
  [0.029, 0, 0, 0.196],
];

// Two inlaid construction lines describe the head tilt without a face.
function HeadGuides() {
  const geometry = useMemo(() => {
    const line: Section[] = [
      [-0.007, 0.18, 0.212, -0.001],
      [-0.002, 0.181, 0.213, -0.002],
    ];
    return loft(line);
  }, []);
  return (
    <>
      <mesh geometry={geometry}>
        <meshStandardMaterial color="#915729" roughness={0.66} />
      </mesh>
      <mesh>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[
              new Float32Array(
                head
                  .slice(1, -1)
                  .flatMap(([y, , d, z = 0]) => [
                    -0.0025,
                    y,
                    d + z + 0.0015,
                    0.0025,
                    y,
                    d + z + 0.0015,
                  ]),
              ),
              3,
            ]}
          />
          <bufferAttribute
            attach="index"
            args={[
              new Uint16Array(
                head.slice(2, -1).flatMap((_, i) => {
                  const j = i * 2;
                  return [j, j + 1, j + 2, j + 1, j + 3, j + 2];
                }),
              ),
              1,
            ]}
          />
        </bufferGeometry>
        <meshBasicMaterial color="#b77b43" />
      </mesh>
    </>
  );
}

export function Head() {
  return (
    <>
      <Form sections={head} color="#e7bd8c" />
      <Form sections={nose} color="#dfa975" />
      <HeadGuides />
      {[-1, 1].map((sign) => (
        <Oval key={sign} position={[sign * 0.166, -0.052, -0.006]} scale={[0.027, 0.058, 0.037]} />
      ))}
    </>
  );
}

const segments = {
  upperArm: [
    [-0.925, 0, 0],
    [-0.898, 0.056, 0.056],
    [-0.873, 0.072, 0.075],
    [-0.72, 0.091, 0.104],
    [-0.47, 0.106, 0.124, 0.009],
    [-0.32, 0.119, 0.128],
    [-0.265, 0.125, 0.133],
    [-0.208, 0.12, 0.123],
    [-0.191, 0.099, 0.102],
    [0, 0, 0],
  ],
  forearm: [
    [-1, 0, 0],
    [-0.94, 0.055, 0.062],
    [-0.77, 0.061, 0.071],
    [-0.48, 0.076, 0.092],
    [-0.3, 0.092, 0.103],
    [-0.18, 0.094, 0.096],
    [-0.08, 0.074, 0.076],
    [0, 0, 0],
  ],
  thigh: [
    [-0.98, 0, 0],
    [-0.91, 0.097, 0.109],
    [-0.74, 0.121, 0.14, 0.005],
    [-0.46, 0.148, 0.172, 0.01],
    [-0.24, 0.157, 0.181],
    [-0.1, 0.149, 0.163],
    [-0.02, 0.118, 0.123],
    [0, 0, 0],
  ],
  shin: [
    [-1, 0, 0],
    [-0.945, 0.068, 0.073],
    [-0.79, 0.07, 0.082, -0.006],
    [-0.55, 0.096, 0.115, -0.022],
    [-0.36, 0.117, 0.138, -0.025],
    [-0.23, 0.115, 0.126, -0.009],
    [-0.13, 0.098, 0.101],
    [-0.118, 0.088, 0.09],
    [0, 0, 0],
  ],
} satisfies Record<string, Section[]>;

export function Limb({ part, length }: { part: keyof typeof segments; length: number }) {
  return <Form sections={segments[part]} scaleY={length} />;
}

export function Hand({ side }: { side: Side }) {
  const sign = side === "left" ? -1 : 1;
  return (
    <>
      <Oval position={[0, 0, 0]} scale={[0.062, 0.064, 0.065]} color={accent} />
      <Oval position={[0, -0.104, 0]} scale={[0.055, 0.11, 0.085]} />
      <group rotation={[0, 0, sign * 0.12]}>
        <Oval position={[0, -0.222, 0]} scale={[0.042, 0.105, 0.075]} />
      </group>
      <Oval position={[-sign * 0.044, -0.116, 0.072]} scale={[0.034, 0.074, 0.035]} />
    </>
  );
}

const foot: Section[] = [
  [-ankleHeight, 0, 0, 0.118],
  [-ankleHeight, 0.095, 0.224, 0.118],
  [-0.11, 0.106, 0.24, 0.12],
  [-0.073, 0.107, 0.235, 0.118],
  [-0.049, 0.102, 0.213, 0.102],
  [-0.023, 0.092, 0.151, 0.049],
  [0.026, 0.081, 0.103, 0.007],
  [0.05, 0.062, 0.072],
  [0.06, 0, 0],
];

export function Foot({ frame, side }: { frame: PoseFrame; side: Side }) {
  const hip = frame.joints[`${side}Hip`];
  const knee = frame.joints[`${side}Knee`];
  const clearance = Math.max(0, legLength + frame.rootHeight + ankleOffset(frame, side).y);
  const shin = new Quaternion()
    .setFromEuler(rotationEuler(hip, leg.order))
    .multiply(new Quaternion().setFromEuler(rotationEuler(knee)));
  // Keep the entire sole clear, including the long toe when pointing down.
  const pitch = Math.min(
    clearance / 0.36,
    Math.max(-0.33, Math.min(0.75, ((hip[0] + knee[0]) * Math.PI) / 180)),
  );
  const sole = new Quaternion()
    .setFromAxisAngle(new Vector3(0, 1, 0), (hip[1] * Math.PI) / 180)
    .multiply(
      new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.max(-clearance / 0.12, pitch)),
    );
  return (
    <group quaternion={shin.invert().multiply(sole)}>
      <Oval position={[0, 0, 0]} scale={[0.074, 0.079, 0.083]} color={accent} />
      <Form sections={foot} />
    </group>
  );
}
