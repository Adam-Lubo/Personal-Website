import { create } from "zustand";
import type { Theme } from "./theme";

export type CanvasMode = "home" | "backdrop";

interface SiteState {
  canvasMode: CanvasMode;
  /** Mirrors <html data-theme>, which the boot script sets before paint. */
  theme: Theme;
  /** The grid paper covers the whole screen, so the jellies beneath can stop drawing. */
  backdropCovered: boolean;
  setCanvasMode: (mode: CanvasMode) => void;
  setTheme: (theme: Theme) => void;
  setBackdropCovered: (covered: boolean) => void;
}

export const useSite = create<SiteState>((set) => ({
  canvasMode: "home",
  theme: "dark",
  backdropCovered: false,
  setCanvasMode: (canvasMode) => set({ canvasMode }),
  setTheme: (theme) => set({ theme }),
  setBackdropCovered: (backdropCovered) => set({ backdropCovered }),
}));
