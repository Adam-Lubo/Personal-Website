// One moon jelly seen side-on: its beat, its bell, and the oral arms and fringe tentacles that trail
// behind it. Pure: no DOM. Units are CSS px and seconds; y points down.

import { clamp, closestOnSegments, smoothstep, TAU } from "./maths";

export type StrandKind = "arm" | "tentacle";

/** A strand is a chain of nodes (verlet) hanging from a root on the body. Sizes are multiples of R. */
export interface Strand {
  kind: StrandKind;
  /** Arms: where across the opening, as a fraction of the bell's half-width. Tentacles: angle round the rim. */
  root: number;
  /** Nodes, root first. */
  n: number;
  /** Full length, × R. */
  length: number;
  /** Pull back behind the bell, × R per s². */
  hang: number;
  /** Side-to-side sway, × R per s², growing toward the tip. */
  amp: number;
  /** Sway speed, rad/s. */
  freq: number;
  offset: number;
  /** A steady sideways lean, × R per s², so the arms spread a little. */
  splay: number;
  /** Node positions [x0, y0, x1, y1, …] and where they were a step ago. */
  p: Float32Array;
  q: Float32Array;
}

export interface Jelly {
  /** Depth, 0.3 far to 1 near: sets size and brightness. */
  z: number;
  /** The bell's half-width at rest, px. */
  R: number;
  brightness: number;
  /** The centre of the rim, px. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Heading in radians: 0 swims straight up, positive turns clockwise. */
  theta: number;
  /** How fast it's steering round, rad/s; eases toward where it wants to go rather than snapping. */
  turn: number;
  /** Extra turning from bumps and rings, rad/s. */
  spin: number;
  /** Where it is in its beat; whole numbers are the start of a beat. */
  phase: number;
  /** Seconds per beat. */
  period: number;
  /** Contraction, 0 relaxed to 1 squeezed. */
  c: number;
  /** A brief brightening from bumps, 0–1. */
  flare: number;
  /** A bright flash from a click ring, 0 up to about 1.2. */
  flash: number;
  /** How much it holds back its beat while facing a nearby edge, 0–1. */
  brake: number;
  /** Its offset on the colour loop, and where that offset is easing to. */
  hue: number;
  hueTarget: number;
  /** Per-jelly randomness for its wander and glyphs. */
  seed: number;
  wander: number;
  strands: Strand[];
}

/** The bell's pose and size this instant. Forward is the way the bell points. */
export interface BellFrame {
  fx: number;
  fy: number;
  /** Sideways, a quarter turn clockwise from forward. */
  sx: number;
  sy: number;
  /** Half-width, height, and how deep the rim's ellipse shows (it's seen slightly from below). */
  w: number;
  h: number;
  e: number;
}

/** One beat: a quick squeeze over the first quarter, then a slow relax. 0 relaxed, 1 squeezed. */
export function beat(phase: number): number {
  const p = phase - Math.floor(phase);
  return p < 0.25 ? smoothstep(0, 1, p / 0.25) : 1 - smoothstep(0, 1, (p - 0.25) / 0.75);
}

/** Squeezing narrows the bell and makes it deeper. */
export function bellFrame(j: Jelly): BellFrame {
  const s = Math.sin(j.theta);
  const c = Math.cos(j.theta);
  const w = j.R * (1 - 0.15 * j.c);
  return { fx: s, fy: -c, sx: c, sy: s, w, h: j.R * (0.85 + 0.25 * j.c), e: w * 0.22 };
}

/** A point on the body: `a` px across, `f` px toward the top of the bell, from the rim's centre. */
export function bodyPoint(j: Jelly, b: BellFrame, a: number, f: number): [number, number] {
  return [j.x + b.sx * a + b.fx * f, j.y + b.sy * a + b.fy * f];
}

/** A bell's collision shape: a stadium (a segment swept by radius r) lying across the bell. */
export interface Capsule {
  /** The segment's ends and middle, px. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  x: number;
  y: number;
  r: number;
}

/**
 * Bells collide as stadiums that hug the drawn body: from the rim's underside (−e) to the top of the
 * dome (h) and the bell's full width, so two jellies meeting head-on touch dome to dome.
 */
export function bellCapsule(j: Jelly, b: BellFrame = bellFrame(j)): Capsule {
  const r = (b.h + b.e) / 2;
  const mid = (b.h - b.e) / 2;
  const half = Math.max(0, b.w - r);
  const x = j.x + b.fx * mid;
  const y = j.y + b.fy * mid;
  return { ax: x - b.sx * half, ay: y - b.sy * half, bx: x + b.sx * half, by: y + b.sy * half, x, y, r };
}

/** The space between two capsules (negative when they overlap) and the unit normal from A toward B. */
export function capsuleGap(A: Capsule, B: Capsule): { gap: number; nx: number; ny: number } {
  const { s, t } = closestOnSegments(A.ax, A.ay, A.bx, A.by, B.ax, B.ay, B.bx, B.by);
  let nx = B.ax + (B.bx - B.ax) * t - (A.ax + (A.bx - A.ax) * s);
  let ny = B.ay + (B.by - B.ay) * t - (A.ay + (A.by - A.ay) * s);
  let d = Math.hypot(nx, ny);
  if (d < 1e-6) {
    // The segments cross: part along the line between the middles instead.
    nx = B.x - A.x;
    ny = B.y - A.y;
    d = Math.hypot(nx, ny) || 1e-6;
    return { gap: -(A.r + B.r), nx: nx / d, ny: ny / d };
  }
  return { gap: d - A.r - B.r, nx: nx / d, ny: ny / d };
}

/** Distance from a point to a capsule's surface (negative inside). */
export function capsuleDistance(c: Capsule, px: number, py: number): number {
  const dx = c.bx - c.ax;
  const dy = c.by - c.ay;
  const len2 = dx * dx + dy * dy;
  const u = len2 > 1e-9 ? clamp(((px - c.ax) * dx + (py - c.ay) * dy) / len2, 0, 1) : 0;
  return Math.hypot(px - (c.ax + dx * u), py - (c.ay + dy * u)) - c.r;
}

/** The capsule's bounding box. */
export function capsuleBounds(c: Capsule) {
  return {
    left: Math.min(c.ax, c.bx) - c.r,
    right: Math.max(c.ax, c.bx) + c.r,
    top: Math.min(c.ay, c.by) - c.r,
    bottom: Math.max(c.ay, c.by) + c.r,
  };
}

/** How much turning clockwise brings the heading toward direction (nx, ny): the 2D cross product. */
export const turnToward = (b: BellFrame, nx: number, ny: number) => b.fx * ny - b.fy * nx;

export function strandRoot(j: Jelly, b: BellFrame, s: Strand): [number, number] {
  return s.kind === "arm"
    ? bodyPoint(j, b, s.root * b.w, -0.3 * b.e)
    : bodyPoint(j, b, 0.96 * b.w * Math.cos(s.root), 0.9 * b.e * Math.sin(s.root));
}

const segment = (j: Jelly, s: Strand) => (s.length * j.R) / (s.n - 1);

/** Lay every strand out straight behind the bell, at rest. Used at spawn and after a resize. */
export function layStrands(j: Jelly): void {
  const b = bellFrame(j);
  for (const s of j.strands) {
    const [rx, ry] = strandRoot(j, b, s);
    const seg = segment(j, s);
    for (let i = 0; i < s.n; i++) {
      s.p[i * 2] = s.q[i * 2] = rx - b.fx * seg * i;
      s.p[i * 2 + 1] = s.q[i * 2 + 1] = ry - b.fy * seg * i;
    }
  }
}

/** Damping per step: water drag on the strands. */
const STRAND_DAMPING = 0.9;

/**
 * Move a strand one step: each node keeps most of its speed, trails behind the bell, sways, droops a
 * little, and then one pass from root to tip puts every segment back to its length.
 */
export function stepStrand(j: Jelly, b: BellFrame, s: Strand, t: number, dt: number): void {
  const { p, q, n } = s;
  const [rx, ry] = strandRoot(j, b, s);
  p[0] = q[0] = rx;
  p[1] = q[1] = ry;
  const dt2 = dt * dt;
  const hang = s.hang * j.R;
  for (let i = 1; i < n; i++) {
    const x = i * 2;
    const y = x + 1;
    const u = i / (n - 1);
    const vx = (p[x] - q[x]) * STRAND_DAMPING;
    const vy = (p[y] - q[y]) * STRAND_DAMPING;
    q[x] = p[x];
    q[y] = p[y];
    const sway = (s.amp * u * Math.sin(s.freq * t + s.offset - 2.4 * u) + s.splay) * j.R;
    p[x] += vx + (-b.fx * hang + b.sx * sway) * dt2;
    p[y] += vy + (-b.fy * hang + b.sy * sway + 0.15 * hang) * dt2;
  }
  const seg = segment(j, s);
  for (let i = 1; i < n; i++) {
    const x = i * 2;
    const y = x + 1;
    const dx = p[x] - p[x - 2];
    const dy = p[y] - p[y - 2];
    const k = seg / (Math.hypot(dx, dy) || 1e-6);
    p[x] = p[x - 2] + dx * k;
    p[y] = p[y - 2] + dy * k;
  }
}

function strand(kind: StrandKind, n: number, fields: Omit<Strand, "kind" | "n" | "p" | "q">): Strand {
  return { kind, n, ...fields, p: new Float32Array(n * 2), q: new Float32Array(n * 2) };
}

export interface JellySpec {
  z: number;
  R: number;
  x: number;
  y: number;
  /** Its starting offset on the colour loop. */
  hue: number;
}

/** A new jelly with four oral arms and a fringe of 14 tentacles, all laid out at rest. */
export function makeJelly(rand: () => number, spec: JellySpec): Jelly {
  const strands: Strand[] = [];
  for (let k = 0; k < 4; k++) {
    strands.push(
      strand("arm", 12, {
        root: (k - 1.5) * 0.2,
        length: 1.3 + rand() * 0.6,
        hang: 4,
        amp: 1.4 + rand(),
        freq: 0.9 + rand() * 0.5,
        offset: rand() * TAU,
        splay: (k - 1.5) * 0.9,
      }),
    );
  }
  const TENTACLES = 14;
  for (let k = 0; k < TENTACLES; k++) {
    strands.push(
      strand("tentacle", 5, {
        root: ((k + rand() * 0.5) / TENTACLES) * TAU,
        length: 0.18 + rand() * 0.16,
        hang: 3,
        amp: 1.2,
        freq: 1.6 + rand(),
        offset: rand() * TAU,
        splay: 0,
      }),
    );
  }
  const j: Jelly = {
    z: spec.z,
    R: spec.R,
    brightness: 0.55 + 0.45 * spec.z,
    x: spec.x,
    y: spec.y,
    vx: 0,
    vy: 0,
    theta: (rand() - 0.5) * 2.4,
    turn: 0,
    spin: 0,
    phase: rand(),
    period: 2.4 + rand() * 1.4,
    c: 0,
    flare: 0,
    flash: 0,
    brake: 0,
    hue: spec.hue,
    hueTarget: spec.hue,
    seed: Math.floor(rand() * 1e6),
    wander: rand() * TAU,
    strands,
  };
  j.c = beat(j.phase);
  layStrands(j);
  return j;
}
