import { CanvasMode } from "@/components/canvas/useCanvasMode";
import { CalmArea } from "@/components/home/CalmArea";
import { LightCaption } from "@/components/home/LightCaption";
import { TypedLine } from "@/components/home/TypedLine";
import styles from "./page.module.css";

// PLACEHOLDER copy: swap in your own tagline, bio and links.
const TAGLINE = "the light never holds still,\nso neither do I.";

export default function Home() {
  return (
    <>
      <CanvasMode mode="pond" />
      <h1 className={styles.srOnly}>Adam Lubomirski</h1>
      <CalmArea className={styles.intro}>
        <div className={styles.tagline}>
          <TypedLine text={TAGLINE} />
        </div>
        <div className={styles.bio}>
          <p className={styles.hello}>Hi, I&rsquo;m Adam.</p>
          <p>Student and software engineer at UMass Amherst. I build things for the web.</p>
          <p>Currently: building this pond.</p>
        </div>
        <ul className={styles.links}>
          <li><a href="https://github.com/Adam-Lubo">github</a></li>
          <li><a href="#" aria-disabled="true">linkedin</a></li>
          <li><a href="#" aria-disabled="true">résumé</a></li>
        </ul>
      </CalmArea>
      <LightCaption className={styles.caption} />
      <p className={styles.hint} aria-hidden="true">move to ripple · click to plant a lily</p>
    </>
  );
}
