"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useSite } from "@/lib/store";
import styles from "./AsciiCanvas.module.css";

const Scene = dynamic(() => import("./Scene"), { ssr: false });

/** The one site-wide canvas. It fades in on its first frame; without WebGL the page background shows instead. */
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
    </div>
  );
}
