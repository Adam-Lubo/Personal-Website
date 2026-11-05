# Personal-Website

A personal site whose home page is glowing moon jellies drawn as tiles on an ASCII character grid: they swim around the screen, bounce off each other, and a click sends a ring through the water that pushes them away and lights them up. The text sits in a terminal-style panel. Dark and light themes.

This is the `jellyfish-home` branch, an experiment to compare against the ASCII wave home on `ascii-home`.

Design specs: [docs/specs/2026-11-05-jellyfish-home-design.md](docs/specs/2026-11-05-jellyfish-home-design.md) (the jellies), building on [docs/specs/2026-10-29-ascii-home-design.md](docs/specs/2026-10-29-ascii-home-design.md) (everything else)

```bash
npm install
npm run dev    # http://localhost:3000
npm test       # Vitest unit tests
npm run build
```

Stack: Next.js (App Router) · zustand · a plain 2D canvas (no WebGL).

## Credits

- **Inspiration** (ideas only, no code taken; the jellies are written from scratch):
  - daoho.dev: https://www.daoho.dev/ · https://github.com/Dao-Ho/portfolio
  - ascii-sharks: https://github.com/stackedlol/ascii-sharks
