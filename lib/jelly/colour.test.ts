import { describe, expect, it } from "vitest";
import { COLOURS, inkRamp, loopStep, PALETTE_STEPS, paletteAt, type Ramp } from "./colour";

const flat = (r: Ramp) => r.flat();
const lightness = (c: number[]) => c[0] + c[1] + c[2];

describe("paletteAt", () => {
  it("joins up seamlessly: the end of the loop is its start", () => {
    flat(paletteAt(1)).forEach((v, i) => expect(v).toBeCloseTo(flat(paletteAt(0))[i], 6));
    flat(paletteAt(-0.25)).forEach((v, i) => expect(v).toBeCloseTo(flat(paletteAt(0.75))[i], 6));
  });

  it("passes through each colour at its place on the loop", () => {
    COLOURS.forEach(({ ramp }, i) => {
      flat(paletteAt(i / COLOURS.length)).forEach((v, k) => expect(v).toBeCloseTo(ramp.flat()[k], 6));
    });
  });

  it("never jumps: neighbouring points differ by under 3 per channel, everywhere on the loop", () => {
    let worst = 0;
    for (let i = 0; i < 1000; i++) {
      const a = flat(paletteAt(i / 1000));
      const b = flat(paletteAt((i + 1) / 1000));
      a.forEach((v, k) => (worst = Math.max(worst, Math.abs(v - b[k]))));
    }
    expect(worst).toBeLessThan(3);
  });

  it("stays within 0–255", () => {
    for (let i = 0; i < 500; i++) {
      for (const v of flat(paletteAt(i / 500))) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(255);
      }
    }
  });
});

describe("inkRamp", () => {
  it("runs from a pale wash to deep ink", () => {
    for (const { ramp } of COLOURS) {
      const ink = inkRamp(ramp).map(lightness);
      for (let i = 1; i < ink.length; i++) expect(ink[i]).toBeLessThan(ink[i - 1]);
    }
  });
});

describe("loopStep", () => {
  it("rounds to the nearest step and wraps around the loop", () => {
    expect(loopStep(0)).toBe(0);
    expect(loopStep(1 / PALETTE_STEPS)).toBe(1);
    expect(loopStep(0.4 / PALETTE_STEPS)).toBe(0);
    expect(loopStep(1 - 0.4 / PALETTE_STEPS)).toBe(0);
    expect(loopStep(1.5)).toBe(PALETTE_STEPS / 2);
    expect(loopStep(-0.25)).toBe((3 * PALETTE_STEPS) / 4);
  });

  it("is fine enough that no channel moves more than a level per step, in either theme", () => {
    let worst = 0;
    for (let i = 0; i < PALETTE_STEPS; i++) {
      const a = paletteAt(i / PALETTE_STEPS);
      const b = paletteAt((i + 1) / PALETTE_STEPS);
      for (const [x, y] of [[a, b], [inkRamp(a), inkRamp(b)]]) {
        flat(x).forEach((v, k) => (worst = Math.max(worst, Math.abs(v - flat(y)[k]))));
      }
    }
    expect(worst).toBeLessThanOrEqual(1);
  });
});
