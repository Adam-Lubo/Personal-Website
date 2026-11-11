import { describe, expect, it } from "vitest";
import { COLOUR_STEP } from "./colour";
import { bellCapsule, bellFrame, capsuleBounds, capsuleGap, makeJelly } from "./jelly";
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
  const caps = w.jellies.map((j) => bellCapsule(j));
  for (let a = 0; a < caps.length; a++) {
    for (let b = a + 1; b < caps.length; b++) {
      const overlap = -capsuleGap(caps[a], caps[b]).gap;
      worst = Math.max(worst, overlap / Math.min(w.jellies[a].R, w.jellies[b].R));
    }
  }
  return worst;
}

/** How far any bell pokes past an edge, px. */
function worstOutside(w: World) {
  let worst = 0;
  for (const j of w.jellies) {
    const box = capsuleBounds(bellCapsule(j));
    worst = Math.max(worst, -box.left, box.right - w.width, -box.top, box.bottom - w.height);
  }
  return worst;
}

/** The share of jelly-time spent pressed against an edge (within 2 px of it). */
function timeOnEdges(w: World, seconds: number) {
  let touching = 0;
  let total = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    w.step();
    for (const j of w.jellies) {
      const box = capsuleBounds(bellCapsule(j));
      const near = Math.min(box.left, w.width - box.right, box.top, w.height - box.bottom);
      if (near < 2) touching++;
      total++;
    }
  }
  return touching / total;
}

/** How the jellies turn over a stretch of swimming, with no clicks. */
function turning(w: World, seconds: number) {
  const prev = w.jellies.map((j) => ({ theta: j.theta, rate: 0, x: j.x, y: j.y }));
  let total = 0;
  let flips = 0;
  let fast = 0;
  let pivoting = 0;
  let n = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    w.step();
    w.jellies.forEach((j, k) => {
      const p = prev[k];
      const rate = Math.atan2(Math.sin(j.theta - p.theta), Math.cos(j.theta - p.theta)) / STEP;
      const speed = Math.hypot(j.x - p.x, j.y - p.y) / STEP / j.R;
      total += Math.abs(rate) * STEP;
      if (Math.sign(rate) !== Math.sign(p.rate) && Math.abs(rate) > 0.05 && Math.abs(p.rate) > 0.05) flips++;
      if (Math.abs(rate) > 1) fast++;
      if (Math.abs(rate) > 0.3 && speed < 0.12) pivoting++;
      n++;
      Object.assign(p, { theta: j.theta, rate, x: j.x, y: j.y });
    });
  }
  const jellySeconds = n * STEP;
  return {
    degreesPerSecond: ((total / jellySeconds) * 180) / Math.PI,
    flipsPerSecond: flips / jellySeconds,
    fastShare: fast / n,
    pivotShare: pivoting / n,
  };
}

describe("World", () => {
  it("gives phones 5 jellies and wider screens 7", () => {
    expect(world(1, 400, 800).jellies).toHaveLength(5);
    expect(world(1, 1200, 800).jellies).toHaveLength(7);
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

  it("lets two bells meeting head-on touch dome to dome", () => {
    const A = makeJelly(rng(1), { z: 1, R: 100, x: 0, y: 500, hue: 0 });
    const B = makeJelly(rng(2), { z: 1, R: 100, x: 0, y: 500, hue: 0 });
    A.theta = Math.PI / 2; // pointing right
    B.theta = -Math.PI / 2; // pointing left
    for (const c of [0, 1]) {
      A.c = B.c = c;
      const hA = bellFrame(A).h;
      const hB = bellFrame(B).h;
      // Dome tips 10 px apart.
      A.x = 400;
      B.x = A.x + hA + hB + 10;
      expect(capsuleGap(bellCapsule(A), bellCapsule(B)).gap).toBeCloseTo(10, 6);
    }
  });

  it("doesn't spend long pressed against the edges", () => {
    for (const seed of [1, 7, 42]) {
      for (const [width, height] of [[1280, 800], [390, 844]]) {
        expect(timeOnEdges(world(seed, width, height), 90)).toBeLessThan(0.08);
      }
    }
  });

  it("steers in smooth, swimming arcs: no twitching, snapping round, or spinning on the spot", () => {
    for (const seed of [1, 42]) {
      for (const [width, height] of [[1280, 800], [390, 844]]) {
        const t = turning(world(seed, width, height), 60);
        expect(t.flipsPerSecond).toBeLessThan(0.1);
        expect(t.degreesPerSecond).toBeLessThan(22);
        expect(t.fastShare).toBeLessThan(0.02);
        expect(t.pivotShare).toBeLessThan(0.06);
      }
    }
  });

  it("sends a ring that reaches every jelly once, moving each colour on one step, then fades out", () => {
    const w = world(7);
    for (let i = 0; i < 30; i++) w.step();
    const targets = w.jellies.map((j) => j.hueTarget);
    w.ripple(W / 2, H / 2);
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
    const c = bellCapsule(a.jellies[0]);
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
    expect(w.jellies).toHaveLength(5);
  });
});
