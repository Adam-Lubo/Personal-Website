// Home-page interactions: a click sends a surge from that spot, space decodes the screen.
// Pure: no React, no three. The shader reads the numbers these produce.

/** Most surges that play at once; older ones are dropped. */
export const MAX_SURGES = 4;

/** Seconds before a finished surge is dropped from the list. */
export const SURGE_LIFETIME = 4;

/** Seconds before the decode is switched off (the sweep is done well before this). */
export const DECODE_LIFETIME = 3;

const SURGE_BOOST = 14;
const SURGE_DECAY = 2.4;
const MAX_SPEED = 30;

/** How hard a surge is still pushing, from 1 when it starts down toward 0. */
export function surgeKick(age: number): number {
  return age < 0 ? 0 : Math.exp(-age * SURGE_DECAY);
}

/** How fast the wave's clock runs, given how long ago each active surge started. */
export function surgeSpeed(ages: readonly number[]): number {
  let speed = 1;
  for (const age of ages) speed += SURGE_BOOST * surgeKick(age);
  return Math.min(speed, MAX_SPEED);
}

/** A plain, fresh press of space: not held down, no modifier keys. */
export function isDecodeKey(e: {
  code: string;
  repeat: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): boolean {
  return e.code === "Space" && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
}
