import { describe, expect, it } from "vitest";
import { contrastRatio } from "./color";
import { LIGHT_KEYS, lightKeyAt, paletteAt, paletteFor } from "./light";

const at = (h: number, m = 0) => new Date(2026, 9, 28, h, m);
const r3 = (c: number[]) => c.map((x) => +x.toFixed(3));

describe("paletteAt", () => {
  it("hits each keyframe exactly at its hour", () => {
    expect(r3(paletteAt(at(6)).sky)).toEqual(paletteFor("dawn").sky);
    expect(r3(paletteAt(at(12, 30)).water)).toEqual(paletteFor("noon").water);
    expect(r3(paletteAt(at(21, 30)).sky)).toEqual(paletteFor("night").sky);
  });

  it("blends between neighbouring keyframes", () => {
    const mid = paletteAt(at(7, 30)).sky; // halfway dawn → morning
    const dawn = paletteFor("dawn").sky;
    const morning = paletteFor("morning").sky;
    expect(mid).not.toEqual(dawn);
    expect(mid).not.toEqual(morning);
    for (let i = 0; i < 3; i++) {
      expect(mid[i]).toBeGreaterThanOrEqual(Math.min(dawn[i], morning[i]) - 0.02);
      expect(mid[i]).toBeLessThanOrEqual(Math.max(dawn[i], morning[i]) + 0.02);
    }
  });

  it("holds night through the small hours and wraps past midnight", () => {
    const night = paletteFor("night").sky;
    // 21:30 → 04:30 blends night → night, so 2am is still pure night.
    expect(r3(paletteAt(at(2)).sky)).toEqual(night);
    expect(r3(paletteAt(at(23, 59)).sky)).toEqual(night);
  });
});

describe("lightKeyAt", () => {
  it("returns the nearest keyframe", () => {
    expect(lightKeyAt(at(6))).toBe("dawn");
    expect(lightKeyAt(at(7, 29))).toBe("dawn");
    expect(lightKeyAt(at(7, 31))).toBe("morning");
    expect(lightKeyAt(at(17, 1))).toBe("dusk");
    expect(lightKeyAt(at(3))).toBe("night");
    expect(lightKeyAt(at(5, 30))).toBe("dawn");
  });
});

describe("text contrast", () => {
  it("ink on paper is at least 4.5:1 at every keyframe", () => {
    for (const key of LIGHT_KEYS) {
      const { ink, paper } = paletteFor(key);
      expect(contrastRatio(ink, paper), key).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("stays at least 4.5:1 at every quarter hour of the day", () => {
    for (let mins = 0; mins < 24 * 60; mins += 15) {
      const { ink, paper } = paletteAt(at(Math.floor(mins / 60), mins % 60));
      expect(contrastRatio(ink, paper), `${mins} min`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
