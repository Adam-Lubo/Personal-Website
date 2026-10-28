"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useSite } from "@/lib/store";
import styles from "./PaintCanvas.module.css";

const Scene = dynamic(() => import("./Scene"), { ssr: false });

/** The one site-wide canvas. A painted poster shows until the first frame is ready. */
export function PaintCanvas() {
  const mode = useSite((s) => s.canvasMode);
  const webglOk = useSite((s) => s.webglOk);
  const [ready, setReady] = useState(false);

  return (
    <div className={styles.root} data-mode={mode} aria-hidden="true">
      <div className={styles.poster} />
      {webglOk && (
        <div className={styles.canvas} data-ready={ready}>
          <Scene onReady={() => setReady(true)} />
        </div>
      )}
      <div className={styles.dim} />
    </div>
  );
}
