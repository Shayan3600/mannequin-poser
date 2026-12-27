import { OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import {
  type ComponentRef,
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Group, type Object3D, Vector3 } from "three";
import { useReducedMotion } from "../../../shared/useReducedMotion";
import {
  type CanonicalJointId,
  type CanonicalPose2D,
  canonicalJointIds,
} from "../../pose-matching";
import { Icon } from "../components/Icon";
import type { JointId, PoseFrame, PosePresetId } from "../model/poseTypes";
import { shoulderHeight, shoulderWidth, spineBase } from "../model/rigGeometry";
import { ankleHeight, floorY, hipDepth, legLength } from "../model/stance";
import type { CameraSnapshot } from "../services/localProjectStore";
import { Foot, Hand, Head, Limb, Pelvis, Trunk } from "./Anatomy";
import { frameGeometry } from "./frameGeometry";
import {
  type DragActions,
  type HandleLayer,
  LimbHandle,
  limbIds,
  projectHandles,
} from "./LimbHandle";
import { arm, leg, rotationEuler } from "./limbIK";
import { hasAllCanonicalJoints, PoseProjectionGate, projectCanonicalPose } from "./poseProjection";
import { StudioLight } from "./StudioLight";
import { Bearing } from "./Timber";

interface MannequinViewportProps {
  presetId: PosePresetId | null;
  frame: PoseFrame;
  selectedJoint: JointId;
  onSelectJoint: (jointId: JointId) => void;
  dragActions: DragActions;
  initialCamera: CameraSnapshot | undefined;
  onCameraChange: (camera: CameraSnapshot, automatic?: boolean) => void;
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
  onSelectJoint: (jointId: JointId) => void;
  children: React.ReactNode;
}

function SelectablePart({ jointId, onSelectJoint, children }: SelectablePartProps) {
  const select = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > 4) return;
    onSelectJoint(jointId);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: This is a Three.js scene node; equivalent keyboard controls are rendered in the DOM.
    <group onClick={select}>{children}</group>
  );
}

function Arm({
  side,
  frame,
  onSelectJoint,
  jointRefs,
}: {
  side: "left" | "right";
  frame: PoseFrame;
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
      <SelectablePart jointId={shoulderId} onSelectJoint={onSelectJoint}>
        <Bearing radius={0.135} side={side} />
        <Limb part="upperArm" length={arm.upper} />
      </SelectablePart>
      <group
        ref={jointRefs[elbowId]}
        position={[0, -arm.upper, 0]}
        rotation={rotationEuler(frame.joints[elbowId])}
      >
        <SelectablePart jointId={elbowId} onSelectJoint={onSelectJoint}>
          <Bearing radius={0.094} side={side} axis="z" />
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
  onSelectJoint,
  jointRefs,
}: {
  side: "left" | "right";
  frame: PoseFrame;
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
      <SelectablePart jointId={hipId} onSelectJoint={onSelectJoint}>
        <Bearing radius={0.15} side={side} />
        <Limb part="thigh" length={leg.upper} />
      </SelectablePart>
      <group
        ref={jointRefs[kneeId]}
        position={[0, -leg.upper, 0]}
        rotation={rotationEuler(frame.joints[kneeId])}
      >
        <SelectablePart jointId={kneeId} onSelectJoint={onSelectJoint}>
          <Bearing radius={0.135} side={side} />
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
  onSelectJoint,
  onPoseProjected,
  layer,
}: Pick<MannequinViewportProps, "frame" | "onSelectJoint" | "onPoseProjected"> & {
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
          <SelectablePart jointId="torso" onSelectJoint={onSelectJoint}>
            <Trunk />
          </SelectablePart>

          <Arm side="left" frame={frame} onSelectJoint={onSelectJoint} jointRefs={jointRefs} />
          <Arm side="right" frame={frame} onSelectJoint={onSelectJoint} jointRefs={jointRefs} />

          <group position={[0, 0.966, 0]} rotation={rotationEuler(frame.joints.neck)}>
            <SelectablePart jointId="neck" onSelectJoint={onSelectJoint}>
              <group ref={jointRefs.head} position={[0, 0.236, 0.028]}>
                <Head />
              </group>
            </SelectablePart>
          </group>
        </group>

        <Leg side="left" frame={frame} onSelectJoint={onSelectJoint} jointRefs={jointRefs} />
        <Leg side="right" frame={frame} onSelectJoint={onSelectJoint} jointRefs={jointRefs} />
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

  const settle = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  useFrame(({ camera, size, invalidate }) => {
    const jointObjects = layer.objects;
    if (!hasAllCanonicalJoints(jointObjects)) return;
    projectHandles(layer, camera, size.width, size.height);
    const pose = projectCanonicalPose(jointObjects, camera, size.width / size.height);
    const timestampMs = performance.now();
    window.clearTimeout(settle.current);
    if (gate.current.shouldEmit(pose, timestampMs)) onPoseProjected(pose);
    else if (gate.current.pendingMs > 0) {
      // A short drag can end between throttled projections. Wake once to emit
      // its final position, then let the GPU sleep until the next edit.
      settle.current = window.setTimeout(() => invalidate(), Math.ceil(gate.current.pendingMs));
    }
  });

  return null;
}

function FrameSelection({
  preset,
  restore,
  onFit,
}: {
  preset: PosePresetId | null;
  restore: boolean;
  onFit: () => void;
}) {
  const { width, height } = useThree((state) => state.size);
  const controls = useThree((state) => state.controls);
  const last = useRef<{ preset: PosePresetId | null; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    // OrbitControls connects after mount. An earlier attempt has no canvas
    // on which to fit the figure and must not consume the initial frame.
    if (!controls || width <= 0 || height <= 0) return;
    const previous = last.current;
    last.current = { preset, width, height };
    if (!preset || (!previous && restore)) return;
    // Do not chase a moving joint or change a free orbit during edits.
    if (previous?.preset === preset && previous.width === width && previous.height === height)
      return;
    onFit();
  }, [controls, preset, width, height, restore, onFit]);
  return null;
}

export function MannequinViewport({
  presetId,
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
  const [paper, setPaper] = useState(false);
  const [grid, setGrid] = useState(true);
  const [handles, setHandles] = useState(true);
  const [tools, setTools] = useState(false);
  const [layer] = useState<HandleLayer>(() => ({ objects: {}, buttons: {} }));
  const marker = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = marker.current;
    if (handles && element) {
      layer.selection = { element, joint: selectedJoint };
      const canvas = element.parentElement;
      if (canvas && layer.camera)
        projectHandles(layer, layer.camera, canvas.clientWidth, canvas.clientHeight);
    } else delete layer.selection;
  }, [handles, layer, selectedJoint]);
  const subject = useRef<Group>(null);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const orbiting = useRef(false);
  const [cameraView, setCameraView] = useState<CameraView>(initialCamera?.view ?? "three-quarter");
  const cameraViewIndex = cameraView === "front" ? 0 : cameraView === "side" ? 2 : 1;

  const selectCameraView = (view: CameraView, automatic = false) => {
    const orbit = controls.current;
    const model = subject.current;
    if (!orbit || !model) return;
    const viewport = orbit.domElement;
    if (!viewport || !("fov" in orbit.object)) return;
    orbiting.current = false;
    // Flush remaining damping once so a previous fling cannot undo the new frame.
    orbit.enableDamping = false;
    orbit.update();
    const direction =
      view === "free"
        ? orbit.object.position.clone().sub(orbit.target)
        : new Vector3(...cameraViews[view].position).sub(new Vector3(...CAMERA_TARGET));
    const fitted = frameGeometry(
      model,
      direction,
      orbit.object.fov,
      viewport.clientWidth,
      viewport.clientHeight,
    );
    orbit.enableDamping = !reducedMotion;
    if (!fitted) return;
    orbit.target.copy(fitted.target);
    orbit.object.position.copy(fitted.position);
    orbit.update();
    setCameraView(view);
    onCameraChange(
      { view, position: orbit.object.position.toArray(), target: orbit.target.toArray() },
      automatic,
    );
  };

  return (
    <section className="viewport" aria-labelledby="viewport-title" data-paper={paper}>
      <h2 className="sr-only" id="viewport-title">
        Interactive 3D mannequin studio
      </h2>
      <Canvas
        camera={{
          position: initialCamera?.position ?? [...cameraViews["three-quarter"].position],
          fov: 38,
        }}
        frameloop="demand"
        shadows="percentage"
        dpr={[1, 1.5]}
        gl={{ preserveDrawingBuffer: true }}
        onCreated={({ gl }) => onCanvasReady(gl.domElement)}
      >
        <StudioLight frame={frame} paper={paper} grid={grid} />
        <group ref={subject}>
          <ArticulatedMannequin
            layer={layer}
            frame={frame}
            onSelectJoint={onSelectJoint}
            onPoseProjected={onPoseProjected}
          />
        </group>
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
        <FrameSelection
          preset={presetId}
          restore={!!initialCamera}
          onFit={() => {
            if (cameraView !== "free") selectCameraView(cameraView, true);
          }}
        />
      </Canvas>
      <div className="limb-handles" hidden={!handles}>
        <span className="joint-marker" aria-hidden="true" ref={marker} />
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
      <div className="stage-tools" data-open={tools}>
        <button
          type="button"
          aria-label="Stage settings"
          title="Stage settings"
          aria-expanded={tools}
          aria-controls="view-preferences"
          className="stage-disclosure"
          onClick={() => setTools(!tools)}
        >
          <Icon name="adjust" />
        </button>
        <fieldset id="view-preferences" aria-label="Stage settings">
          <button
            type="button"
            title="Frame pose"
            aria-label="Frame pose"
            onClick={() => selectCameraView(cameraView)}
          >
            <Icon name="center" />
          </button>
          <button
            type="button"
            title="Light background"
            aria-label="Light background"
            aria-pressed={paper}
            onClick={() => setPaper(!paper)}
          >
            <Icon name="sun" />
          </button>
          <button
            type="button"
            title="Floor grid"
            aria-label="Floor grid"
            aria-pressed={grid}
            onClick={() => setGrid(!grid)}
          >
            <Icon name="grid" />
          </button>
          <button
            type="button"
            title="Show joint controls"
            aria-label="Show joint controls"
            aria-pressed={handles}
            onClick={() => setHandles(!handles)}
          >
            <Icon name="handles" />
          </button>
        </fieldset>
      </div>
      <p className="viewport-hint">
        {handles && (
          <span>
            <Icon name="drag" />
            Drag hands or feet
          </span>
        )}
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
