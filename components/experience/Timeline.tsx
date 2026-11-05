import type { CSSProperties } from "react";
import { range, ROLES } from "@/lib/experience";
import { BAR_DELAY, BAR_GROW, ROW_GAP, ROW_LINE_GAP } from "@/lib/experienceTiming";
import { PrintIn } from "./PrintIn";
import styles from "./Timeline.module.css";

/** More bars than any row is tall; CSS clips them to the row. */
const BARS = "│\n".repeat(60);

const TIMING = {
  "--line-gap": `${ROW_LINE_GAP}ms`,
  "--bar-delay": `${BAR_DELAY}ms`,
  "--bar-grow": `${BAR_GROW}ms`,
} as CSSProperties;

const line = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * Roles as a `git log --graph`-style timeline: the year, a rail of box-drawing bars, then the role.
 * Ongoing roles get a pulsing ●, past ones a ○. From `printFrom` ms the roles print one by one: the
 * node pops in, the lines print, and the rail grows down to the next role, which starts as it arrives.
 */
export function Timeline({ printFrom = 0 }: { printFrom?: number }) {
  return (
    <ol className={styles.timeline} style={TIMING}>
      {ROLES.map((role, i) => {
        const year = role.from.slice(0, 4);
        const firstOfYear = i === 0 || ROLES[i - 1].from.slice(0, 4) !== year;
        const ongoing = !role.to;
        return (
          <PrintIn as="li" key={role.slug} delay={printFrom + i * ROW_GAP} className={styles.row}>
            <span className={`${styles.year} ${styles.line}`} style={line(0)}>
              {firstOfYear ? year : ""}
            </span>
            <span className={styles.rail} aria-hidden="true">
              <span className={styles.node}>
                <span className={ongoing ? styles.live : undefined}>{ongoing ? "●" : "○"}</span>
              </span>
              {i < ROLES.length - 1 && <span className={styles.bars}>{BARS}</span>}
            </span>
            <div className={styles.body}>
              <div className={`${styles.head} ${styles.line}`} style={line(0)}>
                <p className={styles.org}>{role.org}</p>
                <span className={styles.date}>{range(role)}</span>
              </div>
              <p className={`${styles.muted} ${styles.line}`} style={line(1)}>
                {role.title} · {role.place}
              </p>
              <p className={`${styles.summary} ${styles.line}`} style={line(2)}>
                {role.summary}
              </p>
            </div>
          </PrintIn>
        );
      })}
    </ol>
  );
}
