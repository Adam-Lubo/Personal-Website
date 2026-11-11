// The dive, for the space key: the camera sinks through the water. Snow and plankton rush up past it
// as streaks, the jellies slide up off the top and the water deepens a touch; then, as it eases to
// rest, a fresh set of jellies swims in from the edges. One bell-shaped speed curve,
// v(t) = peak * sin²(πt/T), drives the motion. Pure: no DOM. The world steps it; the renderer reads
// its camera and light.

import { clamp, smoothstep } from "./maths";
import type { World } from "./world";

/** Seconds the camera move takes. */
export const DIVE_SECONDS = 4.2;
/** How far through the dive the new jellies set off from the edges (the old ones are long gone). */
export const DIVE_SWAP = 0.7;
/** Snow and plankton are nearer than the jellies, so they rush past this much faster (parallax). */
const SNOW_SPEED = 1.7;
const PLANKTON_SPEED = 1.35;
/** Snow speed, px/s, by which its dots have fully turned into streaks. */
const STREAK_SPEED = 220;
/** Most the whole scene dims, and the old jellies on top of that. */
const DEEPEN = 0.25;
const JELLY_DIM = 0.12;

/** A cheap fixed hash of a speck's index, 0–1, so each speck keeps its own share of the rush. */
const hash = (i: number, salt: number) => ((Math.imul(i + salt, 2654435761) >>> 0) % 65536) / 65536;

export class Dive {
  /** Seconds since it began. */
  t = 0;
  done = false;
  /** Whether the new jellies have been swapped in. */
  swapped = false;
  /** How far the old jellies are drawn above where they are, px (the camera's descent so far). */
  lift = 0;
  /** Brightness of the whole scene and of the jellies, 0–1. */
  sceneLight = 1;
  jellyLight = 1;
  /** How fast the snow is rushing up, px/s, and how far its dots have turned into streaks, 0–1. */
  snowSpeed = 0;
  streak = 0;
  /** Total travel: tall enough that the old jellies, arms and all, are off the top by the swap. */
  private readonly wrap: number;

  constructor(
    world: World,
    private readonly rand: () => number,
  ) {
    let rMax = 0;
    for (const j of world.jellies) rMax = Math.max(rMax, j.R);
    // Bell plus arms reach about 3 R from the centre.
    this.wrap = 2 * (world.height + 3 * Math.max(rMax, 20));
  }

  /** One fixed step, after the jellies and snow have moved and before the plankton does. */
  step(w: World, dt: number): void {
    this.t += dt;
    const u = clamp(this.t / DIVE_SECONDS, 0, 1);
    // As the camera slows, swap in new jellies waiting off screen; they swim in by themselves.
    if (!this.swapped && u >= DIVE_SWAP) {
      this.swapped = true;
      w.respawn();
    }
    if (u >= 1) {
      this.done = true;
      this.lift = this.snowSpeed = this.streak = 0;
      this.sceneLight = this.jellyLight = 1;
      return;
    }
    const s2 = Math.sin(Math.PI * u) ** 2;
    const peak = (2 * this.wrap) / DIVE_SECONDS;
    const speed = peak * s2;
    // Travel so far: the integral of the speed, reaching exactly `wrap` at the end. The new jellies
    // aren't moved by the camera.
    this.lift = this.swapped ? 0 : this.wrap * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI));
    this.sceneLight = 1 - DEEPEN * s2;
    this.jellyLight = this.swapped ? 1 : 1 - JELLY_DIM * s2;

    // Snow really moves, its dots turning into streaks as it speeds up.
    this.snowSpeed = speed * SNOW_SPEED;
    this.streak = smoothstep(0, STREAK_SPEED, this.snowSpeed);
    const shift = this.snowSpeed * dt;
    for (const sp of w.snow) {
      sp.y -= shift;
      if (sp.y < -10) {
        sp.y += w.height + 20;
        sp.x = this.rand() * w.width;
      }
    }

    // Plankton is shoved upward, and a share of it lit so it shows as streaks.
    const p = w.plankton;
    const k = Math.min(1, 6 * dt);
    for (let i = 0; i < p.count; i++) {
      const target = -peak * PLANKTON_SPEED * s2 * (0.65 + 0.7 * hash(i, 11));
      p.vy[i] += (target - p.vy[i]) * k;
      if (hash(i, 53) < 0.4) {
        const g = (0.12 + 0.3 * hash(i, 97)) * p.sens[i] * s2;
        if (g > p.glow[i]) p.glow[i] = g;
      }
    }
  }
}
