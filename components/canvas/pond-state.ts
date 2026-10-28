// Lily pads and blooms on the CPU side: where they are and how they drift.
// Positions are in "aspect space": x in [0, aspect], y in [0, 1].

import { MAX_BLOOMS, MAX_PADS } from "./shaders/pond";

interface Pad { x: number; y: number; r: number; rot: number; vx: number; vy: number; spin: number }
interface Bloom { x: number; y: number; born: number; seed: number }

const BLOOM_GROW = 1.4;
const BLOOM_LIFE = 50;
const BLOOM_FADE = 5;
const MARGIN = 0.12;

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeOutBack = (t: number) => {
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export class PondState {
  private pads: Pad[] = [];
  private blooms: Bloom[] = [];
  private aspect = 1;
  readonly padData = new Float32Array(MAX_PADS * 4);
  readonly bloomData = new Float32Array(MAX_BLOOMS * 4);

  constructor(seed = 1872) {
    // Monet's lilies gather in drifts, so seed a few clusters rather than scattering evenly.
    const rand = rng(seed);
    const clusters = [
      { x: 0.22, y: 0.3 }, { x: 0.7, y: 0.62 }, { x: 0.45, y: 0.85 }, { x: 0.9, y: 0.22 },
    ];
    for (let i = 0; i < MAX_PADS - 2; i++) {
      const c = clusters[i % clusters.length];
      this.pads.push({
        x: c.x + (rand() - 0.5) * 0.3,
        y: c.y + (rand() - 0.5) * 0.22,
        r: 0.025 + rand() * 0.035,
        rot: rand() * Math.PI * 2,
        vx: 0.004 + rand() * 0.004,
        vy: (rand() - 0.5) * 0.002,
        spin: (rand() - 0.5) * 0.03,
      });
    }
  }

  /** Pads are seeded in a unit square; stretch them to the screen's aspect. */
  setAspect(aspect: number) {
    const scale = aspect / this.aspect;
    for (const p of this.pads) p.x *= scale;
    for (const b of this.blooms) b.x *= scale;
    this.aspect = aspect;
  }

  addBloom(x: number, y: number, now: number) {
    if (this.blooms.length >= MAX_BLOOMS) this.blooms.shift();
    this.blooms.push({ x, y, born: now, seed: Math.random() });
  }

  update(dt: number, now: number) {
    const w = this.aspect;
    for (const p of this.pads) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.x > w + MARGIN) p.x = -MARGIN;
      if (p.y > 1 + MARGIN) p.y = -MARGIN;
      if (p.y < -MARGIN) p.y = 1 + MARGIN;
    }
    for (const b of this.blooms) b.x += 0.003 * dt;
    this.blooms = this.blooms.filter((b) => now - b.born < BLOOM_LIFE + BLOOM_FADE);

    this.padData.fill(0);
    this.pads.forEach((p, i) => this.padData.set([p.x, p.y, p.r, p.rot], i * 4));

    this.bloomData.fill(0);
    this.blooms.forEach((b, i) => {
      const age = now - b.born;
      const grow = easeOutBack(Math.min(age / BLOOM_GROW, 1));
      const fade = 1 - Math.min(Math.max((age - BLOOM_LIFE) / BLOOM_FADE, 0), 1);
      this.bloomData.set([b.x, b.y, Math.max(grow * fade, 1e-3), b.seed], i * 4);
    });
  }
}
