import type { PoseDescriptor } from "../pose-matching";

export function visibleLandmarks(descriptor: PoseDescriptor) {
  const frame = descriptor.imageFrame;
  if (!frame) return [];
  const [cx, cy, sx, sy] = frame;
  return descriptor.visibility.map((visibility, i) =>
    visibility < 0.4
      ? null
      : {
          x: cx + (descriptor.coordinates[2 * i] ?? 0) * sx,
          y: cy + (descriptor.coordinates[2 * i + 1] ?? 0) * sy,
        },
  );
}

// A missing extremity could be outside the inferred crop. Keep the entire
// photo in that case. The artist can still frame it manually in Compare.
export function canFramePreview(descriptor?: PoseDescriptor) {
  return Boolean(
    descriptor?.imageFrame &&
      [0, 5, 6, 11, 12].every((index) => (descriptor.visibility[index] ?? 0) >= 0.4),
  );
}

// Image coordinates are measured before reflection. Fit the visible person,
// including space above the head and beyond the extremities, to a finite pane.
// Never zoom out below contain or move a cropped edge into the pane.
export function framePerson(descriptor: PoseDescriptor, w: number, h: number, flipped = false) {
  const data = descriptor.imageFrame;
  if (!data || w <= 0 || h <= 0) return;
  const points = visibleLandmarks(descriptor).filter((p) => !!p);
  if (points.length < 6) return;
  const [, , sx, sy] = data;
  const aspect = sy / sx;
  if (!Number.isFinite(aspect) || aspect <= 0) return;
  const xs = points.map((p) => (flipped ? 1 - p.x : p.x)),
    ys = points.map((p) => p.y);
  // Points end at the nose, wrists and ankles. Include the crown, hands
  // and shoe tips, especially when a seated pose shortens the visible body.
  const x0 = Math.max(0, Math.min(...xs) - 0.48 * sx);
  const x1 = Math.min(1, Math.max(...xs) + 0.48 * sx);
  const y0 = Math.max(0, Math.min(...ys) - 0.56 * sy);
  const y1 = Math.min(1, Math.max(...ys) + 0.46 * sy);
  if (x1 <= x0 || y1 <= y0) return;
  const fit = Math.min(h, w / aspect);
  const height = Math.max(fit, Math.min(h / (y1 - y0), w / (aspect * (x1 - x0)), fit * 3));
  const width = height * aspect;
  const offset = (box: number, image: number, middle: number) =>
    image <= box ? (box - image) / 2 : Math.min(0, Math.max(box - image, box / 2 - image * middle));
  return {
    width,
    height,
    left: offset(w, width, (x0 + x1) / 2),
    top: offset(h, height, (y0 + y1) / 2),
  };
}
