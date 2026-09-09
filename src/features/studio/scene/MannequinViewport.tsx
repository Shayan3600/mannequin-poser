import { OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import type { JointId, PoseFrame, Rotation } from "../model/poseTypes";

interface MannequinViewportProps {
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  onCanvasReady: (canvas: HTMLCanvasElement) => void;
}

interface SelectablePartProps {
  jointId: JointId;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  children: React.ReactNode;
}

function radians(rotation: Rotation): Rotation {
  return rotation.map((value) => (value * Math.PI) / 180) as Rotation;
}

function SelectablePart({ jointId, selectedJoint, onSelectJoint, children }: SelectablePartProps) {
  const select = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelectJoint(jointId);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: This is a Three.js scene node; equivalent keyboard controls are rendered in the DOM.
    <group onClick={select}>
      {children}
      {jointId === selectedJoint ? (
        <mesh>
          <sphereGeometry args={[0.17, 18, 18]} />
          <meshBasicMaterial color="#32d4dc" wireframe transparent opacity={0.9} />
        </mesh>
      ) : null}
    </group>
  );
}

function Limb({ length, radius = 0.105 }: { length: number; radius?: number }) {
  return (
    <mesh position={[0, -length / 2, 0]} castShadow>
      <capsuleGeometry args={[radius, length - radius * 2, 8, 18]} />
      <meshStandardMaterial color="#d49a7e" roughness={0.72} />
    </mesh>
  );
}

function Arm({
  side,
  frame,
  selectedJoint,
  onSelectJoint,
}: {
  side: "left" | "right";
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
}) {
  const shoulderId = `${side}Shoulder` as JointId;
  const elbowId = `${side}Elbow` as JointId;
  const x = side === "left" ? -0.4 : 0.4;

  return (
    <group position={[x, 0.77, 0]} rotation={radians(frame.joints[shoulderId])}>
      <SelectablePart
        jointId={shoulderId}
        selectedJoint={selectedJoint}
        onSelectJoint={onSelectJoint}
      >
        <mesh castShadow>
          <sphereGeometry args={[0.135, 18, 18]} />
          <meshStandardMaterial color="#c9765c" roughness={0.7} />
        </mesh>
        <Limb length={0.68} />
      </SelectablePart>
      <group position={[0, -0.68, 0]} rotation={radians(frame.joints[elbowId])}>
        <SelectablePart
          jointId={elbowId}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
        >
          <mesh castShadow>
            <sphereGeometry args={[0.12, 18, 18]} />
            <meshStandardMaterial color="#c9765c" roughness={0.7} />
          </mesh>
          <Limb length={0.58} radius={0.09} />
          <mesh position={[0, -0.62, 0]} castShadow>
            <sphereGeometry args={[0.11, 18, 18]} />
            <meshStandardMaterial color="#e1aa8e" roughness={0.75} />
          </mesh>
        </SelectablePart>
      </group>
    </group>
  );
}

function Leg({
  side,
  frame,
  selectedJoint,
  onSelectJoint,
}: {
  side: "left" | "right";
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
}) {
  const hipId = `${side}Hip` as JointId;
  const kneeId = `${side}Knee` as JointId;
  const x = side === "left" ? -0.2 : 0.2;

  return (
    <group position={[x, 0.02, 0]} rotation={radians(frame.joints[hipId])}>
      <SelectablePart jointId={hipId} selectedJoint={selectedJoint} onSelectJoint={onSelectJoint}>
        <mesh castShadow>
          <sphereGeometry args={[0.15, 18, 18]} />
          <meshStandardMaterial color="#b96754" roughness={0.74} />
        </mesh>
        <Limb length={0.82} radius={0.13} />
      </SelectablePart>
      <group position={[0, -0.82, 0]} rotation={radians(frame.joints[kneeId])}>
        <SelectablePart
          jointId={kneeId}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
        >
          <mesh castShadow>
            <sphereGeometry args={[0.135, 18, 18]} />
            <meshStandardMaterial color="#c9765c" roughness={0.72} />
          </mesh>
          <Limb length={0.76} radius={0.105} />
          <mesh position={[0, -0.79, 0.08]} castShadow>
            <boxGeometry args={[0.2, 0.13, 0.42]} />
            <meshStandardMaterial color="#d49a7e" roughness={0.8} />
          </mesh>
        </SelectablePart>
      </group>
    </group>
  );
}

function ArticulatedMannequin({
  frame,
  selectedJoint,
  onSelectJoint,
}: Omit<MannequinViewportProps, "onCanvasReady">) {
  return (
    <group position={[0, 0.92 + frame.rootHeight, 0]}>
      <mesh castShadow>
        <sphereGeometry args={[0.3, 24, 24]} />
        <meshStandardMaterial color="#b96754" roughness={0.75} />
      </mesh>

      <group position={[0, 0.08, 0]} rotation={radians(frame.joints.torso)}>
        <SelectablePart jointId="torso" selectedJoint={selectedJoint} onSelectJoint={onSelectJoint}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <capsuleGeometry args={[0.31, 0.52, 8, 20]} />
            <meshStandardMaterial color="#c9765c" roughness={0.75} />
          </mesh>
        </SelectablePart>

        <Arm
          side="left"
          frame={frame}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
        />
        <Arm
          side="right"
          frame={frame}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
        />

        <group position={[0, 0.96, 0]} rotation={radians(frame.joints.neck)}>
          <SelectablePart
            jointId="neck"
            selectedJoint={selectedJoint}
            onSelectJoint={onSelectJoint}
          >
            <mesh position={[0, 0.28, 0]} castShadow>
              <sphereGeometry args={[0.29, 28, 28]} />
              <meshStandardMaterial color="#e3ad91" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.3, 0.27]} castShadow>
              <coneGeometry args={[0.055, 0.13, 16]} />
              <meshStandardMaterial color="#bc745c" roughness={0.72} />
            </mesh>
          </SelectablePart>
        </group>
      </group>

      <Leg side="left" frame={frame} selectedJoint={selectedJoint} onSelectJoint={onSelectJoint} />
      <Leg side="right" frame={frame} selectedJoint={selectedJoint} onSelectJoint={onSelectJoint} />
    </group>
  );
}

export function MannequinViewport({
  frame,
  selectedJoint,
  onSelectJoint,
  onCanvasReady,
}: MannequinViewportProps) {
  return (
    <section className="viewport" aria-labelledby="viewport-title">
      <h2 className="sr-only" id="viewport-title">
        Interactive 3D mannequin studio
      </h2>
      <Canvas
        camera={{ position: [4, 2.8, 5.5], fov: 38 }}
        shadows="basic"
        dpr={[1, 1.5]}
        gl={{ preserveDrawingBuffer: true }}
        onCreated={({ gl }) => onCanvasReady(gl.domElement)}
      >
        <color attach="background" args={["#242120"]} />
        <ambientLight intensity={1.4} />
        <directionalLight position={[3, 5, 4]} intensity={3.2} castShadow />
        <ArticulatedMannequin
          frame={frame}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
        />
        <gridHelper args={[10, 10, "#5c5551", "#373231"]} position={[0, -0.66, 0]} />
        <OrbitControls makeDefault target={[0, 0.85, 0]} enableDamping />
      </Canvas>
      <p className="viewport-hint">Drag to orbit · Scroll to zoom · Select a joint to edit</p>
    </section>
  );
}
