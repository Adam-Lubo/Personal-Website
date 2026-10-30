import { describe, expect, it } from "vitest";
import { range, ROLES } from "./experience";

describe("range", () => {
  it("says now while a role is ongoing", () => {
    expect(range({ from: "2026.06" })).toBe("2026.06–now");
  });

  it("drops the repeated year within one year", () => {
    expect(range({ from: "2026.05", to: "2026.08" })).toBe("2026.05–08");
  });

  it("keeps both years across years", () => {
    expect(range({ from: "2024.08", to: "2025.05" })).toBe("2024.08–2025.05");
  });
});

describe("ROLES", () => {
  it("runs newest first, so the timeline groups years in order", () => {
    const starts = ROLES.map((r) => r.from);
    expect(starts).toEqual([...starts].sort().reverse());
  });

  it("has unique slugs", () => {
    expect(new Set(ROLES.map((r) => r.slug)).size).toBe(ROLES.length);
  });
});
