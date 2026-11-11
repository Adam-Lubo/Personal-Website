import { describe, expect, it } from "vitest";
import { resolveTheme, STORAGE_KEY, themeBootScript } from "./theme";

describe("resolveTheme", () => {
  it("keeps a saved choice", () => {
    expect(resolveTheme("dark")).toBe("dark");
    expect(resolveTheme("light")).toBe("light");
  });

  it("defaults to dark, ignoring junk in storage", () => {
    expect(resolveTheme(null)).toBe("dark");
    expect(resolveTheme(undefined)).toBe("dark");
    expect(resolveTheme("sepia")).toBe("dark");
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

  it("applies the same rules as resolveTheme, ignoring a light system preference", () => {
    expect(boot()).toBe("dark");
    expect(boot({ prefersLight: true })).toBe("dark");
    expect(boot({ stored: "dark", prefersLight: true })).toBe("dark");
    expect(boot({ stored: "light" })).toBe("light");
    expect(boot({ stored: "sepia" })).toBe("dark");
  });

  it("falls back to dark when storage is blocked", () => {
    expect(boot({ storageThrows: true, prefersLight: true })).toBe("dark");
  });
});
