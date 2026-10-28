"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/lib/useReducedMotion";
import styles from "./TypedLine.module.css";

/** Types its text out once, then leaves a blinking cursor. Full text is always available to assistive tech. */
export function TypedLine({ text, delay = 600, speed = 45 }: { text: string; delay?: number; speed?: number }) {
  const reduced = useReducedMotion();
  const [typed, setTyped] = useState(0);
  const shown = reduced ? text.length : typed;

  useEffect(() => {
    if (reduced) return;
    let i = 0;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += 1;
      setTyped(i);
      if (i < text.length) id = setTimeout(tick, speed + (text[i - 1] === "," ? speed * 6 : 0));
    };
    id = setTimeout(tick, delay);
    return () => clearTimeout(id);
  }, [text, delay, speed, reduced]);

  return (
    <p className={styles.line}>
      <span className={styles.sr}>{text}</span>
      <span aria-hidden="true">
        {text.slice(0, shown)}
        <span className={styles.cursor} />
        <span className={styles.ghost}>{text.slice(shown)}</span>
      </span>
    </p>
  );
}
