# Personal-Website

A personal site whose home page is a live shader drawn as ASCII characters, with the text in a terminal-style panel. Dark and light themes.

Design spec: [docs/specs/2026-10-29-ascii-home-design.md](docs/specs/2026-10-29-ascii-home-design.md)

```bash
npm install
npm run dev    # http://localhost:3000
npm test       # Vitest unit tests
npm run build
```

Stack: Next.js (App Router) · React Three Fiber · drei · maath · zustand.

## Credits

- **Shader:** kishimisu, "An introduction to Shader Art Coding"
  - https://www.youtube.com/watch?v=f4s1h2YETNY
  - https://www.shadertoy.com/view/mtyGWy
- **Adapted from:** the pmndrs `shader-hmr` example (MIT, © 2024 Poimandres). The licence notice is kept in `components/canvas/WaveAsciiMaterial.ts`.
  - https://github.com/pmndrs/examples/tree/main/examples/shader-hmr
  - https://pmndrs.github.io/examples/shader-hmr/
- **Inspiration** (ideas only, no code taken):
  - daoho.dev: https://www.daoho.dev/ · https://github.com/Dao-Ho/portfolio
  - ascii-sharks: https://github.com/stackedlol/ascii-sharks
