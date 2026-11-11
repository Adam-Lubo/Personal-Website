"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { isBackground, isDecodeKey } from "@/lib/effects";
import { rng } from "@/lib/jelly/maths";
import { QualityTuner, qualityLadder } from "@/lib/quality";
import { STEP, World } from "@/lib/jelly/world";
import { useSite } from "@/lib/store";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { JellyRenderer, type DimBox } from "./JellyRenderer";

/** Page text the jellies fade under carries this attribute. */
const DIM_TARGETS = "[data-jelly-dim]";
/** Re-measure that text this often, in frames, to follow layout shifts. */
const MEASURE_EVERY = 30;
/** With reduced motion, let the jellies settle this long before drawing the one still frame. */
const SETTLE_SECONDS = 4;

function measureDimBoxes(): DimBox[] {
  return Array.from(document.querySelectorAll(DIM_TARGETS), (el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }));
}

/**
 * The home page's moon jellies, on one full-window 2D canvas behind the page. It runs the simulation
 * (lib/jelly) and draws it (JellyRenderer); a click on the bare page sends a ring through the water,
 * lighting the plankton as it goes, and space dives deeper to a fresh set of jellies. It stops drawing while the inner pages' grid paper covers it, and with reduced motion
 * draws one still frame.
 */
export default function JellyCanvas({ onReady, onUnavailable }: { onReady: () => void; onUnavailable: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  // Effect Events, so new callbacks from the parent don't tear down the world.
  const notifyReady = useEffectEvent(() => onReady());
  const unavailable = useEffectEvent(() => onUnavailable());

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const renderer = JellyRenderer.create(canvas);
    if (!renderer) {
      unavailable();
      return;
    }
    const world = new World(rng(Math.floor(Math.random() * 2 ** 31)));
    const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    // Adaptive quality (lib/quality.ts): pixel density first, then the widest bloom.
    const ladder = qualityLadder(maxDpr);
    const tuner = new QualityTuner(ladder.length - 1);
    let dpr = maxDpr;
    let raf = 0;
    let running = false;
    let last = 0;
    let frames = 0;
    let ready = false;
    const { setStruggling } = useSite.getState();

    const fit = () => {
      world.resize(window.innerWidth, window.innerHeight);
      renderer.resize(window.innerWidth, window.innerHeight, dpr);
      renderer.dimBoxes = measureDimBoxes();
    };
    const draw = () => {
      const { theme, struggling, pageWave } = useSite.getState();
      // While a page change's wave runs on a device that's struggling, the jellies go without bloom.
      renderer.render(world, theme, !(struggling && pageWave));
      if (!ready) {
        ready = true;
        notifyReady();
      }
    };

    // Step quality down when frames come slowly or cost too much, and back up, undoing the latest
    // step, after a sustained spell with room to spare. Stepped down at all, the jellies report that
    // they're struggling, which the grid paper's wave reads too.
    const tune = (interval: number, work: number) => {
      if (!tuner.frame(interval, work)) return;
      const q = ladder[tuner.level];
      renderer.bloomLevels = q.bloomLevels;
      if (q.dpr !== dpr) {
        dpr = q.dpr;
        renderer.resize(window.innerWidth, window.innerHeight, dpr);
      }
      setStruggling("jellies", tuner.level > 0);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const interval = now - last;
      last = now;
      const start = performance.now();
      world.advance(Math.min(interval / 1000, 0.25));
      if (++frames % MEASURE_EVERY === 0) renderer.dimBoxes = measureDimBoxes();
      draw();
      // Not during a page change: the paper's wave shares these frames and watches them itself.
      if (!useSite.getState().pageWave) tune(interval, performance.now() - start);
    };
    const start = () => {
      if (running) return;
      running = true;
      last = performance.now();
      tuner.reset();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    const font = () => renderer.setFont(getComputedStyle(document.body).fontFamily);
    font();
    fit();

    if (reduced) {
      for (let i = 0; i < SETTLE_SECONDS / STEP; i++) world.step();
      // No flickering plankton frozen into the still frame.
      world.plankton.reset();
      draw();
    } else if (!useSite.getState().backdropCovered) {
      start();
    }

    // Plex Mono may arrive after the first frame; redraw with it.
    let alive = true;
    document.fonts?.ready.then(() => {
      if (!alive) return;
      font();
      if (!running) draw();
    });

    const onResize = () => {
      fit();
      if (!running) draw();
    };
    // While the grid paper covers the screen there's nothing to see, so stop until it starts to lift.
    // A theme change repaints at once, even while stopped.
    const unsubscribe = useSite.subscribe((state, prev) => {
      if (!reduced && state.backdropCovered !== prev.backdropCovered) {
        if (state.backdropCovered) stop();
        else start();
      }
      if (state.theme !== prev.theme && !running) draw();
    });

    // Home page only, and only from the bare page around the panel: a click sends a ring from that
    // spot, space starts a dive.
    const onHome = () => useSite.getState().canvasMode === "home";
    const down = (e: PointerEvent) => {
      if (reduced || e.button !== 0 || !onHome() || !isBackground(e.target, document)) return;
      world.ripple(e.clientX, e.clientY);
    };
    const key = (e: KeyboardEvent) => {
      if (reduced || !isDecodeKey(e) || !onHome() || !isBackground(e.target, document)) return;
      e.preventDefault();
      world.startDive(); // ignored while one is already playing
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      alive = false;
      stop();
      unsubscribe();
      setStruggling("jellies", false);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [reduced]);

  return <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
}
