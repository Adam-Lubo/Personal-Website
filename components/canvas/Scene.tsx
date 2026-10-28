"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSite } from "@/lib/store";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { PondPipeline } from "./pond-pipeline";

const isInteractive = (el: EventTarget | null) =>
  el instanceof Element && !!el.closest("a, button, input, textarea, select, label, [role=button]");

function Pond({ reduced, onReady }: { reduced: boolean; onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const invalidate = useThree((s) => s.invalidate);
  const pipeline = useMemo(() => new PondPipeline(), []);
  const ready = useRef(false);

  useEffect(() => () => pipeline.dispose(), [pipeline]);

  useEffect(() => {
    pipeline.resize(size.width, size.height, dpr);
    invalidate();
  }, [pipeline, size.width, size.height, dpr, invalidate]);

  // The canvas sits behind the page, so listen on the window.
  useEffect(() => {
    if (reduced) return;
    const move = (e: PointerEvent) => pipeline.pointerMove(e.clientX, e.clientY);
    const leave = () => pipeline.pointerLeave();
    const down = (e: PointerEvent) => {
      if (useSite.getState().canvasMode !== "pond" || isInteractive(e.target)) return;
      pipeline.drop(e.clientX, e.clientY, performance.now() / 1000);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [pipeline, reduced]);

  // In reduced motion the loop only runs on demand: repaint when the light changes.
  useEffect(() => {
    if (!reduced) return;
    return useSite.subscribe(() => invalidate());
  }, [reduced, invalidate]);

  useFrame((_, delta) => {
    const { palette, calmRect } = useSite.getState();
    pipeline.render(gl, {
      time: performance.now() / 1000,
      dt: Math.min(delta, 0.1),
      palette,
      calmRect,
      easePalette: !reduced,
      animate: !reduced,
    });
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  }, 1);

  return null;
}

export default function Scene({ onReady }: { onReady: () => void }) {
  const reduced = useReducedMotion();
  const setWebglOk = useSite((s) => s.setWebglOk);
  // The painterly look doesn't need retina pixels; drop lower if the GPU struggles.
  const [dpr, setDpr] = useState(1);

  return (
    <Canvas
      dpr={dpr}
      flat
      linear
      frameloop={reduced ? "demand" : "always"}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", () => setWebglOk(false));
      }}
      fallback={null}
      style={{ position: "absolute", inset: 0 }}
    >
      <PerformanceMonitor
        onDecline={() => setDpr((d) => Math.max(0.5, d - 0.25))}
        onIncline={() => setDpr((d) => Math.min(1, d + 0.25))}
      />
      <Pond reduced={reduced} onReady={onReady} />
    </Canvas>
  );
}
