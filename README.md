# ZUI Canvas

A presentation editor on an infinite canvas. Slides sit inside other slides at any scale, and the camera flies between them.

It is a static Next.js site. Decks are kept in the visitor's browser (IndexedDB); there is no server.

## Run it

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run check` | Types, lint and unit tests, side by side |
| `npm run build` | Static site in `out/` |
| `npm run preview` | Serves `out/` on port 4173 |
| `npm run images` | Redraws social previews and app icons from the build in `out/` |
| `npm run verify` | Everything: checks, a build under `/present`, and browser tests on it |
| `npm run test:e2e` | Browser tests against `out/`. Build with `NEXT_PUBLIC_BASE_PATH=/present` first |

## Deploy to GitHub Pages

1. Push to the `main` branch of a GitHub repository.
2. In the repository's settings, under Pages, set the source to "GitHub Actions".

`.github/workflows/deploy.yml` finds the sub-path and domain by itself, so the repository can have any name.

For another host, build with these and upload `out/`:

| Variable | Example | Default |
|---|---|---|
| `NEXT_PUBLIC_BASE_PATH` | `/present` | empty (domain root) |
| `NEXT_PUBLIC_SITE_ORIGIN` | `https://example.com` | `http://localhost:3000` |
| `NEXT_PUBLIC_GA_ID` | `G-XXXXXXXXXX` | empty (no analytics, no cookie question) |

## How it is put together

| Folder | Contents |
|---|---|
| `src/engine` | Canvas engine: scene graph, camera, flights, rendering. No React |
| `src/editor` | Selection, tools, undo, clipboard, mouse and touch input |
| `src/storage` | IndexedDB, autosave, deck file format and validation |
| `src/export` | PNG and standalone HTML export |
| `src/viewer` | Player that gets inlined into exported HTML, bundled by `scripts/build-viewer.mjs` |
| `src/templates` | The built-in decks, written as code |
| `src/components`, `src/app` | Interface and pages |

### Why zooming does not run out of precision

No node stores an absolute position. Each is placed relative to its parent, and the camera is too: it lives in the local space of whichever slide or frame surrounds it. When it zooms far enough, it moves to a smaller frame, creating an empty one if there is nothing there. Coordinates therefore stay close to 1 at any depth. Flights follow van Wijk and Nuij's zoom-and-pan path, computed in logarithms and measured from the nearer end.

### Analytics

Google Analytics loads only after the visitor accepts it, and never sees a deck. The studio's tab title and address contain the deck's title and id, so `src/lib/analytics.ts` reports its own page names and drops GA's automatic navigation tracking. Do not replace it with a stock snippet.

### Adding a template

Write a function in `src/templates` with `DeckBuilder`, and list it in `src/templates/index.ts`. The gallery, its page and the sitemap pick it up. Then run `npm run images` after a build to make its social preview.
