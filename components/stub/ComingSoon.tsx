import { CanvasMode } from "@/components/canvas/useCanvasMode";
import { Panel } from "@/components/panel/Panel";
import styles from "./ComingSoon.module.css";

/** Temporary page body while the real page is being built. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <CanvasMode mode="backdrop" />
      <Panel label={`~/adam/${title}`}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.note}>coming soon.</p>
      </Panel>
    </>
  );
}
