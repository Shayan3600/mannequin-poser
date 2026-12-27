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

// Large touch targets can overlap even when the two rings are distinct.
// Keep the closer-in-depth hit only on a true tie in screen space.
export function nearestHandle(layer: HandleLayer, hit: LimbId, x: number, y: number) {
  let best = hit;
  let distance = Number.POSITIVE_INFINITY;
  for (const candidate of [hit, ...limbIds]) {
    const button = layer.buttons[candidate];
    if (!button || button.style.visibility === "hidden") continue;
    const bounds = button.getBoundingClientRect();
    if (!bounds.width || !bounds.height) continue;
    const dx = x - (bounds.left + bounds.width / 2);
    const dy = y - (bounds.top + bounds.height / 2);
    const next = Math.hypot(dx, dy);
    if (next + 0.25 < distance) {
      best = candidate;
      distance = next;
    }
  }
  return best;
}

export interface HandleLayer {
  objects: CanonicalJointObjects;
  buttons: Partial<Record<LimbId, HTMLButtonElement>>;
  camera?: Camera;
  selection?: { element: HTMLSpanElement; joint: JointId };
}

export function projectHandles(layer: HandleLayer, camera: Camera, width: number, height: number) {
  layer.camera = camera;
  const point = new Vector3();
  // UI-only selection. Do not tint the wood in saved PNGs and comparison stills.
  const selection = layer.selection;
  if (selection) {
    const { element, joint } = selection;
    const anchor =
      layer.objects[joint === "neck" ? "head" : joint === "torso" ? "leftShoulder" : joint];
    if (anchor) {
      anchor.getWorldPosition(point);
      if (joint === "torso") {
        const right = layer.objects.rightHip;
        if (right) point.lerp(right.getWorldPosition(new Vector3()), 0.5);
      }
      point.project(camera);
      element.style.transform = `translate3d(${((point.x + 1) * width) / 2}px,${((1 - point.y) * height) / 2}px,0) translate(-50%,-50%)`;
      element.style.visibility = Math.abs(point.z) <= 1 ? "visible" : "hidden";
    }
  }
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
  const { root, hinge, label } = limbs[id];
  const locked = isLocked(frame, root);
  const drag = useRef<{
    limb: LimbId;
    pointerId: number;
    x: number;
    y: number;
    projected: Vector3;
    frame: PoseFrame;
    moved: boolean;
  } | null>(null);

  function begin(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const limb = nearestHandle(layer, id, event.clientX, event.clientY);
    const target = limbs[limb];
    const end = layer.objects[target.tip];
    const camera = layer.camera;
    event.stopPropagation();
    onSelectJoint(target.hinge);
    if (isLocked(frame, target.root) || !camera || !end) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      limb,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      projected: end.getWorldPosition(new Vector3()).project(camera),
      frame,
      moved: false,
    };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    const pivot = start && layer.objects[limbs[start.limb].root];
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
    actions.onPreview(solveLimb(start.limb, start.frame, target));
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
      onClick={(event) => {
        if (event.detail === 0) onSelectJoint(hinge);
      }}
    />
  );
}
