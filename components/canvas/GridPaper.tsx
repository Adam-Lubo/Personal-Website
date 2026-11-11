"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { isBackground, isDecodeKey } from "@/lib/effects";
import {
  bandSpans,
  cellHash,
  cellHold,
  glowBand,
  gridChar,
  MAX_SWEEPS,
  revealDelay,
  sweepAge,
  sweepLifetime,
  tileGlow,
  WAVE_GREY,
  type Sweep,
} from "@/lib/paper";
import { QualityTuner } from "@/lib/quality";
import { useSite, type CanvasMode } from "@/lib/store";
import type { Theme } from "@/lib/theme";
import { etch, pickColour, rampTable, TILE_H, TILE_W } from "@/lib/tiles";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { Bloom } from "./bloom";
import styles from "./GridPaper.module.css";

/** Size in CSS px of the paper's marks, and of the glyphs etched into the wave's tiles (as the jellies'). */
const MARK_PX = 11;
const ETCH_PX = 9;
/** Opacity of the resting grid. */
const GRID_ALPHA = 0.5;
/** How much of the jellies' bloom the wave gets in dark theme: enough to glow, not to flare. */
const WAVE_BLOOM = 0.5;
/** Longest a page change may hold the new page's text back, in seconds; anything odder shows it at once. */
const REVEAL_MAX = 2;
const WAVE: Record<Theme, string[]> = { dark: rampTable(WAVE_GREY.dark), light: rampTable(WAVE_GREY.light) };

/**
 * One of the wave's tiles at brightness k (0–1), drawn the way the jellies draw theirs. `plain` leaves
 * out the etched glyph, the costlier half of a tile, for when frames are struggling.
 */
function drawTile(g: CanvasRenderingContext2D, x: number, y: number, k: number, table: string[], jitter: number, plain: boolean) {
  g.globalAlpha = Math.min(0.85, 0.06 + 0.72 * k);
  g.fillStyle = pickColour(table, 0.8 * k);
  g.fillRect(x + 1, y + 1, TILE_W - 1, TILE_H - 1);
  if (plain) return;
  g.globalAlpha = 0.25 + 0.75 * k;
  g.fillStyle = pickColour(table, Math.min(1, 0.35 + 0.75 * k));
  g.fillText(etch(k, jitter), x + TILE_W / 2, y + TILE_H / 2 + 0.5);
}

/** What the paper shows at a cell: nothing yet (or any more), the page colour (under a glowing tile), or the page colour and its mark. */
const BARE = 0;
const PAGE = 1;
const MARKED = 2;

/** off: nothing drawn (home). in: the jellies sweeping into paper. on: paper. out: paper sweeping back to the jellies. */
type Phase = "off" | "in" | "on" | "out";

const seconds = () => performance.now() / 1000;
const centre = (): Sweep => ({ x: window.innerWidth / 2, y: window.innerHeight / 2, start: seconds() });

/**
 * Inner pages' background: a still, faint grid of · and + on the jellies' tile grid, drawn on a 2D
 * canvas above the jellies. Entering an inner page sends a wave of grey glow tiles out from the centre
 * that fade into the paper; going home, the wave fades back out to the jellies. While it's shown, a
 * click on the bare page sends a wave from that spot and space sends one from the centre. It draws
 * only while a wave runs, and once the paper covers the screen the jellies beneath stop drawing.
 *
 * A page change keeps the new page's text hidden (data-page-waiting on <html>) until the wave has
 * passed its panel, then lets it fade in. Opening an inner page directly starts on the paper, with no
 * jellies and no wave, since there's no page to change from. Going from one inner page to another, the
 * paper stays and a sweep from the centre (as space sends) brings the new page in the same way.
 */
export function GridPaper() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  /** Set by the effect below: sweeps the paper for a change between two inner pages. */
  const sweepPage = useRef<(() => void) | null>(null);
  const pathname = usePathname();
  const shownPath = useRef(pathname);
  // A layout effect, so the new page's text is hidden before it's first drawn. It runs before the
  // page's own (useCanvasMode); if the page is leaving or entering paper instead, that wave takes over.
  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    sweepPage.current?.();
  }, [pathname]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    // The wave's tiles go on their own layer, so in dark theme only they get the bloom.
    const layer = document.createElement("canvas");
    const lctx = layer.getContext("2d");
    // The paper itself, kept between frames: it changes only where a page change's front has just
    // passed, so each frame copies it instead of redrawing every cell.
    const base = document.createElement("canvas");
    const bctx = base.getContext("2d");
    if (!canvas || !ctx || !lctx || !bctx) return;
    const bloom = new Bloom();
    const { setBackdropCovered, setStruggling, setPageWave } = useSite.getState();
    // The wave watches its own frames too, so it can drop to 1× even where the jellies never ran
    // (someone arrived on an inner page). One step: full density, or 1×.
    const tuner = new QualityTuner(1);

    let phase: Phase = "off";
    /** The sweep into or out of paper, while one runs. */
    let transition: Sweep | null = null;
    /** Sweeps from clicks and space. */
    let sweeps: Sweep[] = [];
    let raf = 0;
    let alive = true;
    /** When the new page's text may show, in seconds, while a page change holds it back. */
    let revealAt: number | null = null;
    /** Shows the text even if frames stop coming (a hidden tab), so it can never stay hidden. */
    let revealTimer = 0;

    // Colours and font, read from CSS when the effect starts, the theme changes or the font loads,
    // rather than every frame.
    let bg = "";
    let muted = "";
    let family = "";
    const readStyle = () => {
      const css = getComputedStyle(document.documentElement);
      bg = css.getPropertyValue("--bg").trim();
      muted = css.getPropertyValue("--muted").trim();
      family = getComputedStyle(document.body).fontFamily;
    };
    readStyle();

    // Screen size in CSS px and the grid on it, as of the last fit().
    let w = 0;
    let h = 0;
    let dpr = 1;
    /** The layer's pixel density: dpr, or 1× while frames are struggling. */
    let layerScale = 1;
    let cols = 0;
    let rows = 0;
    /** What the canvas and the paper are sized for, and the layer; "" while they hold no pixels. */
    let sizedFor = "";
    let layerFor = "";
    /** Per cell, what the paper shows there: nothing, the page colour, or the page colour and its mark. */
    let cells = new Uint8Array(0);
    /** Per cell, the frame that last visited it, so overlapping sweeps draw each cell once. */
    let seen = new Uint32Array(0);
    let stamp = 0;
    /** The paper must be redrawn whole (new phase, size, theme or font); else when it was last brought up to date. */
    let stale = true;
    let paperAt = 0;
    /** The layer holds tiles from the last frame that drew any. */
    let layerDirty = false;

    const root = document.documentElement;
    const reveal = () => {
      revealAt = null;
      clearTimeout(revealTimer);
      delete root.dataset.pageWaiting;
    };
    /** Hides the new page's text until `sweep` has passed every panel on screen. */
    const holdBack = (sweep: Sweep) => {
      const panels = [...document.querySelectorAll("#content [data-panel]")].map((el) => el.getBoundingClientRect());
      const delay = revealDelay(sweep, panels, window.innerWidth, window.innerHeight);
      if (!(delay > 0 && delay < REVEAL_MAX)) return reveal();
      revealAt = sweep.start + delay;
      root.dataset.pageWaiting = "";
      clearTimeout(revealTimer);
      revealTimer = window.setTimeout(reveal, delay * 1000 + 100);
    };
    const setTransition = (sweep: Sweep | null) => {
      transition = sweep;
      setPageWave(sweep !== null);
    };

    /** Gives back every buffer (on the home page there's nothing to show), so nothing sits over the jellies. */
    const release = () => {
      canvas.width = canvas.height = 0;
      base.width = base.height = 0;
      layer.width = layer.height = 0;
      bloom.resize(0, 0);
      sizedFor = layerFor = "";
      cells = new Uint8Array(0);
      seen = new Uint32Array(0);
      cols = rows = 0;
      layerDirty = false;
      stale = true;
    };

    /**
     * Sizes the canvas and the paper to the window, and the layer to its density: up to 2×, or 1×
     * while frames are struggling. Keys on what was sized here rather than on canvas sizes, as a
     * re-run of this effect starts fresh buffers on a canvas that's already the right size.
     */
    const fit = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      const size = `${w}x${h}@${dpr}`;
      if (size !== sizedFor) {
        canvas.width = base.width = pw;
        canvas.height = base.height = ph;
        cols = Math.ceil(w / TILE_W);
        rows = Math.ceil(h / TILE_H);
        cells = new Uint8Array(cols * rows);
        seen = new Uint32Array(cols * rows);
        sizedFor = size;
        stale = true;
      }
      layerScale = useSite.getState().struggling ? Math.min(1, dpr) : dpr;
      const lw = Math.round(w * layerScale);
      const lh = Math.round(h * layerScale);
      if (`${lw}x${lh}` !== layerFor) {
        layer.width = lw;
        layer.height = lh;
        bloom.resize(lw, lh);
        layerFor = `${lw}x${lh}`;
        layerDirty = false;
      }
    };

    /** What the paper shows at a cell at time t: as the old per-frame drawing decided, from the cell's centre. */
    const settled = (c: number, r: number, t: number): number => {
      if (phase === "on") return MARKED;
      if (!transition) return BARE;
      const age = sweepAge(transition, t, c * TILE_W + TILE_W / 2, r * TILE_H + TILE_H / 2, h);
      const hold = cellHold(c, r);
      // In: paper once the front arrives, its mark once the tile has faded. Out: the reverse.
      if (phase === "in") return age < 0 ? BARE : age < hold ? PAGE : MARKED;
      return age < 0 ? MARKED : age < hold ? PAGE : BARE;
    };

    const markStyle = () => {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.globalAlpha = GRID_ALPHA;
      bctx.fillStyle = muted;
    };

    /** Redraws the whole paper for time t. */
    const paintPaper = (t: number) => {
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, base.width, base.height);
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.globalAlpha = 1;
      bctx.fillStyle = bg;
      bctx.font = `${MARK_PX}px ${family}`;
      bctx.textAlign = "center";
      bctx.textBaseline = "middle";
      if (phase === "on") {
        cells.fill(MARKED);
        bctx.fillRect(0, 0, w, h);
      } else {
        let bare = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const state = settled(c, r, t);
            cells[r * cols + c] = state;
            if (state === BARE) bare++;
          }
        }
        if (bare === 0) {
          // All paper still (the start of a sweep out): one fill gives the same pixels as a fill per cell.
          bctx.fillRect(0, 0, w, h);
        } else if (bare < cells.length) {
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              // A touch over a cell each way, so neighbours meet without a seam.
              if (cells[r * cols + c] !== BARE) bctx.fillRect(c * TILE_W, r * TILE_H, TILE_W + 0.5, TILE_H + 0.5);
            }
          }
        }
      }
      markStyle();
      // Marks fall only on every third row and column (gridChar).
      for (let r = 0; r < rows; r += 3) {
        for (let c = 0; c < cols; c += 3) {
          const mark = gridChar(c, r);
          if (mark && cells[r * cols + c] === MARKED) bctx.fillText(mark, c * TILE_W + TILE_W / 2, r * TILE_H + TILE_H / 2);
        }
      }
      bctx.globalAlpha = 1;
      stale = false;
      paperAt = t;
    };

    /**
     * Redraws one cell of the paper after its state changed from `was`, so the result is what drawing
     * every cell afresh would give. Paper only ever gains a fill or a mark, or loses a mark under
     * page colour, without disturbing a neighbour, so those are drawn straight on. Losing its paper,
     * the cell's oversized fill must come off its neighbours' edges too: the device pixels it reached
     * are cleared and, clipped to them, every neighbour that's still paper is filled again whole (whole,
     * as slivers of a fill anti-alias differently).
     */
    const repaintCell = (c: number, r: number, was: number) => {
      const now = cells[r * cols + c];
      const x = c * TILE_W;
      const y = r * TILE_H;
      const mark = gridChar(c, r);
      if (was === BARE || (was === PAGE && now === MARKED) || (was === MARKED && now === PAGE)) {
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bctx.globalAlpha = 1;
        bctx.fillStyle = bg;
        if (was === BARE) bctx.fillRect(x, y, TILE_W + 0.5, TILE_H + 0.5);
        // Inset: the mark sits well inside its cell, and the cell is page colour all round it.
        else if (was === MARKED && mark) bctx.fillRect(x + 1, y + 1, TILE_W - 2, TILE_H - 2);
        if (now === MARKED && mark) {
          markStyle();
          bctx.fillText(mark, x + TILE_W / 2, y + TILE_H / 2);
          bctx.globalAlpha = 1;
        }
        return;
      }
      const x0 = Math.floor(x * dpr);
      const y0 = Math.floor(y * dpr);
      const x1 = Math.ceil((x + TILE_W + 0.5) * dpr);
      const y1 = Math.ceil((y + TILE_H + 0.5) * dpr);
      bctx.save();
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.beginPath();
      bctx.rect(x0, y0, x1 - x0, y1 - y0);
      bctx.clip();
      bctx.clearRect(x0, y0, x1 - x0, y1 - y0);
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.globalAlpha = 1;
      bctx.fillStyle = bg;
      for (let nr = Math.max(0, r - 1); nr <= Math.min(rows - 1, r + 1); nr++) {
        for (let nc = Math.max(0, c - 1); nc <= Math.min(cols - 1, c + 1); nc++) {
          if (cells[nr * cols + nc] !== BARE) bctx.fillRect(nc * TILE_W, nr * TILE_H, TILE_W + 0.5, TILE_H + 0.5);
        }
      }
      bctx.restore();
      if (now === MARKED && mark) {
        markStyle();
        bctx.fillText(mark, x + TILE_W / 2, y + TILE_H / 2);
        bctx.globalAlpha = 1;
      }
    };

    /** Brings the paper up to time t during a page change: only cells the front crossed since last time can change. */
    const advancePaper = (t: number) => {
      if (!transition) return;
      const { inner } = glowBand(transition, paperAt, h);
      const { outer } = glowBand(transition, t, h);
      for (const span of bandSpans(transition.x, transition.y, inner, outer, cols, rows)) {
        for (let c = span.from; c <= span.to; c++) {
          const i = span.row * cols + c;
          const state = settled(c, span.row, t);
          const was = cells[i];
          if (state === was) continue;
          cells[i] = state;
          repaintCell(c, span.row, was);
        }
      }
      paperAt = t;
    };

    /**
     * Draws the tiles lit at time t onto the layer: only cells in a sweep's glowing ring are visited.
     * A lit tile replaces the cell's mark, so a marked cell under one is covered with page colour on
     * the canvas first. Returns whether any tile was drawn.
     */
    const drawTiles = (t: number, wave: string[]): boolean => {
      if (layerDirty) {
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, layer.width, layer.height);
        layerDirty = false;
      }
      lctx.setTransform(layerScale, 0, 0, layerScale, 0, 0);
      lctx.font = `${ETCH_PX}px ${family}`;
      lctx.textAlign = "center";
      lctx.textBaseline = "middle";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      if (++stamp === 0xffffffff) {
        seen.fill(0);
        stamp = 1;
      }
      let lit = false;
      // While frames are struggling the tiles go without their glyphs, as well as at 1× (see fit).
      const plain = useSite.getState().struggling;
      const visit = (sweep: Sweep) => {
        const { inner, outer } = glowBand(sweep, t, h);
        for (const span of bandSpans(sweep.x, sweep.y, inner, outer, cols, rows)) {
          const r = span.row;
          for (let c = span.from; c <= span.to; c++) {
            const i = r * cols + c;
            if (seen[i] === stamp) continue;
            seen[i] = stamp;
            const x = c * TILE_W;
            const y = r * TILE_H;
            const cx = x + TILE_W / 2;
            const cy = y + TILE_H / 2;
            const hold = cellHold(c, r);
            let covered = phase === "on";
            let glow = 0;
            if (transition) {
              const age = sweepAge(transition, t, cx, cy, h);
              covered = phase === "in" ? age >= 0 : age < hold;
              glow = tileGlow(age, hold);
            }
            if (!covered) continue;
            for (const s of sweeps) glow = Math.max(glow, tileGlow(sweepAge(s, t, cx, cy, h), hold));
            if (!(glow > 0)) continue;
            // Inset: the mark sits well inside its cell, and the cell is page colour all round it.
            if (cells[i] === MARKED && gridChar(c, r)) ctx.fillRect(x + 1, y + 1, TILE_W - 2, TILE_H - 2);
            drawTile(lctx, x, y, glow, wave, cellHash(c, r) - 0.5, plain);
            lit = true;
          }
        }
      };
      if (transition) visit(transition);
      for (const s of sweeps) visit(s);
      layerDirty = lit;
      return lit;
    };

    /** Draws one frame; returns whether anything is still moving. */
    const draw = () => {
      const t = seconds();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // The text is held for a page change's wave or sweep; with neither left running, show it.
      if (revealAt !== null && (t >= revealAt || !(transition || sweeps.length))) reveal();
      if (transition && t - transition.start >= sweepLifetime(transition, vw, vh)) {
        setTransition(null);
        if (phase === "in") {
          phase = "on";
          stale = true;
          setBackdropCovered(true);
        } else if (phase === "out") {
          phase = "off";
        }
      }
      sweeps = sweeps.filter((s) => t - s.start < sweepLifetime(s, vw, vh));
      if (phase === "off") {
        if (sizedFor) release();
        return false;
      }

      fit();
      if (stale) paintPaper(t);
      else advancePaper(t);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(base, 0, 0);

      const { theme } = useSite.getState();
      if ((transition || sweeps.length) && drawTiles(t, WAVE[theme])) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (layer.width === canvas.width && layer.height === canvas.height) ctx.drawImage(layer, 0, 0);
        else ctx.drawImage(layer, 0, 0, canvas.width, canvas.height);
        if (theme === "dark") bloom.apply(ctx, layer, WAVE_BLOOM);
      } else if (layerDirty) {
        // Nothing lit any more: leave the layer clean for the next sweep.
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, layer.width, layer.height);
        layerDirty = false;
      }
      return transition !== null || sweeps.length > 0;
    };

    /** When the previous frame of this run of frames came, ms; 0 before a run's first. */
    let lastFrame = 0;
    const frame = (now: number) => {
      const begin = performance.now();
      const more = draw();
      // A run's first frame has nothing to measure from.
      if (lastFrame && tuner.frame(now - lastFrame, performance.now() - begin)) setStruggling("paper", tuner.level > 0);
      lastFrame = more ? now : 0;
      raf = more ? requestAnimationFrame(frame) : 0;
    };
    const animate = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const redraw = () => {
      if (!raf) draw();
    };

    /**
     * Moves to the page's mode: with a wave on a page change, or at once for the page someone arrives
     * on (`arriving`) and with reduced motion.
     */
    const follow = (mode: CanvasMode | null, arriving: boolean) => {
      if (!mode) return;
      const still = reduced || arriving;
      sweeps = [];
      if (mode === "backdrop" && (phase === "off" || phase === "out")) {
        phase = still ? "on" : "in";
        setTransition(still ? null : centre());
        if (still) setBackdropCovered(true);
      } else if (mode === "home" && (phase === "on" || phase === "in")) {
        setBackdropCovered(false);
        phase = still ? "off" : "out";
        setTransition(still ? null : centre());
      } else {
        return;
      }
      // The paper starts over: empty going in, whole going out, whole at once when still.
      stale = true;
      if (transition) holdBack(transition);
      else reveal();
      if (still) redraw();
      else animate();
    };
    // No pixels until there's paper to show (a fresh canvas has a default size).
    release();
    // Whichever page is already set (or is set first, below) is where someone arrived, not a change.
    follow(useSite.getState().canvasMode, true);
    const unsubscribe = useSite.subscribe((state, prev) => {
      if (state.canvasMode !== prev.canvasMode) follow(state.canvasMode, prev.canvasMode === null);
      else if (state.theme !== prev.theme) {
        readStyle();
        stale = true;
        redraw();
      }
    });

    const onPaper = () => phase === "in" || phase === "on";
    const sweepFrom = (x: number, y: number) => {
      sweeps = [{ x, y, start: seconds() }, ...sweeps].slice(0, MAX_SWEEPS);
      animate();
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !onPaper() || !isBackground(e.target, document)) return;
      sweepFrom(e.clientX, e.clientY);
    };
    // Space still scrolls here: inner pages are long, and the sweep is fixed to the screen anyway.
    const key = (e: KeyboardEvent) => {
      if (!isDecodeKey(e) || !onPaper() || !isBackground(e.target, document)) return;
      sweepFrom(window.innerWidth / 2, window.innerHeight / 2);
    };
    if (!reduced) {
      window.addEventListener("pointerdown", down);
      window.addEventListener("keydown", key);
      // Between two inner pages the paper is already whole: sweep it and hold the new text for the sweep.
      sweepPage.current = () => {
        if (phase !== "on") return;
        const sweep = centre();
        sweeps = [sweep, ...sweeps].slice(0, MAX_SWEEPS);
        holdBack(sweep);
        animate();
      };
    }
    window.addEventListener("resize", redraw);
    // The first frames may use a fallback font; redraw once Plex Mono is in.
    document.fonts?.ready.then(() => {
      if (!alive) return;
      readStyle();
      stale = true;
      redraw();
    });

    return () => {
      alive = false;
      sweepPage.current = null;
      reveal();
      cancelAnimationFrame(raf);
      unsubscribe();
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", redraw);
      release();
      setBackdropCovered(false);
      setPageWave(false);
      setStruggling("paper", false);
    };
  }, [reduced]);

  return <canvas ref={ref} className={styles.paper} />;
}
