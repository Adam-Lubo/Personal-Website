"use client";

import { createContext, type RefObject, useContext, useEffect, useState } from "react";
import type { PrintSequence } from "./printSequence";

/** Set by a PrintSequence provider; elements under it start in page order (see lib/printSequence). */
export const PrintSequenceContext = createContext<PrintSequence | null>(null);

/**
 * Turns true once. Inside a PrintSequence, `delay` is the element's place in the page's schedule and it
 * starts in turn, as it's scrolled to. Outside one, it starts `delay` ms after mounting.
 */
export function useStartAt(ref: RefObject<Element | null>, delay: number) {
  const sequence = useContext(PrintSequenceContext);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const start = () => setStarted(true);
    if (!sequence) {
      const id = setTimeout(start, delay);
      return () => clearTimeout(id);
    }
    const el = ref.current;
    return el ? sequence.add(el, delay, start) : undefined;
  }, [ref, delay, sequence]);

  return started;
}
