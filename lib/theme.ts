// Dark/light theme. Pure: no React, no three.
// Dark by default; a light system preference wins on first visit; a saved choice always wins.

export type Theme = "dark" | "light";

export const STORAGE_KEY = "theme";

/** Background per theme as 0–1 sRGB, for the shader. Keep in step with --bg in globals.css. */
export const THEME_BG: Record<Theme, [number, number, number]> = {
  dark: [0x14 / 255, 0x14 / 255, 0x15 / 255],
  light: [0xf2 / 255, 0xf0 / 255, 0xeb / 255],
};

export function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

export function resolveTheme(stored: string | null | undefined, prefersLight: boolean): Theme {
  if (isTheme(stored)) return stored;
  return prefersLight ? "light" : "dark";
}

/** Inline <head> script that sets data-theme on <html> before first paint, so the page never flashes. */
export function themeBootScript(): string {
  return `(function(){var t="dark";try{var s=localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
if(s==="dark"||s==="light")t=s;else if(window.matchMedia("(prefers-color-scheme: light)").matches)t="light";
}catch(e){}document.documentElement.dataset.theme=t;})();`;
}
