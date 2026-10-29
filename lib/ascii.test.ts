import { describe, expect, it } from "vitest";
import { CELL_ASPECT, CELL_HEIGHT_PX, cellSizePx, GLYPH_RAMP } from "./ascii";

describe("GLYPH_RAMP", () => {
  it("starts empty so dark areas stay blank", () => {
    expect(GLYPH_RAMP[0]).toBe(" ");
  });

  it("has no repeated characters", () => {
    expect(new Set(GLYPH_RAMP).size).toBe(GLYPH_RAMP.length);
  });
});

describe("cellSizePx", () => {
  it("scales with device pixel ratio", () => {
    expect(cellSizePx(1)[1]).toBe(CELL_HEIGHT_PX);
    expect(cellSizePx(2)[1]).toBe(CELL_HEIGHT_PX * 2);
  });

  it("keeps the character aspect", () => {
    const [w, h] = cellSizePx(1.5);
    expect(w / h).toBeCloseTo(CELL_ASPECT);
  });
});
