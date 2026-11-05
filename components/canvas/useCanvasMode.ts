"use client";

import { useLayoutEffect } from "react";
import { useSite, type CanvasMode } from "@/lib/store";

/**
 * Pages call this to choose the jellies or the grid paper. It runs before the new page is first drawn,
 * so a page change can hide the new page's text until the wave has passed it (see GridPaper).
 */
export function useCanvasMode(mode: CanvasMode) {
  const setCanvasMode = useSite((s) => s.setCanvasMode);
  useLayoutEffect(() => setCanvasMode(mode), [mode, setCanvasMode]);
}

export function CanvasMode({ mode }: { mode: CanvasMode }) {
  useCanvasMode(mode);
  return null;
}
