import { EDUCATION } from "@/lib/experience";
import styles from "./Education.module.css";

/** School and degree, then labelled rows: expected graduation, honors, awards. */
export function Education() {
  return (
    <div>
      <p className={styles.school}>{EDUCATION.school}</p>
      <p className={styles.muted}>{EDUCATION.degree}</p>
      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt>graduation</dt>
          <dd>
            {EDUCATION.graduation} <span className={styles.muted}>(expected)</span>
          </dd>
        </div>
        {EDUCATION.facts.map(({ label, value }) => (
          <div key={label} className={styles.fact}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
