"use client";

import { useReducedMotion } from "@/lib/useReducedMotion";
import styles from "./Hint.module.css";

/**
 * A faint note in the corner opposite "credits" that the background reacts to clicks and space.
 * Hidden with reduced motion, since the effects are off then.
 */
export function Hint() {
  const reduced = useReducedMotion();
  if (reduced) return null;

  return (
    <p className={styles.hint} aria-hidden="true">
      <span className={styles.fine}>
        click or press <kbd className={styles.key}>space</kbd>
      </span>
      <span className={styles.coarse}>tap the background</span>
    </p>
  );
}
