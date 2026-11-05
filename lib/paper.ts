// Grid paper for inner pages: a still, faint grid on the jellies' tile grid (lib/tiles.ts), which waves
// of grey glow tiles turn the home page's jellies into and back out of. Pure maths;
// components/canvas/GridPaper.tsx draws it.

import type { Ramp } from "./jelly/colour";
import type { Theme } from "./theme";

/** A sweep's front spreads out from (x, y) in CSS px, starting at `start` seconds. */
export interface Sweep {
  x: number;
  y: number;
  start: number;
}

/** Most click or space sweeps that play at once; a new one pushes out the oldest. */
export const MAX_SWEEPS = 4;

/** How fast a front spreads, in screen heights per second. */
export const SWEEP_SPEED = 1.3;

/** Each tile glows for at least this many seconds after the front passes… */
const HOLD_MIN = 0.2;
/** …plus up to this much more, varying per cell. */
const HOLD_EXTRA = 0.4;

/**
 * The wave's grey, faint to brightest, per theme. Dark runs from just above the page up to the muted
 * text colour, so even the front stays as quiet as the paper's marks; light runs the other way, as ink
 * on paper.
 */
export const WAVE_GREY: Record<Theme, Ramp> = {
  dark: [[28, 28, 29], [58, 57, 55], [100, 98, 93], [154, 151, 143]],
  light: [[222, 219, 212], [160, 157, 150], [106, 103, 97], [40, 39, 36]],
};

/** A stable 0–1 value per cell. */
export function cellHash(col: number, row: number): number {
  const v = Math.sin(col * 127.1 + row * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Seconds a cell's tile glows after a front reaches it. */
export function cellHold(col: number, row: number): number {
  return HOLD_MIN + HOLD_EXTRA * cellHash(col, row);
}

/** A tile's brightness `age` seconds after the front reached it: 1 at the front, fading smoothly to 0 by `hold`. */
export function tileGlow(age: number, hold: number): number {
  if (age < 0 || age >= hold) return 0;
  return (1 - age / hold) ** 1.3;
}

/** Graph paper on the tile grid: a "+" every 6 tiles each way (60 × 66 px), a "·" every 3, else blank. */
export function gridChar(col: number, row: number): string {
  if (col % 6 === 0 && row % 6 === 0) return "+";
  if (col % 3 === 0 && row % 3 === 0) return "·";
  return "";
}

/** Seconds since the sweep's front reached (x, y) at time t; negative until it gets there. */
export function sweepAge(sweep: Sweep, t: number, x: number, y: number, height: number): number {
  return t - sweep.start - Math.hypot(x - sweep.x, y - sweep.y) / (height * SWEEP_SPEED);
}

/** Seconds from a sweep's start until its front has passed the farthest corner and every tile has faded. */
export function sweepLifetime({ x, y }: Pick<Sweep, "x" | "y">, width: number, height: number): number {
  const far = Math.max(Math.hypot(x, y), Math.hypot(width - x, y), Math.hypot(x, height - y), Math.hypot(width - x, height - y));
  return far / (height * SWEEP_SPEED) + HOLD_MIN + HOLD_EXTRA;
}

/** A box on screen in CSS px, as getBoundingClientRect gives it. */
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Seconds from a sweep's start until its front has passed every box, counting only the part of each
 * box that's on screen; 0 when none of them is. A page change waits this long before fading in the
 * new page's panel, so it appears whole, on paper (or over the jellies, going home).
 */
export function revealDelay({ x, y }: Pick<Sweep, "x" | "y">, boxes: ScreenBox[], width: number, height: number): number {
  if (!(width > 0 && height > 0)) return 0;
  let far = 0;
  for (const b of boxes) {
    const left = Math.max(0, b.left);
    const right = Math.min(width, b.right);
    const top = Math.max(0, b.top);
    const bottom = Math.min(height, b.bottom);
    if (left >= right || top >= bottom) continue;
    // A box's farthest point from the origin is one of its corners.
    far = Math.max(far, Math.hypot(Math.max(Math.abs(x - left), Math.abs(right - x)), Math.max(Math.abs(y - top), Math.abs(bottom - y))));
  }
  return far / (height * SWEEP_SPEED);
}
