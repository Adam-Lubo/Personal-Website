// Time of day → Monet palette. Pure: no React, no three.
// The pond's colours follow the visitor's local clock through six keyframes,
// like Monet painting the same subject under changing light.

import { mixOklab, type RGB } from "./color";

export type LightKey = "dawn" | "morning" | "noon" | "afternoon" | "dusk" | "night";

export const LIGHT_KEYS: LightKey[] = ["dawn", "morning", "noon", "afternoon", "dusk", "night"];

export interface Palette {
  sky: RGB;
  water: RGB;
  highlight: RGB;
  shadow: RGB;
  lily: RGB;
  bloom: RGB;
  /** 2D direction light falls from, for highlights and reflections. */
  sunDir: [number, number];
  /** DOM tokens. Never blended: they snap at the midpoint between keyframes. */
  ink: RGB;
  paper: RGB;
  accent: RGB;
}

const PALETTES: Record<LightKey, Palette> = {
  dawn: {
    sky: [0.96, 0.8, 0.78], water: [0.55, 0.58, 0.72], highlight: [1.0, 0.86, 0.72],
    shadow: [0.3, 0.32, 0.48], lily: [0.45, 0.58, 0.47], bloom: [0.98, 0.7, 0.76],
    sunDir: [-0.9, 0.3],
    ink: [0.2, 0.17, 0.3], paper: [0.97, 0.92, 0.89], accent: [0.72, 0.36, 0.45],
  },
  morning: {
    sky: [0.98, 0.9, 0.68], water: [0.4, 0.58, 0.62], highlight: [1.0, 0.95, 0.72],
    shadow: [0.18, 0.3, 0.32], lily: [0.42, 0.6, 0.35], bloom: [0.98, 0.85, 0.88],
    sunDir: [-0.6, 0.7],
    ink: [0.15, 0.2, 0.18], paper: [0.98, 0.95, 0.86], accent: [0.62, 0.45, 0.12],
  },
  noon: {
    sky: [0.8, 0.9, 0.95], water: [0.25, 0.52, 0.55], highlight: [0.95, 0.98, 0.95],
    shadow: [0.08, 0.22, 0.28], lily: [0.3, 0.55, 0.32], bloom: [0.98, 0.82, 0.9],
    sunDir: [0.0, 1.0],
    ink: [0.08, 0.18, 0.2], paper: [0.93, 0.96, 0.95], accent: [0.14, 0.42, 0.46],
  },
  afternoon: {
    sky: [0.92, 0.88, 0.7], water: [0.3, 0.5, 0.4], highlight: [1.0, 0.92, 0.72],
    shadow: [0.12, 0.24, 0.18], lily: [0.4, 0.55, 0.28], bloom: [0.96, 0.7, 0.72],
    sunDir: [0.6, 0.7],
    ink: [0.14, 0.2, 0.14], paper: [0.96, 0.93, 0.84], accent: [0.32, 0.45, 0.18],
  },
  dusk: {
    sky: [0.95, 0.62, 0.45], water: [0.38, 0.3, 0.52], highlight: [1.0, 0.72, 0.45],
    shadow: [0.15, 0.1, 0.28], lily: [0.3, 0.38, 0.35], bloom: [0.95, 0.55, 0.6],
    sunDir: [0.9, 0.25],
    ink: [0.98, 0.9, 0.85], paper: [0.2, 0.14, 0.27], accent: [1.0, 0.68, 0.48],
  },
  night: {
    sky: [0.1, 0.12, 0.25], water: [0.05, 0.08, 0.18], highlight: [0.75, 0.8, 0.95],
    shadow: [0.01, 0.02, 0.07], lily: [0.1, 0.18, 0.2], bloom: [0.7, 0.65, 0.85],
    sunDir: [-0.3, 0.9],
    ink: [0.88, 0.9, 0.97], paper: [0.06, 0.07, 0.14], accent: [0.72, 0.78, 0.98],
  },
};

// Local hour of each keyframe. Night appears twice so it holds through the
// small hours instead of drifting halfway to dawn by 2am.
export const KEYFRAMES: { hour: number; key: LightKey }[] = [
  { hour: 4.5, key: "night" },
  { hour: 6, key: "dawn" },
  { hour: 9, key: "morning" },
  { hour: 12.5, key: "noon" },
  { hour: 15.5, key: "afternoon" },
  { hour: 18.5, key: "dusk" },
  { hour: 21.5, key: "night" },
];

export function paletteFor(key: LightKey): Palette {
  return PALETTES[key];
}

const hourOf = (date: Date) =>
  date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;

/** The two keyframes surrounding `hour` and how far between them (0..1). */
function bracket(hour: number) {
  for (let i = 0; i < KEYFRAMES.length; i++) {
    const a = KEYFRAMES[i];
    const b = KEYFRAMES[(i + 1) % KEYFRAMES.length];
    const end = b.hour > a.hour ? b.hour : b.hour + 24;
    const h = hour < a.hour ? hour + 24 : hour;
    if (h >= a.hour && h < end) return { a: a.key, b: b.key, t: (h - a.hour) / (end - a.hour) };
  }
  // Unreachable: the keyframes cover all 24 hours.
  return { a: "night" as LightKey, b: "night" as LightKey, t: 0 };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

export function blendPalettes(pa: Palette, pb: Palette, t: number): Palette {
  const m = (x: RGB, y: RGB) => mixOklab(x, y, t);
  const near = t < 0.5 ? pa : pb;
  return {
    sky: m(pa.sky, pb.sky),
    water: m(pa.water, pb.water),
    highlight: m(pa.highlight, pb.highlight),
    shadow: m(pa.shadow, pb.shadow),
    lily: m(pa.lily, pb.lily),
    bloom: m(pa.bloom, pb.bloom),
    sunDir: [
      pa.sunDir[0] + (pb.sunDir[0] - pa.sunDir[0]) * t,
      pa.sunDir[1] + (pb.sunDir[1] - pa.sunDir[1]) * t,
    ],
    // Blending light-on-dark into dark-on-light passes through grey-on-grey,
    // so text colours snap to the nearer keyframe instead.
    ink: near.ink,
    paper: near.paper,
    accent: near.accent,
  };
}

export function paletteAt(date: Date): Palette {
  const { a, b, t } = bracket(hourOf(date));
  return blendPalettes(PALETTES[a], PALETTES[b], smooth(t));
}

/** Nearest keyframe, used for the static poster fallback and DOM tokens. */
export function lightKeyAt(date: Date): LightKey {
  const { a, b, t } = bracket(hourOf(date));
  return t < 0.5 ? a : b;
}
