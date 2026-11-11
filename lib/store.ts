import { create } from "zustand";
import type { Theme } from "./theme";

export type CanvasMode = "home" | "backdrop";

/** What can report that frames are coming too slowly: the jellies, or the grid paper's waves. */
export type SlowSource = "jellies" | "paper";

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
  /**
   * Frames are coming too slowly (from either source), so the background's costliest extras can be
   * dropped: the paper's wave renders at 1× without its glyphs and, during a page change, the jellies
   * skip their bloom.
   */
  struggling: boolean;
  /** Which sources say so; `struggling` is true while any of them does. */
  slowSources: Record<SlowSource, boolean>;
  /** A page change's wave is sweeping between the jellies and the paper. */
  pageWave: boolean;
  setCanvasMode: (mode: CanvasMode) => void;
  setTheme: (theme: Theme) => void;
  setBackdropCovered: (covered: boolean) => void;
  setStruggling: (source: SlowSource, slow: boolean) => void;
  setPageWave: (running: boolean) => void;
}

export const useSite = create<SiteState>((set) => ({
  canvasMode: null,
  theme: "dark",
  backdropCovered: false,
  struggling: false,
  slowSources: { jellies: false, paper: false },
  pageWave: false,
  setCanvasMode: (canvasMode) => set({ canvasMode }),
  setTheme: (theme) => set({ theme }),
  setBackdropCovered: (backdropCovered) => set({ backdropCovered }),
  setStruggling: (source, slow) =>
    set((s) => {
      if (s.slowSources[source] === slow) return s;
      const slowSources = { ...s.slowSources, [source]: slow };
      return { slowSources, struggling: slowSources.jellies || slowSources.paper };
    }),
  setPageWave: (pageWave) => set((s) => (s.pageWave === pageWave ? s : { pageWave })),
}));
