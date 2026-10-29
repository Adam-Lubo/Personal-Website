import { describe, expect, it } from "vitest";
import { resolveTheme, STORAGE_KEY, themeBootScript } from "./theme";

describe("resolveTheme", () => {
  it("lets a saved choice beat the system preference", () => {
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
  });

  it("follows a light system preference when nothing is saved", () => {
    expect(resolveTheme(null, true)).toBe("light");
  });

  it("defaults to dark, ignoring junk in storage", () => {
    expect(resolveTheme(null, false)).toBe("dark");
    expect(resolveTheme(undefined, false)).toBe("dark");
    expect(resolveTheme("sepia", false)).toBe("dark");
  });
});

describe("themeBootScript", () => {
  function boot({ stored = null as string | null, prefersLight = false, storageThrows = false } = {}) {
    const dataset: Record<string, string> = {};
    const localStorage = {
      getItem(key: string) {
        if (storageThrows) throw new Error("blocked");
        return key === STORAGE_KEY ? stored : null;
      },
    };
    const window = { matchMedia: (q: string) => ({ matches: prefersLight && q.includes("light") }) };
    const document = { documentElement: { dataset } };
    new Function("localStorage", "window", "document", themeBootScript())(localStorage, window, document);
    return dataset.theme;
  }

  it("applies the same rules as resolveTheme", () => {
    expect(boot()).toBe("dark");
    expect(boot({ prefersLight: true })).toBe("light");
    expect(boot({ stored: "dark", prefersLight: true })).toBe("dark");
    expect(boot({ stored: "light" })).toBe("light");
    expect(boot({ stored: "sepia" })).toBe("dark");
  });

  it("falls back to dark when storage is blocked", () => {
    expect(boot({ storageThrows: true, prefersLight: true })).toBe("dark");
  });
});
