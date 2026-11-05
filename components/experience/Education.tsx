import type { CSSProperties } from "react";
import { EDUCATION } from "@/lib/experience";
import { EDU_LINE_GAP } from "@/lib/experienceTiming";
import { PrintIn } from "./PrintIn";
import styles from "./Education.module.css";

/** Printed lines: school, degree, graduation, then one per fact. */
export const EDUCATION_LINES = 3 + EDUCATION.facts.length;

const line = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * School and degree, then labelled rows: expected graduation, honors, awards.
 * From `printAt` ms the lines print one at a time, like command output.
 */
export function Education({ printAt = 0 }: { printAt?: number }) {
  return (
    <PrintIn delay={printAt} className={styles.education} style={{ "--gap": `${EDU_LINE_GAP}ms` } as CSSProperties}>
      <p className={`${styles.school} ${styles.line}`} style={line(0)}>
        {EDUCATION.school}
      </p>
      <p className={`${styles.muted} ${styles.line}`} style={line(1)}>
        {EDUCATION.degree}
      </p>
      <dl className={styles.facts}>
        <div className={`${styles.fact} ${styles.line}`} style={line(2)}>
          <dt>graduation</dt>
          <dd>
            {EDUCATION.graduation} <span className={styles.muted}>(expected)</span>
          </dd>
        </div>
        {EDUCATION.facts.map(({ label, value }, i) => (
          <div key={label} className={`${styles.fact} ${styles.line}`} style={line(3 + i)}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </PrintIn>
  );
}
