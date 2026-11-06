import type { Metadata } from "next";
import { CanvasMode } from "@/components/canvas/useCanvasMode";
import { Education, EDUCATION_LINES } from "@/components/experience/Education";
import { PrintSequence } from "@/components/experience/PrintSequence";
import { Timeline } from "@/components/experience/Timeline";
import { TypedLine } from "@/components/home/TypedLine";
import { Panel } from "@/components/panel/Panel";
import { COMMAND_SPEED, experienceTiming } from "@/lib/experienceTiming";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "experience · Adam Lubomirski",
};

const EDU_COMMAND = "$ cat education.txt";
const LOG_COMMAND = "$ git log --graph";
// Each command types after the output before it, and each prints its own output once it has typed.
// PrintSequence keeps that order however the page is scrolled meanwhile.
const AT = experienceTiming(EDU_COMMAND, LOG_COMMAND, EDUCATION_LINES);

export default function Experience() {
  return (
    <>
      <CanvasMode mode="backdrop" />
      <Panel label="~/adam/experience">
        <h1 className={styles.title}>experience</h1>
        <ul className={styles.links}>
          <li>
            <a href="https://github.com/Adam-Lubo">github</a>
          </li>
          <li>
            <a href="https://linkedin.com/in/adamlubomirski">linkedin</a>
          </li>
        </ul>

        <PrintSequence>
          <div className={styles.command}>
            <TypedLine text={EDU_COMMAND} delay={AT.eduCommandAt} speed={COMMAND_SPEED} cursor="while-typing" />
          </div>
          <Education printAt={AT.eduAt} />

          <div className={styles.command}>
            <TypedLine text={LOG_COMMAND} delay={AT.logCommandAt} speed={COMMAND_SPEED} cursor="while-typing" />
          </div>
          <Timeline printFrom={AT.rowsAt} />
        </PrintSequence>
      </Panel>
    </>
  );
}
