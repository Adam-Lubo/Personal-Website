"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useSite } from "@/lib/store";

/** Wraps page text and tells the pond to keep the water calm behind it. */
export function CalmArea({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const setCalmRect = useSite((s) => s.setCalmRect);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setCalmRect([r.x, r.y, r.width, r.height]);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      setCalmRect(null);
    };
  }, [setCalmRect]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
