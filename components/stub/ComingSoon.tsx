import { CanvasMode } from "@/components/canvas/useCanvasMode";
import styles from "./ComingSoon.module.css";

/** Temporary page body while the real page is being built. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <section className={styles.root}>
      <CanvasMode mode="backdrop" />
      <h1>{title}</h1>
      <p>still drying on the easel.</p>
    </section>
  );
}
