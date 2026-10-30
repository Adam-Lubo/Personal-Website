import { create } from "zustand";
import type { Theme } from "./theme";

export type CanvasMode = "home" | "backdrop";

interface SiteState {
  canvasMode: CanvasMode;
  /** Mirrors <html data-theme>, which the boot script sets before paint. */
  theme: Theme;
  webglOk: boolean;
  /** The grid paper covers the whole screen, so the wave beneath can stop rendering. */
  waveCovered: boolean;
  setCanvasMode: (mode: CanvasMode) => void;
  setTheme: (theme: Theme) => void;
  setWebglOk: (ok: boolean) => void;
  setWaveCovered: (covered: boolean) => void;
}

export const useSite = create<SiteState>((set) => ({
  canvasMode: "home",
  theme: "dark",
  webglOk: true,
  waveCovered: false,
  setCanvasMode: (canvasMode) => set({ canvasMode }),
  setTheme: (theme) => set({ theme }),
  setWebglOk: (webglOk) => set({ webglOk }),
  setWaveCovered: (waveCovered) => set({ waveCovered }),
}));
