import type { ReactNode } from "react";
import styles from "./Panel.module.css";

/**
 * The terminal-style box page text sits in, so it stays readable over the background.
 * `home` floats left of centre; `page` is a wider, centred column that scrolls with the page.
 */
export function Panel({
  label,
  variant = "page",
  children,
}: {
  label: string;
  variant?: "home" | "page";
  children: ReactNode;
}) {
  return (
    // The jellies fade as they drift under the home panel.
    <section className={`${styles.panel} ${styles[variant]}`} data-jelly-dim={variant === "home" ? "" : undefined}>
      <p className={styles.label} aria-hidden="true">
        {label}
      </p>
      {children}
    </section>
  );
}
