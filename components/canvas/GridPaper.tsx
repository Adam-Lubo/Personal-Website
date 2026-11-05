"use client";

import { useEffect, useRef } from "react";
import { isBackground, isDecodeKey } from "@/lib/effects";
import {
  cellHash,
  cellHold,
  gridChar,
  MAX_SWEEPS,
  revealDelay,
  sweepAge,
  sweepLifetime,
  tileGlow,
  WAVE_GREY,
  type Sweep,
} from "@/lib/paper";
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

/** One of the wave's tiles at brightness k (0–1), drawn the way the jellies draw theirs. */
function drawTile(g: CanvasRenderingContext2D, x: number, y: number, k: number, table: string[], jitter: number) {
  g.globalAlpha = Math.min(0.85, 0.06 + 0.72 * k);
  g.fillStyle = pickColour(table, 0.8 * k);
  g.fillRect(x + 1, y + 1, TILE_W - 1, TILE_H - 1);
  g.globalAlpha = 0.25 + 0.75 * k;
  g.fillStyle = pickColour(table, Math.min(1, 0.35 + 0.75 * k));
  g.fillText(etch(k, jitter), x + TILE_W / 2, y + TILE_H / 2 + 0.5);
}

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
 * jellies and no wave, since there's no page to change from.
 */
export function GridPaper() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    // The wave's tiles go on their own layer, so in dark theme only they get the bloom.
    const layer = document.createElement("canvas");
    const lctx = layer.getContext("2d");
    if (!canvas || !ctx || !lctx) return;
    const bloom = new Bloom();
    const { setBackdropCovered } = useSite.getState();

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

    /** Draws one frame; returns whether anything is still moving. */
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      // Checks the layer, not the canvas: a re-run of this effect starts a fresh layer on a canvas
      // that's already the right size.
      if (layer.width !== pw || layer.height !== ph) {
        canvas.width = layer.width = pw;
        canvas.height = layer.height = ph;
        bloom.resize(pw, ph);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = seconds();
      if (revealAt !== null && (t >= revealAt || !transition)) reveal();
      if (transition && t - transition.start >= sweepLifetime(transition, w, h)) {
        transition = null;
        if (phase === "in") {
          phase = "on";
          setBackdropCovered(true);
        } else if (phase === "out") {
          phase = "off";
        }
      }
      sweeps = sweeps.filter((s) => t - s.start < sweepLifetime(s, w, h));
      if (phase === "off") return false;

      const css = getComputedStyle(document.documentElement);
      const bg = css.getPropertyValue("--bg").trim();
      const muted = css.getPropertyValue("--muted").trim();
      const family = getComputedStyle(document.body).fontFamily;
      const { theme } = useSite.getState();
      const wave = WAVE[theme];
      ctx.font = `${MARK_PX}px ${family}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (phase === "on") {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, pw, ph);
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lctx.font = `${ETCH_PX}px ${family}`;
      lctx.textAlign = "center";
      lctx.textBaseline = "middle";

      let lit = false;
      const cols = Math.ceil(w / TILE_W);
      const rows = Math.ceil(h / TILE_H);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * TILE_W;
          const y = r * TILE_H;
          const cx = x + TILE_W / 2;
          const cy = y + TILE_H / 2;
          const hold = cellHold(c, r);
          let covered = phase === "on";
          let glow = 0;
          if (transition) {
            const age = sweepAge(transition, t, cx, cy, h);
            // In: paper once the front arrives. Out: paper until the front passes and the tile fades.
            covered = phase === "in" ? age >= 0 : age < hold;
            glow = tileGlow(age, hold);
          }
          if (!covered) continue;
          for (const s of sweeps) glow = Math.max(glow, tileGlow(sweepAge(s, t, cx, cy, h), hold));

          if (phase !== "on") {
            ctx.globalAlpha = 1;
            ctx.fillStyle = bg;
            ctx.fillRect(x, y, TILE_W + 0.5, TILE_H + 0.5);
          }
          if (glow > 0) {
            drawTile(lctx, x, y, glow, wave, cellHash(c, r) - 0.5);
            lit = true;
            continue;
          }
          const mark = gridChar(c, r);
          if (!mark) continue;
          ctx.globalAlpha = GRID_ALPHA;
          ctx.fillStyle = muted;
          ctx.fillText(mark, cx, cy);
        }
      }
      ctx.globalAlpha = 1;
      if (lit) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(layer, 0, 0);
        if (theme === "dark") bloom.apply(ctx, layer, WAVE_BLOOM);
      }
      return transition !== null || sweeps.length > 0;
    };

    const frame = () => {
      raf = draw() ? requestAnimationFrame(frame) : 0;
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
        transition = still ? null : centre();
        if (still) setBackdropCovered(true);
      } else if (mode === "home" && (phase === "on" || phase === "in")) {
        setBackdropCovered(false);
        phase = still ? "off" : "out";
        transition = still ? null : centre();
      } else {
        return;
      }
      if (transition) holdBack(transition);
      else reveal();
      if (still) redraw();
      else animate();
    };
    // Whichever page is already set (or is set first, below) is where someone arrived, not a change.
    follow(useSite.getState().canvasMode, true);
    const unsubscribe = useSite.subscribe((state, prev) => {
      if (state.canvasMode !== prev.canvasMode) follow(state.canvasMode, prev.canvasMode === null);
      else if (state.theme !== prev.theme) redraw();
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
    }
    window.addEventListener("resize", redraw);
    // The first frames may use a fallback font; redraw once Plex Mono is in.
    document.fonts?.ready.then(() => alive && redraw());

    return () => {
      alive = false;
      reveal();
      cancelAnimationFrame(raf);
      unsubscribe();
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", redraw);
      setBackdropCovered(false);
    };
  }, [reduced]);

  return <canvas ref={ref} className={styles.paper} />;
}
