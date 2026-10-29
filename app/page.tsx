import { CanvasMode } from "@/components/canvas/useCanvasMode";
import { TypedLine } from "@/components/home/TypedLine";
import { Panel } from "@/components/panel/Panel";
import styles from "./page.module.css";

// PLACEHOLDER copy: swap in your own tagline, bio and links.
const TAGLINE = "the light never holds still,\nso neither do I.";

export default function Home() {
  return (
    <>
      <CanvasMode mode="home" />
      <h1 className={styles.srOnly}>Adam Lubomirski</h1>
      <Panel label="~/adam" variant="home">
        <div className={styles.tagline}>
          <TypedLine text={TAGLINE} />
        </div>
        <p>Hi, I&rsquo;m Adam.</p>
        <p>Student and software engineer at UMass Amherst. I build things for the web.</p>
        <ul className={styles.links}>
          <li><a href="https://github.com/Adam-Lubo">github</a></li>
          <li><a href="#" aria-disabled="true">linkedin</a></li>
          <li><a href="#" aria-disabled="true">résumé</a></li>
        </ul>
      </Panel>
    </>
  );
}
