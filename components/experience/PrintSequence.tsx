"use client";

import { type ReactNode, useEffect, useState } from "react";
import { createPrintSequence } from "@/lib/printSequence";
import { PrintSequenceContext } from "@/lib/useStartAt";

/**
 * Typed lines and printed blocks under this play strictly in page order, each in its turn as it's
 * scrolled to, so scrolling while they run can't print a later one before an earlier one.
 */
export function PrintSequence({ children }: { children: ReactNode }) {
  const [sequence] = useState(createPrintSequence);
  // Children add their steps in their own effects, which run before this one.
  useEffect(() => sequence.run(), [sequence]);
  return <PrintSequenceContext value={sequence}>{children}</PrintSequenceContext>;
}
