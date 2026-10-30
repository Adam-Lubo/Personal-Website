"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useSite } from "@/lib/store";
import styles from "./AsciiCanvas.module.css";
import { GridPaper } from "./GridPaper";

const Scene = dynamic(() => import("./Scene"), { ssr: false });

/**
 * The one site-wide canvas, with the grid paper for inner pages on top. The wave fades in on its first
 * frame; without WebGL the page background shows instead, and inner pages still get their paper.
 */
export function AsciiCanvas() {
  const webglOk = useSite((s) => s.webglOk);
  const [ready, setReady] = useState(false);

  return (
    <div className={styles.root} aria-hidden="true">
      {webglOk && (
        <div className={styles.canvas} data-ready={ready}>
          <Scene onReady={() => setReady(true)} />
        </div>
      )}
      <GridPaper />
    </div>
  );
}
