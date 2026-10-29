"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./Credits.module.css";

/**
 * A tiny "credits" word in the corner. Hovering or focusing it shows where the animation
 * and the look come from; tapping toggles it on touch screens. Full sources are in the README.
 */
export function Credits() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // A tap or click anywhere else, or Escape, closes it again.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={root} className={styles.credits} data-open={open}>
      <div className={styles.reveal} id="credits-line">
        <p className={styles.line}>
          shader: <a href="https://www.youtube.com/watch?v=f4s1h2YETNY">kishimisu</a> via{" "}
          <a href="https://github.com/pmndrs/examples/tree/main/examples/shader-hmr">pmndrs</a> · inspired by{" "}
          <a href="https://github.com/Dao-Ho/portfolio">daoho.dev</a> &amp;{" "}
          <a href="https://github.com/stackedlol/ascii-sharks">ascii-sharks</a>
        </p>
      </div>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls="credits-line"
        onClick={() => setOpen((o) => !o)}
      >
        credits
      </button>
    </div>
  );
}
