import { describe, expect, it } from "vitest";
import { advance, type Place, SCROLLED_TO_LEAD, startPace, type Step } from "./printSequence";

/** Steps at these times; `where` says where each one is on the page at a given moment. */
function play(ats: number[], where: (i: number, now: number) => Place, until = 5000) {
  const steps: Step[] = ats.map((at) => ({ at, started: false, seenAt: null }));
  const pace = startPace();
  const startedAt: number[] = [];
  for (let now = 0; now <= until; now += 10) {
    advance(
      steps,
      pace,
      now,
      (s) => where(steps.indexOf(s), now),
      (s) => (startedAt[steps.indexOf(s)] = now),
    );
  }
  return startedAt;
}

describe("advance", () => {
  it("plays steps that are on screen at their scheduled times", () => {
    expect(play([150, 800, 1300], () => "in")).toEqual([150, 800, 1300]);
  });

  it("holds a step below the screen, and the ones after it, until it's scrolled to", () => {
    const started = play([150, 800, 1300], (i, now) => (i === 0 || now >= 2000 ? "in" : "below"));
    expect(started).toEqual([150, 2000 + SCROLLED_TO_LEAD, 2000 + SCROLLED_TO_LEAD + 500]);
  });

  it("never starts a step before the one above it, when it's scrolled to early", () => {
    // Steps 0-1 on screen at load; 2-3 scrolled into view at 300ms, before step 1 is due.
    const started = play([150, 800, 1300, 1720], (i, now) => (i < 2 || now >= 300 ? "in" : "below"));
    expect(started).toEqual([150, 800, 1300, 1720]);
  });

  it("starts steps scrolled past at once, and the first on screen soon after", () => {
    // At 300ms the page jumps to the end: steps 1-2 are above the screen, 3-4 on it.
    const started = play([150, 800, 1300, 1720, 2140], (i, now) =>
      now < 300 ? (i === 0 ? "in" : "below") : i < 3 ? "above" : "in",
    );
    expect(started).toEqual([150, 300, 300, 300 + SCROLLED_TO_LEAD, 300 + SCROLLED_TO_LEAD + 420]);
  });

  it("starts in page order whatever the scrolling", () => {
    const places: Place[] = ["above", "in", "below"];
    for (let seed = 1; seed <= 200; seed++) {
      let x = seed;
      const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647);
      const ats = [150, 830, 1330, 1960, 2380, 2800, 3220];
      const plan = ats.map(() => places.map(() => Math.floor(rand() * 4000)));
      const started = play(ats, (i, now) => places[Math.floor((now + plan[i][0]) / 700) % 3]);
      const order = started.map((t, i) => [t, i]).filter(([t]) => t !== undefined);
      for (let k = 1; k < order.length; k++) expect(order[k][0]).toBeGreaterThanOrEqual(order[k - 1][0]);
      expect(order.map(([, i]) => i)).toEqual(order.map((_, k) => k));
    }
  });
});
