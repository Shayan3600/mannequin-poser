import { describe, expect, it } from "vitest";
import { type HandleLayer, nearestHandle } from "./LimbHandle";

function button(x: number, y: number) {
  const el = document.createElement("button");
  el.getBoundingClientRect = () => new DOMRect(x - 22, y - 22, 44, 44);
  return el;
}
describe("Overlapping end effectors", () => {
  it("uses the nearest visible ring and honors depth on exact ties", () => {
    const layer: HandleLayer = {
      objects: {},
      buttons: { leftFoot: button(105, 180), rightFoot: button(117, 180) },
    };
    expect(nearestHandle(layer, "rightFoot", 106, 180)).toBe("leftFoot");
    expect(nearestHandle(layer, "rightFoot", 111, 180)).toBe("rightFoot");
    expect(nearestHandle(layer, "leftFoot", 111, 180)).toBe("leftFoot");
    const left = layer.buttons.leftFoot;
    if (!left) throw Error();
    left.style.visibility = "hidden";
    expect(nearestHandle(layer, "rightFoot", 105, 180)).toBe("rightFoot");
  });
});
