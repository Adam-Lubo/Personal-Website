import { TypedLine } from "@/components/home/TypedLine";
import { range, ROLES } from "@/lib/experience";
import styles from "./Timeline.module.css";

/** ms per character for the one-liners, and the gap between their starts. */
const LINE_SPEED = 18;
const LINE_STAGGER = 220;

/** More bars than any row is tall; CSS clips them to the row. */
const BARS = "│\n".repeat(60);

/**
 * Roles as a `git log --graph`-style timeline: the year, a rail of box-drawing bars, then the role.
 * Ongoing roles get a pulsing ●, past ones a ○. The one-liners type in from `typeFrom` ms, staggered.
 */
export function Timeline({ typeFrom = 0 }: { typeFrom?: number }) {
  return (
    <ol className={styles.timeline}>
      {ROLES.map((role, i) => {
        const year = role.from.slice(0, 4);
        const firstOfYear = i === 0 || ROLES[i - 1].from.slice(0, 4) !== year;
        const ongoing = !role.to;
        return (
          <li key={role.slug} className={styles.row}>
            <span className={styles.year}>{firstOfYear ? year : ""}</span>
            <span className={styles.rail} aria-hidden="true">
              <span className={ongoing ? styles.live : undefined}>{ongoing ? "●" : "○"}</span>
              {i < ROLES.length - 1 && <span className={styles.bars}>{BARS}</span>}
            </span>
            <div className={styles.body}>
              <div className={styles.head}>
                <p className={styles.org}>{role.org}</p>
                <span className={styles.date}>{range(role)}</span>
              </div>
              <p className={styles.muted}>
                {role.title} · {role.place}
              </p>
              <div className={styles.summary}>
                <TypedLine
                  text={role.summary}
                  delay={typeFrom + i * LINE_STAGGER}
                  speed={LINE_SPEED}
                  cursor="while-typing"
                  startInView
                />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
