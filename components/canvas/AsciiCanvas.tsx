"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import styles from "./AsciiCanvas.module.css";
import { GridPaper } from "./GridPaper";

const JellyCanvas = dynamic(() => import("./jelly/JellyCanvas"), { ssr: false });

/**
 * The one site-wide background: the moon jellies, with the grid paper for inner pages on top. The
 * jellies fade in on their first frame; if the browser can't draw them, the page background shows
 * instead, and inner pages still get their paper.
 */
export function AsciiCanvas() {
  const [available, setAvailable] = useState(true);
  const [ready, setReady] = useState(false);

  return (
    <div className={styles.root} aria-hidden="true">
      {available && (
        <div className={styles.canvas} data-ready={ready}>
          <JellyCanvas onReady={() => setReady(true)} onUnavailable={() => setAvailable(false)} />
        </div>
      )}
      <GridPaper />
    </div>
  );
}
