// Background interactions. On the home page a click sends a surge from that spot and space decodes
// the screen; on inner pages both sweep the grid paper (see paper.ts).
// Pure: no React, no three. The shader reads the numbers these produce.

/** Most surges that play at once; older ones are dropped. */
export const MAX_SURGES = 4;

/** Seconds before a finished surge is dropped from the list. */
export const SURGE_LIFETIME = 4;

/** Seconds before the decode is switched off (the sweep is done well before this). */
export const DECODE_LIFETIME = 3;

// Surge tuning, all in one place. Each effect scales with the kick (1 at the click, fading to 0).
/** Extra clock speed at the click: the wave runs at 1 + this. */
const SURGE_BOOST = 5;
/** How quickly a surge fades; higher is shorter. */
const SURGE_DECAY = 3;
const MAX_SPEED = 12;
/** How far the pattern is punched in toward the click (0.3 = samples 30% further out). */
export const SURGE_PUNCH = 0.3;
/** Extra brightness at the click (0.35 = 35% brighter). */
export const SURGE_FLARE = 0.35;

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

/**
 * Whether an event came from the bare page around the panel (the document, the body or <main>),
 * so effects never fire from text, links or controls.
 */
export function isBackground(target: unknown, doc: { documentElement: unknown; body: unknown }): boolean {
  return target === doc.documentElement || target === doc.body || (target as { id?: unknown } | null)?.id === "content";
}
