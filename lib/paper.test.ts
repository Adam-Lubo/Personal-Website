import { describe, expect, it } from "vitest";
import { cellHold, gridChar, revealDelay, SWEEP_SPEED, sweepAge, sweepLifetime, tileGlow, WAVE_GREY } from "./paper";

describe("gridChar", () => {
  it("puts a plus every 6 tiles and a dot every 3", () => {
    expect(gridChar(0, 0)).toBe("+");
    expect(gridChar(12, 18)).toBe("+");
    expect(gridChar(3, 0)).toBe("·");
    expect(gridChar(0, 3)).toBe("·");
    expect(gridChar(6, 3)).toBe("·");
    expect(gridChar(1, 0)).toBe("");
    expect(gridChar(3, 1)).toBe("");
  });
});

describe("tileGlow", () => {
  it("is full at the front and out once the hold is up", () => {
    expect(tileGlow(0, 0.4)).toBe(1);
    expect(tileGlow(0.4, 0.4)).toBe(0);
    expect(tileGlow(-0.01, 0.4)).toBe(0);
  });

  it("fades without ever brightening again", () => {
    let last = Infinity;
    for (let a = 0; a < 0.5; a += 0.01) {
      const k = tileGlow(a, 0.5);
      expect(k).toBeLessThanOrEqual(last);
      expect(k).toBeGreaterThanOrEqual(0);
      last = k;
    }
  });
});

describe("WAVE_GREY", () => {
  const luma = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  it("brightens toward the core in dark theme and darkens toward it in light", () => {
    const dark = WAVE_GREY.dark.map(luma);
    const light = WAVE_GREY.light.map(luma);
    for (let i = 1; i < 4; i++) {
      expect(dark[i]).toBeGreaterThan(dark[i - 1]);
      expect(light[i]).toBeLessThan(light[i - 1]);
    }
  });
});

describe("cellHold", () => {
  it("lights each tile for 0.2 to 0.6 seconds", () => {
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

describe("revealDelay", () => {
  const [w, h] = [1440, 900];
  const centre = { x: w / 2, y: h / 2 };

  it("waits until the front reaches a box's farthest corner", () => {
    const box = { left: w / 2 - 300, top: h / 2 - 200, right: w / 2 + 300, bottom: h / 2 + 100 };
    expect(revealDelay(centre, [box], w, h)).toBeCloseTo(Math.hypot(300, 200) / (h * SWEEP_SPEED));
  });

  it("counts only the part of a box on screen", () => {
    const tall = { left: w / 2 - 350, top: 80, right: w / 2 + 350, bottom: 4000 };
    expect(revealDelay(centre, [tall], w, h)).toBeCloseTo(Math.hypot(350, h / 2) / (h * SWEEP_SPEED));
  });

  it("is 0 with nothing on screen", () => {
    expect(revealDelay(centre, [], w, h)).toBe(0);
    expect(revealDelay(centre, [{ left: 0, top: h + 10, right: 200, bottom: h + 300 }], w, h)).toBe(0);
  });

  it("is 0 on a screen with no size, rather than dividing by zero", () => {
    expect(revealDelay({ x: 0, y: 0 }, [{ left: 0, top: 0, right: 100, bottom: 100 }], 0, 0)).toBe(0);
  });

  it("never outlasts the sweep itself", () => {
    const screen = { left: -50, top: -50, right: w + 50, bottom: h + 50 };
    expect(revealDelay(centre, [screen], w, h)).toBeLessThan(sweepLifetime(centre, w, h));
  });
});
