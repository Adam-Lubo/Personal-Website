import { describe, expect, it } from "vitest";
import { isBackground, isDecodeKey } from "./effects";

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
