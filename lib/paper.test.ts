import { describe, expect, it } from "vitest";
import { CELL_ASPECT, CELL_HEIGHT_PX } from "./ascii";
import { cellHold, gridChar, sweepAge, sweepLifetime } from "./paper";

describe("gridChar", () => {
  it("puts a plus on the major lines and a dot on the minor ones", () => {
    expect(gridChar(0, 0)).toBe("+");
    expect(gridChar(20, 12)).toBe("+");
    expect(gridChar(5, 0)).toBe("·");
    expect(gridChar(0, 3)).toBe("·");
    expect(gridChar(1, 0)).toBe("");
    expect(gridChar(5, 1)).toBe("");
  });

  it("spaces the dots evenly across and down the character grid", () => {
    const cellWidth = CELL_HEIGHT_PX * CELL_ASPECT;
    expect(5 * cellWidth).toBeCloseTo(3 * CELL_HEIGHT_PX);
  });
});

describe("cellHold", () => {
  it("flickers each cell for 0.2 to 0.6 seconds", () => {
    for (let c = 0; c < 50; c++) {
      const hold = cellHold(c, c * 7);
      expect(hold).toBeGreaterThanOrEqual(0.2);
      expect(hold).toBeLessThanOrEqual(0.6);
    }
  });
});

describe("sweepAge", () => {
  const sweep = { x: 100, y: 100, start: 10 };

  it("is zero at the origin when the sweep starts", () => {
    expect(sweepAge(sweep, 10, 100, 100, 800)).toBe(0);
  });

  it("is negative until the front arrives", () => {
    expect(sweepAge(sweep, 10.1, 900, 100, 800)).toBeLessThan(0);
  });
});

describe("sweepLifetime", () => {
  const [w, h] = [1440, 900];

  it("lasts until every corner has settled", () => {
    for (const origin of [{ x: w / 2, y: h / 2 }, { x: 30, y: 40 }]) {
      const sweep = { ...origin, start: 0 };
      const end = sweepLifetime(sweep, w, h);
      for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
        // The farthest corner settles exactly at the end, so allow for rounding.
        expect(sweepAge(sweep, end, x, y, h)).toBeGreaterThan(0.6 - 1e-9);
      }
    }
  });

  it("runs longer from a corner than from the centre", () => {
    expect(sweepLifetime({ x: 0, y: 0 }, w, h)).toBeGreaterThan(sweepLifetime({ x: w / 2, y: h / 2 }, w, h));
  });
});
