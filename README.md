# RippleOne

> The splash screen agent: describe your app in one sentence and get an animated launch screen you can edit and export for Android, iOS, Flutter and the web.

Live: [rippleone.vercel.app](https://rippleone.vercel.app)

## What it does

- **Generate from a sentence.** The home page chat turns a short brief ("a splash screen for my food delivery app, Bitebox") into an editable splash project.
- **Start from a template.** A gallery of original splash designs with colour variants, search and category filters. Every template name, logo and palette is made for RippleOne and does not copy a real brand.
- **Edit everything.** The editor has layers, a timeline with playback, undo/redo, a colour wheel that offers the design's own colours, and an AI panel for changes like "make the logo bounce".
- **Import designs.** Bring in SVG or image files, or a Figma frame link (with your own Figma token). Canva designs come in as exported SVG/PNG files.
- **Connect a GitHub repo.** Read-only: RippleOne reads the README, app name, brand colours and logo to suggest a matching splash and explain how to add it to your project.
- **Export.**

  | Format | Where it's made |
  |---|---|
  | Video (WebM/MP4, whichever the browser supports), PNG poster, Lottie JSON, Flutter package, native splash files, a full developer bundle (.zip) | In the browser |
  | HTML, React component, project JSON | `POST /api/export` |

## Where data lives

- **Projects** are saved in your browser's `localStorage`. There's no account or cloud sync yet, so use **Back up all** on the Projects page to keep a copy, and **Restore** to load it in another browser (the newer copy of a project always wins).
- **Imported project files and API requests** are validated: colours, fonts and image URLs must be plain, safe values, and every exported HTML/React file escapes what it writes, so a crafted project cannot inject code into an export.
- **GitHub and Figma tokens** are sent only with the request that needs them. They are never stored on the server, and the GitHub token is kept only in your browser if you choose to remember it.
- **Visit counts** (optional, see *Private insights page*) are anonymous: page, feature used, rough location, device and source, stored in Upstash Redis for about 3 months.

## Tech stack

- Next.js 16 (App Router, Turbopack) and React 19
- TypeScript, with Zod for validating every API request
- Plain CSS design tokens in `app/globals.css` (a warm light theme: Floral White, beige, gold and espresso ink)
- A canvas / `requestAnimationFrame` motion engine in `lib/engine`
- AI providers, tried in order: Gemini → Groq → local Ollama → a built-in offline designer (so the app still works with no API key)

## Getting started

```bash
npm install
cp .env.example .env.local   # add at least one AI key (optional; see below)
npm run dev                  # http://localhost:3000
```

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google AI Studio (free tier). First choice. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Groq (free tier). Backup. |
| `OLLAMA_BASE_URL`, `AI_MODEL_NAME` | Local Ollama, for development. |
| `AI_RATE_LIMIT_PER_HOUR` | Per-IP limit on AI requests. |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for share previews (defaults to the Vercel URL). |
| `NEXT_PUBLIC_MAX_PROJECT_SIZE` | Maximum project size accepted by the API, in bytes (default 5 MB). |
| `ADMIN_PATH`, `ADMIN_PASSWORD` | Turn on the private insights page at `/insights/<ADMIN_PATH>` (see below). |
| `STATS_TIMEZONE` | Time zone for the insights page's days, e.g. `Asia/Kolkata` (default UTC). |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis for visit counts on the live site. Vercel adds these when you connect the database (`UPSTASH_REDIS_REST_URL`/`_TOKEN` also work). |

Without any key, the built-in designer still generates and edits splashes.

### Private insights page (optional)

Anonymous visit counts for the site owner: visitors, where they came from, country and device, which templates they open, AI designs, saves and exports, and a live activity feed. It never stores names, emails, IP addresses or what people type, and skips bots and anyone with Do Not Track, Global Privacy Control or the opt-out on the Privacy page.

1. In Vercel, open the project, go to **Storage → Create Database → Upstash for Redis** (free plan) and connect it to the project.
2. Add `ADMIN_PATH` (a random 8+ character string) and `ADMIN_PASSWORD` (10+ characters) under **Settings → Environment Variables**, plus `STATS_TIMEZONE` if you like, then redeploy.
3. Open `https://<your-site>/insights/<ADMIN_PATH>` and log in. Any other address under `/insights` is a normal 404.

In development the counts are kept in memory, so testing never writes to the real database.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint (should pass with no errors) |
| `npm test` | Vitest: template validity, gallery search, save/restore and backup files, AI operations, Figma/GitHub input parsing, export API |
| `npm run test:e2e` | Playwright browser tests. **Chrome desktop + phone:** search, template → editor → save → restore, real downloads (project, React, PNG, video), the generate flow with mocked AI, the 404 page, an axe accessibility audit of every main page (WCAG 2.1 AA, no serious issues), keyboard checks (visible focus, dialogs trap focus and close on Esc) and touch/phone layout. **Firefox + WebKit (Safari's engine):** the core flows and downloads. Run `npx playwright install firefox webkit` once. Reuses a dev server on :3000 if one is running. |
| `npx tsc --noEmit -p .` | Type check |

## Project structure

```
app/
  page.tsx                 Home: the splash screen agent chat
  templates/               Template gallery and detail pages
  editor/                  Editor (new project, or from a template)
  dashboard/               Projects saved in this browser
  privacy/, terms/         Plain-language legal pages
  api/
    ai/                    chat, generate, modify, status
    export/                HTML / React / JSON export
    import/figma/          Figma frame import + image proxy
    github/                Read-only repo summary
components/
  home/                    Agent chat, GitHub connect, animated title
  editor/, studio/         Editor shell, stage, timeline, inspector, colour wheel, import/export dialogs
  templates/               Gallery grid, motion player, detail view
  shell/                   App shell, launch splash
lib/
  ai/                      Providers, prompts, spec builder, offline designer
  engine/                  Animation, canvas rendering, project operations
  export/                  Lottie, Flutter, native splash generators
  import/                  SVG / image / Figma import
  github/                  Repo reading and chat context
  templates/               Original template library
generators/                HTML and React code generators
types/project.ts           Project and layer schema
```

## License

MIT © RippleOne
