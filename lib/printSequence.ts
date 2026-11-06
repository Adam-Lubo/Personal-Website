// Plays a page's print-in steps (typed commands, printed blocks) strictly in page order, however the
// page is scrolled while they run. Each step has a scheduled time, `at`; the gaps between those times
// pace the steps that are on screen. A step below the screen holds the rest back until it's scrolled
// to, then starts shortly after. Steps scrolled past before their turn start at once, unseen, so
// whatever is on screen doesn't wait for them.

/** How soon a step starts once scrolled to, or after steps skipped above it. */
export const SCROLLED_TO_LEAD = 80;

export type Place = "above" | "in" | "below";

export type Step = {
  /** Scheduled start in ms; steps play in this order. */
  at: number;
  started: boolean;
  /** When the step came on screen while waiting its turn. */
  seenAt: number | null;
};

/** The step that started last. */
export type Pace = { lastStart: number; lastAt: number; lastSkipped: boolean };

export const startPace = (): Pace => ({ lastStart: 0, lastAt: 0, lastSkipped: false });

/**
 * Starts every step that's due at `now` (ms since the sequence began), in order. `steps` must be
 * sorted by `at`. Returns when to check again, or null to wait for a scroll (or for nothing: all done).
 */
export function advance(
  steps: Step[],
  pace: Pace,
  now: number,
  place: (step: Step) => Place,
  start: (step: Step) => void,
): number | null {
  const begin = (step: Step, skipped: boolean) => {
    step.started = true;
    pace.lastStart = now;
    pace.lastAt = step.at;
    pace.lastSkipped = skipped;
    start(step);
  };

  for (const step of steps) {
    if (step.started) continue;
    const where = place(step);
    if (where === "below") {
      step.seenAt = null;
      return null;
    }
    if (where === "above") {
      begin(step, true);
      continue;
    }
    step.seenAt ??= now;
    const gap = step.at - pace.lastAt;
    const due = Math.max(
      pace.lastStart + (pace.lastSkipped ? Math.min(gap, SCROLLED_TO_LEAD) : gap),
      step.seenAt + SCROLLED_TO_LEAD,
    );
    if (now < due) return due;
    begin(step, false);
  }
  return null;
}

export type PrintSequence = {
  /** Adds an element's step; `start` runs once when it's due. Returns a function that removes it. */
  add(el: Element, at: number, start: () => void): () => void;
  /** Plays the steps added so far and any added later. Returns a function that stops it. */
  run(): () => void;
};

/** Runs `advance` against the page: on mount, on each scroll or resize, and when a step falls due. */
export function createPrintSequence(): PrintSequence {
  type Entry = Step & { el: Element; start: () => void };
  const entries: Entry[] = [];
  let pace = startPace();
  let origin = 0;
  let running = false;
  let listening = false;
  let timer = 0;
  let frame = 0;

  const place = (step: Step): Place => {
    const r = (step as Entry).el.getBoundingClientRect();
    return r.bottom <= 0 ? "above" : r.top >= window.innerHeight ? "below" : "in";
  };

  const listen = (on: boolean) => {
    if (on === listening) return;
    listening = on;
    const method = on ? "addEventListener" : "removeEventListener";
    window[method]("scroll", schedule, { passive: true });
    window[method]("resize", schedule);
  };

  function check() {
    frame = 0;
    clearTimeout(timer);
    if (!running) return;
    entries.sort((a, b) => a.at - b.at);
    const now = performance.now() - origin;
    const wake = advance(entries, pace, now, place, (step) => (step as Entry).start());
    if (wake !== null) timer = window.setTimeout(check, wake - now);
    listen(entries.some((e) => !e.started));
  }

  function schedule() {
    frame ||= requestAnimationFrame(check);
  }

  return {
    add(el, at, start) {
      const entry: Entry = { el, at, start, started: false, seenAt: null };
      entries.push(entry);
      if (running) schedule();
      return () => {
        entries.splice(entries.indexOf(entry), 1);
        if (running) schedule();
      };
    },
    run() {
      running = true;
      origin = performance.now();
      pace = startPace();
      for (const e of entries) {
        e.started = false;
        e.seenAt = null;
      }
      check();
      return () => {
        running = false;
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        frame = 0;
        listen(false);
      };
    },
  };
}
