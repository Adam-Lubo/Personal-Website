import { BIOLUME, inkRamp, loopStep, PALETTE_STEPS, paletteAt } from "@/lib/jelly/colour";
import type { Dive } from "@/lib/jelly/dive";
import { bellFrame, type BellFrame, type Jelly } from "@/lib/jelly/jelly";
import { clamp, hash3, smoothstep, TAU } from "@/lib/jelly/maths";
import type { World } from "@/lib/jelly/world";
import { THEME_BG, type Theme } from "@/lib/theme";
import { etch, pickColour as pick, rampTable, TILE_H as CELL_H, TILE_W as CELL_W } from "@/lib/tiles";
import { Bloom } from "../bloom";

const GLYPH_PX = 9;
/**
 * How visible a jelly stays under page text, and over how many cells it eases back in around it.
 * Ink on paper darkens what's under the text more than glow does, so light theme dims further to keep
 * the panel's muted text above WCAG AA.
 */
const DIM: Record<Theme, number> = { dark: 0.3, light: 0.2 };
const DIM_EASE = 4 * CELL_W;
const ARM = 1;
const TENTACLE = 2;
/**
 * Plankton glyph by brightness: `:` below 0.15, `+` below 0.4, `*` above. Even the faintest is a
 * glyph big enough to see at 9 px (a middle dot is two pixels). Above PLANKTON_TILE a cell also gets a
 * glow tile.
 */
const plankGlyph = (v: number) => (v < 0.15 ? ":" : v < 0.4 ? "+" : "*");
const PLANKTON_TILE = 0.5;
/** The plankton's colour table, built once. */
const PLANKTON_RAMP = rampTable(BIOLUME);
/** A plankton speck faster than this (px/s) leaves a streak, this long per px/s of speed, up to a cap (px). */
const TRAIL_SPEED = 70;
const TRAIL_LENGTH = 0.12;
const MAX_TRAIL = 140;
/** In a dive, snow streaks this long per px/s of its speed, px, up to this many cells. */
const SNOW_STREAK = 0.045;
const MAX_SNOW_STREAK_CELLS = 10;

/** A page element the jellies fade under, in canvas (= viewport) CSS px. */
export interface DimBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const css = (c: number[]) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

/** A line glyph along a direction on screen, in 45° bands. */
function lineGlyph(dx: number, dy: number): string {
  let a = Math.atan2(dy, dx);
  if (a < 0) a += Math.PI;
  if (a < Math.PI / 8 || a >= (7 * Math.PI) / 8) return "-";
  if (a < (3 * Math.PI) / 8) return "\\";
  if (a < (5 * Math.PI) / 8) return "|";
  return "/";
}

// Scratch outputs of ellipseDistance, so the per-cell loop allocates nothing.
let sd = 0;
let sna = 0;
let snf = 0;

/**
 * Approximate signed distance (px) from body point (a, f) to an ellipse centred at (ca, cf) with radii
 * (ra, rf), and its outward normal in body space. Negative inside.
 */
function ellipseDistance(a: number, f: number, ca: number, cf: number, ra: number, rf: number): void {
  const qa = (a - ca) / ra;
  const qf = (f - cf) / rf;
  const k = Math.hypot(qa, qf) || 1e-6;
  const ga = qa / (ra * k);
  const gf = qf / (rf * k);
  const g = Math.hypot(ga, gf) || 1e-6;
  sd = (k - 1) / g;
  sna = ga / g;
  snf = gf / g;
}

/** Half a cell, measured across a line whose body-space normal is (na, nf): lines come out a cell wide. */
const band = (b: BellFrame, na: number, nf: number) =>
  0.5 * (Math.abs(b.sx * na + b.fx * nf) * CELL_W + Math.abs(b.sy * na + b.fy * nf) * CELL_H);

const line = (d: number, width: number) => Math.exp(-((d / width) ** 2));

/**
 * Draws the jellies' world onto a 2D canvas as glow tiles on a character grid: first each jelly is
 * stamped into per-cell buffers, then every lit cell is drawn as a tinted tile with a glyph etched in
 * (over the snow and, in dark theme, glowing plankton), and in dark theme a cheap bloom is added on top.
 * Light theme draws the same tiles as ink on paper, without the plankton: glow has no place on paper.
 */
export class JellyRenderer {
  /** Page text the jellies fade under; the owner re-measures it. */
  dimBoxes: DimBox[] = [];
  private readonly layer = document.createElement("canvas");
  private readonly lctx: CanvasRenderingContext2D;
  private readonly glow = new Bloom();
  private font = "monospace";
  private width = 0;
  private height = 0;
  private dpr = 1;
  private cols = 0;
  private rows = 0;
  private dim = DIM.dark;
  /** How far up this frame's jellies are drawn from where they are, px (a dive's camera). */
  private lift = 0;
  /**
   * Colour tables, slot 0 for the scene and slot k + 1 for jelly k, each with the theme and loop step
   * it was built for: the loop takes minutes, so a table is rebuilt only when its step changes.
   */
  private tables: { key: number; table: string[] }[] = [];

  // Per-cell buffers: the bell's summed light, its strongest single contribution, which jelly that
  // was and the glyph hash pinned to its body; and the strands' light, kind, direction and owner.
  private bell = new Float32Array(0);
  private bellTop = new Float32Array(0);
  private bellOwner = new Uint8Array(0);
  private bellHash = new Float32Array(0);
  private strand = new Float32Array(0);
  private strandKind = new Uint8Array(0);
  private strandDx = new Float32Array(0);
  private strandDy = new Float32Array(0);
  private strandOwner = new Uint8Array(0);
  // The brightest plankton speck in each cell; and the brightest streak trailing a fast one, and
  // which way that speck was going.
  private plankton = new Float32Array(0);
  private trail = new Float32Array(0);
  private trailDx = new Float32Array(0);
  private trailDy = new Float32Array(0);

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
  ) {
    const lctx = this.layer.getContext("2d");
    if (!lctx) throw new Error("no 2D context");
    this.lctx = lctx;
  }

  /** A renderer for this canvas, or null if the browser can't give it a 2D context. */
  static create(canvas: HTMLCanvasElement): JellyRenderer | null {
    try {
      const ctx = canvas.getContext("2d", { alpha: false });
      return ctx ? new JellyRenderer(canvas, ctx) : null;
    } catch {
      return null;
    }
  }

  /** How many soft copies the bloom adds (3, or 2 when frames run slow). */
  get bloomLevels(): number {
    return this.glow.levels;
  }

  set bloomLevels(levels: number) {
    this.glow.levels = levels;
  }

  setFont(family: string): void {
    this.font = family || "monospace";
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    this.canvas.width = this.layer.width = pw;
    this.canvas.height = this.layer.height = ph;
    this.glow.resize(pw, ph);
    this.cols = Math.ceil(width / CELL_W);
    this.rows = Math.ceil(height / CELL_H);
    const n = this.cols * this.rows;
    this.bell = new Float32Array(n);
    this.bellTop = new Float32Array(n);
    this.bellOwner = new Uint8Array(n);
    this.bellHash = new Float32Array(n);
    this.strand = new Float32Array(n);
    this.strandKind = new Uint8Array(n);
    this.strandDx = new Float32Array(n);
    this.strandDy = new Float32Array(n);
    this.strandOwner = new Uint8Array(n);
    this.plankton = new Float32Array(n);
    this.trail = new Float32Array(n);
    this.trailDx = new Float32Array(n);
    this.trailDy = new Float32Array(n);
  }

  /** Draws a frame; `bloom` false skips the glow (dark theme only has one) to save time. */
  render(world: World, theme: Theme, bloom = true): void {
    if (!this.cols || !this.rows) return;
    this.bell.fill(0);
    this.bellTop.fill(0);
    this.strand.fill(0);
    const dive = world.dive;
    this.lift = dive ? dive.lift : 0;
    const light = dive ? dive.jellyLight : 1;
    world.jellies.forEach((j, owner) => {
      this.stampBell(j, owner, light);
      this.stampStrands(j, owner, light);
    });

    const dark = theme === "dark";
    this.dim = DIM[theme];
    const ramps = world.jellies.map((j, k) => this.table(k + 1, world.loop + j.hue, dark));
    const base = this.table(0, world.loop, dark);

    const g = this.lctx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.width, this.height);
    g.font = `${GLYPH_PX}px ${this.font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const glyph = (chr: string, x: number, y: number, alpha: number, color: string) => {
      g.globalAlpha = clamp(alpha, 0, 1);
      g.fillStyle = color;
      g.fillText(chr, x, y);
    };
    const snap = (v: number, cell: number) => (Math.floor(v / cell) + 0.5) * cell;

    // Marine snow, behind everything; in a dive its dots give way to streaks.
    const dots = 1 - (dive ? dive.streak : 0);
    for (const s of world.snow) {
      const x = snap(s.x, CELL_W);
      const y = snap(s.y, CELL_H);
      glyph(".", x, y, s.alpha * dots * this.dimAt(x, y), pick(base, 0.35));
    }
    if (dark) this.drawPlankton(world, PLANKTON_RAMP);
    if (dive) this.drawSnowStreaks(world, dive, dark, base, glyph);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        const b = this.bell[i];
        const l = this.strand[i];
        if (b + l < 0.04) continue;
        const x = c * CELL_W;
        const y = r * CELL_H;
        const cx = x + CELL_W / 2;
        const cy = y + CELL_H / 2;
        const isStrand = l > b * 0.9;
        const table = ramps[isStrand ? this.strandOwner[i] : this.bellOwner[i]] ?? base;
        const dim = this.dimAt(cx, cy);
        if (isStrand && this.strandKind[i] === TENTACLE) {
          glyph(lineGlyph(this.strandDx[i], this.strandDy[i]), cx, cy, 1.5 * l * dim, pick(table, 0.55 + 0.4 * l));
          continue;
        }
        const tot = Math.min(1.2, b + l);
        const t = tot / 1.2;
        g.globalAlpha = (isStrand ? 0.04 + 0.4 * l : Math.min(0.85, 0.06 + 0.6 * tot)) * dim;
        g.fillStyle = pick(table, 0.8 * t);
        g.fillRect(x + 1, y + 1, CELL_W - 1, CELL_H - 1);
        const h = isStrand ? hash3(c, r, 7) : this.bellHash[i];
        glyph(etch(t, 2 * (h - 0.5)), cx, cy + 0.5, (0.25 + 0.75 * t) * dim, pick(table, Math.min(1, 0.35 + 0.75 * t)));
      }
    }

    // Click rings: one glyph per cell along the circle, following its curve, fading as it grows.
    const reach = world.ringReach;
    for (const ring of world.rings) {
      const radius = world.ringRadius(ring);
      const fade = 1 - radius / reach;
      if (radius < 2 || fade <= 0) continue;
      const steps = Math.max(12, Math.ceil((TAU * radius) / (CELL_W * 0.9)));
      const seen = new Set<number>();
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * TAU;
        const px = ring.x + Math.cos(a) * radius;
        const py = ring.y + Math.sin(a) * radius;
        if (px < 0 || py < 0 || px >= this.width || py >= this.height) continue;
        const c = Math.floor(px / CELL_W);
        const r = Math.floor(py / CELL_H);
        const key = r * this.cols + c;
        if (seen.has(key)) continue;
        seen.add(key);
        const gx = (c + 0.5) * CELL_W;
        const gy = (r + 0.5) * CELL_H;
        glyph(lineGlyph(-Math.sin(a), Math.cos(a)), gx, gy, 0.6 * fade * fade * this.dimAt(gx, gy), pick(base, 0.75));
      }
    }

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = css(THEME_BG[theme].map((v) => v * 255));
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    // A dive deepens the whole scene, bloom and all.
    const scene = dive ? clamp(dive.sceneLight, 0, 1) : 1;
    ctx.globalAlpha = scene;
    ctx.drawImage(this.layer, 0, 0);
    ctx.globalAlpha = 1;
    if (dark && bloom) this.glow.apply(ctx, this.layer, scene);
  }

  /** The colour table for `pos` on the loop, from slot `slot`'s cache unless its step or theme moved on. */
  private table(slot: number, pos: number, dark: boolean): string[] {
    const step = loopStep(pos);
    const key = dark ? step : -1 - step;
    const cached = this.tables[slot];
    if (cached && cached.key === key) return cached.table;
    const ramp = paletteAt(step / PALETTE_STEPS);
    const table = rampTable(dark ? ramp : inkRamp(ramp));
    this.tables[slot] = { key, table };
    return table;
  }

  /**
   * Glowing plankton, behind the jellies: each cell shows its brightest speck as a glyph that grows
   * from a dot to a star with brightness, and the brightest cells get a glow tile behind it. A fast
   * speck leaves a streak behind it, like a long exposure, drawn as line glyphs along its path.
   */
  private drawPlankton(world: World, table: string[]): void {
    const p = world.plankton;
    const cells = this.plankton;
    cells.fill(0);
    let any = false;
    for (let i = 0; i < p.count; i++) {
      const v = p.glow[i];
      if (v < 0.03) continue;
      const c = Math.floor(p.x[i] / CELL_W);
      const r = Math.floor(p.y[i] / CELL_H);
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
      const k = r * this.cols + c;
      if (v > cells[k]) cells[k] = v;
      any = true;
    }
    if (!any) return;
    const trail = this.trail;
    trail.fill(0);
    for (let i = 0; i < p.count; i++) {
      const v = p.glow[i];
      if (v < 0.05) continue;
      const vx = p.vx[i];
      const vy = p.vy[i];
      const speed = Math.hypot(vx, vy);
      if (speed < TRAIL_SPEED) continue;
      const len = Math.min(MAX_TRAIL, speed * TRAIL_LENGTH);
      const steps = Math.ceil(len / (CELL_W * 0.6));
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const x = p.x[i] - (vx / speed) * len * u;
        const y = p.y[i] - (vy / speed) * len * u;
        const c = Math.floor(x / CELL_W);
        const r = Math.floor(y / CELL_H);
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
        const k = r * this.cols + c;
        const tv = v * 0.8 * (1 - u);
        if (tv > trail[k]) {
          trail[k] = tv;
          this.trailDx[k] = vx;
          this.trailDy[k] = vy;
        }
      }
    }
    const g = this.lctx;
    for (let k = 0; k < cells.length; k++) {
      if (trail[k] > cells[k] && trail[k] > 0.04) {
        const c = k % this.cols;
        const r = (k - c) / this.cols;
        const x = (c + 0.5) * CELL_W;
        const y = (r + 0.5) * CELL_H;
        g.globalAlpha = Math.min(1, 0.3 + 0.9 * trail[k]) * this.dimAt(x, y);
        g.fillStyle = pick(table, 0.4 + 0.5 * trail[k]);
        g.fillText(lineGlyph(this.trailDx[k], this.trailDy[k]), x, y + 0.5);
        continue;
      }
      const v = Math.min(1, cells[k]);
      if (v === 0) continue;
      const c = k % this.cols;
      const r = (k - c) / this.cols;
      const x = c * CELL_W;
      const y = r * CELL_H;
      const dim = this.dimAt(x + CELL_W / 2, y + CELL_H / 2);
      if (v > PLANKTON_TILE) {
        g.globalAlpha = 0.5 * (v - PLANKTON_TILE) * dim;
        g.fillStyle = pick(table, 0.6 * v);
        g.fillRect(x + 1, y + 1, CELL_W - 1, CELL_H - 1);
      }
      const chr = plankGlyph(v);
      // Even the faintest specks get a clear cyan, so a twinkle reads; they ease in from nothing.
      g.globalAlpha = Math.min(1, 0.5 + 0.8 * v) * smoothstep(0.03, 0.08, v) * dim;
      g.fillStyle = pick(table, 0.45 + 0.55 * v);
      g.fillText(chr, x + CELL_W / 2, y + CELL_H / 2 + 0.5);
    }
  }

  /**
   * A dive's snow, rushing up: each speck becomes a line glyph with a tail trailing below it, longer
   * the faster it goes. Plankton cyan in dark theme, the scene's ink in light.
   */
  private drawSnowStreaks(
    world: World,
    dive: Dive,
    dark: boolean,
    base: string[],
    glyph: (chr: string, x: number, y: number, alpha: number, color: string) => void,
  ): void {
    const e = dive.streak;
    if (e < 0.01) return;
    const cells = Math.min(MAX_SNOW_STREAK_CELLS, (dive.snowSpeed * SNOW_STREAK) / CELL_H);
    for (const s of world.snow) {
      if (s.y < -CELL_H * MAX_SNOW_STREAK_CELLS || s.y > this.height + CELL_H) continue;
      // On the cell grid, like everything else.
      const x = (Math.floor(s.x / CELL_W) + 0.5) * CELL_W;
      const y0 = (Math.floor(s.y / CELL_H) + 0.5) * CELL_H;
      const a0 = s.alpha * (0.6 + 2.4 * e) * e;
      glyph(cells < 0.7 ? "." : "|", x, y0, a0 * this.dimAt(x, y0), dark ? pick(PLANKTON_RAMP, 0.3 + 0.3 * e) : pick(base, 0.5));
      for (let k = 1; k <= Math.ceil(cells); k++) {
        const y = y0 + k * CELL_H;
        if (y > this.height) break;
        const cover = Math.min(1, cells - (k - 1));
        const fade = (1 - (k - 1) / cells) ** 1.5;
        const a = a0 * 0.8 * cover * fade;
        if (a < 0.01) continue;
        glyph("|", x, y, a * this.dimAt(x, y), dark ? pick(PLANKTON_RAMP, 0.2 + 0.25 * fade) : pick(base, 0.45));
      }
    }
  }

  /** How much of a jelly shows at (x, y): the theme's DIM under page text, easing back to 1 around it. */
  private dimAt(x: number, y: number): number {
    let d = Infinity;
    for (const box of this.dimBoxes) {
      const dx = Math.max(box.left - x, 0, x - box.right);
      const dy = Math.max(box.top - y, 0, y - box.bottom);
      d = Math.min(d, Math.hypot(dx, dy));
    }
    return d === Infinity ? 1 : this.dim + (1 - this.dim) * smoothstep(0, DIM_EASE, d);
  }

  /**
   * The bell, cell by cell: a deep dome closed underneath by the flat ellipse of the rim. The tissue
   * glows more toward its edges, the opening is darker, and the rim, the dome's outline, the inner
   * wall and two gonad horseshoes show as lines. Light adds up where jellies overlap; the jelly giving
   * a cell the most light owns it.
   */
  private stampBell(j: Jelly, owner: number, gain: number): void {
    const b = bellFrame(j);
    const { w, h, e } = b;
    const jx = j.x;
    const jy = j.y - this.lift;
    const cx = jx + b.fx * h * 0.45;
    const cy = jy + b.fy * h * 0.45;
    const reach = Math.max(w, h) + Math.max(CELL_W, CELL_H) * 1.5;
    const c0 = Math.max(0, Math.floor((cx - reach) / CELL_W));
    const c1 = Math.min(this.cols - 1, Math.floor((cx + reach) / CELL_W));
    const r0 = Math.max(0, Math.floor((cy - reach) / CELL_H));
    const r1 = Math.min(this.rows - 1, Math.floor((cy + reach) / CELL_H));
    const glow = (1 + 0.3 * j.c + 0.6 * j.flare + 0.9 * j.flash) * j.brightness * gain;
    // Glyph hashes use the body at rest size, so glyphs ride with it as it beats.
    const restA = j.R / w / CELL_W;
    const restF = (0.85 * j.R) / h / CELL_H;

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const px = (c + 0.5) * CELL_W - jx;
        const py = (r + 0.5) * CELL_H - jy;
        const a = px * b.sx + py * b.sy;
        const f = px * b.fx + py * b.fy;
        if (f < -e - CELL_H || f > h + CELL_H) continue;
        const top = f >= 0;
        const fr = top ? h : e;
        ellipseDistance(a, f, 0, 0, w, fr);
        const dOut = sd;
        const bOut = band(b, sna, snf);
        if (dOut > bOut) continue;

        let body = 0;
        let lit = 0;
        ellipseDistance(a, f, 0, 0, 0.96 * w, 0.9 * e);
        const inOpening = sd < 0;
        lit = Math.max(lit, 0.6 * line(sd, band(b, sna, snf)));
        if (dOut < 0) {
          const k = Math.sqrt((a * a) / (w * w) + (f * f) / (fr * fr));
          body = inOpening ? 0.05 : 0.07 + 0.55 * smoothstep(0.55, 1, k);
          if (top) {
            ellipseDistance(a, f, 0, 0, 0.84 * w, 0.62 * h);
            lit = Math.max(lit, 0.15 * line(sd, band(b, sna, snf)));
            for (let side = -1; side <= 1; side += 2) {
              ellipseDistance(a, f, side * 0.26 * w, 0.52 * h, 0.15 * w, 0.13 * h);
              lit = Math.max(lit, 0.28 * line(sd, 1.3 * band(b, sna, snf)));
            }
          }
        }
        if (top) lit = Math.max(lit, 0.5 * line(dOut, bOut));
        if (lit < 0.02 && body === 0) continue;

        const value = (body + lit) * glow;
        const i = r * this.cols + c;
        this.bell[i] += value;
        if (value > this.bellTop[i]) {
          this.bellTop[i] = value;
          this.bellOwner[i] = owner;
          this.bellHash[i] = hash3(Math.floor(a * restA), Math.floor(f * restF), j.seed);
        }
      }
    }
  }

  /** Oral arms (a few cells wide near the root) and fringe tentacles (one cell), traced along their chains. */
  private stampStrands(j: Jelly, owner: number, gain: number): void {
    const lift = this.lift;
    const stepLen = Math.min(CELL_W, CELL_H) * 0.5;
    for (const s of j.strands) {
      const arm = s.kind === "arm";
      const base = arm ? 0.4 : 0.24;
      const width = arm ? 0.03 * j.R : 0;
      const kind = arm ? ARM : TENTACLE;
      const { p, n } = s;
      for (let i = 0; i < n - 1; i++) {
        const x0 = p[i * 2];
        const y0 = p[i * 2 + 1];
        const dx = p[i * 2 + 2] - x0;
        const dy = p[i * 2 + 3] - y0;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / stepLen));
        for (let k = 0; k < steps; k++) {
          const u = (i + k / steps) / (n - 1);
          this.mark(x0 + (dx * k) / steps, y0 + (dy * k) / steps - lift, base * (1 - 0.6 * u) * j.brightness * gain, kind, dx, dy, width * (1 - 0.5 * u), owner);
        }
      }
    }
  }

  /** Light the cells within `radius` of (x, y) for a strand, keeping each cell's brightest strand. */
  private mark(x: number, y: number, value: number, kind: number, dx: number, dy: number, radius: number, owner: number): void {
    const c0 = Math.max(0, Math.floor((x - radius) / CELL_W));
    const c1 = Math.min(this.cols - 1, Math.floor((x + radius) / CELL_W));
    const r0 = Math.max(0, Math.floor((y - radius) / CELL_H));
    const r1 = Math.min(this.rows - 1, Math.floor((y + radius) / CELL_H));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * this.cols + c;
        if (value <= this.strand[i]) continue;
        this.strand[i] = value;
        this.strandKind[i] = kind;
        this.strandDx[i] = dx;
        this.strandDy[i] = dy;
        this.strandOwner[i] = owner;
      }
    }
  }
}
