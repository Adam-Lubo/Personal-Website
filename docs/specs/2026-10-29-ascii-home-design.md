# ASCII Shader Home — Design Spec

Date: 2026-10-29
Status: Approved
Branch: `ascii-home` (`main` keeps the Monet version)
Supersedes: [2026-10-28-monet-site-design.md](2026-10-28-monet-site-design.md)

## 1. Intent

The Monet theme is dropped. The home page becomes a full-screen animated shader drawn as ASCII characters, with daoho.dev's restraint: a tiny lowercase nav, monospace type, a typed tagline and a short bio. The site's jobs are unchanged: help with job and internship hunting, show creative coding, and act as a personal hub.

**References**
- Animation: the pmndrs R3F example [shader-hmr](https://pmndrs.github.io/examples/shader-hmr/) (listed on the [R3F examples page](https://r3f.docs.pmnd.rs/getting-started/examples)).
- Layout and mood: [daoho.dev](https://www.daoho.dev/) (source: [Dao-Ho/portfolio](https://github.com/Dao-Ho/portfolio), which has no licence, so all rights are reserved).
- ASCII feel: [stackedlol/ascii-sharks](https://github.com/stackedlol/ascii-sharks) (MIT).
- From the last two we take ideas only, with no code, text or artwork.

**Decisions made in brainstorming** (live mockups in the visual companion)
- Look: the shader rendered as ASCII (chosen over raw neon, pixel blocks and dots).
- Text: sits in a terminal-style panel (chosen over a quiet zone and dimming).
- Shader: the reference shader itself, with credit (chosen over our own rewrite, see §4).
- Stack: React Three Fiber + drei `shaderMaterial` + maath easing, as the reference uses.
- Whole site restyles: monospace everywhere, dark/light toggle replaces time of day.

**Success criteria**
- A first-time visitor has a "whoa" moment within about 3 seconds.
- A recruiter reaches the experience page within two clicks on any device.
- All text is readable at all times (WCAG AA contrast) in both themes.
- The site works fully without WebGL, on low-end phones, and with `prefers-reduced-motion`.

**Out of scope:** real gallery content (stays a placeholder), blog, CMS, analytics, sound.

## 2. Look

**ASCII field**
- The screen is divided into character cells 12 CSS px tall and 7.2 px wide (aspect 0.6).
- Each cell samples the wave shader once, at its centre, and takes the brightest channel `l` (0–1).
- `l` picks a character from the ramp ` .:-=+*#%@`, from blank to densest.
- The character's colour is the sample's hue (colour ÷ `l`). Dark theme: lifted 20% toward white. Light theme: darkened to 55% so it stays legible on paper.
- Character opacity is `0.35 + 0.65·l`, so bright areas are both denser and stronger.
- Background: dark `#141415`, light `#f2f0eb`.

**Panel** (home)
- A terminal-style box: theme background at 94% opacity, 1px border, 4px radius, padding about 1.5rem × 1.8rem.
- A small, faint label on top: `~/adam`.
- Contents, in order: the typed tagline (muted) with a blinking block cursor, then "Hi, I'm Adam.", the one-line bio, and links `github / linkedin / résumé`. The copy is today's placeholder copy, carried over.
- Position: left of centre, `left: max(16px, 20vw)`, top about 50vh, max width 34rem. Below 640px it spans the width with 16px gutters and sits just above the bottom edge, clear of the `credits` word.

**Nav**: fixed, centred at the top, 13px lowercase monospace: `home · experience · gallery · ◐`. The current page is bold, the others at 60% opacity. The last item is the theme toggle: a 12px half-filled circle (SVG, so it doesn't depend on font coverage), right half filled in dark and turned half a turn over 0.4s to the left half in light (changed 2026-10-30 from ☼/☾ text glyphs, which fell back to another font). Its angle follows `data-theme` in CSS, so it's right before hydration.

**Experience page** (added 2026-10-30; replaces the projects placeholder, and `/projects` redirects to `/experience`)
- One wide panel, `~/adam/experience`: the title, links `github / linkedin`, then two sections, each headed by a muted command that types in once.
- `$ cat education.txt`: the school in bold, the degree muted, then labelled rows: `graduation 2028.05 (expected)`, `honors`, `awards`.
- `$ git log --graph`: a timeline, newest first. Each row has the start year (on the first role of that year), a rail of `│` bars with a `●` for ongoing roles (softly pulsing) or a `○` for past ones, then the role: org in bold with its dates on the right, title · place muted, and a one-line summary.
- The summaries type in once they're on screen. Those visible at load start after the second command, 220ms apart; ones scrolled to later start almost at once. A solid cursor shows only while a line is typing.
- No expandable details, projects or skills: just the one-liners. Content lives in `lib/experience.ts`.

**Credits**: kept discreet. Only a tiny, faint word, `credits` (11px, no box), sits fixed in the bottom-right corner. Hovering it, focusing it with the keyboard, or tapping it on a touch screen reveals the full line just above it, in a small panel-style box: `shader: kishimisu via pmndrs · inspired by daoho.dev & ascii-sharks`. Tapping or clicking elsewhere, or pressing Escape, closes it. The button carries `aria-expanded`. Each name links to its source:
- kishimisu: the tutorial video
- pmndrs: the `shader-hmr` example
- daoho.dev: `github.com/Dao-Ho/portfolio`
- ascii-sharks: `github.com/stackedlol/ascii-sharks`.

**Type**: IBM Plex Mono (400, 500) via `next/font/google`, used for everything. The Monet fonts go.

**Colour tokens** (CSS custom properties on `:root`, overridden under `[data-theme="light"]`)

| Token | Dark | Light |
|---|---|---|
| `--bg` | `#141415` | `#f2f0eb` |
| `--fg` | `#e9e6df` | `#1d1c1a` |
| `--muted` | `#9a978f` | `#6a6761` |
| `--panel-bg` | `rgb(20 20 21 / 0.94)` | `rgb(242 240 235 / 0.94)` |
| `--panel-border` | `#333336` | `#cfcac0` |

All text/background pairs meet 4.5:1. The panel sits on its own near-opaque background, so text contrast never depends on the animation.

## 3. Behaviour

**Animation** (see §4 for the shader): continuous. The rings pulse and the colours cycle over time.

**Pointer**: tracked across the whole window (the canvas sits behind the page and takes no events). It's normalised to −1…1 and smoothed with `maath` `easing.damp2` (smoothTime 0.2s), as in the reference. Touch-drag works the same way on phones. Clicks and space trigger the effects under **Interactions**.

**Interactions** (added 2026-10-29, home page only; off with reduced motion. Inner pages have their own, under **Grid paper**)
- **Click or tap → surge from that spot.** The wave's clock speeds up to 6× and eases back over about 0.7s; the field flares up to 35% brighter; and the sample positions are pushed 30% away from the click point and spring back, so the pattern is punched in and bursts out. Up to 4 surges stack, with the speed capped at 12×. All surge tuning lives in `lib/effects.ts` (toned down from the first version, which felt overwhelming).
- **Space → decode.** A front sweeps from the screen centre to the edges in about 0.8s. Each cell flickers through random characters for 0.2–0.6s, then resolves. Only a plain, fresh press counts (held keys and modifier keys are ignored), and it prevents the default scroll.
- Both effects fire only from the bare page around the panel (`<html>`, `<body>` or `<main>`). Clicks on the panel, nav, credits or links, and space while a link or button has focus, do their normal thing.
- The wave maths stays untouched. The surge only changes its inputs (clock speed, sample position), and the flare and decode live in the ASCII pass. Timing curves live in `lib/effects.ts`.

**Canvas modes** (set per page via `CanvasMode`)
- `home`: full brightness, pointer steers.
- `backdrop` (inner pages): brightness × 0.35, and the pointer eases back to centre and is ignored.
- Switching modes eases over about 0.6s inside the shader, so navigation feels continuous. The canvas lives in the root layout and never remounts.

**Grid paper** (added 2026-10-30, inner pages; replaces the dimmed wave, which was distracting to read over)
- In `backdrop` mode a still, faint graph-paper grid covers the wave: a `·` every 5 columns × 3 rows (36px square) and a `+` every 10 × 6 (72px), on the field's character grid, in `--muted` at 50% opacity on `--bg`. It's drawn on a 2D canvas above the wave, inside the canvas root (`GridPaper`).
- **Arriving** on an inner page, a sweep from the screen centre turns the wave into paper: like the space decode, each cell the front passes flickers through ramp characters for 0.2–0.6s, then settles on its grid character (or blank). Cells the front hasn't reached still show the wave. **Going home** runs it the other way: each cell flickers, then clears to show the wave.
- While the paper is shown, a **click or tap** on the bare page sweeps from that spot, and **space** sweeps from the centre; each cell flickers and settles back into the grid. Up to 4 sweeps overlap. The same bare-page rule as the home page applies. Space still scrolls, since inner pages are long.
- The paper draws only while a sweep runs; otherwise it's one still frame, redrawn on resize, theme change and once the font loads. Once it covers the screen, the wave stops rendering (`frameloop="never"`) until the sweep home starts.
- Timing (front speed 1.3 screen heights per second, as in the shader's decode) and the grid pattern live in `lib/paper.ts`.

**Theme**
- Dark by default.
- First visit: follow `prefers-color-scheme: light` if set.
- After the visitor toggles, their choice is saved in `localStorage` (`theme`) and always wins.
- An inline boot script in `<head>` sets `data-theme` on `<html>` before first paint, so there's no flash. It's wrapped in try/catch, falling back to dark.
- The toggle is a `<button>` with `aria-pressed` and a label ("Switch to light theme" / "Switch to dark theme").
- The shader receives the background colour and a light/dark flag as uniforms, and repaints when the theme changes.

**Typed tagline**: the existing `TypedLine` component is kept, so screen readers get the full text immediately. The cursor becomes a solid block about 0.55em wide.

## 4. Shader and licensing

**Source.** The wave is the shader from the pmndrs `shader-hmr` example (`examples/shader-hmr/src/WaveMaterial.ts`). That repo is MIT, "Copyright (c) 2024 Poimandres". The example's own file credits kishimisu's tutorial ["An introduction to Shader Art Coding"](https://www.youtube.com/watch?v=f4s1h2YETNY) as the shader's origin.

**Rules**
- The wave lives in one file, `components/canvas/WaveAsciiMaterial.ts`. Its header:
  - credits kishimisu with the tutorial link and the Shadertoy link (`https://www.shadertoy.com/view/mtyGWy`)
  - reproduces the pmndrs MIT copyright and permission notice
  - notes our changes (ASCII rendering, theme/dim uniforms, damped pointer).
- The visible credits line (§2) names kishimisu and pmndrs, with links, next to the two inspiration sources.
- The wave's maths is kept verbatim. The only change is that it takes the pixel position as a parameter, so the ASCII pass can sample cell centres. Only the ASCII pass around it is ours. This keeps the look the user chose and makes a later swap a one-function change.
- Optional, not blocking: the user may ask kishimisu for permission. If the answer is ever no, swap in "ours v2" (kept in the brainstorm mockups) in that one file.

**Uniforms**

| Uniform | Type | Meaning |
|---|---|---|
| `time` | float | seconds |
| `resolution` | vec2 | canvas size in device px |
| `pointer` | vec2 | damped pointer, −1…1 |
| `cell` | float | cell height in device px (`12 × dpr`) |
| `glyphs` | sampler2D | glyph atlas |
| `glyphCount` | float | ramp length (10) |
| `brightness` | float | 1 in `home`, 0.35 in `backdrop`, eased |
| `light` | float | 0 dark, 1 light |
| `bg` | vec3 | background colour, sRGB 0–1 |
| `surges` | vec4[4] | click surges: x, y (device px, GL coords), punch, flare |
| `decode` | float | seconds since space started the decode, or −1 |

**Fragment, ASCII pass (ours)**: compute cell id/fraction from `gl_FragCoord` and cell size (`cell·0.6 × cell`). Sample `wave(cellCentre)`, clamp to 0–1, take `l = max(r,g,b)` and `hue = c / max(l, 1e-3)`. Pick the glyph index `floor(min(l, 0.999)·glyphCount)` and read the atlas at `((idx + f.x)/glyphCount, f.y)`. Tint is `mix(hue, white, 0.2)` in dark and `hue·0.55` in light. Output `mix(bg, tint, glyph·(0.35 + 0.65·l)·brightness)`.

**Glyph atlas** (`components/canvas/glyph-atlas.ts`)
- A 2D canvas with one 24×40 px cell per character, white on black, drawn in the page's IBM Plex Mono.
- The family name is read from the computed style, and `document.fonts.load` is awaited before drawing. Until then it draws in `monospace` and redraws once the font is ready.
- Uploaded as a `THREE.CanvasTexture` with linear filtering, clamped, `flipY` true.

**Renderer**: an R3F `<Canvas>` with `flat`, `linear`, no antialias and `alpha: false`. It holds one full-screen plane (the pmndrs pattern: plane scaled to the viewport) using `WaveAsciiMaterial`. DPR is capped at 2 and lowered in 0.25 steps by drei `PerformanceMonitor` when frames drop, down to 1.

## 5. Fallbacks and performance

- **No WebGL / context lost:** `webglOk` goes false and the canvas is removed. The page shows `--bg`, and everything else is plain HTML that works unchanged. Inner pages still get the grid paper, which is a 2D canvas.
- **Loading:** `Scene` is loaded with `next/dynamic` (`ssr: false`), so the text renders first. The canvas wrapper fades in over 1.2s after the first frame.
- **Reduced motion:** `frameloop="demand"`. One still frame is drawn at a fixed `time` chosen to show rings (tuned during build). It's redrawn on resize, theme or mode change. The pointer is ignored, `TypedLine` shows the full text, and the cursor doesn't blink. The grid paper appears and disappears without sweeps, and clicks and space do nothing on inner pages.
- **Cost:** one pass, with the wave evaluated once per pixel at its cell centre (cheap). Rendering pauses when the tab is hidden (rAF).

## 6. Accessibility

- The canvas wrapper is `aria-hidden`.
- The home page has a real (visually hidden) `<h1>Adam Lubomirski</h1>`.
- The skip link and `:focus-visible` outlines stay, styled with `--fg`.
- The nav is `<nav aria-label="Main">` with `aria-current="page"`.
- Contrast is per §2. Links stay underlined.

## 7. Structure

**Kept / changed**
- `app/layout.tsx`: Plex Mono, theme boot script, `Nav`, `AsciiCanvas`, `Credits`, `<main>`.
- `app/globals.css`: tokens from §2, base styles.
- `app/page.tsx` + `page.module.css`: home panel.
- `app/experience/page.tsx` (+ css): the experience page (§2), with `Education` and `Timeline` from `components/experience/`.
- `app/gallery/page.tsx`: `ComingSoon` inside a wide panel (`~/adam/gallery`).
- `components/canvas/AsciiCanvas.tsx` (+ `.module.css`): replaces `PaintCanvas`. Fixed wrapper, fade-in, renders `Scene` when WebGL is OK, and `GridPaper` on top.
- `components/canvas/GridPaper.tsx` (+ css): the inner pages' grid paper and its sweeps (**Grid paper**, §3).
- `components/canvas/Scene.tsx`: `<Canvas>`, `PerformanceMonitor`, frameloop by reduced motion, the plane + material, pointer and brightness easing.
- `components/canvas/WaveAsciiMaterial.ts`: §4.
- `components/canvas/glyph-atlas.ts`: §4.
- `components/canvas/useCanvasMode.ts`: modes become `"home" | "backdrop"`.
- `components/panel/Panel.tsx` (+ css): terminal panel, with a `label` prop and a `variant` of `"home" | "page"`.
- `components/nav/Nav.tsx` (+ css): restyled, with the "pond" label renamed to "home".
- `components/theme/ThemeToggle.tsx` (+ css): replaces `LightToggle`.
- `components/site/Credits.tsx` (+ css): §2.
- `components/home/TypedLine.tsx` (+ css): block cursor. Optional `startInView`, and `cursor="while-typing"` for a solid cursor that leaves when done (experience page).
- `components/stub/ComingSoon.tsx` (+ css): monospace, inside `Panel`.
- `lib/store.ts`: `canvasMode`, `theme`, `webglOk`, `waveCovered` and their setters.
- `lib/theme.ts`: `Theme`, `STORAGE_KEY`, `resolveTheme(stored, prefersLight)`, `themeBootScript()`, `THEME_BG` (per-theme background as 0–1 RGB for the shader).
- `lib/ascii.ts`: `GLYPH_RAMP`, `CELL_HEIGHT_PX`, `CELL_ASPECT`, `cellSizePx(dpr)`.
- `lib/effects.ts`: `surgeKick(age)`, `surgeSpeed(ages)`, `isDecodeKey(event)`, `isBackground(target, document)` and the effect limits.
- `lib/paper.ts`: `gridChar`, `cellHold`, `sweepAge`, `sweepLifetime` and the sweep limits.
- `lib/experience.ts`: `ROLES`, `EDUCATION` and `range(role)` for the experience page.
- `lib/useReducedMotion.ts`: unchanged.
- `README.md`: new description, and a credits section listing all four sources with full URLs (the kishimisu tutorial and Shadertoy, the pmndrs example, daoho.dev with its repo, and ascii-sharks).
- `docs/specs/2026-10-28-monet-site-design.md`: status set to "Superseded by 2026-10-29-ascii-home-design.md".

**Removed**: `lib/light.ts`, `lib/light.test.ts`, `lib/light-boot.ts`, `lib/color.ts`, `components/light/*`, `components/home/CalmArea.tsx`, `components/home/LightCaption.tsx`, `components/canvas/PaintCanvas.*`, `components/canvas/pond-pipeline.ts`, `components/canvas/pond-state.ts`, `components/canvas/shaders/*`.

Dependencies: `three`, `@react-three/fiber`, `@react-three/drei` and `zustand` are already direct dependencies. `maath` is already installed through drei (0.10.8). Because we import it ourselves, it's added to `package.json` as a direct dependency at that version. Nothing else is added.

## 8. Testing

**Unit (Vitest, `lib/**/*.test.ts`)**
- `theme.test.ts`:
  - `resolveTheme`: stored beats system; system light gives light; nothing or invalid gives dark.
  - `themeBootScript()`: run against stub `localStorage` / `matchMedia` / `document`, it sets `data-theme` correctly in each case and falls back to dark when storage throws.
- `ascii.test.ts`: `GLYPH_RAMP` starts with a space and has unique characters, and `cellSizePx` scales with dpr and keeps the 0.6 aspect.
- `effects.test.ts`: the kick fades from 1; speed is 1 with no surges, 6 at a surge's start, settles back, stacks, and caps at 12; only a plain fresh space press starts the decode; `isBackground` accepts only the document, body and `<main>`.
- `paper.test.ts`: the grid puts `+` and `·` where expected with square spacing; holds stay within 0.2–0.6s; a sweep's age is 0 at its origin and negative before the front arrives; its lifetime lets every corner settle and runs longer from a corner than from the centre.
- `experience.test.ts`: `range` gives `–now` while ongoing, drops the repeated year within one year and keeps both across years; `ROLES` runs newest first with unique slugs.

**Checks:** `npm test`, `npm run lint` and `npm run build` all pass.

**In the browser preview:**
- home and an inner page, in dark and light
- phone width (375px)
- the theme persisting across reloads
- no console errors.

Screenshots go to the user.
