import { Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from "three";

// Frame the actual vertices in the camera's basis, including the heels and
// fingertips. A world-space box is very loose for a diagonal reaching pose.
// The camera looks down -Z. With a half-angle slope s and camera distance d,
// every projected point must satisfy x + s*z - s*d <= center <= x - s*z + s*d.
export function frameGeometry(
  subject: Object3D,
  direction: Vector3,
  fov: number,
  width: number,
  height: number,
) {
  if (width < 1 || height < 1 || direction.lengthSq() < 1e-9) return null;
  const vertical = Math.tan((fov * Math.PI) / 360);
  const paddingX = Math.min(0.2, Math.max(0.075, (width > 575 && height > 455 ? 68 : 20) / width));
  const top = height > 455 ? Math.max(0.1, Math.min(0.2, 82 / height)) : 0.075;
  const bottom = height > 290 ? Math.max(0.086, Math.min(0.165, 55 / height)) : 0.08;
  const horizontal = ((vertical * width) / height) * (1 - 2 * paddingX);
  const up = vertical * (1 - 2 * top),
    down = vertical * (1 - 2 * bottom);
  const rotation = new Matrix4().lookAt(direction, new Vector3(), new Vector3(0, 1, 0));
  const inverse = rotation.clone().transpose();
  const local = new Matrix4(),
    p = new Vector3();
  let west = Infinity,
    east = -Infinity,
    low = Infinity,
    high = -Infinity,
    near = -Infinity,
    far = Infinity;
  subject.updateWorldMatrix(true, true);
  subject.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return;
    local.multiplyMatrices(inverse, node.matrixWorld);
    const position = node.geometry.getAttribute("position");
    if (!position) return;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(local);
      west = Math.min(west, p.x - horizontal * p.z);
      east = Math.max(east, p.x + horizontal * p.z);
      high = Math.max(high, p.y + up * p.z);
      low = Math.min(low, p.y - down * p.z);
      near = Math.max(near, p.z);
      far = Math.min(far, p.z);
    }
  });
  if (!Number.isFinite(west)) return null;
  const d = Math.max((east - west) / (2 * horizontal), (high - low) / (up + down), near + 0.25);
  const x = (west + east) / 2;
  const y = (high - up * d + low + down * d) / 2;
  const orientation = new Quaternion().setFromRotationMatrix(rotation);
  return {
    position: new Vector3(x, y, d).applyQuaternion(orientation),
    target: new Vector3(x, y, (near + far) / 2).applyQuaternion(orientation),
  };
}
