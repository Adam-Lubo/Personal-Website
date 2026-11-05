"use client";

import { type RefObject, useEffect, useState } from "react";

/** Wait before starting an element that was scrolled to after load. */
const SCROLLED_TO_DELAY_MS = 80;

/**
 * Turns true once, `delay` ms after mounting. With `inView`, it waits until the element is on screen:
 * `delay` then applies only to elements visible at load, so a stack of them can be staggered, and
 * elements scrolled to later start almost at once.
 */
export function useStartAt(ref: RefObject<Element | null>, delay: number, inView = false) {
  const [started, setStarted] = useState(false);

  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const start = () => setStarted(true);

    if (!inView) {
      id = setTimeout(start, delay);
      return () => clearTimeout(id);
    }

    const el = ref.current;
    if (!el) return;
    // The observer's first report is the element's state at load, however late a busy page delivers it.
    let first = true;
    const io = new IntersectionObserver(([entry]) => {
      const atLoad = first;
      first = false;
      if (!entry.isIntersecting) return;
      io.disconnect();
      id = setTimeout(start, atLoad ? delay : SCROLLED_TO_DELAY_MS);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(id);
    };
  }, [ref, delay, inView]);

  return started;
}
