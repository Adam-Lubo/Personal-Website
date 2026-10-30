"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/useReducedMotion";
import styles from "./TypedLine.module.css";

/** A line on screen within this long of mounting counts as visible at load. */
const AT_LOAD_MS = 400;
/** Wait before typing a line that was scrolled to after load. */
const SCROLLED_TO_DELAY_MS = 80;

/**
 * Types its text out once. Full text is always available to assistive tech.
 * `cursor="stay"` leaves a blinking cursor; `"while-typing"` shows a solid one only while typing.
 * With `startInView`, typing waits until the line is on screen: `delay` then applies only to lines
 * visible at load, so a stack of them can be staggered, and lines scrolled to later start almost at once.
 */
export function TypedLine({
  text,
  delay = 600,
  speed = 45,
  cursor = "stay",
  startInView = false,
}: {
  text: string;
  delay?: number;
  speed?: number;
  cursor?: "stay" | "while-typing";
  startInView?: boolean;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  const [typed, setTyped] = useState(0);
  const shown = reduced ? text.length : typed;
  const showCursor = cursor === "stay" || (shown > 0 && shown < text.length);

  useEffect(() => {
    if (reduced) return;
    let i = 0;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += 1;
      setTyped(i);
      if (i < text.length) id = setTimeout(tick, speed + (text[i - 1] === "," ? speed * 6 : 0));
    };

    if (!startInView) {
      id = setTimeout(tick, delay);
      return () => clearTimeout(id);
    }

    const el = ref.current;
    if (!el) return;
    const mountedAt = performance.now();
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      id = setTimeout(tick, performance.now() - mountedAt < AT_LOAD_MS ? delay : SCROLLED_TO_DELAY_MS);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(id);
    };
  }, [text, delay, speed, reduced, startInView]);

  return (
    <p ref={ref} className={styles.line}>
      <span className={styles.sr}>{text}</span>
      <span aria-hidden="true">
        {text.slice(0, shown)}
        {showCursor && <span className={cursor === "stay" ? styles.cursor : `${styles.cursor} ${styles.solid}`} />}
        <span className={styles.ghost}>{text.slice(shown)}</span>
      </span>
    </p>
  );
}
