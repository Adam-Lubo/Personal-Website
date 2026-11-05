import { describe, expect, it } from "vitest";
import { COLOUR_STEP } from "./colour";
import { bellCircle, makeJelly } from "./jelly";
import { rng } from "./maths";
import { STEP, World } from "./world";

const W = 1280;
const H = 800;

function world(seed = 42, width = W, height = H) {
  const w = new World(rng(seed));
  w.resize(width, height);
  return w;
}

/** The worst pair overlap, as a fraction of the smaller bell's radius (0 when none touch). */
function worstOverlap(w: World) {
  let worst = 0;
  const circles = w.jellies.map((j) => bellCircle(j));
  for (let a = 0; a < circles.length; a++) {
    for (let b = a + 1; b < circles.length; b++) {
      const d = Math.hypot(circles[a].x - circles[b].x, circles[a].y - circles[b].y);
      const overlap = circles[a].r + circles[b].r - d;
      worst = Math.max(worst, overlap / Math.min(circles[a].r, circles[b].r));
    }
  }
  return worst;
}

/** How far any bell pokes past an edge, px. */
function worstOutside(w: World) {
  let worst = 0;
  for (const j of w.jellies) {
    const c = bellCircle(j);
    worst = Math.max(worst, c.r - c.x, c.x + c.r - w.width, c.r - c.y, c.y + c.r - w.height);
  }
  return worst;
}

describe("World", () => {
  it("gives phones 3 jellies and wider screens 5", () => {
    expect(world(1, 400, 800).jellies).toHaveLength(3);
    expect(world(1, 1200, 800).jellies).toHaveLength(5);
  });

  it("spawns every bell on screen with none overlapping", () => {
    for (const seed of [1, 2, 3, 42, 99]) {
      const w = world(seed);
      expect(worstOverlap(w)).toBe(0);
      expect(worstOutside(w)).toBeLessThanOrEqual(0);
    }
  });

  it("keeps bells on screen and apart over a minute of swimming", () => {
    for (const seed of [1, 42]) {
      const w = world(seed);
      let outside = 0;
      let overlap = 0;
      for (let i = 0; i < 60 / STEP; i++) {
        w.step();
        outside = Math.max(outside, worstOutside(w));
        overlap = Math.max(overlap, worstOverlap(w));
      }
      expect(outside).toBeLessThanOrEqual(1);
      expect(overlap).toBeLessThanOrEqual(0.05);
    }
  });

  it("sends a ring that reaches every jelly once, moving each colour on one step, then fades out", () => {
    const w = world(7);
    for (let i = 0; i < 30; i++) w.step();
    const targets = w.jellies.map((j) => j.hueTarget);
    w.centreRipple();
    for (let i = 0; i < 4 / STEP; i++) w.step();
    w.jellies.forEach((j, k) => expect(j.hueTarget).toBeCloseTo(targets[k] + COLOUR_STEP, 9));
    expect(w.rings).toHaveLength(0);
  });

  it("pushes a jelly away from the click and makes it flash", () => {
    // One jelly in open water, twice: with and without a click to its left.
    const make = () => {
      const w = world(9, 3000, 3000);
      w.jellies = [makeJelly(rng(4), { z: 1, R: 100, x: 1500, y: 1500, hue: 0 })];
      return w;
    };
    const a = make();
    const b = make();
    const c = bellCircle(a.jellies[0]);
    a.ripple(c.x - 300, c.y);
    while (a.rings.length && !a.rings[0].hit.size) {
      a.step();
      b.step();
    }
    const [ja] = a.jellies;
    const [jb] = b.jellies;
    expect(ja.vx - jb.vx).toBeGreaterThan(50);
    expect(Math.abs(ja.vy - jb.vy)).toBeLessThan(0.2 * (ja.vx - jb.vx));
    expect(ja.flash).toBeGreaterThan(0.4);
  });

  it("never changes a jelly's colour target without a ring", () => {
    const w = world(3);
    const targets = w.jellies.map((j) => j.hueTarget);
    for (let i = 0; i < 20 / STEP; i++) w.step();
    w.jellies.forEach((j, k) => expect(j.hueTarget).toBe(targets[k]));
  });

  it("runs at most four steps per frame and drops the rest of a long stall", () => {
    const w = world(5);
    expect(w.advance(1)).toBe(4);
    expect(w.advance(0)).toBe(0);
    expect(w.advance(STEP * 2.5)).toBe(2);
  });

  it("keeps its jellies through a resize that doesn't change the count, scaling where they are", () => {
    const w = world(11);
    const before = w.jellies.map((j) => ({ j, x: j.x, y: j.y }));
    w.resize(W * 1.5, H);
    before.forEach(({ j, x, y }, k) => {
      expect(w.jellies[k]).toBe(j);
      expect(j.x).toBeCloseTo(x * 1.5, 6);
      expect(j.y).toBeCloseTo(y, 6);
    });
    w.resize(500, H);
    expect(w.jellies).toHaveLength(3);
  });
});
