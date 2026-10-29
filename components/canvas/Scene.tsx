"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { cellSizePx } from "@/lib/ascii";
import {
  DECODE_LIFETIME,
  isDecodeKey,
  MAX_SURGES,
  SURGE_FLARE,
  SURGE_LIFETIME,
  SURGE_PUNCH,
  surgeKick,
  surgeSpeed,
} from "@/lib/effects";
import { useSite, type CanvasMode } from "@/lib/store";
import { THEME_BG } from "@/lib/theme";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { createGlyphAtlas } from "./glyph-atlas";
import { WaveAsciiMaterial } from "./WaveAsciiMaterial";

const BRIGHTNESS: Record<CanvasMode, number> = { home: 1, backdrop: 0.35 };
const CENTRE = new THREE.Vector2();
// With reduced motion one still frame is drawn, at a moment when the rings are out.
const STILL_TIME = 2.2;

const seconds = () => performance.now() / 1000;

// Effects fire only from the bare page around the panel, never from text, links or controls.
const isBackground = (target: EventTarget | null) =>
  target === document.documentElement || target === document.body || (target as Element | null)?.id === "content";

interface Surge {
  /** CSS px from the top-left, where the click landed. */
  x: number;
  y: number;
  start: number;
}

function AsciiPlane({ reduced, onReady }: { reduced: boolean; onReady: () => void }) {
  const material = useRef<InstanceType<typeof WaveAsciiMaterial>>(null!);
  const viewport = useThree((s) => s.viewport);
  const invalidate = useThree((s) => s.invalidate);
  const glyphs = useMemo(() => createGlyphAtlas(invalidate), [invalidate]);
  const buffer = useMemo(() => new THREE.Vector2(), []);
  const ready = useRef(false);
  const surges = useRef<Surge[]>([]);
  const decodeStart = useRef(-1);

  useEffect(() => () => glyphs.dispose(), [glyphs]);

  // Home page only: a click sends a surge from that spot, space decodes the screen.
  useEffect(() => {
    if (reduced) return;
    const onHome = () => useSite.getState().canvasMode === "home";
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !onHome() || !isBackground(e.target)) return;
      surges.current = [{ x: e.clientX, y: e.clientY, start: seconds() }, ...surges.current].slice(0, MAX_SURGES);
    };
    const key = (e: KeyboardEvent) => {
      if (!isDecodeKey(e) || !onHome() || !isBackground(e.target)) return;
      e.preventDefault();
      decodeStart.current = seconds();
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [reduced]);

  // In reduced motion the loop only runs on demand: repaint when the theme or mode changes.
  useEffect(() => {
    if (!reduced) return;
    return useSite.subscribe(() => invalidate());
  }, [reduced, invalidate]);

  useFrame((state, delta) => {
    const m = material.current;
    const { canvasMode, theme } = useSite.getState();
    const dt = Math.min(delta, 0.1);

    state.gl.getDrawingBufferSize(buffer);
    m.resolution.copy(buffer);
    m.cell.set(...cellSizePx(state.viewport.dpr));
    m.light = theme === "light" ? 1 : 0;
    m.bg.set(...THEME_BG[theme]);

    if (reduced) {
      m.time = STILL_TIME;
      m.pointer.set(0, 0);
      m.brightness = BRIGHTNESS[canvasMode];
    } else {
      const now = seconds();
      surges.current = surges.current.filter((s) => now - s.start < SURGE_LIFETIME);
      m.time += dt * surgeSpeed(surges.current.map((s) => now - s.start));
      // Inner pages ignore the pointer and let the field drift back to centre.
      easing.damp2(m.pointer, canvasMode === "home" ? state.pointer : CENTRE, 0.2, dt);
      easing.damp(m, "brightness", BRIGHTNESS[canvasMode], 0.2, dt);

      const dpr = state.viewport.dpr;
      m.surges.forEach((v, i) => {
        const s = surges.current[i];
        if (!s) return void v.set(0, 0, 0, 0);
        const kick = surgeKick(now - s.start);
        v.set(s.x * dpr, buffer.y - s.y * dpr, SURGE_PUNCH * kick, SURGE_FLARE * kick);
      });
      const decodeAge = now - decodeStart.current;
      m.decode = decodeStart.current >= 0 && decodeAge < DECODE_LIFETIME ? decodeAge : -1;
    }

    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return (
    <mesh scale={[viewport.width, viewport.height, 1]}>
      <planeGeometry />
      <waveAsciiMaterial ref={material} key={WaveAsciiMaterial.key} glyphs={glyphs} />
    </mesh>
  );
}

export default function Scene({ onReady }: { onReady: () => void }) {
  const reduced = useReducedMotion();
  const setWebglOk = useSite((s) => s.setWebglOk);
  // Sharp characters want real device pixels; drop toward 1 if the GPU struggles.
  const [maxDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 2));
  const [dpr, setDpr] = useState(maxDpr);

  return (
    <Canvas
      dpr={dpr}
      flat
      linear
      frameloop={reduced ? "demand" : "always"}
      // The canvas sits behind the page, so read the pointer from the whole document.
      eventSource={document.documentElement}
      eventPrefix="client"
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", () => setWebglOk(false));
      }}
      fallback={null}
      style={{ position: "absolute", inset: 0 }}
    >
      <PerformanceMonitor
        onDecline={() => setDpr((d) => Math.max(1, d - 0.25))}
        onIncline={() => setDpr((d) => Math.min(maxDpr, d + 0.25))}
      />
      <AsciiPlane reduced={reduced} onReady={onReady} />
    </Canvas>
  );
}
