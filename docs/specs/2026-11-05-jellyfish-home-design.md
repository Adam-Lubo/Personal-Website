# Jellyfish Home — Design Spec

Date: 2026-11-05
Status: Draft, awaiting review
Branch: `jellyfish-home`, cut from `ascii-home` to compare against it. `ascii-home` keeps the ASCII wave home and `main` keeps the Monet version; nothing here is merged unless the user decides to.
Builds on: [2026-10-29-ascii-home-design.md](2026-10-29-ascii-home-design.md). On this branch its home-page animation (§2 ASCII field, §3 Animation/Pointer/Interactions, §4 Shader and licensing, the WebGL parts of §5) is replaced by this spec. Everything else there still applies unchanged: nav, panel, experience page, grid paper on inner pages, credits word, type, colour tokens, theme handling, accessibility.

## 1. Intent

The home page background becomes moon jellies seen side-on, drawn on a character grid as glowing tiles. They swim around inside the screen, bump into the edges and each other, and react to clicks. The look takes its rendering idea from the koi on [daoho.dev](https://www.daoho.dev/) (cells as tinted tiles with a glyph etched in), but none of its code: that repo has no licence, so everything here is written from scratch.

**References**
- Subject: moon jellies (*Aurelia aurita*), from two photos the user shared: a side view of two pale jellies on black, and an aquarium of glowing cyan ones.
- Rendering idea and layout mood: [daoho.dev](https://www.daoho.dev/) ([Dao-Ho/portfolio](https://github.com/Dao-Ho/portfolio)); ideas only.
- ASCII feel: [stackedlol/ascii-sharks](https://github.com/stackedlol/ascii-sharks) (MIT); ideas only.

**Decisions made in brainstorming** (live mockups in the visual companion)
- Side view, several jellies drifting around the screen.
- Drawing: glow tiles (chosen over glyphs only and outline only).
- Colour: each jelly its own colour, all slowly and constantly lapping through nine colours, 3 minutes per lap. (Tying colour to the time of day was tried and dropped.)
- Bigger jellies than the first mockup, fewer of them.
- They stay on screen: they wander, turn away from edges, and bounce softly off the walls and each other. Tentacles may brush past each other.
- Under the text panel they drift on, dimmed (not bounced off).
- A click sends a ring that both pushes jellies away and lights them up (chosen over either alone, and over feeding plankton).
- Light theme: ink on paper (chosen over keeping the home page always dark).
- Engine: a plain 2D canvas (chosen over keeping WebGL with a shader, and over a WebGL hybrid).

**Success criteria**
- The home page reads as glowing moon jellies at a glance, and a click gets a visible reaction within a frame.
- No bell ever leaves the screen or sinks into another bell beyond a small tolerance.
- Text stays readable (WCAG AA) over the jellies in both themes.
- Works without WebGL, on phones, and with `prefers-reduced-motion`.
- Smooth on a typical laptop; degrades gracefully on slow machines.

**Out of scope:** sound, hover effects, plankton/feeding, time-of-day colour, changes to inner pages beyond the store rename. (The page transition was later redrawn in glow tiles; see §5, Page transition.)

## 2. Simulation (`lib/jelly/`, pure TypeScript)

No DOM, canvas or React in this folder, so all of it is unit-testable. Units are CSS px and seconds. Screen space has y pointing down.

**Clock.** Fixed step of 1/60 s. Each frame runs as many steps as the elapsed time needs, at most 4; any backlog beyond that is dropped.

**Population.**
- Count: 7, or 5 when the canvas is narrower than 640 px.
- Jelly *i* of *N* gets depth `z = 0.3 + 0.7·i/(N−1)` (`z = 1` when *N* is 1), size `R = min(H, 0.8·W) · 0.15 · (0.5 + 0.6·z)` and brightness `0.55 + 0.45·z`. *R* is the bell's half-width at rest.
- Start positions: rejection-sampled with `x ∈ [1.3R, W−1.3R]`, `y ∈ [1.4R, H−2R]`, rejecting any spot within `1.15·(Rᵢ+Rⱼ)` of an earlier jelly, up to 80 tries.
- Start heading: `(u−0.5)·2.4` rad from straight up. Beat phase random, beat period 2.4–3.8 s, colour offset `i/N` (see §3).
- Randomness comes from a seeded generator. The site seeds it from `Math.random()` (a new layout each visit); tests pass a fixed seed.

**Heading and shape.** A jelly has a position (the centre of its rim), a velocity, a heading θ and a spin. Forward is `(sin θ, −cos θ)`, so θ = 0 swims straight up. With contraction `c` (0 relaxed, 1 squeezed):
- bell half-width `w = R(1 − 0.15c)`, height `h = R(0.85 + 0.25c)`
- rim depth `e = 0.22w`: the rim is seen slightly from below, as a flat ellipse.

**Beat.** `c = beat(phase mod 1)`, where `beat(p) = smoothstep(p/0.25)` for `p < 0.25` and `1 − smoothstep((p−0.25)/0.75)` after: a quick squeeze, then a slow relax.
- Thrust: while `c` rises, velocity gains `forward · Δc · 1.6R`.
- Drag: velocity is multiplied by `exp(−1.3·dt)`.
- Sink: velocity gains `0.06R` per second, downward.

**Steering**, every step:
1. Wander: angle `ω₀ + 1.6·sin(0.07t + s) + 1.2·sin(0.031t + 0.5s)`, where ω₀ and the seed *s* are per jelly. Desired direction = `(sin, −cos)` of that angle, plus `(0, −0.6)` as a lean toward swimming up.
2. Edges, measured from the bell centre (below): within `m = 1.4R` of the left, right or top edge, add `2.5·(1 − dist/m)` pointing inward. Within `2R` of the bottom edge, the same with `2R` in place of `m`.
3. Neighbours: for each other jelly whose bell centre is within `1.6·(Rᵢ+Rⱼ)`, add `1.2·(1 − d/reach)` pointing away from it.
4. Turn toward the desired direction by at most `0.55 rad/s`, plus the current spin. Spin decays by `exp(−2.5·dt)`.

**Collisions.** Each bell is a circle centred at `position + forward·0.45h`, radius `0.95R`. Mass is `R²`.
- **Pairs**, once per step after moving:
  - If two circles overlap, move them apart by half the overlap, split by mass.
  - If they're closing, apply a bounce with restitution 0.55.
  - Both get `flare = clamp(closingSpeed / min(Rᵢ, Rⱼ), 0.25, 1)` (kept as the larger of this and the current flare) and `spin += 0.06·turn(away)`.
  - `turn(n)` = `forward × n` (2D cross product): positive turns the heading clockwise toward *n*.
- **Walls:** a circle crossing an edge is pushed fully back in. Inward-closing velocity reflects with restitution 0.55, with flare `clamp(speed/R, 0.2, 0.6)` and `spin += 0.08·turn(inward)`.
- Flare decays by `exp(−3·dt)`.

**Strands** (verlet chains). Roots move with the body; strands never collide.
- Each node keeps its last position. New position = position + (position − last)·0.9 + acceleration·dt².
- Acceleration = `−forward·hang` (trail behind the bell) + `sideways·sway` + `(0, 0.15·hang)` (a slight droop).
  - sideways = `(cos θ, sin θ)`
  - sway = `amp·u·sin(freq·t + offset − 2.4u)` + splay, where `u` = node index / last index.
- Then one constraint pass from root to tip restores each segment's length.

| | Oral arms | Fringe tentacles |
|---|---|---|
| Per jelly | 4 | 14 |
| Nodes | 12 | 5 |
| Length | `R·(1.3–1.9)` | `R·(0.18–0.34)` |
| Root | across the opening: `a = (k−1.5)·0.2w`, `f = −0.3e` | round the rim ellipse: `a = 0.96w·cos φ`, `f = 0.9e·sin φ`, φ spread evenly with jitter |
| Hang | `4R` | `3R` |
| Sway amp / freq | `R·(1.4–2.4)` / 0.9–1.4 rad/s | `1.2R` / 1.6–2.6 rad/s |
| Splay | `(k−1.5)·0.9R` | 0 |

Here `a` is the distance across the body and `f` the distance toward the top of the bell, from the rim centre.

**Click rings.**
- A click at (x, y) adds a ring, at most 4 alive (the oldest is dropped).
- Radius grows at `0.55·min(W, H)` px/s. The ring is removed past `reach = 0.75·max(W, H)`.
- A ring reaches a jelly once, when its radius ≥ distance to the bell centre − bell radius. With `near = 1 − clamp(d/reach)` and `n` the unit vector from the click to the bell centre:
  - **Push:** velocity += `n·2.4R·near`; spin += `1.6·near·turn(n)`.
  - **Beat now:** the phase is floored to the start of its cycle.
  - **Light:** flare ≥ `0.7·near`; flash ≥ `0.4 + 0.8·near`, decaying by `exp(−1.2·dt)`; colour target += 1/9 (one colour along).
- **Space** adds a ring at the screen centre.

**Marine snow.** 70 specks:
- rise at 3–11 px/s and sway sideways ±4 px/s
- alpha 0.08–0.28
- a speck leaving the top re-enters at the bottom at a random x.

**Resize.** Positions scale with the canvas, radii are recomputed, and strands are re-laid behind each bell. If the count changes (crossing 640 px), the population is respawned.

## 3. Colour (`lib/jelly/colour.ts`)

**The loop.** Nine colours sit evenly around one loop, each a ramp of four stops from faint to brightest (sRGB 0–255):

| # | Name | Faint | Mid | Bright | Core |
|---|---|---|---|---|---|
| 0 | moonlight | 40 32 80 | 125 108 196 | 202 192 250 | 248 245 255 |
| 1 | blue moon | 34 34 88 | 110 112 206 | 186 192 252 | 244 246 255 |
| 2 | lilac | 50 30 80 | 146 102 192 | 220 184 242 | 252 242 255 |
| 3 | rose | 62 28 60 | 172 98 158 | 242 178 214 | 255 240 248 |
| 4 | aqua | 12 44 66 | 44 150 190 | 134 226 240 | 226 252 255 |
| 5 | cyan | 8 34 70 | 30 125 200 | 105 210 255 | 215 248 255 |
| 6 | azure | 12 38 80 | 40 116 208 | 114 188 255 | 222 240 255 |
| 7 | periwinkle | 22 30 92 | 72 92 212 | 146 164 255 | 232 236 255 |
| 8 | lavender | 36 28 90 | 108 96 210 | 180 172 255 | 244 240 255 |

**`paletteAt(pos)`** (pos in [0, 1), wrapping) is a uniform Catmull-Rom spline through the nine, per stop and channel, clamped to 0–255. So the colour never holds still and has no corners.

**Per jelly.**
- Each jelly's colour is `paletteAt(loop + hue)`, where `loop` advances by `dt / 180`.
- `hue` starts at `i/N` and eases toward its target with τ = 0.8 s. The target moves on 1/9 per ring hit.
- The renderer turns each ramp into a 49-step lookup table once per frame per jelly.

**Light theme (ink on paper).** The ramp is remapped to run from pale to deep:
`[mix(paper, mid, 0.35), 0.9·mid, 0.62·mid, 1.05·faint]`, where paper = 242 240 235.

## 4. Rendering (`components/canvas/jelly/JellyRenderer.ts`)

**Canvas.**
- One full-window 2D canvas with no alpha.
- Backing store = CSS size × dpr, where dpr = `min(devicePixelRatio, 2)` minus any quality step (below).
- Cells are 10 × 11 CSS px. Glyphs are IBM Plex Mono 9 px, read from the page's `--font-mono` and redrawn once `document.fonts` has it; `monospace` until then.

**Pass 1: stamp the world into per-cell buffers** (cleared each frame).
- **Bell.** For each cell centre in the bell's bounding box, take body coordinates `a` (across) and `f` (toward the top). The silhouette is the dome ellipse (`w × h`) for `f ≥ 0` and the rim ellipse (`w × e`) for `f < 0`.
  - **Ellipse distances** are approximated as `(k − 1)/|∇k|`, with `k` the normalised radius. A line is a cell wide: its band is half a cell measured along the line's normal (`½·(|nₓ|·cw + |n_y|·ch)`), and its strength falls off as `exp(−(d/band)²)`.
  - **Body:**
    - inside the opening (inside the rim ellipse): 0.05
    - elsewhere: `0.07 + 0.55·smoothstep(0.55, 1, k)`, so the tissue is brighter toward its edges
  - **Lines** (the strongest one wins and sets the cell's kind and direction):
    - rim ring, ellipse `0.96w × 0.9e`: 0.6
    - dome outline (`f ≥ 0`): 0.5
    - inner wall, ellipse `0.84w × 0.62h` (`f ≥ 0`): 0.15
    - two gonad horseshoes, ellipses at `(±0.26w, 0.52h)`, size `0.15w × 0.13h`, band ×1.3: 0.28
  - **Cell value** = `(body + line) · (1 + 0.3c + 0.6·flare + 0.9·flash) · brightness`.
  - **Overlap:** cell values add across jellies. The jelly with the largest single contribution owns the cell (its colour) and sets the glyph hash. The hash comes from the cell's position in the jelly's rest-size body frame, so glyphs ride with the body.
- **Strands.** Walk each segment in half-cell steps. Value = `base·(1 − 0.6u)·brightness`, with base 0.4 for arms and 0.24 for tentacles. Arms mark cells within `0.03R·(1 − 0.5u)`; tentacles mark one cell. Strands keep the per-cell maximum, plus its owner and direction.

**Pass 2: draw**, onto an offscreen layer.
- **Which cells:** skip a cell when `bell + strand < 0.04`. It's a strand cell when `strand > 0.9·bell`.
- **Glow tile cells** (bell cells and arm cells):
  - `tot = min(1.2, bell + strand)`, `t = tot/1.2`.
  - The tile is a square inset 1 px, colour `ramp(0.8t)`. Alpha is `min(0.85, 0.06 + 0.6·tot)` for bell cells and `0.04 + 0.4·strand` for arms.
  - On top, the glyph `.:+*x%#@`[clamp(⌊7t + 2(hash − 0.5)⌋, 0, 7)], alpha `0.25 + 0.75t`, colour `ramp(min(1, 0.35 + 0.75t))`.
- **Tentacle cells:** no tile, just a line glyph (`- \ | /`, picked from the direction in 45° bands), alpha `1.5·strand`, colour `ramp(0.55 + 0.4·strand)`.
- **Rings:** one glyph per cell along the circle, the line glyph of its tangent, alpha `0.6·(1 − r/reach)²`, colour `ramp(0.75)` of the loop's base colour (`paletteAt(loop)`).
- **Snow:** `.` at `ramp(0.35)` of the base colour.

**Dimming under text.**
- Elements with `data-jelly-dim` are measured on resize and every 30 frames.
- Each cell, ring glyph and speck is multiplied by `DIM + (1 − DIM)·smoothstep(0, 4 cells, distance to the nearest box)`.
- DIM is 0.3 in dark and 0.2 in light. Ink darkens what's under the text more than glow brightens it, so light dims further to keep muted text above AA (see §5).

**Compose.**
- Fill the background, then draw the layer.
- **Dark theme bloom:** halve the layer four times (½, ¼, ⅛, 1⁄16 size, smoothed) and add those copies back with `lighter` at alpha 0.27, 0.33 and 0.36 for the ¼, ⅛ and 1⁄16 copies.
- **Light theme:** no bloom.
- Background colours come from `THEME_BG` (`#141415` dark, `#f2f0eb` light).

**Adaptive quality.**
- A rolling average of frame time over 120 frames.
- Above 22 ms: step dpr down by 0.25 (not below 1), then drop the 1⁄16 bloom copy.
- Below 14 ms for 120 frames: undo the most recent step.

## 5. Behaviour (`components/canvas/jelly/JellyCanvas.tsx`)

**Mounting.**
- `AsciiCanvas` loads `JellyCanvas` with `next/dynamic` (`ssr: false`) and renders `GridPaper` above it, as today.
- The wrapper fades in over 1.2 s after the first frame (existing CSS).
- If `getContext("2d")` returns null, the canvas is removed and the page background shows.

**Loop.**
- `requestAnimationFrame`, so it stops in hidden tabs.
- It also stops while `backdropCovered` is true (grid paper fully over it on inner pages) and resumes when the sweep home starts.
- The theme comes from the store; a change repaints immediately.

**Input**, on `window`, home page only (`canvasMode === "home"`), and only from the bare page per the existing `isBackground` rule (`<html>`, `<body>`, `<main>`):
- primary-button `pointerdown` (mouse, pen or touch) → a ring at the pointer
- a plain, fresh space press (`isDecodeKey`) → a ring at the screen centre, with the default scroll prevented
- In `backdrop` mode the jellies ignore input; `GridPaper` handles clicks and space as today.

**Reduced motion.**
- No loop: on mount, simulate 4 s out of sight, then draw one still frame.
- Redraw on resize and theme change.
- Colour holds at its starting point, and clicks and space do nothing.

**Panel.**
- `Panel` with `variant="home"` gets `data-jelly-dim`.
- Its background becomes a new token `--panel-bg-home`: `rgb(20 20 21 / 0.72)` in dark, `rgb(242 240 235 / 0.8)` in light.
- Inner-page panels keep `--panel-bg` (94%).
- AA contrast was checked during the build against the brightest (dark theme) or darkest (light theme) jelly cell on screen, dimmed as if under the panel.
  - At 72% in both themes, light theme's muted text fell to 4.5:1, right at the limit.
  - Hence 80% and DIM 0.2 in light.

**Accessibility.** The canvas root stays `aria-hidden`. Nothing else changes from the ASCII spec §6.

**Credits.**
- The `credits` line becomes: `inspired by daoho.dev & ascii-sharks`, each linking to its repo.
- The README credits drop the kishimisu and pmndrs entries (their code is gone on this branch) and describe the jellies.

**Page transition** (added after the first build; `components/canvas/GridPaper.tsx`, `lib/paper.ts`). The wave between the jellies and the inner pages' grid paper is drawn in the jellies' glow tiles instead of flickering ASCII.
- The paper sits on the jellies' tile grid (`lib/tiles.ts`, 10 × 11 px): a `+` every 6 tiles each way and a `·` every 3.
- The front spreads from the centre at 1.3 screen heights per second, as before. Each cell it reaches lights as a tile at brightness 1, then fades by `(1 − age/hold)^1.3` over its hold (0.2–0.6 s, varying per cell). Its etched glyph steps down `@ # % x * + : .` as it fades. Going in, the cell is paper once the front arrives; going home, it shows the jellies once its tile has faded.
- Colour is grey (`WAVE_GREY`), chosen over the jellies' colours. Dark runs from just above the page up to `--muted`, so even the front is no brighter than the paper's marks, with half the jellies' bloom (`components/canvas/bloom.ts`, shared). A first version peaked at `--fg` with full bloom, which flared near-white across a full screen. Light runs the other way, as ink on paper, without bloom.
- Clicks and space on inner pages send the same wave from that spot or the centre. With reduced motion the paper still just appears and disappears.
- **The new page waits for the wave.** Next swaps pages at once, and the wave starts behind the new panel, so at first the panel sat over the jellies with no wave in sight. Now `useCanvasMode` sets the mode in a layout effect (before the new page is drawn), and GridPaper marks `<html data-page-waiting>` while a page change runs: `main` is hidden and can't be clicked. Once the front has passed every `[data-panel]` on screen (`revealDelay`, about 0.5 s on a laptop), the mark is cleared and `main` fades in over 0.2 s. Going home works the same way, over the jellies. Chosen over revealing the panel inside the wave's circle (edges cut by the curve) and over waiting for the whole screen (about 1.3 s).
- **Opening an inner page directly** starts on the paper, with no jellies and no wave, since there's no page to change from. Its text is never held back, so a slow load can't leave the page blank. The store's `canvasMode` starts as `null`, and the first mode a page sets counts as arriving rather than a change: Next hydrates the layout before the page, so otherwise the first page looked like a navigation. Between inner pages there's no wave, so panels just swap.
- A timer backstop shows the text 0.1 s after its reveal time even if frames stop, and a delay that isn't between 0 and 2 s (a screen with no size, say) shows it at once.

## 6. Structure

**Added**
- `lib/jelly/maths.ts`: `clamp`, `smoothstep`, seeded `rng(seed)`, `hash3`, `angleDiff`.
- `lib/jelly/colour.ts`: `COLOURS`, `LOOP_SECONDS`, `paletteAt`, `inkRamp`.
- `lib/jelly/jelly.ts`: the `Jelly` type, `beat`, `bellGeometry`, `bellCircle`, strand creation and stepping.
- `lib/jelly/world.ts`: `World` (`resize`, `step`, `ripple`, `centreRipple`), steering, collisions, rings, snow.
- `lib/jelly/*.test.ts`: see §7.
- `components/canvas/jelly/JellyRenderer.ts`: §4.
- `components/canvas/jelly/JellyCanvas.tsx`: §5.
- `lib/tiles.ts` (+ test): the shared tile grid, etched glyphs and colour-ramp tables (page transition).
- `components/canvas/bloom.ts`: the bloom, shared by the jellies and the page transition.

**Changed**
- `components/canvas/AsciiCanvas.tsx`: hosts `JellyCanvas`; no `webglOk`.
- `components/canvas/GridPaper.tsx`: `waveCovered` → `backdropCovered`; later, the glow-tile page transition (§5).
- `lib/paper.ts` (+ test): the paper on the tile grid, `tileGlow` and `WAVE_GREY` (page transition).
- `lib/store.ts`: drop `webglOk`/`setWebglOk`, rename `waveCovered` → `backdropCovered`.
- `lib/effects.ts` (+ test): keep only `isBackground` and `isDecodeKey`.
- `lib/ascii.ts` (+ test): drop `cellSizePx`, which only the wave used. Later removed with the page transition, replaced by `lib/tiles.ts`.
- `components/panel/Panel.tsx` + `.module.css`, `app/globals.css`: `data-jelly-dim` and `--panel-bg-home`.
- `components/site/Credits.tsx`, `README.md`: §5.
- `package.json` / lockfile: remove `three`, `@react-three/fiber`, `@react-three/drei`, `maath`, `@types/three`.

**Removed:** `components/canvas/Scene.tsx`, `components/canvas/WaveAsciiMaterial.ts`, `components/canvas/glyph-atlas.ts`.

**Not touched:** the user's uncommitted tagline edit in `app/page.tsx` stays uncommitted.

## 7. Testing

**Unit (Vitest)**
- `colour.test.ts`:
  - `paletteAt(0)` equals `paletteAt(1)`
  - neighbouring positions 0.001 apart differ by under 3 per channel everywhere
  - all channels stay within 0–255
  - `inkRamp` stops get darker from first to last.
- `jelly.test.ts`:
  - `beat` is 0 at 0, 1 at 0.25, and back near 0 at 1
  - the bell narrows and deepens as `c` rises
  - after 300 steps of swaying, every strand segment keeps its length within 1%.
- `world.test.ts` (fixed seed):
  - the spawn has no overlapping bells and all inside the screen
  - over 60 simulated seconds, no bell leaves the screen by more than 1 px and no pair overlaps by more than 5% of the smaller radius
  - a ring hits each jelly once, pushes it away from the click, and moves its colour target on by 1/9
  - width 400 gives 5 jellies and width 1200 gives 7
  - with no ring, colour targets never change.
- Existing tests stay, with `effects` and `ascii` trimmed to match.

**Checks:** `npm test`, `npm run lint` and `npm run build` pass.

**In the browser preview**
- the home page in dark and light: clicks and space
- home → experience → home (the paper sweeps over and back)
- 375 px width
- reduced motion
- no console errors.

Screenshots go to the user, along with the home page's first-load JS on this branch next to `ascii-home`'s.
