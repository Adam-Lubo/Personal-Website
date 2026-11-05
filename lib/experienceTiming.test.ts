import { describe, expect, it } from "vitest";
import { BAR_DELAY, BAR_GROW, COMMAND_SPEED, EDU_LINE_GAP, experienceTiming, ROW_GAP } from "./experienceTiming";

describe("experienceTiming", () => {
  const t = experienceTiming("$ cat education.txt", "$ git log --graph", 5);

  it("runs in page order", () => {
    expect(t.eduCommandAt).toBeLessThan(t.eduAt);
    expect(t.eduAt).toBeLessThan(t.logCommandAt);
    expect(t.logCommandAt).toBeLessThan(t.rowsAt);
  });

  it("prints education only once its command has finished typing", () => {
    expect(t.eduAt).toBeGreaterThanOrEqual(t.eduCommandAt + "$ cat education.txt".length * COMMAND_SPEED);
  });

  it("types the second command only after the last education line", () => {
    expect(t.logCommandAt).toBeGreaterThan(t.eduAt + 4 * EDU_LINE_GAP);
  });

  it("prints the timeline only once its command has finished typing", () => {
    expect(t.rowsAt).toBeGreaterThanOrEqual(t.logCommandAt + "$ git log --graph".length * COMMAND_SPEED);
  });

  it("starts each role as the rail above it arrives", () => {
    expect(ROW_GAP).toBe(BAR_DELAY + BAR_GROW);
  });
});
