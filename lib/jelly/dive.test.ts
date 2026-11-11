import { describe, expect, it } from "vitest";
import { DIVE_SECONDS, DIVE_SWAP } from "./dive";
import { bellCapsule, capsuleBounds, capsuleGap, type Jelly } from "./jelly";
import { rng } from "./maths";
import { STEP, World } from "./world";

const W = 1280;
const H = 800;

function world(seed = 42, width = W, height = H) {
  const w = new World(rng(seed));
  w.resize(width, height);
  for (let i = 0; i < 30; i++) w.step();
  return w;
}

/** How far a bell pokes past the nearest edge, px (negative while it's clear of them all). */
function outside(w: World, j: Jelly) {
  const box = capsuleBounds(bellCapsule(j));
  return Math.max(-box.left, box.right - w.width, -box.top, box.bottom - w.height);
}

/** Whether a jelly's bell overlaps another's (and so gets eased apart from it). */
function touching(w: World, j: Jelly) {
  return w.jellies.some((o) => o !== j && capsuleGap(bellCapsule(j), bellCapsule(o)).gap < 0);
}

/** Step until the dive has swapped in its new jellies. */
function toSwap(w: World) {
  const before = w.jellies;
  while (w.jellies === before) w.step();
}

describe("Dive", () => {
  it("plays for its length, then leaves the camera and light at rest", () => {
    const w = world();
    expect(w.dive).toBeNull();
    expect(w.startDive()).toBe(true);
    let steps = 0;
    while (w.dive) {
      w.step();
      steps++;
    }
    expect(steps * STEP).toBeCloseTo(DIVE_SECONDS, 1);
    w.step();
    expect(w.dive).toBeNull();
  });

  it("carries the old jellies, arms and all, off the top before swapping in the new set", () => {
    const w = world();
    w.startDive();
    const old = w.jellies;
    let lift = 0;
    while (w.jellies === old) {
      const dive = w.dive!;
      expect(dive.lift).toBeGreaterThanOrEqual(lift);
      lift = dive.lift;
      w.step();
    }
    // The last frame drawn before the swap.
    for (const j of old) expect(j.y - lift + 3 * j.R).toBeLessThan(0);
    expect(w.dive!.t / DIVE_SECONDS).toBeCloseTo(DIVE_SWAP, 1);
    expect(w.dive!.lift).toBe(0);
  });

  it("swaps the jellies once, keeping how many there are", () => {
    const w = world();
    const n = w.jellies.length;
    w.startDive();
    let swaps = 0;
    let last = w.jellies;
    while (w.dive) {
      w.step();
      if (w.jellies !== last) swaps++;
      last = w.jellies;
    }
    for (let i = 0; i < 5 / STEP; i++) w.step();
    expect(last).toBe(w.jellies);
    expect(swaps).toBe(1);
    expect(w.jellies).toHaveLength(n);
  });

  it("ignores a second start while one is playing", () => {
    const w = world();
    expect(w.startDive()).toBe(true);
    const dive = w.dive;
    for (let i = 0; i < 1 / STEP; i++) w.step();
    expect(w.startDive()).toBe(false);
    expect(w.dive).toBe(dive);
    toSwap(w);
    const swapped = w.jellies;
    expect(w.startDive()).toBe(false);
    while (w.dive) w.step();
    expect(w.jellies).toBe(swapped);
    // Once it's over, space dives again.
    expect(w.startDive()).toBe(true);
  });

  it("brings the new jellies in from off screen, heading inward, without the walls snapping them", () => {
    for (const seed of [1, 7, 42, 99]) {
      const w = world(seed);
      w.startDive();
      toSwap(w);
      const js = w.jellies;
      for (const j of js) {
        expect(outside(w, j)).toBeGreaterThan(0);
        expect(w.isArriving(j)).toBe(true);
        // Its glide points it at the screen.
        const inward = (W / 2 - j.x) * j.vx + (H / 2 - j.y) * j.vy;
        expect(inward).toBeGreaterThan(0);
      }
      const at = js.map((j) => ({ x: j.x, y: j.y }));
      for (let i = 0; i < 10 / STEP; i++) {
        const arriving = js.map((j) => w.isArriving(j));
        const bumped = js.map((j) => touching(w, j));
        w.step();
        js.forEach((j, k) => {
          // No step jumps a jelly further than it could swim (bar easing apart from a neighbour).
          if (!bumped[k]) expect(Math.hypot(j.x - at[k].x, j.y - at[k].y)).toBeLessThan(0.25 * j.R);
          at[k] = { x: j.x, y: j.y };
          // It's let go of only once its bell is fully on screen.
          if (arriving[k] && !w.isArriving(j)) expect(outside(w, j)).toBeLessThanOrEqual(0);
        });
      }
      for (const j of js) {
        expect(w.isArriving(j)).toBe(false);
        expect(outside(w, j)).toBeLessThan(1);
      }
    }
  });

  it("comes out the same from the same seed", () => {
    const run = () => {
      const w = world(5);
      w.startDive();
      for (let i = 0; i < 8 / STEP; i++) w.step();
      return [...w.jellies.map((j) => [j.x, j.y, j.hue]), ...w.snow.map((s) => [s.x, s.y])];
    };
    expect(run()).toEqual(run());
  });

  it("survives a resize that changes the jelly count mid-dive, before or after the swap", () => {
    for (const swapFirst of [false, true]) {
      const w = world(3);
      w.startDive();
      if (swapFirst) toSwap(w);
      else for (let i = 0; i < 1 / STEP; i++) w.step();
      w.resize(500, H);
      expect(w.jellies).toHaveLength(5);
      for (const j of w.jellies) expect(w.isArriving(j)).toBe(false);
      while (w.dive) w.step();
      for (let i = 0; i < 12 / STEP; i++) w.step();
      expect(w.jellies).toHaveLength(5);
      for (const j of w.jellies) expect(outside(w, j)).toBeLessThan(1);
    }
  });
});
