import type { ReactNode } from "react";
import styles from "./Panel.module.css";

/**
 * The terminal-style box page text sits in, so it stays readable over the ASCII field.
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
    <section className={`${styles.panel} ${styles[variant]}`}>
      <p className={styles.label} aria-hidden="true">
        {label}
      </p>
      {children}
    </section>
  );
}
