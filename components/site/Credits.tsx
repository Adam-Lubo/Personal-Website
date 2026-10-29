import styles from "./Credits.module.css";

/** Where the animation and the look come from. Full sources are in the README. */
export function Credits() {
  return (
    <p className={styles.credits}>
      shader: <a href="https://www.youtube.com/watch?v=f4s1h2YETNY">kishimisu</a> via{" "}
      <a href="https://github.com/pmndrs/examples/tree/main/examples/shader-hmr">pmndrs</a> · inspired by{" "}
      <a href="https://github.com/Dao-Ho/portfolio">daoho.dev</a> &amp;{" "}
      <a href="https://github.com/stackedlol/ascii-sharks">ascii-sharks</a>
    </p>
  );
}
