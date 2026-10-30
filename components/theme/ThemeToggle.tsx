"use client";

import { useEffect } from "react";
import { useSite } from "@/lib/store";
import { isTheme, STORAGE_KEY } from "@/lib/theme";
import styles from "./ThemeToggle.module.css";

/**
 * Flips dark ↔ light and remembers the choice. The icon is a half-filled circle that turns half a turn
 * with each flip; its angle follows <html data-theme> in CSS, so it never flickers.
 */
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
      <svg className={styles.icon} viewBox="0 0 12 12" aria-hidden="true">
        <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <path d="M6 1a5 5 0 0 1 0 10z" fill="currentColor" />
      </svg>
    </button>
  );
}
