"use client";

import { useEffect } from "react";
import { useSite } from "@/lib/store";
import { isTheme, STORAGE_KEY } from "@/lib/theme";
import styles from "./ThemeToggle.module.css";

/** Flips dark ↔ light and remembers the choice. The icon follows <html data-theme> in CSS, so it never flickers. */
export function ThemeToggle() {
  const theme = useSite((s) => s.theme);
  const setTheme = useSite((s) => s.setTheme);

  // The boot script already chose the theme before paint; adopt it once mounted.
  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (isTheme(current)) setTheme(current);
  }, [setTheme]);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
    setTheme(next);
  };

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={toggle}
      aria-pressed={theme === "light"}
      aria-label="Light theme"
      title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
    >
      <span aria-hidden="true" className={styles.sun}>
        ☼
      </span>
      <span aria-hidden="true" className={styles.moon}>
        ☾
      </span>
    </button>
  );
}
