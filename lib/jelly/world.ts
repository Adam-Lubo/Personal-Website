// The jellies' world: who's swimming where, the click rings spreading through the water, and the
// specks of marine snow. Pure: no DOM. Units are CSS px and seconds; y points down.

import { COLOUR_STEP, LOOP_SECONDS } from "./colour";
import { beat, bellCircle, bellFrame, layStrands, makeJelly, stepStrand, turnToward, type Jelly } from "./jelly";
import { angleDiff, clamp, TAU } from "./maths";

/** The simulation's fixed step, s. */
export const STEP = 1 / 60;
/** Most steps run for one frame; a bigger backlog is dropped rather than sped through. */
export const MAX_STEPS = 4;
/** Most click rings alive at once; a new one pushes out the oldest. */
export const MAX_RINGS = 4;
/** Below this width a phone gets fewer jellies. */
export const PHONE_WIDTH = 640;
/** How much closing speed comes back as a bounce. */
const RESTITUTION = 0.55;
/** Most a jelly turns toward where it wants to go, rad/s (bumps and rings add spin on top). */
const TURN_RATE = 0.55;
const SNOW = 70;

export const jellyCount = (width: number) => (width < PHONE_WIDTH ? 5 : 7);
export const jellyDepth = (i: number, n: number) => (n > 1 ? 0.3 + (0.7 * i) / (n - 1) : 1);
/** A jelly's size follows the screen's shorter side (counting the width at 80%) and its depth. */
export const jellyRadius = (width: number, height: number, z: number) =>
  Math.min(height, width * 0.8) * 0.15 * (0.5 + 0.6 * z);

/** A ring spreading out from a click. It reaches each jelly once. */
export interface Ring {
  x: number;
  y: number;
  start: number;
  hit: Set<Jelly>;
}

/** A speck of marine snow drifting up. */
export interface Speck {
  x: number;
  y: number;
  rise: number;
  phase: number;
  alpha: number;
}

export class World {
  jellies: Jelly[] = [];
  rings: Ring[] = [];
  snow: Speck[] = [];
  width = 0;
  height = 0;
  /** Simulated seconds. */
  time = 0;
  /** Where the colour loop is, 0–1. */
  loop = 0;
  private backlog = 0;

  constructor(private readonly rand: () => number) {}

  /** How fast rings spread (px/s) and how far they go before fading out. */
  get ringSpeed(): number {
    return 0.55 * Math.min(this.width, this.height);
  }
  get ringReach(): number {
    return 0.75 * Math.max(this.width, this.height);
  }
  ringRadius(ring: Ring): number {
    return (this.time - ring.start) * this.ringSpeed;
  }

  /** Fit the world to a new canvas size: spawn on first use or when the count changes, else rescale. */
  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    const first = this.jellies.length === 0;
    if (first || jellyCount(width) !== jellyCount(this.width)) {
      this.width = width;
      this.height = height;
      this.spawn();
      if (first) this.spawnSnow();
      return;
    }
    const sx = width / this.width;
    const sy = height / this.height;
    this.width = width;
    this.height = height;
    for (const j of this.jellies) {
      j.x *= sx;
      j.y *= sy;
      j.R = jellyRadius(width, height, j.z);
      layStrands(j);
    }
    for (const s of this.snow) {
      s.x *= sx;
      s.y *= sy;
    }
  }

  /** Run the steps that `elapsed` seconds of real time call for, at most MAX_STEPS. Returns how many ran. */
  advance(elapsed: number): number {
    this.backlog += Math.max(0, elapsed);
    let steps = 0;
    while (this.backlog >= STEP && steps < MAX_STEPS) {
      this.step();
      this.backlog -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.backlog = 0;
    return steps;
  }

  /** A ring from (x, y), e.g. where a click landed. */
  ripple(x: number, y: number): void {
    this.rings.push({ x, y, start: this.time, hit: new Set() });
    if (this.rings.length > MAX_RINGS) this.rings.shift();
  }

  /** A ring from the middle of the screen, for the space key. */
  centreRipple(): void {
    this.ripple(this.width / 2, this.height / 2);
  }

  step(): void {
    const dt = STEP;
    this.time += dt;
    const t = this.time;
    this.loop = (this.loop + dt / LOOP_SECONDS) % 1;
    const hueEase = 1 - Math.exp(-dt / 0.8);

    this.spreadRings();
    for (const j of this.jellies) {
      const before = j.c;
      j.phase += dt / j.period;
      j.c = beat(j.phase);
      const b = bellFrame(j);
      // Each squeeze pushes the jelly the way its bell points; drag slows it, and it sinks a little.
      const squeeze = j.c - before;
      if (squeeze > 0) {
        j.vx += b.fx * squeeze * 1.6 * j.R;
        j.vy += b.fy * squeeze * 1.6 * j.R;
      }
      const drag = Math.exp(-1.3 * dt);
      j.vx *= drag;
      j.vy = j.vy * drag + 0.06 * j.R * dt;
      j.x += j.vx * dt;
      j.y += j.vy * dt;
      this.steer(j, t);
      j.flare *= Math.exp(-3 * dt);
      j.flash *= Math.exp(-1.2 * dt);
      j.hue += (j.hueTarget - j.hue) * hueEase;
    }
    this.collide();
    for (const j of this.jellies) {
      const b = bellFrame(j);
      for (const s of j.strands) stepStrand(j, b, s, t, dt);
    }
    for (const s of this.snow) {
      s.y -= s.rise * dt;
      s.x += Math.sin(t * 0.3 + s.phase) * 4 * dt;
      if (s.y < -10) {
        s.y = this.height + 10;
        s.x = this.rand() * this.width;
      }
    }
  }

  private spawn(): void {
    const n = jellyCount(this.width);
    this.jellies = [];
    for (let i = 0; i < n; i++) {
      const z = jellyDepth(i, n);
      const R = jellyRadius(this.width, this.height, z);
      const j = makeJelly(this.rand, { z, R, x: 0, y: 0, hue: i / n });
      // Somewhere free, so no two bells start on top of each other: of 80 spots for the bell's circle
      // (leaving room below for the arms), keep the one with the most clearance from the others.
      const b = bellFrame(j);
      const r = bellCircle(j, b).r;
      const placed = this.jellies.map((o) => bellCircle(o));
      let cx = this.width / 2;
      let cy = this.height / 2;
      let best = -Infinity;
      for (let tries = 0; tries < 80; tries++) {
        const x = r + this.rand() * Math.max(1, this.width - 2 * r);
        const y = r + this.rand() * Math.max(1, this.height - 2 * r - R);
        const clearance = Math.min(Infinity, ...placed.map((o) => Math.hypot(o.x - x, o.y - y) - o.r - r));
        if (clearance > best) {
          best = clearance;
          cx = x;
          cy = y;
        }
        if (best > 0.1 * r) break;
      }
      j.x = cx - b.fx * b.h * 0.45;
      j.y = cy - b.fy * b.h * 0.45;
      layStrands(j);
      this.jellies.push(j);
    }
  }

  private spawnSnow(): void {
    this.snow = Array.from({ length: SNOW }, () => ({
      x: this.rand() * this.width,
      y: this.rand() * this.height,
      rise: 3 + this.rand() * 8,
      phase: this.rand() * TAU,
      alpha: 0.08 + this.rand() * 0.2,
    }));
  }

  /**
   * Each jelly follows a slowly wandering heading of its own (leaning upward), turns away from the
   * edges and from neighbours, and turns slowly, so it still bumps into things.
   */
  private steer(j: Jelly, t: number): void {
    const b = bellFrame(j);
    const { x: cx, y: cy } = bellCircle(j, b);
    const angle = j.wander + 1.6 * Math.sin(0.07 * t + j.seed) + 1.2 * Math.sin(0.031 * t + 0.5 * j.seed);
    let dx = Math.sin(angle);
    let dy = -Math.cos(angle) - 0.6;

    const m = 1.4 * j.R;
    const mb = 2 * j.R;
    if (cx < m) dx += 2.5 * (1 - cx / m);
    else if (cx > this.width - m) dx -= 2.5 * (1 - (this.width - cx) / m);
    if (cy < m) dy += 2.5 * (1 - cy / m);
    else if (cy > this.height - mb) dy -= 2.5 * (1 - (this.height - cy) / mb);

    for (const o of this.jellies) {
      if (o === j) continue;
      const oc = bellCircle(o);
      const ex = cx - oc.x;
      const ey = cy - oc.y;
      const d = Math.hypot(ex, ey) || 1;
      const reach = 1.6 * (j.R + o.R);
      if (d < reach) {
        const k = 1.2 * (1 - d / reach);
        dx += (ex / d) * k;
        dy += (ey / d) * k;
      }
    }

    const turn = TURN_RATE * STEP;
    j.theta += clamp(angleDiff(Math.atan2(dx, -dy), j.theta), -turn, turn) + j.spin * STEP;
    j.spin *= Math.exp(-2.5 * STEP);
  }

  /**
   * Soft bounces. Overlapping bells are eased apart (half the overlap each step, the lighter one moving
   * more) and lose their closing speed, part of which comes back the other way; then walls push any
   * bell fully back on screen. A bump tips a bell away and makes it flare.
   */
  private collide(): void {
    const js = this.jellies;
    for (let a = 0; a < js.length; a++) {
      for (let k = a + 1; k < js.length; k++) {
        const A = js[a];
        const B = js[k];
        const bA = bellFrame(A);
        const bB = bellFrame(B);
        const cA = bellCircle(A, bA);
        const cB = bellCircle(B, bB);
        const min = cA.r + cB.r;
        let nx = cB.x - cA.x;
        let ny = cB.y - cA.y;
        const d = Math.hypot(nx, ny) || 1e-6;
        if (d >= min) continue;
        nx /= d;
        ny /= d;
        const mA = A.R * A.R;
        const mB = B.R * B.R;
        const push = (min - d) * 0.5;
        A.x -= (nx * push * mB) / (mA + mB);
        A.y -= (ny * push * mB) / (mA + mB);
        B.x += (nx * push * mA) / (mA + mB);
        B.y += (ny * push * mA) / (mA + mB);
        const closing = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (closing < 0) {
          const impulse = (-(1 + RESTITUTION) * closing) / (1 / mA + 1 / mB);
          A.vx -= (nx * impulse) / mA;
          A.vy -= (ny * impulse) / mA;
          B.vx += (nx * impulse) / mB;
          B.vy += (ny * impulse) / mB;
          const flare = clamp(-closing / Math.min(A.R, B.R), 0.25, 1);
          A.flare = Math.max(A.flare, flare);
          B.flare = Math.max(B.flare, flare);
        }
        A.spin += 0.06 * turnToward(bA, -nx, -ny);
        B.spin += 0.06 * turnToward(bB, nx, ny);
      }
    }
    for (const j of js) {
      const b = bellFrame(j);
      const c = bellCircle(j, b);
      const wall = (nx: number, ny: number, depth: number) => {
        j.x += nx * depth;
        j.y += ny * depth;
        const v = j.vx * nx + j.vy * ny;
        if (v < 0) {
          j.vx -= (1 + RESTITUTION) * v * nx;
          j.vy -= (1 + RESTITUTION) * v * ny;
          j.flare = Math.max(j.flare, clamp(-v / j.R, 0.2, 0.6));
        }
        j.spin += 0.08 * turnToward(b, nx, ny);
      };
      if (c.x - c.r < 0) wall(1, 0, c.r - c.x);
      else if (c.x + c.r > this.width) wall(-1, 0, c.x + c.r - this.width);
      if (c.y - c.r < 0) wall(0, 1, c.r - c.y);
      else if (c.y + c.r > this.height) wall(0, -1, c.y + c.r - this.height);
    }
  }

  /**
   * Rings spread out and fade. When one reaches a bell, that jelly is pushed away from the click,
   * tipped aside, beats at once, flashes, and moves on one colour; closer jellies react more.
   */
  private spreadRings(): void {
    const reach = this.ringReach;
    this.rings = this.rings.filter((ring) => this.ringRadius(ring) <= reach);
    for (const ring of this.rings) {
      const r = this.ringRadius(ring);
      for (const j of this.jellies) {
        if (ring.hit.has(j)) continue;
        const b = bellFrame(j);
        const c = bellCircle(j, b);
        const ex = c.x - ring.x;
        const ey = c.y - ring.y;
        const d = Math.hypot(ex, ey) || 1;
        if (d - c.r > r) continue;
        ring.hit.add(j);
        const near = 1 - clamp(d / reach, 0, 1);
        const nx = ex / d;
        const ny = ey / d;
        j.vx += nx * 2.4 * j.R * near;
        j.vy += ny * 2.4 * j.R * near;
        j.spin += 1.6 * near * turnToward(b, nx, ny);
        j.phase = Math.floor(j.phase);
        j.flare = Math.max(j.flare, 0.7 * near);
        j.flash = Math.max(j.flash, 0.4 + 0.8 * near);
        j.hueTarget += COLOUR_STEP;
      }
    }
  }
}
