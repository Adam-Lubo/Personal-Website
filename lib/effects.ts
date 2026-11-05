// Background interactions. On the home page a click sends a ring through the jellies' water from that
// spot and space sends one from the centre (see lib/jelly/world.ts); on inner pages both sweep the grid
// paper (see paper.ts). These decide which events count. Pure: no React, no DOM.

/** A plain, fresh press of space: not held down, no modifier keys. */
export function isDecodeKey(e: {
  code: string;
  repeat: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): boolean {
  return e.code === "Space" && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
}

/**
 * Whether an event came from the bare page around the panel (the document, the body or <main>),
 * so effects never fire from text, links or controls.
 */
export function isBackground(target: unknown, doc: { documentElement: unknown; body: unknown }): boolean {
  return target === doc.documentElement || target === doc.body || (target as { id?: unknown } | null)?.id === "content";
}
