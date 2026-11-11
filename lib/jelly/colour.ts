// The jellies' glow colours: nine ramps on one slow loop. Pure: no DOM.

/** sRGB, 0–255 per channel. */
export type Rgb = [number, number, number];
/** One colour from faint to brightest: faint, mid, bright, core. */
export type Ramp = [Rgb, Rgb, Rgb, Rgb];

/** Evenly spaced around the loop, in this order. */
export const COLOURS: readonly { name: string; ramp: Ramp }[] = [
  { name: "moonlight", ramp: [[40, 32, 80], [125, 108, 196], [202, 192, 250], [248, 245, 255]] },
  { name: "blue moon", ramp: [[34, 34, 88], [110, 112, 206], [186, 192, 252], [244, 246, 255]] },
  { name: "lilac", ramp: [[50, 30, 80], [146, 102, 192], [220, 184, 242], [252, 242, 255]] },
  { name: "rose", ramp: [[62, 28, 60], [172, 98, 158], [242, 178, 214], [255, 240, 248]] },
  { name: "aqua", ramp: [[12, 44, 66], [44, 150, 190], [134, 226, 240], [226, 252, 255]] },
  { name: "cyan", ramp: [[8, 34, 70], [30, 125, 200], [105, 210, 255], [215, 248, 255]] },
  { name: "azure", ramp: [[12, 38, 80], [40, 116, 208], [114, 188, 255], [222, 240, 255]] },
  { name: "periwinkle", ramp: [[22, 30, 92], [72, 92, 212], [146, 164, 255], [232, 236, 255]] },
  { name: "lavender", ramp: [[36, 28, 90], [108, 96, 210], [180, 172, 255], [244, 240, 255]] },
];

/**
 * The plankton's glow: one fixed electric cyan, taken from a photo of a glowing shoreline. It stays
 * off the jellies' loop so the two read apart.
 */
export const BIOLUME: Ramp = [[0, 40, 72], [0, 140, 220], [80, 215, 255], [205, 250, 255]];

/** Seconds for one lap of the loop. */
export const LOOP_SECONDS = 180;

/** One step along the loop, which is how far a ring moves a jelly's colour on. */
export const COLOUR_STEP = 1 / COLOURS.length;

/** The light theme's page colour, which ink ramps fade from. */
export const PAPER: Rgb = [242, 240, 235];

/**
 * The jellies' colour tables are built for the loop in this many steps, not every frame: fine enough
 * that between neighbouring steps no channel moves more than about one level (the steepest moves
 * about 1460 levels per lap), so the colour still drifts smoothly.
 */
export const PALETTE_STEPS = 2048;

/** The step nearest `pos` on the loop (wrapping), 0 to PALETTE_STEPS - 1. */
export function loopStep(pos: number): number {
  const step = Math.round((pos - Math.floor(pos)) * PALETTE_STEPS);
  return step === PALETTE_STEPS ? 0 : step;
}

const rampAt = (i: number) => COLOURS[((i % COLOURS.length) + COLOURS.length) % COLOURS.length].ramp;

/**
 * The colour at `pos` on the loop (0–1, wrapping): a Catmull-Rom curve through the nine, so the
 * colour never holds still and has no corners.
 */
export function paletteAt(pos: number): Ramp {
  const x = (pos - Math.floor(pos)) * COLOURS.length;
  const k = Math.floor(x);
  const t = x - k;
  const t2 = t * t;
  const t3 = t2 * t;
  const p0 = rampAt(k - 1), p1 = rampAt(k), p2 = rampAt(k + 1), p3 = rampAt(k + 2);
  const channel = (s: number, c: number) => {
    const v =
      0.5 *
      (2 * p1[s][c] +
        (-p0[s][c] + p2[s][c]) * t +
        (2 * p0[s][c] - 5 * p1[s][c] + 4 * p2[s][c] - p3[s][c]) * t2 +
        (-p0[s][c] + 3 * p1[s][c] - 3 * p2[s][c] + p3[s][c]) * t3);
    return Math.min(255, Math.max(0, v));
  };
  const stop = (s: number): Rgb => [channel(s, 0), channel(s, 1), channel(s, 2)];
  return [stop(0), stop(1), stop(2), stop(3)];
}

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const scale = (c: Rgb, k: number): Rgb => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];

/**
 * The light theme's version of a ramp: ink on paper. It runs the other way, from a pale wash of
 * the colour to deep ink, so a jelly's brightest parts become its darkest, most saturated marks.
 */
export function inkRamp(ramp: Ramp): Ramp {
  return [mix(PAPER, ramp[1], 0.35), scale(ramp[1], 0.9), scale(ramp[1], 0.62), scale(ramp[0], 1.05)];
}
