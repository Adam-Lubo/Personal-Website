// Grid paper for inner pages: a still, faint grid that sweeps (like the home page's space decode)
// turn the wave into and back out of. Pure maths; components/canvas/GridPaper.tsx draws it.

/** A sweep's front spreads out from (x, y) in CSS px, starting at `start` seconds. */
export interface Sweep {
  x: number;
  y: number;
  start: number;
}

/** Most click or space sweeps that play at once; a new one pushes out the oldest. */
export const MAX_SWEEPS = 4;

/** How fast a front spreads, in screen heights per second, matching the shader's decode. */
export const SWEEP_SPEED = 1.3;

/** Each cell flickers for at least this many seconds after the front passes… */
const HOLD_MIN = 0.2;
/** …plus up to this much more, varying per cell. */
const HOLD_EXTRA = 0.4;

/** A stable 0–1 value per cell (the same hash the shader uses). */
export function cellHash(col: number, row: number): number {
  const v = Math.sin(col * 127.1 + row * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Seconds a cell flickers after a front reaches it. */
export function cellHold(col: number, row: number): number {
  return HOLD_MIN + HOLD_EXTRA * cellHash(col, row);
}

/** Graph paper: a "+" every 10 columns × 6 rows (72px square), a "·" every 5 × 3 (36px), else blank. */
export function gridChar(col: number, row: number): string {
  if (col % 10 === 0 && row % 6 === 0) return "+";
  if (col % 5 === 0 && row % 3 === 0) return "·";
  return "";
}

/** Seconds since the sweep's front reached (x, y) at time t; negative until it gets there. */
export function sweepAge(sweep: Sweep, t: number, x: number, y: number, height: number): number {
  return t - sweep.start - Math.hypot(x - sweep.x, y - sweep.y) / (height * SWEEP_SPEED);
}

/** Seconds from a sweep's start until its front has passed the farthest corner and every cell has settled. */
export function sweepLifetime({ x, y }: Pick<Sweep, "x" | "y">, width: number, height: number): number {
  const far = Math.max(Math.hypot(x, y), Math.hypot(width - x, y), Math.hypot(x, height - y), Math.hypot(width - x, height - y));
  return far / (height * SWEEP_SPEED) + HOLD_MIN + HOLD_EXTRA;
}
