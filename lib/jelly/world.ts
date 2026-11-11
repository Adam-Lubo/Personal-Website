// The jellies' world: who's swimming where, the click rings spreading through the water, the specks
// of marine snow, the plankton that glows where the water is stirred, and the space key's dive. Pure:
// no DOM. Units are CSS px and seconds; y points down.

import { COLOUR_STEP, LOOP_SECONDS } from "./colour";
import { Dive } from "./dive";
import {
  beat,
  bellCapsule,
  bellFrame,
  bodyPoint,
  capsuleBounds,
  capsuleDistance,
  capsuleGap,
  layStrands,
  makeJelly,
  stepStrand,
  turnToward,
  type Jelly,
} from "./jelly";
import { angleDiff, clamp, closestOnSegments, smoothstep, TAU } from "./maths";
import { Plankton } from "./plankton";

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
/** Most a jelly steers round in open water, rad/s (bumps and rings add spin on top). */
const TURN_RATE = 0.6;
/** Extra steering, rad/s, while it's heading for an edge it will soon reach. */
const EDGE_TURN_RATE = 0.5;
/** How hard steering follows the heading it wants, rad/s per rad, so turns slow as they finish. */
const TURN_GAIN = 1.5;
/** The fastest steering ever turns a jelly, rad/s, even mid-squeeze. */
const MAX_TURN = 1.1;
/** How long steering takes to ease in or out, s: turns have some momentum instead of snapping. */
const TURN_EASE = 0.35;
/** How far ahead, s, a jelly judges where its drift will carry it relative to the edges. */
const LOOK_AHEAD = 1.5;
const SNOW = 70;
/** How bright a ring's leading edge lights the plankton when it sets out (dimming as it spreads). */
const RING_GLOW = 0.9;
/** Where in its beat, near the end of the squeeze, a jelly sheds sparks off its rim. */
const SPARK_AT = 0.18;
/** How bright those sparks are, and a bump's: a fraction of a ring's glow, so a click stays the big moment. */
const PULSE_GLOW = 0.2;
const BUMP_GLOW = 0.35;
/** Longest walls ignore a jelly swimming in from off screen, s, should it never quite arrive. */
const ARRIVE_SECONDS = 10;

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
  plankton: Plankton;
  /** The space key's dive, while one is playing. */
  dive: Dive | null = null;
  width = 0;
  height = 0;
  /** Simulated seconds. */
  time = 0;
  /** Where the colour loop is, 0–1. */
  loop = 0;
  private backlog = 0;
  /** Jellies still swimming in from off screen, and when each set off: walls leave them be till they arrive. */
  private readonly arriving = new Map<Jelly, number>();

  constructor(private readonly rand: () => number) {
    this.plankton = new Plankton(rand);
  }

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
      this.plankton.resize(width, height);
      return;
    }
    this.plankton.resize(width, height);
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

  /** Start a dive, unless one is already playing. Returns whether it started. */
  startDive(): boolean {
    if (this.dive) return false;
    this.dive = new Dive(this, this.rand);
    return true;
  }

  /**
   * Swap every jelly for a fresh one waiting just past an edge, pointed in and already gliding, with
   * the colours dealt out afresh. Each picks a random spot on the screen's perimeter, so longer edges
   * get more of them. Walls leave each one be until its bell is fully on screen (or ARRIVE_SECONDS
   * pass); steering alone brings it in.
   */
  respawn(): void {
    this.spawn();
    const js = this.jellies;
    const n = js.length;
    const hues = js.map((_, i) => i / n);
    for (let i = n - 1; i > 0; i--) {
      const k = Math.floor(this.rand() * (i + 1));
      [hues[i], hues[k]] = [hues[k], hues[i]];
    }
    const turn = this.rand();
    js.forEach((j, i) => {
      j.hue = j.hueTarget = hues[i] + turn;
      const out = (1.6 + 1.6 * this.rand()) * j.R;
      const lean = (this.rand() - 0.5) * 0.6;
      // A point on the perimeter: 0 left, 1 right, 2 top, 3 bottom.
      const p = this.rand() * 2 * (this.width + this.height);
      const edge = p < this.height ? 0 : p < 2 * this.height ? 1 : p < 2 * this.height + this.width ? 2 : 3;
      const span = edge < 2 ? this.height : this.width;
      const at = 1.2 * j.R + this.rand() * Math.max(0, span - 2.4 * j.R);
      if (edge === 0) {
        j.x = -out;
        j.y = at;
        j.theta = Math.PI / 2 + lean;
      } else if (edge === 1) {
        j.x = this.width + out;
        j.y = at;
        j.theta = -Math.PI / 2 + lean;
      } else if (edge === 2) {
        j.x = at;
        j.y = -out;
        j.theta = Math.PI + lean;
      } else {
        j.x = at;
        j.y = this.height + out;
        j.theta = lean;
      }
      // A glide that drag spends by the time the bell is about a body's width inside.
      const speed = 1.3 * (out + 1.1 * j.R);
      j.vx = Math.sin(j.theta) * speed;
      j.vy = -Math.cos(j.theta) * speed;
      layStrands(j);
      this.arriving.set(j, this.time);
    });
  }

  /** Whether a jelly is still swimming in from off screen. */
  isArriving(j: Jelly): boolean {
    return this.arriving.has(j);
  }

  step(): void {
    const dt = STEP;
    this.time += dt;
    const t = this.time;
    this.loop = (this.loop + dt / LOOP_SECONDS) % 1;
    const hueEase = 1 - Math.exp(-dt / 0.8);

    this.spreadRings();
    this.lightRings();
    for (const j of this.jellies) {
      const before = j.c;
      const was = j.phase - Math.floor(j.phase);
      j.phase += dt / j.period;
      const now = j.phase - Math.floor(j.phase);
      if (was < SPARK_AT && now >= SPARK_AT) this.sparkRim(j);
      j.c = beat(j.phase);
      const b = bellFrame(j);
      // Each squeeze pushes the jelly the way its bell points (gently while it's facing an edge, so it
      // doesn't keep ramming it); drag slows it, and it sinks a little.
      const squeeze = j.c - before;
      if (squeeze > 0) {
        const thrust = squeeze * 1.6 * j.R * (1 - 0.6 * j.brake);
        j.vx += b.fx * thrust;
        j.vy += b.fy * thrust;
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
    if (this.dive) {
      this.dive.step(this, dt);
      if (this.dive.done) this.dive = null;
    }
    this.plankton.step(dt);
  }

  /**
   * A ring's leading edge lights the plankton it sweeps past, brightest near the click. The band is
   * wider than a step's travel so no speck is skipped.
   */
  private lightRings(): void {
    const reach = this.ringReach;
    const band = Math.max(16, 2 * this.ringSpeed * STEP);
    for (const ring of this.rings) {
      const r = this.ringRadius(ring);
      this.plankton.lightRing(ring.x, ring.y, r, band, RING_GLOW * Math.sqrt(clamp(1 - r / reach, 0, 1)));
    }
  }

  /**
   * At the end of each squeeze, water rolls off the rim in a ring-shaped swirl; side-on that's the two
   * rim tips. A few specks there light faintly and are carried back into the wake.
   */
  private sparkRim(j: Jelly): void {
    const b = bellFrame(j);
    for (let side = -1; side <= 1; side += 2) {
      const [x, y] = bodyPoint(j, b, side * b.w, -0.1 * j.R);
      const pushX = (-b.fx * 0.5 + side * b.sx * 0.25) * j.R;
      const pushY = (-b.fy * 0.5 + side * b.sy * 0.25) * j.R;
      this.plankton.disturb(x, y, 0.3 * j.R, PULSE_GLOW * j.brightness, 0.5, pushX, pushY);
    }
  }

  private spawn(): void {
    const n = jellyCount(this.width);
    this.jellies = [];
    this.arriving.clear();
    for (let i = 0; i < n; i++) {
      const z = jellyDepth(i, n);
      const R = jellyRadius(this.width, this.height, z);
      const j = makeJelly(this.rand, { z, R, x: 0, y: 0, hue: i / n });
      // Somewhere free, so no two bells start on top of each other: of 80 spots for the bell (leaving
      // room below for the arms), keep the one with the most clearance from the others.
      const b = bellFrame(j);
      const mid = (b.h - b.e) / 2;
      const placed = this.jellies.map((o) => bellCapsule(o));
      let bx = this.width / 2;
      let by = this.height / 2;
      let best = -Infinity;
      for (let tries = 0; tries < 80; tries++) {
        // The capsule fits within R of its middle whatever the heading.
        j.x = R + this.rand() * Math.max(1, this.width - 2 * R) - b.fx * mid;
        j.y = R + this.rand() * Math.max(1, this.height - 3 * R) - b.fy * mid;
        const cap = bellCapsule(j, b);
        const clearance = Math.min(Infinity, ...placed.map((o) => capsuleGap(o, cap).gap));
        if (clearance > best) {
          best = clearance;
          bx = j.x;
          by = j.y;
        }
        if (best > 0.1 * R) break;
      }
      j.x = bx;
      j.y = by;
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
   * Each jelly follows a slowly wandering heading of its own (leaning upward) and bends away from the
   * edges and from neighbours. Steering eases in and out and is strongest during the squeeze, so turns
   * are swept arcs driven by the beat rather than pivots. Edges are judged by where the jelly's drift
   * will carry it, so it starts arcing away early; heading for one makes it steer a little harder and
   * pulse a little softer, so it glances off walls and corners rather than ramming them.
   *
   * Where it wants to go depends only on where it is and how it's drifting, never on its own heading,
   * so turning never feeds back into the target and the heading can't twitch.
   */
  private steer(j: Jelly, t: number): void {
    const b = bellFrame(j);
    const cap = bellCapsule(j, b);
    const box = capsuleBounds(cap);
    const angle = j.wander + 1.6 * Math.sin(0.07 * t + j.seed) + 1.2 * Math.sin(0.031 * t + 0.5 * j.seed);
    const m = 1.1 * j.R;
    let dx = Math.sin(angle);
    // The upward lean fades near the top, so it doesn't pin a jelly against the ceiling.
    let dy = -Math.cos(angle) - 0.6 * smoothstep(0.5 * m, 2.5 * m, box.top);

    let urgency = 0;
    const edge = (gap: number, nx: number, ny: number, margin: number) => {
      // Where the drift toward this edge will have carried it in a moment.
      const closing = Math.max(0, -(j.vx * nx + j.vy * ny));
      const ahead = gap - closing * LOOK_AHEAD;
      if (ahead < margin) {
        const k = Math.min(1.5, 1 - ahead / margin);
        dx += nx * 3 * k * k;
        dy += ny * 3 * k * k;
      }
      // Only how hard it steers and pulses depends on its heading, never which way it wants to go.
      const facing = Math.max(0, -(b.fx * nx + b.fy * ny));
      urgency = Math.max(urgency, facing * clamp(1 - ahead / (1.8 * margin), 0, 1));
    };
    edge(box.left, 1, 0, m);
    edge(this.width - box.right, -1, 0, m);
    edge(box.top, 0, 1, m);
    edge(this.height - box.bottom, 0, -1, 1.4 * m); // leave room for the arms below

    for (const o of this.jellies) {
      if (o === j) continue;
      const oc = bellCapsule(o);
      const reach = 0.5 * (j.R + o.R);
      const { gap } = capsuleGap(cap, oc);
      if (gap < reach) {
        // Away from the other's middle: a direction that doesn't swing as either of them turns.
        const ex = cap.x - oc.x;
        const ey = cap.y - oc.y;
        const d = Math.hypot(ex, ey) || 1;
        const k = 0.9 * (1 - Math.max(0, gap) / reach) ** 2;
        dx += (ex / d) * k;
        dy += (ey / d) * k;
      }
    }

    j.brake += (urgency - j.brake) * (1 - Math.exp(-4 * STEP));

    let diff = angleDiff(Math.atan2(dx, -dy), j.theta);
    // A target almost straight behind could be reached either way round: keep turning the way it is.
    if (Math.abs(diff) > 2.6 && Math.abs(j.turn) > 0.05 && Math.sign(diff) !== Math.sign(j.turn)) {
      diff = Math.sign(j.turn) * (TAU - Math.abs(diff));
    }
    // Jellies steer by squeezing harder on one side, so most of the turning happens in the squeeze.
    const p = j.phase - Math.floor(j.phase);
    const stroke = p < 0.35 ? Math.sin((Math.PI * p) / 0.35) : 0;
    const most = TURN_RATE + EDGE_TURN_RATE * urgency;
    const want = clamp(clamp(TURN_GAIN * diff, -most, most) * (0.35 + 1.3 * stroke), -MAX_TURN, MAX_TURN);
    j.turn += (want - j.turn) * (1 - Math.exp(-STEP / TURN_EASE));
    j.theta += (j.turn + j.spin) * STEP;
    j.spin *= Math.exp(-2.5 * STEP);
  }

  /**
   * Soft bounces. Overlapping bells (as capsules) are eased apart (half the overlap each step, the lighter one moving
   * more) and lose their closing speed, part of which comes back the other way; then walls push any
   * bell fully back on screen (except one still swimming in from off screen). A bump tips a bell away and makes it flare.
   */
  private collide(): void {
    const js = this.jellies;
    for (let a = 0; a < js.length; a++) {
      for (let k = a + 1; k < js.length; k++) {
        const A = js[a];
        const B = js[k];
        const bA = bellFrame(A);
        const bB = bellFrame(B);
        const cA = bellCapsule(A, bA);
        const cB = bellCapsule(B, bB);
        const { gap, nx, ny } = capsuleGap(cA, cB);
        if (gap >= 0) continue;
        const mA = A.R * A.R;
        const mB = B.R * B.R;
        const push = -gap * 0.5;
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
          // A real, fresh bump (not two bells still pressing together) stirs the water where they touch.
          if (-closing / Math.min(A.R, B.R) > 0.25 && flare > Math.max(A.flare, B.flare)) {
            const { s } = closestOnSegments(cA.ax, cA.ay, cA.bx, cA.by, cB.ax, cB.ay, cB.bx, cB.by);
            const x = cA.ax + (cA.bx - cA.ax) * s + nx * (cA.r + gap / 2);
            const y = cA.ay + (cA.by - cA.ay) * s + ny * (cA.r + gap / 2);
            this.plankton.disturb(x, y, 0.35 * Math.min(A.R, B.R), BUMP_GLOW * flare, 0.6);
          }
          A.flare = Math.max(A.flare, flare);
          B.flare = Math.max(B.flare, flare);
        }
        A.spin += 0.06 * turnToward(bA, -nx, -ny);
        B.spin += 0.06 * turnToward(bB, nx, ny);
      }
    }
    for (const j of js) {
      const b = bellFrame(j);
      const cap = bellCapsule(j, b);
      const box = capsuleBounds(cap);
      // One swimming in from off screen isn't walled until it has arrived.
      const since = this.arriving.get(j);
      if (since !== undefined) {
        const inside = box.left >= 0 && box.right <= this.width && box.top >= 0 && box.bottom <= this.height;
        if (inside || this.time - since > ARRIVE_SECONDS) this.arriving.delete(j);
        else continue;
      }
      const wall = (nx: number, ny: number, depth: number) => {
        j.x += nx * depth;
        j.y += ny * depth;
        const v = j.vx * nx + j.vy * ny;
        if (v < 0) {
          j.vx -= (1 + RESTITUTION) * v * nx;
          j.vy -= (1 + RESTITUTION) * v * ny;
          const flare = clamp(-v / j.R, 0.2, 0.6);
          if (-v / j.R > 0.2 && flare > j.flare) {
            // Where it touched the wall (a real knock, not resting against it).
            const x = nx > 0 ? 0 : nx < 0 ? this.width : cap.x;
            const y = ny > 0 ? 0 : ny < 0 ? this.height : cap.y;
            this.plankton.disturb(x, y, 0.35 * j.R, BUMP_GLOW * flare, 0.6);
          }
          j.flare = Math.max(j.flare, flare);
        }
        j.spin += 0.08 * turnToward(b, nx, ny);
      };
      if (box.left < 0) wall(1, 0, -box.left);
      else if (box.right > this.width) wall(-1, 0, box.right - this.width);
      if (box.top < 0) wall(0, 1, -box.top);
      else if (box.bottom > this.height) wall(0, -1, box.bottom - this.height);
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
        const c = bellCapsule(j, b);
        if (capsuleDistance(c, ring.x, ring.y) > r) continue;
        const ex = c.x - ring.x;
        const ey = c.y - ring.y;
        const d = Math.hypot(ex, ey) || 1;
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
