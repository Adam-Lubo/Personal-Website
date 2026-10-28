"use client";

import { useEffect } from "react";
import { toCss } from "@/lib/color";
import { CSS_TOKENS } from "@/lib/light-boot";
import { lightKeyAt, paletteAt, paletteFor } from "@/lib/light";
import { useSite } from "@/lib/store";

/** Keeps the store's palette and the page's CSS colour tokens in step with the clock. */
export function LightDriver() {
  const override = useSite((s) => s.lightOverride);
  const setLight = useSite((s) => s.setLight);

  useEffect(() => {
    const apply = () => {
      const now = new Date();
      const key = override ?? lightKeyAt(now);
      const palette = override ? paletteFor(override) : paletteAt(now);
      setLight(key, palette);
      const root = document.documentElement;
      // DOM tokens always use the nearest keyframe so text never goes grey-on-grey.
      const tokens = paletteFor(key);
      for (const t of CSS_TOKENS) root.style.setProperty(`--${t}`, toCss(tokens[t]));
      root.dataset.light = key;
    };
    apply();
    if (override) return;
    const id = setInterval(apply, 60_000);
    return () => clearInterval(id);
  }, [override, setLight]);

  return null;
}
