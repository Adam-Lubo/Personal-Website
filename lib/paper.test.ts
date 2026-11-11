import { describe, expect, it } from "vitest";
import {
  bandSpans,
  cellHold,
  glowBand,
  gridChar,
  HOLD_MAX,
  revealDelay,
  SWEEP_SPEED,
  sweepAge,
  sweepLifetime,
  tileGlow,
  WAVE_GREY,
  type Span,
} from "./paper";
import { TILE_H, TILE_W } from "./tiles";

/** Each cell the spans cover, as "col,row", failing on a cell covered twice. */
function cellsOf(spans: Span[]): Set<string> {
  const out = new Set<string>();
  for (const s of spans) {
    for (let c = s.from; c <= s.to; c++) {
      const key = `${c},${s.row}`;
      if (out.has(key)) throw new Error(`cell ${key} covered twice`);
      out.add(key);
    }
  }
  return out;
}

/** A small seeded random, so the cases below are the same every run. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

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

describe("glowBand", () => {
  it("is the ring the front has crossed in the last HOLD_MAX seconds", () => {
    const h = 900;
    const band = glowBand({ x: 0, y: 0, start: 1 }, 2, h);
    expect(band.outer).toBeCloseTo(h * SWEEP_SPEED);
    expect(band.outer - band.inner).toBeCloseTo(HOLD_MAX * h * SWEEP_SPEED);
  });
});

describe("bandSpans", () => {
  const [w, h] = [1440, 900];
  const cols = Math.ceil(w / TILE_W);
  const rows = Math.ceil(h / TILE_H);
  const distance = (c: number, r: number, x: number, y: number) => Math.hypot((c + 0.5) * TILE_W - x, (r + 0.5) * TILE_H - y);

  it("covers every cell in the ring, once, and little else", () => {
    const rand = seeded(7);
    for (let n = 0; n < 60; n++) {
      const x = rand() * (w + 400) - 200;
      const y = rand() * (h + 400) - 200;
      const outer = rand() * 1800;
      const inner = outer - rand() * 700;
      const got = cellsOf(bandSpans(x, y, inner, outer, cols, rows));
      const missing: string[] = [];
      const extra: string[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const d = distance(c, r, x, y);
          const has = got.has(`${c},${r}`);
          if (d > inner && d <= outer && !has) missing.push(`${c},${r}`);
          else if ((d <= inner - 2 || d > outer + 2) && has) extra.push(`${c},${r}`);
        }
      }
      expect(missing).toEqual([]);
      expect(extra).toEqual([]);
    }
  });

  it("is empty before the front starts and once it's off the grid", () => {
    expect(bandSpans(w / 2, h / 2, -100, -1, cols, rows)).toEqual([]);
    expect(bandSpans(w / 2, h / 2, 5000, 5500, cols, rows)).toEqual([]);
  });

  it("holds every cell a sweep lights", () => {
    const rand = seeded(11);
    for (let n = 0; n < 40; n++) {
      const sweep = { x: rand() * w, y: rand() * h, start: 3 };
      const t = sweep.start + rand() * sweepLifetime(sweep, w, h);
      const { inner, outer } = glowBand(sweep, t, h);
      const got = cellsOf(bandSpans(sweep.x, sweep.y, inner, outer, cols, rows));
      const missing: string[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const age = sweepAge(sweep, t, (c + 0.5) * TILE_W, (r + 0.5) * TILE_H, h);
          if (tileGlow(age, cellHold(c, r)) > 0 && !got.has(`${c},${r}`)) missing.push(`${c},${r}`);
        }
      }
      expect(missing).toEqual([]);
    }
  });

  it("holds every cell a sweep lights exactly at the front", () => {
    // The origin cell's centre, the moment the sweep starts: age 0, full glow.
    const sweep = { x: 5 * TILE_W + TILE_W / 2, y: 4 * TILE_H + TILE_H / 2, start: 0 };
    const { inner, outer } = glowBand(sweep, 0, h);
    expect(cellsOf(bandSpans(sweep.x, sweep.y, inner, outer, cols, rows)).has("5,4")).toBe(true);
  });
});
