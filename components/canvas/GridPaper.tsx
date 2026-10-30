"use client";

import { useEffect, useRef } from "react";
import { CELL_ASPECT, CELL_HEIGHT_PX, GLYPH_RAMP } from "@/lib/ascii";
import { isBackground, isDecodeKey } from "@/lib/effects";
import { cellHash, cellHold, gridChar, MAX_SWEEPS, sweepAge, sweepLifetime, type Sweep } from "@/lib/paper";
import { useSite, type CanvasMode } from "@/lib/store";
import { useReducedMotion } from "@/lib/useReducedMotion";
import styles from "./GridPaper.module.css";

const CELL_W = CELL_HEIGHT_PX * CELL_ASPECT;
const CELL_H = CELL_HEIGHT_PX;
/** Glyph size in CSS px, a little under the cell height. */
const GLYPH_PX = 11;
/** Opacity of the resting grid, and of the characters flickering behind a front. */
const GRID_ALPHA = 0.5;
const FLICKER_ALPHA = 0.8;
/** Flickering cells change character this many times a second. */
const FLICKER_RATE = 24;

/** off: nothing drawn (home). in: the wave sweeping into paper. on: paper. out: paper sweeping back to the wave. */
type Phase = "off" | "in" | "on" | "out";

const seconds = () => performance.now() / 1000;
const centre = (): Sweep => ({ x: window.innerWidth / 2, y: window.innerHeight / 2, start: seconds() });

/**
 * Inner pages' background: a still, faint grid of · and + on the ASCII field's character grid, drawn
 * on a 2D canvas above the wave. Entering an inner page sweeps the wave into the grid from the centre,
 * like the home page's space decode; going home sweeps it back out. While it's shown, a click on the
 * bare page sweeps from that spot and space sweeps from the centre. It draws only while a sweep runs,
 * and once it covers the screen the wave beneath stops rendering. It needs no WebGL.
 */
export function GridPaper() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { setWaveCovered } = useSite.getState();

    let phase: Phase = "off";
    /** The sweep into or out of paper, while one runs. */
    let transition: Sweep | null = null;
    /** Sweeps from clicks and space. */
    let sweeps: Sweep[] = [];
    let raf = 0;
    let alive = true;

    /** Draws one frame; returns whether anything is still moving. */
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = seconds();
      if (transition && t - transition.start >= sweepLifetime(transition, w, h)) {
        transition = null;
        if (phase === "in") {
          phase = "on";
          setWaveCovered(true);
        } else if (phase === "out") {
          phase = "off";
        }
      }
      sweeps = sweeps.filter((s) => t - s.start < sweepLifetime(s, w, h));
      if (phase === "off") return false;

      const css = getComputedStyle(document.documentElement);
      const bg = css.getPropertyValue("--bg").trim();
      ctx.font = `${GLYPH_PX}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (phase === "on") {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }

      const muted = css.getPropertyValue("--muted").trim();
      const tick = Math.floor(t * FLICKER_RATE);
      const cols = Math.ceil(w / CELL_W);
      const rows = Math.ceil(h / CELL_H);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = (c + 0.5) * CELL_W;
          const y = (r + 0.5) * CELL_H;
          const hold = cellHold(c, r);
          let covered = phase === "on";
          let flickering = false;
          if (transition) {
            const age = sweepAge(transition, t, x, y, h);
            // In: paper once the front arrives. Out: paper until the front passes and the cell settles.
            covered = phase === "in" ? age >= 0 : age < hold;
            flickering = age >= 0 && age < hold;
          }
          if (!covered) continue;
          for (const s of sweeps) {
            const age = sweepAge(s, t, x, y, h);
            if (age >= 0 && age < hold) flickering = true;
          }

          if (phase !== "on") {
            ctx.globalAlpha = 1;
            ctx.fillStyle = bg;
            ctx.fillRect(c * CELL_W, r * CELL_H, CELL_W + 0.5, CELL_H + 0.5);
          }
          const glyph = flickering
            ? GLYPH_RAMP[1 + Math.floor(cellHash(c + tick, r) * (GLYPH_RAMP.length - 1))]
            : gridChar(c, r);
          if (!glyph) continue;
          ctx.globalAlpha = flickering ? FLICKER_ALPHA : GRID_ALPHA;
          ctx.fillStyle = muted;
          ctx.fillText(glyph, x, y);
        }
      }
      ctx.globalAlpha = 1;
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

    // With reduced motion the paper simply appears and disappears.
    const follow = (mode: CanvasMode) => {
      sweeps = [];
      if (mode === "backdrop" && (phase === "off" || phase === "out")) {
        phase = reduced ? "on" : "in";
        transition = reduced ? null : centre();
        if (reduced) setWaveCovered(true);
      } else if (mode === "home" && (phase === "on" || phase === "in")) {
        setWaveCovered(false);
        phase = reduced ? "off" : "out";
        transition = reduced ? null : centre();
      } else {
        return;
      }
      if (reduced) redraw();
      else animate();
    };
    follow(useSite.getState().canvasMode);
    const unsubscribe = useSite.subscribe((state, prev) => {
      if (state.canvasMode !== prev.canvasMode) follow(state.canvasMode);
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
      cancelAnimationFrame(raf);
      unsubscribe();
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", redraw);
      setWaveCovered(false);
    };
  }, [reduced]);

  return <canvas ref={ref} className={styles.paper} />;
}
