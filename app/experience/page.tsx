import type { Metadata } from "next";
import { CanvasMode } from "@/components/canvas/useCanvasMode";
import { Education } from "@/components/experience/Education";
import { Timeline } from "@/components/experience/Timeline";
import { TypedLine } from "@/components/home/TypedLine";
import { Panel } from "@/components/panel/Panel";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "experience · Adam Lubomirski",
};

const EDU_COMMAND = "$ cat education.txt";
const LOG_COMMAND = "$ git log --graph";
const COMMAND_SPEED = 35;
// Each command types after the one before it, and the timeline's one-liners follow the second.
const EDU_AT = 150;
const LOG_AT = EDU_AT + EDU_COMMAND.length * COMMAND_SPEED + 250;
const LINES_AT = LOG_AT + LOG_COMMAND.length * COMMAND_SPEED + 200;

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

        <div className={styles.command}>
          <TypedLine text={EDU_COMMAND} delay={EDU_AT} speed={COMMAND_SPEED} cursor="while-typing" startInView />
        </div>
        <Education />

        <div className={styles.command}>
          <TypedLine text={LOG_COMMAND} delay={LOG_AT} speed={COMMAND_SPEED} cursor="while-typing" startInView />
        </div>
        <Timeline typeFrom={LINES_AT} />
      </Panel>
    </>
  );
}
