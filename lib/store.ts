import { create } from "zustand";
import type { Theme } from "./theme";

export type CanvasMode = "home" | "backdrop";

interface SiteState {
  /**
   * Whether the page shows the jellies or the grid paper; null until the first page sets it, so the
   * page someone arrives on is told apart from a later page change.
   */
  canvasMode: CanvasMode | null;
  /** Mirrors <html data-theme>, which the boot script sets before paint. */
  theme: Theme;
  /** The grid paper covers the whole screen, so the jellies beneath can stop drawing. */
  backdropCovered: boolean;
  setCanvasMode: (mode: CanvasMode) => void;
  setTheme: (theme: Theme) => void;
  setBackdropCovered: (covered: boolean) => void;
}

export const useSite = create<SiteState>((set) => ({
  canvasMode: null,
  theme: "dark",
  backdropCovered: false,
  setCanvasMode: (canvasMode) => set({ canvasMode }),
  setTheme: (theme) => set({ theme }),
  setBackdropCovered: (backdropCovered) => set({ backdropCovered }),
}));
