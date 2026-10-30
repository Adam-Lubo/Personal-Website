import { describe, expect, it } from "vitest";
import { isBackground, isDecodeKey, surgeKick, surgeSpeed } from "./effects";

describe("surgeKick", () => {
  it("starts at full strength and fades", () => {
    expect(surgeKick(0)).toBe(1);
    expect(surgeKick(0.5)).toBeLessThan(surgeKick(0.1));
    expect(surgeKick(3)).toBeLessThan(0.01);
  });

  it("is zero before the surge starts", () => {
    expect(surgeKick(-0.1)).toBe(0);
  });
});

describe("surgeSpeed", () => {
  it("runs at normal speed with no surges", () => {
    expect(surgeSpeed([])).toBe(1);
  });

  it("speeds up at the start of a surge and settles back to normal", () => {
    expect(surgeSpeed([0])).toBe(6);
    expect(surgeSpeed([3])).toBeCloseTo(1, 1);
  });

  it("stacks surges but never past the cap", () => {
    expect(surgeSpeed([0.2, 0.2])).toBeGreaterThan(surgeSpeed([0.2]));
    expect(surgeSpeed([0, 0, 0, 0])).toBe(12);
  });
});

describe("isDecodeKey", () => {
  const press = { code: "Space", repeat: false, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

  it("accepts a plain space press", () => {
    expect(isDecodeKey(press)).toBe(true);
  });

  it("ignores held keys, modifiers and other keys", () => {
    expect(isDecodeKey({ ...press, repeat: true })).toBe(false);
    expect(isDecodeKey({ ...press, shiftKey: true })).toBe(false);
    expect(isDecodeKey({ ...press, metaKey: true })).toBe(false);
    expect(isDecodeKey({ ...press, code: "Enter" })).toBe(false);
  });
});

describe("isBackground", () => {
  const doc = { documentElement: {}, body: {} };

  it("accepts the document, the body and <main>", () => {
    expect(isBackground(doc.documentElement, doc)).toBe(true);
    expect(isBackground(doc.body, doc)).toBe(true);
    expect(isBackground({ id: "content" }, doc)).toBe(true);
  });

  it("ignores anything inside the page", () => {
    expect(isBackground({ id: "" }, doc)).toBe(false);
    expect(isBackground(null, doc)).toBe(false);
  });
});
