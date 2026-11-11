import { describe, expect, it } from "vitest";
import { rng } from "./maths";
import { MAX_SPECKS, Plankton, speckCount } from "./plankton";
import { STEP, World } from "./world";

const W = 1280;
const H = 800;

function field(seed = 7, twinkles = false) {
  const p = new Plankton(rng(seed));
  p.resize(W, H);
  if (!twinkles) p.twinkleRate = 0;
  return p;
}

const lit = (p: Plankton, above = 0.05) => {
  const out: number[] = [];
  for (let i = 0; i < p.count; i++) if (p.glow[i] > above) out.push(i);
  return out;
};

describe("Plankton", () => {
  it("fills the screen at an even density, up to a cap", () => {
    expect(speckCount(W, H)).toBeGreaterThan(1500);
    expect(speckCount(375, 812)).toBeGreaterThan(400);
    expect(speckCount(5120, 2880)).toBe(MAX_SPECKS);
    const p = field();
    expect(p.count).toBe(speckCount(W, H));
    for (let i = 0; i < p.count; i++) {
      expect(p.x[i]).toBeGreaterThanOrEqual(0);
      expect(p.x[i]).toBeLessThan(W);
    }
  });

  it("starts dark", () => {
    expect(lit(field(), 0)).toHaveLength(0);
  });

  it("lights only the specks a ring's leading edge has just swept", () => {
    const p = field();
    p.lightRing(640, 400, 200, 20, 0.9);
    const on = lit(p);
    expect(on.length).toBeGreaterThan(10);
    for (const i of on) {
      const d = Math.hypot(p.x[i] - 640, p.y[i] - 400);
      expect(d).toBeLessThanOrEqual(200);
      expect(d).toBeGreaterThanOrEqual(180);
      expect(p.glow[i]).toBeLessThanOrEqual(0.9);
    }
  });

  it("fades back to dark within a few seconds", () => {
    const p = field();
    p.lightRing(640, 400, 300, 40, 1);
    expect(lit(p).length).toBeGreaterThan(0);
    for (let k = 0; k < 8 / STEP; k++) p.step(STEP);
    expect(lit(p, 0.01)).toHaveLength(0);
  });

  it("stirs only within the radius, and only some of the specks there", () => {
    const p = field();
    p.disturb(400, 300, 60, 0.3, 0.5);
    const inside = Array.from({ length: p.count }, (_, i) => i).filter(
      (i) => Math.hypot(p.x[i] - 400, p.y[i] - 300) <= 60,
    );
    const on = lit(p, 0);
    expect(on.length).toBeGreaterThan(0);
    expect(on.length).toBeLessThan(inside.length);
    for (const i of on) {
      expect(Math.hypot(p.x[i] - 400, p.y[i] - 300)).toBeLessThanOrEqual(60);
      expect(p.glow[i]).toBeLessThanOrEqual(0.3);
    }
  });

  it("twinkles a few faint specks at a time on its own", () => {
    const p = field(11, true);
    let total = 0;
    let most = 0;
    let brightest = 0;
    const steps = 60 / STEP;
    for (let k = 0; k < steps; k++) {
      p.step(STEP);
      const on = lit(p);
      total += on.length;
      most = Math.max(most, on.length);
      for (const i of on) brightest = Math.max(brightest, p.glow[i]);
    }
    const mean = total / steps;
    expect(mean).toBeGreaterThan(2);
    expect(mean).toBeLessThan(8);
    expect(most).toBeLessThan(16);
    expect(brightest).toBeLessThanOrEqual(0.3);
  });

  it("keeps specks on screen as they drift", () => {
    const p = field();
    p.disturb(10, 10, 80, 0.3, 1, -200, -200);
    for (let k = 0; k < 10 / STEP; k++) p.step(STEP);
    for (let i = 0; i < p.count; i++) {
      expect(p.x[i]).toBeGreaterThanOrEqual(0);
      expect(p.x[i]).toBeLessThan(W);
      expect(p.y[i]).toBeGreaterThanOrEqual(0);
      expect(p.y[i]).toBeLessThan(H);
    }
  });
});

describe("World plankton", () => {
  function world(seed = 42) {
    const w = new World(rng(seed));
    w.resize(W, H);
    w.plankton.twinkleRate = 0;
    return w;
  }

  it("sends a wave of light out with a ring", () => {
    const w = world();
    w.ripple(W / 2, H / 2);
    for (let k = 0; k < 0.5 / STEP; k++) w.step();
    const p = w.plankton;
    const r = w.ringRadius(w.rings[0]);
    const on = lit(p, 0.3);
    expect(on.length).toBeGreaterThan(50);
    // The brightest are near the front; behind it they've begun to fade.
    for (const i of on) expect(Math.hypot(p.x[i] - W / 2, p.y[i] - H / 2)).toBeLessThan(r + 10);
  });

  it("sparks faintly at the jellies' rims as they pulse, and nowhere else", () => {
    const w = world();
    let sparks = 0;
    for (let k = 0; k < 4 / STEP; k++) {
      w.step();
      const p = w.plankton;
      for (const i of lit(p, 0.02)) {
        sparks++;
        expect(p.glow[i]).toBeLessThanOrEqual(0.36);
        const near = w.jellies.some((j) => Math.hypot(p.x[i] - j.x, p.y[i] - j.y) < 2.2 * j.R);
        expect(near).toBe(true);
      }
    }
    expect(sparks).toBeGreaterThan(0);
  });

  it("goes dark again with no rings, and a reset puts everything out", () => {
    const w = world();
    w.ripple(W / 2, H / 2);
    for (let k = 0; k < 0.3 / STEP; k++) w.step();
    expect(lit(w.plankton).length).toBeGreaterThan(0);
    w.plankton.reset();
    expect(lit(w.plankton, 0)).toHaveLength(0);
  });
});
