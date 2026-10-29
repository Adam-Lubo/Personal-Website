"use client";

import { useEffect } from "react";
import { useSite, type CanvasMode } from "@/lib/store";

/** Pages call this to choose the full ASCII field or the dim backdrop. */
export function useCanvasMode(mode: CanvasMode) {
  const setCanvasMode = useSite((s) => s.setCanvasMode);
  useEffect(() => setCanvasMode(mode), [mode, setCanvasMode]);
}

export function CanvasMode({ mode }: { mode: CanvasMode }) {
  useCanvasMode(mode);
  return null;
}
