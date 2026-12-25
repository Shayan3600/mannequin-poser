import { OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent, useFrame } from "@react-three/fiber";
import { type ComponentRef, type CSSProperties, useMemo, useRef, useState } from "react";
import type { Object3D } from "three";
import { useReducedMotion } from "../../../shared/useReducedMotion";
import {
  type CanonicalJointId,
  type CanonicalPose2D,
  canonicalJointIds,
} from "../../pose-matching";
import { Icon } from "../components/Icon";
import type { JointId, PoseFrame } from "../model/poseTypes";
import { shoulderHeight, shoulderWidth, spineBase } from "../model/rigGeometry";
import { ankleHeight, floorY, hipDepth, legLength } from "../model/stance";
import type { CameraSnapshot } from "../services/localProjectStore";
import { Foot, Hand, Head, Limb, Pelvis, Trunk } from "./Anatomy";
import {
  type DragActions,
  type HandleLayer,
  LimbHandle,
  limbIds,
  projectHandles,
} from "./LimbHandle";
import { arm, leg, rotationEuler } from "./limbIK";
import { hasAllCanonicalJoints, PoseProjectionGate, projectCanonicalPose } from "./poseProjection";

interface MannequinViewportProps {
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  dragActions: DragActions;
  initialCamera: CameraSnapshot | undefined;
  onCameraChange: (camera: CameraSnapshot) => void;
  onCanvasReady: (canvas: HTMLCanvasElement) => void;
  onPoseProjected: (pose: CanonicalPose2D) => void;
}

type JointRefCallbacks = Record<CanonicalJointId, (joint: Object3D | null) => void>;
type CameraView = CameraSnapshot["view"];
type NamedCameraView = Exclude<CameraView, "free">;

const CAMERA_TARGET = [0, 0.85, 0] as const;
const cameraViews: Record<
  NamedCameraView,
  { label: string; position: readonly [number, number, number] }
> = {
  front: { label: "Front", position: [0, 1.8, 7] },
  "three-quarter": { label: "3/4", position: [4, 2.8, 5.5] },
  side: { label: "Side", position: [7, 1.8, 0] },
};

interface SelectablePartProps {
  jointId: JointId;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  children: React.ReactNode;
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
          <sphereGeometry args={[0.147, 24, 18]} />
          <meshBasicMaterial color="#45e1e3" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  );
}

function Arm({
  side,
  frame,
  selectedJoint,
  onSelectJoint,
  jointRefs,
}: {
  side: "left" | "right";
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  jointRefs: JointRefCallbacks;
}) {
  const shoulderId = side === "left" ? "leftShoulder" : "rightShoulder";
  const elbowId = side === "left" ? "leftElbow" : "rightElbow";
  const wristId = side === "left" ? "leftWrist" : "rightWrist";
  const x = side === "left" ? -shoulderWidth : shoulderWidth;

  return (
    <group
      ref={jointRefs[shoulderId]}
      position={[x, shoulderHeight, 0]}
      rotation={rotationEuler(frame.joints[shoulderId], arm.order)}
    >
      <SelectablePart
        jointId={shoulderId}
        selectedJoint={selectedJoint}
        onSelectJoint={onSelectJoint}
      >
        <mesh castShadow>
          <sphereGeometry args={[0.135, 18, 18]} />
          <meshStandardMaterial color="#c9765c" roughness={0.7} />
        </mesh>
        <Limb part="upperArm" length={arm.upper} />
      </SelectablePart>
      <group
        ref={jointRefs[elbowId]}
        position={[0, -arm.upper, 0]}
        rotation={rotationEuler(frame.joints[elbowId])}
      >
        <SelectablePart
          jointId={elbowId}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
        >
          <mesh castShadow>
            <sphereGeometry args={[0.094, 24, 18]} />
            <meshStandardMaterial color="#c9765c" roughness={0.7} />
          </mesh>
          <Limb part="forearm" length={arm.lower} />
          <group ref={jointRefs[wristId]} position={[0, -arm.lower, 0]}>
            <Hand side={side} />
          </group>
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
  jointRefs,
}: {
  side: "left" | "right";
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  jointRefs: JointRefCallbacks;
}) {
  const hipId = side === "left" ? "leftHip" : "rightHip";
  const kneeId = side === "left" ? "leftKnee" : "rightKnee";
  const ankleId = side === "left" ? "leftAnkle" : "rightAnkle";
  const x = side === "left" ? -0.169 : 0.169;

  return (
    <group
      ref={jointRefs[hipId]}
      position={[x, 0, 0]}
      rotation={rotationEuler(frame.joints[hipId], leg.order)}
    >
      <SelectablePart jointId={hipId} selectedJoint={selectedJoint} onSelectJoint={onSelectJoint}>
        <mesh castShadow>
          <sphereGeometry args={[0.15, 18, 18]} />
          <meshStandardMaterial color="#b96754" roughness={0.74} />
        </mesh>
        <Limb part="thigh" length={leg.upper} />
      </SelectablePart>
      <group
        ref={jointRefs[kneeId]}
        position={[0, -leg.upper, 0]}
        rotation={rotationEuler(frame.joints[kneeId])}
      >
        <SelectablePart
          jointId={kneeId}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
        >
          <mesh castShadow>
            <sphereGeometry args={[0.135, 18, 18]} />
            <meshStandardMaterial color="#c9765c" roughness={0.72} />
          </mesh>
          <Limb part="shin" length={leg.lower} />
          <group ref={jointRefs[ankleId]} position={[0, -leg.lower, 0]}>
            <Foot frame={frame} side={side} />
          </group>
        </SelectablePart>
      </group>
    </group>
  );
}

function ArticulatedMannequin({
  frame,
  selectedJoint,
  onSelectJoint,
  onPoseProjected,
  layer,
}: Pick<MannequinViewportProps, "frame" | "selectedJoint" | "onSelectJoint" | "onPoseProjected"> & {
  layer: HandleLayer;
}) {
  const jointRefs = useMemo(
    () =>
      Object.fromEntries(
        canonicalJointIds.map((jointId) => [
          jointId,
          (joint: Object3D | null) => {
            if (joint) layer.objects[jointId] = joint;
            else delete layer.objects[jointId];
          },
        ]),
      ) as JointRefCallbacks,
    [layer],
  );

  return (
    <>
      <group position={[0, floorY + ankleHeight + legLength + frame.rootHeight, hipDepth(frame)]}>
        <Pelvis />

        <group position={[0, spineBase, 0]} rotation={rotationEuler(frame.joints.torso)}>
          <SelectablePart
            jointId="torso"
            selectedJoint={selectedJoint}
            onSelectJoint={onSelectJoint}
          >
            <Trunk />
          </SelectablePart>

          <Arm
            side="left"
            frame={frame}
            selectedJoint={selectedJoint}
            onSelectJoint={onSelectJoint}
            jointRefs={jointRefs}
          />
          <Arm
            side="right"
            frame={frame}
            selectedJoint={selectedJoint}
            onSelectJoint={onSelectJoint}
            jointRefs={jointRefs}
          />

          <group position={[0, 0.966, 0]} rotation={rotationEuler(frame.joints.neck)}>
            <SelectablePart
              jointId="neck"
              selectedJoint={selectedJoint}
              onSelectJoint={onSelectJoint}
            >
              <group ref={jointRefs.head} position={[0, 0.236, 0.028]}>
                <Head />
              </group>
            </SelectablePart>
          </group>
        </group>

        <Leg
          side="left"
          frame={frame}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
          jointRefs={jointRefs}
        />
        <Leg
          side="right"
          frame={frame}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
          jointRefs={jointRefs}
        />
      </group>
      <PoseProjectionReporter layer={layer} onPoseProjected={onPoseProjected} />
    </>
  );
}

function PoseProjectionReporter({
  layer,
  onPoseProjected,
}: {
  layer: HandleLayer;
  onPoseProjected: (pose: CanonicalPose2D) => void;
}) {
  const gate = useRef(new PoseProjectionGate());

  useFrame(({ camera, size }) => {
    const jointObjects = layer.objects;
    if (!hasAllCanonicalJoints(jointObjects)) return;
    projectHandles(layer, camera, size.width, size.height);
    const pose = projectCanonicalPose(jointObjects, camera, size.width / size.height);
    const timestampMs = performance.now();
    if (gate.current.shouldEmit(pose, timestampMs)) onPoseProjected(pose);
  });

  return null;
}

export function MannequinViewport({
  frame,
  selectedJoint,
  onSelectJoint,
  onCanvasReady,
  onPoseProjected,
  dragActions,
  initialCamera,
  onCameraChange,
}: MannequinViewportProps) {
  const reducedMotion = useReducedMotion();
  const [layer] = useState<HandleLayer>(() => ({ objects: {}, buttons: {} }));
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const orbiting = useRef(false);
  const [cameraView, setCameraView] = useState<CameraView>(initialCamera?.view ?? "three-quarter");
  const cameraViewIndex = cameraView === "front" ? 0 : cameraView === "side" ? 2 : 1;

  const selectCameraView = (view: NamedCameraView) => {
    const orbit = controls.current;
    if (!orbit) return;
    orbiting.current = false;
    // Flush any remaining damping before resetting both the orbit center and position.
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = !reducedMotion;
    orbit.target.set(...CAMERA_TARGET);
    orbit.object.position.set(...cameraViews[view].position);
    orbit.update();
    setCameraView(view);
    onCameraChange({
      view,
      position: orbit.object.position.toArray(),
      target: orbit.target.toArray(),
    });
  };

  return (
    <section className="viewport" aria-labelledby="viewport-title">
      <h2 className="sr-only" id="viewport-title">
        Interactive 3D mannequin studio
      </h2>
      <Canvas
        camera={{
          position: initialCamera?.position ?? [...cameraViews["three-quarter"].position],
          fov: 38,
        }}
        shadows="percentage"
        dpr={[1, 1.5]}
        gl={{ preserveDrawingBuffer: true }}
        onCreated={({ gl }) => onCanvasReady(gl.domElement)}
      >
        <color attach="background" args={["#19171d"]} />
        <fog attach="fog" args={["#19171d", 7, 13]} />
        <hemisphereLight args={["#fff3e5", "#878292", 1.65]} />
        <directionalLight
          position={[3.5, 6, 4]}
          color="#ffe8d5"
          intensity={2.5}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-normalBias={0.015}
        />
        <directionalLight position={[-3, 3, -4]} color="#e4e9ff" intensity={2.1} />
        <pointLight position={[-3, 2.5, 2]} color="#7775ff" intensity={18} distance={8} />
        <ArticulatedMannequin
          layer={layer}
          frame={frame}
          selectedJoint={selectedJoint}
          onSelectJoint={onSelectJoint}
          onPoseProjected={onPoseProjected}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, floorY, 0]} receiveShadow>
          <circleGeometry args={[3.4, 64]} />
          <meshStandardMaterial color="#29252f" roughness={0.96} />
        </mesh>
        <gridHelper args={[10, 10, "#5c5551", "#373231"]} position={[0, floorY + 0.001, 0]} />
        <OrbitControls
          ref={controls}
          makeDefault
          target={initialCamera?.target ?? CAMERA_TARGET}
          enableDamping={!reducedMotion}
          onStart={() => {
            orbiting.current = true;
          }}
          onChange={() => {
            const orbit = controls.current;
            if (!orbit || !orbiting.current) return;
            setCameraView("free");
            onCameraChange({
              view: "free",
              position: orbit.object.position.toArray(),
              target: orbit.target.toArray(),
            });
          }}
        />
      </Canvas>
      <div className="limb-handles">
        {limbIds.map((id) => (
          <LimbHandle
            key={id}
            id={id}
            frame={frame}
            layer={layer}
            actions={dragActions}
            onSelectJoint={onSelectJoint}
          />
        ))}
      </div>
      <div className="viewport-topbar">
        <div
          className="camera-views"
          data-free={cameraView === "free" ? "true" : "false"}
          style={{ "--camera-view-index": cameraViewIndex } as CSSProperties}
          role="toolbar"
          aria-label="Camera views"
        >
          <span className="camera-glass-lens" aria-hidden="true">
            <span />
          </span>
          {Object.entries(cameraViews).map(([view, cameraViewDefinition]) => (
            <button
              key={view}
              type="button"
              aria-pressed={cameraView === view}
              onClick={() => selectCameraView(view as NamedCameraView)}
            >
              {cameraViewDefinition.label}
            </button>
          ))}
        </div>
        <span className={cameraView === "free" ? "camera-status" : "sr-only"} aria-live="polite">
          {cameraView === "free" ? "Free orbit" : `${cameraViews[cameraView].label} view`}
        </span>
      </div>
      <p className="viewport-hint">
        <span>
          <Icon name="drag" />
          Drag hands or feet
        </span>
        <span>
          <Icon name="orbit" />
          Drag background to orbit
        </span>
        <span className="zoom-hint">
          <Icon name="mouse" />
          Scroll to zoom
        </span>
      </p>
    </section>
  );
}
