import { describe, expect, it } from "vitest";
import { GAP_MS, judge, QualityTuner, qualityLadder, UP_AFTER, WARMUP_MS, WINDOW_MS } from "./quality";

/** Feeds `seconds` of frames at a steady interval and script time; returns each step taken. */
function run(tuner: QualityTuner, seconds: number, interval: number, work = 4): number[] {
  const steps: number[] = [];
  for (let t = 0; t < seconds * 1000; t += interval) {
    const step = tuner.frame(interval, work);
    if (step) steps.push(step);
  }
  return steps;
}

describe("judge", () => {
  it("calls slow frames slow, whether the GPU or the script is behind", () => {
    expect(judge(Array(20).fill(40), Array(20).fill(3))).toBe("slow");
    expect(judge(Array(20).fill(16.7), Array(20).fill(25))).toBe("slow");
  });

  it("sees room to spare at 60 and 120 Hz, but not at a 30 fps cap", () => {
    expect(judge(Array(30).fill(16.7), Array(30).fill(5))).toBe("fast");
    expect(judge(Array(60).fill(8.3), Array(60).fill(5))).toBe("fast");
    expect(judge(Array(15).fill(33.3), Array(15).fill(5))).toBe("slow");
  });

  it("shrugs off a few hitches", () => {
    const intervals = [...Array(25).fill(16.7), 120, 90, 200];
    expect(judge(intervals, Array(intervals.length).fill(5))).toBe("fast");
  });
});

describe("qualityLadder", () => {
  it("drops density in half steps to 1×, then the widest bloom", () => {
    expect(qualityLadder(2)).toEqual([
      { dpr: 2, bloomLevels: 3 },
      { dpr: 1.5, bloomLevels: 3 },
      { dpr: 1, bloomLevels: 3 },
      { dpr: 1, bloomLevels: 2 },
    ]);
    expect(qualityLadder(1)).toEqual([
      { dpr: 1, bloomLevels: 3 },
      { dpr: 1, bloomLevels: 2 },
    ]);
    expect(qualityLadder(1.25).map((q) => q.dpr)).toEqual([1.25, 1, 1]);
  });

  it("never goes above the screen's density", () => {
    expect(qualityLadder(0.9)[0].dpr).toBe(0.9);
  });
});

describe("QualityTuner", () => {
  it("never steps down on a device that keeps up", () => {
    const tuner = new QualityTuner(3);
    tuner.reset();
    expect(run(tuner, 30, 16.7)).toEqual([]);
    expect(run(tuner, 30, 8.3)).toEqual([]);
    expect(tuner.level).toBe(0);
  });

  it("falls from 2× to 1× within two seconds of slow frames", () => {
    const tuner = new QualityTuner(3);
    tuner.reset();
    run(tuner, 2, 50);
    expect(tuner.level).toBeGreaterThanOrEqual(2);
  });

  it("steps down within a window when it isn't warming up", () => {
    const tuner = new QualityTuner(1);
    run(tuner, (WINDOW_MS + 60) / 1000, 50);
    expect(tuner.level).toBe(1);
  });

  it("ignores frames while warming up", () => {
    const tuner = new QualityTuner(1);
    tuner.reset();
    run(tuner, (WARMUP_MS - 50) / 1000, 50);
    expect(tuner.level).toBe(0);
  });

  it("stops at the lowest level", () => {
    const tuner = new QualityTuner(3);
    run(tuner, 20, 40);
    expect(tuner.level).toBe(3);
  });

  it("settles at the lowest level under a 30 fps cap", () => {
    const tuner = new QualityTuner(3);
    run(tuner, 60, 33.3);
    expect(tuner.level).toBe(3);
  });

  it("skips pauses rather than counting them as slow", () => {
    const tuner = new QualityTuner(1);
    for (let i = 0; i < 20; i++) {
      tuner.frame(GAP_MS + 500, 1);
      run(tuner, 0.1, 16.7);
    }
    expect(tuner.level).toBe(0);
  });

  it("steps back up only after sustained room to spare, one step at a time", () => {
    const tuner = new QualityTuner(3);
    run(tuner, 1.5, 40);
    const level = tuner.level;
    expect(level).toBeGreaterThan(0);
    run(tuner, ((UP_AFTER - 1) * WINDOW_MS) / 1000, 16.7);
    expect(tuner.level).toBe(level);
    run(tuner, (2 * WINDOW_MS) / 1000, 16.7);
    expect(tuner.level).toBe(level - 1);
  });

  it("waits longer each time a step up proves too much, so it doesn't flap", () => {
    // A device that keeps up at level 1 but not at level 0.
    const tuner = new QualityTuner(1);
    const ups: number[] = [];
    let t = 0;
    for (let i = 0; i < 20000; i++) {
      const interval = tuner.level === 0 ? 40 : 16.7;
      t += interval;
      if (tuner.frame(interval, 4) === -1) ups.push(t);
    }
    // Over five minutes it tries again only a handful of times, each failed try doubling the wait
    // (until the wait is capped), rather than every few seconds.
    expect(t).toBeGreaterThan(300_000);
    expect(ups.length).toBeGreaterThan(2);
    expect(ups.length).toBeLessThan(10);
    for (let i = 2; i < Math.min(5, ups.length); i++) expect(ups[i] - ups[i - 1]).toBeGreaterThan(1.5 * (ups[i - 1] - ups[i - 2]));
  });
});
