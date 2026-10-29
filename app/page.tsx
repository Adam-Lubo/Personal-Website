import { CanvasMode } from "@/components/canvas/useCanvasMode";
import { TypedLine } from "@/components/home/TypedLine";
import { Panel } from "@/components/panel/Panel";
import styles from "./page.module.css";

// PLACEHOLDER copy: swap in your own tagline, bio and links.
//const TAGLINE = "the light never holds still,\nso neither do I.";

export default function Home() {
  return (
    <>
      <CanvasMode mode="home" />
      <h1 className={styles.srOnly}>Adam Lubomirski</h1>
      <Panel label="~/adam" variant="home">
        {/* <div className={styles.tagline}>
          <TypedLine text={TAGLINE} />
        </div> */}
        <p>Hi, I&rsquo;m Adam Lubomirski.</p>
        <p>CS @ UMass Amherst.</p>
        <p>I work at the intersection of research, engineering, and startups. Basically, wherever interesting problems can be solved with AI.</p>
        <ul className={styles.links}>
          <li><a href="https://github.com/Adam-Lubo">github</a></li>
          <li><a href="https://linkedin.com/in/adamlubomirski">linkedin</a></li>
        </ul>
      </Panel>
    </>
  );
}
