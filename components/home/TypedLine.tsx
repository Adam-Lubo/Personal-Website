"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { useStartAt } from "@/lib/useStartAt";
import styles from "./TypedLine.module.css";

/**
 * Types its text out once. Full text is always available to assistive tech.
 * `cursor="stay"` leaves a blinking cursor; `"while-typing"` shows a solid one only while typing.
 * With `startInView`, typing waits until the line is on screen (see useStartAt).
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
  const started = useStartAt(ref, delay, startInView);
  const [typed, setTyped] = useState(0);
  const shown = reduced ? text.length : typed;
  const showCursor = cursor === "stay" || (shown > 0 && shown < text.length);

  useEffect(() => {
    if (reduced || !started) return;
    let i = 0;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += 1;
      setTyped(i);
      if (i < text.length) id = setTimeout(tick, speed + (text[i - 1] === "," ? speed * 6 : 0));
    };
    id = setTimeout(tick, 0);
    return () => clearTimeout(id);
  }, [text, speed, reduced, started]);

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
