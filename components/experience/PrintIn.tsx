"use client";

import { type CSSProperties, type ReactNode, useRef } from "react";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { useStartAt } from "@/lib/useStartAt";

/**
 * A block that gets `data-shown` once its turn comes in the page's PrintSequence (see useStartAt), or
 * at once with reduced motion. It only flips the attribute: the consumer's CSS hides its lines until then and
 * staggers them in. Hidden lines stay in the page, so assistive tech reads them all along.
 */
export function PrintIn({
  as: Tag = "div",
  delay,
  className,
  style,
  children,
}: {
  as?: "div" | "li";
  delay: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement & HTMLLIElement>(null);
  const started = useStartAt(ref, delay);
  return (
    <Tag ref={ref} className={className} style={style} data-shown={reduced || started ? "" : undefined}>
      {children}
    </Tag>
  );
}
