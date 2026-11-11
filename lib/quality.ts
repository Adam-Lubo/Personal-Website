// Adaptive quality for the background canvases: judge recent frames as slow or with room to spare,
// and step quality down quickly but back up only slowly, so it settles rather than flapping. Pure: no
// DOM; the canvases feed it frame timings.

/** Frames are judged in windows at least this long, ms… */
export const WINDOW_MS = 500;
/** …and holding at least this many frames. */
const MIN_FRAMES = 5;
/** A gap this long between frames is a pause (a hidden tab, a stall), not a frame rate: it's skipped. */
export const GAP_MS = 250;
/** After a reset (the canvas starts drawing again), frames are ignored for this long while it warms up. */
export const WARMUP_MS = 500;
/** After a change of quality, frames are ignored for this long, so resizing the buffers isn't counted. */
const SETTLE_MS = 100;

/**
 * Slow: the median frame interval is above this (under ~36 fps), which catches a GPU that can't keep
 * up, since canvas drawing is rasterised after the script returns…
 */
export const SLOW_INTERVAL_MS = 28;
/** …or the median script time per frame is above this. */
export const SLOW_WORK_MS = 22;
/**
 * Room to spare: the median interval is under this (over 50 fps) and script time under the second.
 * A display capped at 30 fps never counts as having room, so it settles at the lowest quality.
 */
export const FAST_INTERVAL_MS = 20;
export const FAST_WORK_MS = 14;

/** Windows in a row with room to spare before a step back up (3 s)… */
export const UP_AFTER = 6;
/** …doubling, up to this, each time a step up is followed by a step down within RETRY_WINDOWS. */
const MAX_UP_AFTER = 96;
const RETRY_WINDOWS = 4;

export type Verdict = "slow" | "fast" | "steady";

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * A window of frames: their intervals (ms between frames) and script time (ms each). Medians, so a
 * one-off hitch (a page change rendering, a garbage collection) doesn't count as being slow.
 */
export function judge(intervals: number[], work: number[]): Verdict {
  if (!intervals.length) return "steady";
  const interval = median(intervals);
  const busy = work.length ? median(work) : 0;
  if (interval > SLOW_INTERVAL_MS || busy > SLOW_WORK_MS) return "slow";
  if (interval < FAST_INTERVAL_MS && busy < FAST_WORK_MS) return "fast";
  return "steady";
}

/** One rung of the jellies' quality ladder. */
export interface Quality {
  dpr: number;
  bloomLevels: number;
}

/** Pixel density drops by this much per step. */
const DPR_STEP = 0.5;

/**
 * The jellies' quality, best first: pixel density down to 1× in half steps, then the widest bloom
 * dropped. From 2×: 2, 1.5, 1, then 1 with two bloom levels.
 */
export function qualityLadder(maxDpr: number): Quality[] {
  const floor = Math.min(1, maxDpr);
  const out: Quality[] = [];
  for (let d = maxDpr; d > 1 + 1e-9; d -= DPR_STEP) out.push({ dpr: d, bloomLevels: 3 });
  out.push({ dpr: floor, bloomLevels: 3 }, { dpr: floor, bloomLevels: 2 });
  return out;
}

/**
 * Walks a quality level between 0 (best) and `lowest` from frame timings: one step down after each
 * slow window, so 2× falls to 1× within about a second of slow frames; one step back up, undoing the
 * latest, only after UP_AFTER windows in a row with room to spare. If a step up soon proves too much,
 * the wait before the next one doubles, so a device on the edge settles instead of flapping.
 */
export class QualityTuner {
  level = 0;
  private intervals: number[] = [];
  private work: number[] = [];
  private span = 0;
  private skip = 0;
  private fastRun = 0;
  private upAfter = UP_AFTER;
  private sinceUp = Infinity;

  constructor(readonly lowest: number) {}

  /** Starts afresh after a pause in drawing: forgets the window in progress and warms up again. */
  reset(): void {
    this.clearWindow();
    this.skip = WARMUP_MS;
  }

  /**
   * Counts one frame: `interval` ms since the previous frame, `work` ms of script time. Returns +1
   * when quality steps down, -1 when it steps back up, else 0; `level` is then the new level.
   */
  frame(interval: number, work: number): number {
    if (!(interval > 0) || interval > GAP_MS) {
      this.clearWindow();
      return 0;
    }
    if (this.skip > 0) {
      this.skip -= interval;
      return 0;
    }
    this.intervals.push(interval);
    this.work.push(work);
    this.span += interval;
    if (this.span < WINDOW_MS || this.intervals.length < MIN_FRAMES) return 0;

    const verdict = judge(this.intervals, this.work);
    this.clearWindow();
    this.sinceUp++;
    if (verdict === "slow") {
      this.fastRun = 0;
      if (this.level >= this.lowest) return 0;
      if (this.sinceUp <= RETRY_WINDOWS) this.upAfter = Math.min(MAX_UP_AFTER, this.upAfter * 2);
      this.level++;
      this.skip = SETTLE_MS;
      return 1;
    }
    if (verdict === "steady") {
      this.fastRun = 0;
      return 0;
    }
    if (++this.fastRun < this.upAfter || this.level === 0) return 0;
    this.level--;
    this.fastRun = 0;
    this.sinceUp = 0;
    this.skip = SETTLE_MS;
    return -1;
  }

  private clearWindow(): void {
    this.intervals = [];
    this.work = [];
    this.span = 0;
  }
}
