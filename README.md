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

- **Artwork** lives in `src/assets/art/<collection>/<group>/NN.webp` with its details in `src/data/art.json`. Both are written by `scripts/prepare-art.mjs` from Joshua's original folders, which sit outside the repository at `../assets/web_artwork/<Category>/<Category>/<Title. Year. Medium>/`. A folder is one work; a folder with several images is shown as one set.
- **Hand-kept details** are in `content/art-meta.json`: collection order and text, title fixes, image order inside a set, the home page picks, and the alt text for every image (keyed by original file name). Add alt text there for any new image.
- **Site text** (bio, skills, education, tools, commissions, contact) is in `src/data/site.json`.
- `src/lib/art.ts` is the only place that reads these files. When Sanity is connected, it changes and the pages stay the same.

## SEO

Every page has its own title, description, canonical URL and share image (`public/og/`), plus schema.org structured data (Person, WebSite, CollectionPage, VisualArtwork, BreadcrumbList). `/sitemap.xml` lists every page and image; `/robots.txt` points to it.

## Hosting

- **Preview:** Vercel. `vercel.json` sends `noindex` so the preview stays out of search results.
- **Production (planned):** Cloudflare Pages on joshstudio.org. `public/_headers` holds the headers there; no `noindex`.

## Still to come

- Sanity as the content store, a private `/dashboard` for Joshua (Cloudflare Access login), and publishing that rebuilds the site.
- The enquiry form currently opens the visitor's email app; it can send directly once the Cloudflare account exists.
