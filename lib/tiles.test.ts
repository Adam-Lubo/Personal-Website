import { describe, expect, it } from "vitest";
import type { Ramp } from "./jelly/colour";
import { ETCH, etch, pickColour, RAMP_STEPS, rampTable } from "./tiles";

describe("ETCH", () => {
  it("has no repeated glyphs", () => {
    expect(new Set(ETCH).size).toBe(ETCH.length);
  });
});

describe("etch", () => {
  it("runs from the faintest glyph to the brightest", () => {
    expect(etch(0)).toBe(".");
    expect(etch(1)).toBe("@");
    expect(etch(0.5)).toBe(ETCH[3]);
  });

  it("stays on the ramp however far it's nudged", () => {
    expect(etch(0, -3)).toBe(".");
    expect(etch(1, 3)).toBe("@");
  });
});

describe("rampTable", () => {
  const ramp: Ramp = [[0, 0, 0], [90, 60, 30], [180, 120, 60], [255, 255, 255]];
  const table = rampTable(ramp);

  it("runs from the faint stop to the core, passing through the stops between", () => {
    expect(table).toHaveLength(RAMP_STEPS + 1);
    expect(table[0]).toBe("rgb(0,0,0)");
    expect(table[RAMP_STEPS / 3]).toBe("rgb(90,60,30)");
    expect(table[RAMP_STEPS]).toBe("rgb(255,255,255)");
  });

  it("picks clamped to the ends", () => {
    expect(pickColour(table, -1)).toBe(table[0]);
    expect(pickColour(table, 2)).toBe(table[RAMP_STEPS]);
  });
});
