# Monet Personal Website — Design Spec

Date: 2026-10-28
Status: Superseded by [2026-10-29-ascii-home-design.md](2026-10-29-ascii-home-design.md) (the Monet version lives on `main`)

## 1. Intent

A personal website that does three jobs at once: helps with job/internship hunting, works as a creative-coding showcase, and serves as a personal hub. The visual theme is the work of Claude Monet.

The layout and restraint are inspired by daoho.dev: a single spectacular interactive home page, a tiny lowercase nav, and quiet, fast-to-scan inner pages. The look and content are our own, not a copy.

**Success criteria**
- A first-time visitor has a "whoa" moment within ~3 seconds of landing.
- A recruiter can reach the projects (with links/details) within two clicks, on any device.
- The site stays readable and usable with WebGL unavailable, on low-end phones, and with `prefers-reduced-motion`.

**Decisions made in brainstorming**
- Full WebGL/shader visuals (not a CSS-only approach).
- Stack: Next.js (App Router) + React Three Fiber. Picked as a "learn something new" stack.
- v1 pages: home ("pond"), projects (list + detail), gallery.
- Home centerpiece: a painterly water-lily pond whose light follows the visitor's local time of day.

**Out of scope for v1:** blog, résumé/about page, CMS, analytics, sound, i18n.

## 2. Stack

| Concern | Choice | Reason |
|---|---|---|
| Framework | Next.js (App Router), TypeScript | Root layout persists across routes, so one WebGL canvas can live site-wide; most marketable stack to learn |
| WebGL | `three`, `@react-three/fiber`, `@react-three/drei` | Largest creative-WebGL ecosystem |
| Shaders | Hand-written GLSL (`.glsl` files imported as strings) | Painterly look needs custom passes; good learning |
| UI animation | `motion` (Framer Motion) | DOM-side micro-animations, lightbox |
| Content | MDX for projects (`@next/mdx` or `next-mdx-remote`), JSON for gallery, Zod schemas | No CMS needed; validated at build time |
| Styling | CSS Modules + CSS custom properties | The palette is driven by time of day, so variables are shared with the shader palette |
| Fonts | `next/font`: a Belle Époque–flavoured display serif + a quiet sans for body | Impressionist feel, minimal like the reference |
| Tests | Vitest (unit), Playwright (smoke/e2e) | |
| Hosting | Vercel | Zero-config for Next.js |

Exact package versions are pinned at scaffold time to the current stable releases.

## 3. App structure

```
app/
  layout.tsx                 root: <Nav/>, <PaintCanvas/>, <TransitionLayer/>, {children}
  page.tsx                   home: tagline (typed reveal) + short bio + links over the pond
  projects/page.tsx          project list
  projects/[slug]/page.tsx   MDX case study (generateStaticParams)
  gallery/page.tsx           masonry grid + lightbox
components/
  nav/Nav.tsx                pond · projects · gallery + <LightToggle/>
  canvas/PaintCanvas.tsx     the one persistent R3F <Canvas>, lazy-loaded (ssr:false)
  canvas/PondScene.tsx       ripple sim + pond composite (home mode)
  canvas/BackdropScene.tsx   dim, slow-drifting painterly backdrop (inner-page mode)
  canvas/PainterlyPass.tsx   Kuwahara + grain post-process
  canvas/shaders/*.glsl      ripple.frag, pond.frag, kuwahara.frag, transition.frag
  transition/TransitionLayer.tsx  route-change orchestration
  projects/ProjectRow.tsx, ProjectHoverPreview.tsx
  gallery/MasonryGrid.tsx, BrushReveal.tsx, Lightbox.tsx
  PosterFallback.tsx         static painted image per time-of-day
content/
  projects/*.mdx
  gallery.json
lib/
  light.ts                   time of day → palette (pure)
  content.ts                 load + validate content with Zod
  transition-machine.ts      transition state machine (pure)
  store.ts                   tiny shared state (zustand): canvas mode, light override, transition progress
public/
  posters/{dawn,morning,noon,afternoon,dusk,night}.webp
  gallery/*, projects/*
```

**Unit boundaries**
- `lib/*` is pure and has no React or three imports, so it can be unit-tested directly.
- `components/canvas/*` reads only from `store.ts` and `lib/light.ts`. Pages never import three.
- Pages are server components that render HTML content. They tell the canvas which mode to use by setting `canvasMode` via a small client hook (`useCanvasMode('pond' | 'backdrop')`).

## 4. Shared state (`lib/store.ts`)

```ts
type CanvasMode = 'pond' | 'backdrop';
type LightKey = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'dusk' | 'night';

interface SiteState {
  canvasMode: CanvasMode;
  lightOverride: LightKey | null;   // null = follow visitor's clock
  transition: { phase: 'idle' | 'out' | 'swap' | 'in'; progress: number }; // progress 0..1
  webglOk: boolean;                 // false → poster fallback
}
```

## 5. Light / time of day (`lib/light.ts`)

```ts
interface Palette {
  sky: RGB; water: RGB; highlight: RGB; shadow: RGB; lily: RGB; bloom: RGB;
  sunDir: [number, number];   // 2D direction for highlights / reflections
  ink: RGB; paper: RGB;       // DOM text/background tokens derived from the palette
}
function paletteAt(date: Date): Palette            // blends between keyframes
function paletteFor(key: LightKey): Palette        // used by the override toggle
function lightKeyAt(date: Date): LightKey          // nearest keyframe (for the poster fallback)
```

- There are six keyframes at fixed local hours: dawn 06:00 (rose/peach), morning 09:00 (gold), noon 12:30 (blue-green), afternoon 15:30 (warm green), dusk 18:30 (violet-orange), night 21:30 (indigo with moonlit silver highlights).
- Colours are blended in OKLab between neighbouring keyframes, with wraparound past midnight (night → dawn).
- The palette is recomputed once a minute. Changes are eased in over about 2 seconds so nothing snaps.
- The palette drives both the shader uniforms and the CSS custom properties (`--ink`, `--paper`, `--accent`), so the DOM chrome shifts along with the painting. Text contrast against `--paper` must stay ≥ 4.5:1 at every keyframe, and this is enforced by a unit test.
- `LightToggle` in the nav cycles through auto → dawn → … → night → auto. It is a labeled button with an `aria-live` announcement.

## 6. Pond rendering (home, `canvasMode = 'pond'`)

The pond is rendered in four passes each frame.

1. **Ripple simulation**
   - Two ping-pong float render targets at ¼ of the canvas resolution hold the water height field.
   - The update is a damped wave equation.
   - Pointer movement injects small disturbances, scaled by pointer speed.
   - A click or tap adds a larger impulse and spawns a lily bloom at that spot. Blooms are capped at 12, and the oldest fades out first.
2. **Pond composite** (`pond.frag`) is a full-screen quad that layers:
   - a deep-water gradient
   - reflected sky and willow fronds (procedural noise strands that sway slowly)
   - lily pads drawn as instanced quads that drift and bob on the height field
   - blooms
   - reflection distortion from the height-field normals
   - a soft local brightening under the pointer, so the cursor acts as a light source
   - colours taken from the palette uniforms
3. **Painterly pass** (`kuwahara.frag`)
   - An anisotropic Kuwahara filter on the composite, so patches of paint follow the image's structure.
   - Plus a canvas-grain texture and a small amount of hue jitter per region.
   - Uniform `uStrokeSize` sets the brush scale. Its default is tuned by eye, and transitions animate it.
4. **Grade/output**: final palette tint, a vignette, and output colour-space handling.

**Home DOM over the pond**
- A one-line poetic tagline with a typed reveal and a blinking cursor.
- A 2–4 line bio.
- Links (GitHub / LinkedIn / email / résumé PDF if provided).
- Text sits in a corner region that the pond composite deliberately keeps calm (lower contrast) to protect legibility.

## 7. Backdrop (inner pages, `canvasMode = 'backdrop'`)

- The same painterly pass runs over a cheap, slow-moving composition of drifting pond colour fields.
- No ripple simulation runs here.
- Intensity is dimmed by about 70% toward `--paper` so long text is comfortable to read.
- The render loop is throttled to roughly 30fps, since nothing interactive happens in this mode.

## 8. Page transitions

`lib/transition-machine.ts` is a pure state machine:

```
idle --navigate(href)--> out (0→1, ~300ms)
out  --done-->           swap (router.push(href); wait for new route to commit; set canvasMode)
swap --committed-->      in (1→0, ~400ms)
in   --done-->           idle
```

- `TransitionLayer` intercepts clicks on internal links (it wraps `next/link`), runs the machine and writes `transition.progress` to the store.
- The canvas is behind the DOM, so the effect is split between two layers that both react to `progress`:
  - **Canvas:** `uStrokeSize` swells, so the scene dissolves into large abstract dabs.
  - **DOM:** the page content wrapper is masked with an animated brushstroke `mask-image` (a pre-made noise-edged sweep texture, with its position/size driven by a CSS variable set from `progress`). The old content is painted away to reveal the dissolving canvas, and the new content is painted back in. This keeps one WebGL context and no overlay canvas is needed. `transition.frag` adds a matching sweep of colour in the canvas so the two layers line up.
- Navigation while a transition is already running is queued. Only the latest target is kept.
- Browser back/forward does not intercept anything. It runs the `in` half only, so history never feels blocked.
- With `prefers-reduced-motion` or `webglOk = false`, the transition becomes a 200ms opacity cross-fade of the DOM.

## 9. Projects

**List page (`/projects`)**
- Rows show name · one-line summary · year · arrow, sorted by `order`, then by year descending.
- On pointer devices, hovering a row shows a small floating preview of the cover image that follows the cursor. It is the same Kuwahara shader applied to an image texture, rendered in a small separate R3F view (drei `<View>`), so it reuses the single WebGL context. Because that canvas sits behind the DOM, the preview appears *behind* the list text, surfacing through the backdrop paint. This is intentional, and while a preview is visible the row text gets a `--paper` text-shadow so it stays legible.
- On touch devices there is no hover preview. The cover thumbnail is shown inline instead.

**Detail page (`/projects/[slug]`)** contains:
- a hero image
- metadata: role, stack, year, links
- the MDX body

Pages are statically generated.

**Frontmatter schema (Zod)**

```ts
{ title: string; slug: string; summary: string; year: string; order?: number;
  role?: string; stack: string[]; cover: string; links: { label: string; href: string }[] }
```

## 10. Gallery

- **Header:** a one-line caption and an optional external link (e.g. Instagram).
- **Layout:** a CSS-columns masonry grid of `next/image` items with blur placeholders.
- **Brush reveal:** a pure-CSS brush-shaped `mask-image` animated on enter, driven by IntersectionObserver.
- **Lightbox:**
  - Opens on click or Enter.
  - Shows title / medium / year.
  - Arrow keys move between images. Esc closes it and returns focus to the item that opened it.
  - Focus is trapped inside while it is open.
- **`gallery.json` schema (Zod):** `{ src, title, medium?, year?, width, height }[]`. The aspect ratio comes from width/height so the layout doesn't shift as images load.

## 11. Loading, fallbacks, performance

- The canvas is loaded with `next/dynamic` and `ssr: false`, so the server-rendered HTML and text paint immediately.
- Before the canvas is ready, `PosterFallback` shows `public/posters/{lightKeyAt(now)}.webp`. Once shaders compile and the first frame renders, the live canvas cross-fades in over the poster.
- **WebGL detection:** if context creation fails or the context is lost and cannot be restored, set `webglOk = false` and keep the poster permanently.
- **Reduced motion:**
  - No ripple sim and no drifting.
  - The pond renders a single still frame per palette change.
  - Transitions become a cross-fade.
  - The typed reveal shows its text immediately.
- **Performance:**
  - drei `PerformanceMonitor` + `AdaptiveDpr` lower DPR (minimum 0.75) and Kuwahara radius when the frame rate drops.
  - The frameloop pauses when `document.hidden`.
  - Mobile starts at a lower DPR.
- **Targets:**
  - Lighthouse performance ≥ 90 on `/projects` and `/gallery` (mobile profile).
  - A smooth 60fps pond on a recent laptop.
  - No layout shift from canvas or images (CLS < 0.05).

## 12. Accessibility

- All content is semantic HTML. The canvas has `aria-hidden="true"` and `pointer-events` are set so it never blocks the UI.
- Every interactive control is keyboard reachable, with a visible focus style.
- Colour contrast follows §5.
- A skip-to-content link.
- Lang attribute, sensible headings, and an alt text field per gallery image (taken from `title` if no `alt` is given).

## 13. Testing

**Vitest**
- `light.ts`:
  - keyframe hits
  - blending between keyframes
  - midnight wraparound
  - `lightKeyAt` boundaries
  - contrast ≥ 4.5:1 for every keyframe
- `transition-machine.ts`:
  - phase order
  - queued navigation keeps only the latest target
  - back/forward runs only the `in` half
- `content.ts`:
  - valid fixtures pass
  - invalid frontmatter or gallery entries fail with a clear message
  - duplicate slugs fail

**Playwright**
- Each route renders and nav works between them.
- A project detail page opens from the list.
- The gallery lightbox opens, closes on Esc and restores focus.
- With `reducedMotion: 'reduce'`, a poster or still frame is present and nothing animates.
- With WebGL disabled (launch flag), the poster fallback renders and content stays usable.

**Manual (in the browser while building)**
- Shader look across all six light keyframes.
- Mobile Safari/Chrome performance.

## 14. Placeholder content

- The scaffold ships with 3 clearly marked placeholder projects (`PLACEHOLDER` in their titles) and 6 placeholder gallery images. These are generated painterly swatches, not real Monet scans, so there are no licensing issues.
- The six poster images are rendered from the pond scene itself once it works. Until then, temporary gradient posters stand in.
- The owner replaces the bio, links, projects and gallery images.

## 15. Build order

1. Scaffold Next.js + TS + lint + Vitest + Playwright.
2. `lib/light.ts` with its tests, and CSS variables driven by it.
3. Layout, nav, and the three routes with placeholder content and Zod-validated loaders.
4. Persistent `PaintCanvas`: first the backdrop mode, then the pond ripple sim, composite, Kuwahara pass, and the palette uniforms.
5. Transition machine, `TransitionLayer` and the transition shader.
6. Project hover preview, gallery brush reveal and lightbox.
7. Fallbacks (poster, reduced motion, no-WebGL), performance tuning, Playwright suite.
8. Deploy a preview to Vercel.
