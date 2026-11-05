import { describe, expect, it } from "vitest";
import { GLYPH_RAMP } from "./ascii";

describe("GLYPH_RAMP", () => {
  it("starts empty so dark areas stay blank", () => {
    expect(GLYPH_RAMP[0]).toBe(" ");
  });

  it("has no repeated characters", () => {
    expect(new Set(GLYPH_RAMP).size).toBe(GLYPH_RAMP.length);
  });
});
