import { type PointerEvent, useRef } from "react";
import { type Camera, Vector3 } from "three";
import type { JointChanges, JointId, PoseFrame } from "../model/poseTypes";
import { isLocked } from "../model/stance";
import { type LimbId, limbs, solveLimb } from "./limbIK";
import type { CanonicalJointObjects } from "./poseProjection";

export interface DragActions {
  onPreview: (changes: JointChanges) => void;
  onCommit: () => void;
  onCancel: () => void;
}

export const limbIds = Object.keys(limbs) as LimbId[];

export interface HandleLayer {
  objects: CanonicalJointObjects;
  buttons: Partial<Record<LimbId, HTMLButtonElement>>;
  camera?: Camera;
}

export function projectHandles(layer: HandleLayer, camera: Camera, width: number, height: number) {
  layer.camera = camera;
  const point = new Vector3();
  for (const id of limbIds) {
    const button = layer.buttons[id];
    const end = layer.objects[limbs[id].tip];
    if (!end || !button) continue;
    end.getWorldPosition(point).project(camera);
    const x = ((point.x + 1) * width) / 2;
    const y = ((1 - point.y) * height) / 2;
    button.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    button.style.visibility = Math.abs(point.z) <= 1 ? "visible" : "hidden";
    // The nearer endpoint wins when the two handles overlap in profile.
    button.style.zIndex = String(Math.round((1 - point.z) * 100000));
  }
}

interface LimbHandleProps {
  id: LimbId;
  frame: PoseFrame;
  layer: HandleLayer;
  actions: DragActions;
  onSelectJoint: (id: JointId) => void;
}

export function LimbHandle({ id, frame, layer, actions, onSelectJoint }: LimbHandleProps) {
  const { root, hinge, tip, label } = limbs[id];
  const locked = isLocked(frame, root);
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    projected: Vector3;
    frame: PoseFrame;
    moved: boolean;
  } | null>(null);

  function begin(event: PointerEvent<HTMLButtonElement>) {
    const end = layer.objects[tip];
    const camera = layer.camera;
    if (locked || !camera || !end || !event.isPrimary || event.button !== 0 || drag.current) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      projected: end.getWorldPosition(new Vector3()).project(camera),
      frame,
      moved: false,
    };
    onSelectJoint(hinge);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    const pivot = layer.objects[root];
    const camera = layer.camera;
    const viewport = event.currentTarget.parentElement;
    if (!camera || !viewport || !start || event.pointerId !== start.pointerId || !pivot?.parent)
      return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 3) return;
    start.moved = true;
    // Keep the grab offset and depth fixed, even as the projected handle moves.
    const bounds = viewport.getBoundingClientRect();
    const target = start.projected.clone();
    target.x += (2 * dx) / bounds.width;
    target.y -= (2 * dy) / bounds.height;
    target.unproject(camera);
    pivot.parent.worldToLocal(target).sub(pivot.position);
    actions.onPreview(solveLimb(id, start.frame, target));
  }

  function finish(event: PointerEvent<HTMLButtonElement>, canceled: boolean) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!start.moved) return;
    if (canceled) actions.onCancel();
    else actions.onCommit();
  }

  return (
    <button
      ref={(element) => {
        if (element) layer.buttons[id] = element;
        else delete layer.buttons[id];
      }}
      type="button"
      className="limb-handle"
      aria-label={locked ? `${label} locked` : label}
      data-locked={locked}
      title={
        locked
          ? "Foot locked · Select for details"
          : `Drag ${label.toLowerCase()} or select to adjust the joint`
      }
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={(event) => finish(event, false)}
      onPointerCancel={(event) => finish(event, true)}
      onLostPointerCapture={(event) => finish(event, true)}
      onClick={() => onSelectJoint(hinge)}
    />
  );
}
