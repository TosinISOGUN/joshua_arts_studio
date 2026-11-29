# Joshua Lindenblatt, joshstudio.org

Portfolio site for Joshua Lindenblatt, artist and graphic designer. Built with Astro as a static site.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Local dev server at http://localhost:4321 |
| `npm run build` | Build the site into `dist/` |
| `npm run prepare-art` | Rebuild the artwork from the original files (see below) |

## How the content works

- **All content lives in Sanity** (project `6r5xr1xl`, dataset `production`): collections, works and their images, reviews, and the site's text. Joshua edits it at `/dashboard`; **Publish** there rebuilds the site.
- `src/lib/art.ts` is the only place that reads Sanity, once per build. The dataset is public (it holds only what the site shows), so the build needs no token.
- `scripts/frame-ring.mjs` runs before each build and draws frames onto the works chosen for the home page ring (`src/assets/ring/`).
- `scripts/import-to-sanity.mjs` and `scripts/prepare-art.mjs` were used once to move Joshua's original folders into Sanity. They are kept for reference.

## Dashboard

- `src/pages/dashboard.astro` loads the React app in `src/dashboard/`.
- `worker/index.ts` is its server: `/api/*` reads and writes Sanity with a token held as a Cloudflare secret, and checks the Cloudflare Access sign-in on every request. Only `siteSettings`, `collection-*` and `artwork-*` documents can be changed.
- Local development: `npm run build`, then `npx wrangler dev`. `.dev.vars` (not in git) holds `DEV_NO_AUTH=1` and a Sanity token.

## SEO

Every page has its own title, description, canonical URL and share image (`public/og/`), plus schema.org structured data (Person, WebSite, CollectionPage, VisualArtwork, BreadcrumbList). `/sitemap.xml` lists every page and image; `/robots.txt` points to it.

## Hosting

- **Cloudflare Workers** (`wrangler.jsonc`): static site plus the Worker for `/api/*` and `/media/*`. Cloudflare builds and deploys on every push to `dev`.
- **Preview now:** https://joshua-arts-studio.oluwatomisinisogun.workers.dev, behind a Cloudflare Access sign-in and `noindex` (`public/_headers`).
- **Launch:** joshstudio.org on Joshua's own accounts. Every step is in [HANDOVER.md](HANDOVER.md).

## Still to come

- The enquiry form opens the visitor's email app; it could send directly instead.
- Dashboard: uploading videos, and showing one work in two collections.
