import { create } from "zustand";
import { paletteFor, type LightKey, type Palette } from "./light";

export type CanvasMode = "pond" | "backdrop";

/** A screen rectangle in CSS pixels: x, y, width, height. */
export type Rect = [number, number, number, number];

interface SiteState {
  canvasMode: CanvasMode;
  /** null = follow the visitor's clock. */
  lightOverride: LightKey | null;
  /** The palette the canvas eases towards. */
  palette: Palette;
  lightKey: LightKey;
  /** Where page text sits, so the pond keeps that area calm. */
  calmRect: Rect | null;
  webglOk: boolean;
  setCanvasMode: (mode: CanvasMode) => void;
  setLightOverride: (key: LightKey | null) => void;
  setLight: (key: LightKey, palette: Palette) => void;
  setCalmRect: (rect: Rect | null) => void;
  setWebglOk: (ok: boolean) => void;
}

export const useSite = create<SiteState>((set) => ({
  canvasMode: "pond",
  lightOverride: null,
  palette: paletteFor("noon"),
  lightKey: "noon",
  calmRect: null,
  webglOk: true,
  setCanvasMode: (canvasMode) => set({ canvasMode }),
  setLightOverride: (lightOverride) => set({ lightOverride }),
  setLight: (lightKey, palette) => set({ lightKey, palette }),
  setCalmRect: (calmRect) => set({ calmRect }),
  setWebglOk: (webglOk) => set({ webglOk }),
}));
