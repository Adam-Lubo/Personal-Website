// The tile grid the jellies and the inner pages' paper share: near-square cells, each drawn as a tinted
// tile with a glyph etched in. Pure: no DOM.

import type { Ramp } from "./jelly/colour";

/** Cell size in CSS px. */
export const TILE_W = 10;
export const TILE_H = 11;

/** Etched glyphs, from the faintest tile to the brightest. */
export const ETCH = ".:+*x%#@";

/** The glyph etched into a tile at brightness t (0–1), nudged a step or two by `jitter`. */
export function etch(t: number, jitter = 0): string {
  const i = Math.floor((ETCH.length - 1) * t + jitter);
  return ETCH[Math.max(0, Math.min(ETCH.length - 1, i))];
}

/** Each colour ramp becomes a lookup table of this many steps (+1). */
export const RAMP_STEPS = 48;

/** A ramp as RAMP_STEPS + 1 CSS colours, faint to core, so drawing never builds strings per cell. */
export function rampTable(ramp: Ramp): string[] {
  const out: string[] = [];
  for (let i = 0; i <= RAMP_STEPS; i++) {
    const x = (i / RAMP_STEPS) * 3;
    const k = Math.min(2, Math.floor(x));
    const f = x - k;
    const a = ramp[k];
    const b = ramp[k + 1];
    out.push(`rgb(${(a[0] + (b[0] - a[0]) * f) | 0},${(a[1] + (b[1] - a[1]) * f) | 0},${(a[2] + (b[2] - a[2]) * f) | 0})`);
  }
  return out;
}

/** The colour `t` (0–1) of the way along a ramp table. */
export function pickColour(table: string[], t: number): string {
  return table[Math.round(Math.max(0, Math.min(1, t)) * RAMP_STEPS)];
}
