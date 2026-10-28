"use client";

import { useSite } from "@/lib/store";

const WORDS = {
  dawn: "dawn",
  morning: "morning",
  noon: "midday",
  afternoon: "afternoon",
  dusk: "dusk",
  night: "night",
} as const;

/** Tells the visitor the pond is painted in their own light. */
export function LightCaption({ className }: { className?: string }) {
  const key = useSite((s) => s.lightKey);
  const override = useSite((s) => s.lightOverride);
  return (
    <p className={className}>
      {override ? `painted in ${WORDS[key]} light` : `painted in your ${WORDS[key]} light`}
    </p>
  );
}
