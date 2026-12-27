import { BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { frameGeometry } from "./frameGeometry";

describe("Camera framing", () => {
  const object = new Group();
  const chest = new Mesh(new BoxGeometry(0.78, 0.68, 0.42));
  const hand = new Mesh(new BoxGeometry(0.12, 0.32, 0.11));
  const foot = new Mesh(new BoxGeometry(0.18, 0.2, 0.49));
  hand.rotation.z = -0.45;
  hand.position.set(0.78, 1.85, 0.32);
  foot.position.set(-0.42, -1.68, -0.41);
  object.rotation.y = 0.22;
  object.add(chest, hand, foot);

  it.each([
    [731, 775],
    [390, 302],
    [265, 780],
    [1150, 300],
  ])("keeps all vertices clear of the controls at %d by %d", (w, h) => {
    for (const direction of [
      new Vector3(0, 0.95, 7),
      new Vector3(7, 0.95, 0),
      new Vector3(4, 1.95, 5.5),
      new Vector3(-2, 3, -6),
    ]) {
      const fit = frameGeometry(object, direction, 38, w, h);
      if (!fit) throw Error("Expected a camera");
      expect(fit.position.clone().sub(fit.target).angleTo(direction)).toBeLessThan(0.00001);
      const camera = new PerspectiveCamera(38, w / h, 0.1, 100);
      camera.position.copy(fit.position);
      camera.lookAt(fit.target);
      camera.updateMatrixWorld();
      const pixels = [chest, hand, foot].flatMap((mesh) => {
        const p = mesh.geometry.getAttribute("position");
        return Array.from({ length: p.count }, (_, i) =>
          new Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).project(camera),
        );
      });
      const xs = pixels.map((p) => p.x),
        ys = pixels.map((p) => p.y);
      expect(Math.max(...xs)).toBeLessThan(0.88);
      expect(Math.min(...xs)).toBeGreaterThan(-0.88);
      expect(Math.max(...ys)).toBeLessThan(0.88);
      expect(Math.min(...ys)).toBeGreaterThan(-0.88);
      expect(
        Math.max(...ys) - Math.min(...ys) > 0.95 || Math.max(...xs) - Math.min(...xs) > 0.95,
      ).toBe(true);
      if (h > 455) expect(((1 - Math.max(...ys)) * h) / 2).toBeGreaterThan(70);
    }
  });
  it("ignores empty views and invalid camera vectors", () => {
    expect(frameGeometry(new Group(), new Vector3(0, 0, 1), 38, 800, 500)).toBeNull();
    expect(frameGeometry(object, new Vector3(), 38, 800, 500)).toBeNull();
    expect(frameGeometry(object, new Vector3(1, 0, 0), 38, 0, 0)).toBeNull();
  });
});
