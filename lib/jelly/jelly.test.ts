import { describe, expect, it } from "vitest";
import { beat, bellFrame, makeJelly, stepStrand } from "./jelly";
import { rng } from "./maths";

describe("beat", () => {
  it("starts relaxed, squeezes fully a quarter of the way in, and relaxes again", () => {
    expect(beat(0)).toBe(0);
    expect(beat(0.25)).toBeCloseTo(1, 6);
    expect(beat(0.999)).toBeLessThan(0.001);
    expect(beat(3.25)).toBeCloseTo(1, 6);
  });

  it("squeezes faster than it relaxes", () => {
    expect(beat(0.1)).toBeGreaterThan(1 - beat(0.35));
  });
});

describe("bellFrame", () => {
  it("narrows and deepens the bell as it squeezes", () => {
    const j = makeJelly(rng(1), { z: 1, R: 100, x: 0, y: 0, hue: 0 });
    j.c = 0;
    const relaxed = bellFrame(j);
    j.c = 1;
    const squeezed = bellFrame(j);
    expect(squeezed.w).toBeLessThan(relaxed.w);
    expect(squeezed.h).toBeGreaterThan(relaxed.h);
  });

  it("points straight up at heading 0", () => {
    const j = makeJelly(rng(1), { z: 1, R: 100, x: 0, y: 0, hue: 0 });
    j.theta = 0;
    const b = bellFrame(j);
    expect(b.fx).toBeCloseTo(0, 9);
    expect(b.fy).toBeCloseTo(-1, 9);
  });
});

describe("stepStrand", () => {
  it("keeps every segment its length while the strands sway", () => {
    const j = makeJelly(rng(7), { z: 0.8, R: 90, x: 400, y: 300, hue: 0 });
    for (let step = 0; step < 300; step++) {
      j.x += 0.4;
      j.theta = 0.3 * Math.sin(step / 40);
      const b = bellFrame(j);
      for (const s of j.strands) stepStrand(j, b, s, step / 60, 1 / 60);
    }
    for (const s of j.strands) {
      const seg = (s.length * j.R) / (s.n - 1);
      for (let i = 1; i < s.n; i++) {
        const len = Math.hypot(s.p[i * 2] - s.p[i * 2 - 2], s.p[i * 2 + 1] - s.p[i * 2 - 1]);
        expect(Math.abs(len - seg) / seg).toBeLessThan(0.01);
      }
    }
  });
});
