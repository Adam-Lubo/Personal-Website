// Glowing plankton: specks spread through the water that stay dark until something disturbs them,
// then flash cyan and fade, like dinoflagellates in a bay at night. A few also twinkle on their own.
// Pure: no DOM. Units are CSS px and seconds; y points down.

import { clamp, TAU } from "./maths";

/** Screen area per speck, px², so the field looks as dense on a phone as on a big monitor… */
export const AREA_PER_SPECK = 450;
/** …up to this many. */
export const MAX_SPECKS = 4000;
/** How long a twinkle takes to swell, s, so it fades in rather than popping. */
const TWINKLE_RISE = 0.3;
/** How long a twinkle takes to fade, s: slower than a flash. */
const TWINKLE_FADE = 1.5;
/** How fast a shove from a disturbance dies away, per s. */
const SHOVE_DRAG = 1.6;

export const speckCount = (width: number, height: number) =>
  Math.min(MAX_SPECKS, Math.round((width * height) / AREA_PER_SPECK));

export class Plankton {
  /** Twinkles started per second, across the whole screen. */
  twinkleRate = 2.5;
  width = 0;
  height = 0;
  count = 0;
  /** Per speck: position, a shove from the last disturbance, and a phase for its slow drift. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  vx = new Float32Array(0);
  vy = new Float32Array(0);
  phase = new Float32Array(0);
  /** How bright it is now, 0–1, and light still swelling into it (twinkles only). */
  glow = new Float32Array(0);
  rise = new Float32Array(0);
  /** How fast its glow fades, per s; twinkles fade slower until they're done. */
  fade = new Float32Array(0);
  slow = new Uint8Array(0);
  /** How strongly it answers a disturbance, 0.5–1, so neighbours don't flash alike. */
  sens = new Float32Array(0);
  private time = 0;

  constructor(private readonly rand: () => number) {}

  /** Fit the field to the screen: positions scale with it, and it's refilled if the count changes. */
  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    const n = speckCount(width, height);
    if (n !== this.count) {
      this.width = width;
      this.height = height;
      this.spawn(n);
      return;
    }
    const sx = width / this.width;
    const sy = height / this.height;
    for (let i = 0; i < n; i++) {
      this.x[i] *= sx;
      this.y[i] *= sy;
    }
    this.width = width;
    this.height = height;
  }

  /** Put every speck out, e.g. before a reduced-motion still frame. */
  reset(): void {
    this.glow.fill(0);
    this.rise.fill(0);
    this.slow.fill(0);
  }

  step(dt: number): void {
    this.time += dt;
    const t = this.time;
    const drag = Math.exp(-SHOVE_DRAG * dt);
    const swell = 1 - Math.exp(-dt / TWINKLE_RISE);
    const { x, y, vx, vy, phase, glow, rise, fade, slow } = this;
    for (let i = 0; i < this.count; i++) {
      // A slow wander of a few px/s, plus whatever shove it was last given.
      const ph = phase[i];
      vx[i] *= drag;
      vy[i] *= drag;
      x[i] += (vx[i] + 3 * Math.sin(0.21 * t + ph)) * dt;
      y[i] += (vy[i] + 2 * Math.sin(0.17 * t + 1.7 * ph)) * dt;
      if (x[i] < 0) x[i] += this.width;
      else if (x[i] >= this.width) x[i] -= this.width;
      if (y[i] < 0) y[i] += this.height;
      else if (y[i] >= this.height) y[i] -= this.height;

      if (rise[i] > 0) {
        const k = rise[i] * swell;
        glow[i] += k;
        rise[i] -= k;
        if (rise[i] < 1e-3) rise[i] = 0;
      }
      if (glow[i] > 0) {
        glow[i] *= Math.exp(-(slow[i] ? 1 / TWINKLE_FADE : fade[i]) * dt);
        if (glow[i] < 1e-3 && rise[i] === 0) {
          glow[i] = 0;
          slow[i] = 0;
        }
      }
    }
    this.twinkle(dt);
  }

  /**
   * Light the specks the leading edge of a ring has just swept past: those between `radius − band`
   * and `radius` from its centre. They flash up to `amount` (scaled by each one's sensitivity) and are
   * nudged outward a little.
   */
  lightRing(cx: number, cy: number, radius: number, band: number, amount: number): void {
    const inner = Math.max(0, radius - band);
    const { x, y, vx, vy, glow, sens, slow } = this;
    for (let i = 0; i < this.count; i++) {
      const dx = x[i] - cx;
      const dy = y[i] - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > radius * radius || d2 < inner * inner) continue;
      const v = amount * sens[i];
      if (v > glow[i]) {
        glow[i] = v;
        slow[i] = 0;
      }
      const d = Math.sqrt(d2) || 1;
      vx[i] += (dx / d) * 14;
      vy[i] += (dy / d) * 14;
    }
  }

  /**
   * Stir the water around (x, y): each speck within `radius` lights with probability `chance`, up to
   * `amount` at the middle and half that at the edge, and gets shoved by (pushX, pushY) px/s.
   */
  disturb(cx: number, cy: number, radius: number, amount: number, chance: number, pushX = 0, pushY = 0): void {
    const { x, y, vx, vy, glow, sens, slow } = this;
    const r2 = radius * radius;
    for (let i = 0; i < this.count; i++) {
      const dx = x[i] - cx;
      const dy = y[i] - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2 || this.rand() >= chance) continue;
      const v = amount * sens[i] * (1 - 0.5 * Math.sqrt(d2 / r2));
      if (v > glow[i]) {
        glow[i] = v;
        slow[i] = 0;
      }
      vx[i] += pushX;
      vy[i] += pushY;
    }
  }

  /** Now and then a speck that's dark swells into a faint glow by itself and slowly fades again. */
  private twinkle(dt: number): void {
    if (this.count === 0) return;
    let due = this.twinkleRate * dt;
    while (due > 0) {
      if (this.rand() < due) {
        const i = Math.floor(this.rand() * this.count);
        if (this.glow[i] < 0.02 && this.rise[i] === 0) {
          this.rise[i] = clamp(0.18 + 0.1 * this.rand(), 0, 1);
          this.slow[i] = 1;
        }
      }
      due -= 1;
    }
  }

  private spawn(n: number): void {
    this.count = n;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.phase = new Float32Array(n);
    this.glow = new Float32Array(n);
    this.rise = new Float32Array(n);
    this.fade = new Float32Array(n);
    this.slow = new Uint8Array(n);
    this.sens = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.x[i] = this.rand() * this.width;
      this.y[i] = this.rand() * this.height;
      this.phase[i] = this.rand() * TAU;
      // Fades of 0.6–1.4 s.
      this.fade[i] = 1 / (0.6 + 0.8 * this.rand());
      this.sens[i] = 0.5 + 0.5 * this.rand();
    }
  }
}
