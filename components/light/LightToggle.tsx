"use client";

import { LIGHT_KEYS } from "@/lib/light";
import { useSite } from "@/lib/store";
import styles from "./LightToggle.module.css";

/** Cycles auto → dawn → … → night → auto. */
export function LightToggle() {
  const override = useSite((s) => s.lightOverride);
  const lightKey = useSite((s) => s.lightKey);
  const setOverride = useSite((s) => s.setLightOverride);

  const next = () => {
    if (override === null) return setOverride(LIGHT_KEYS[0]);
    const i = LIGHT_KEYS.indexOf(override);
    setOverride(i === LIGHT_KEYS.length - 1 ? null : LIGHT_KEYS[i + 1]);
  };

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={next}
      aria-label={`Light: ${override ? lightKey : `following your clock (${lightKey})`}. Change time of day.`}
    >
      <span aria-hidden className={styles.sun} />
      <span aria-live="polite">{override ? lightKey : `${lightKey} · auto`}</span>
    </button>
  );
}
