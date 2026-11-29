// Imports the site's content into Sanity: every image, video and text the site shows today.
//
// Reads:  src/data/art.json, src/data/site.json, content/art-meta.json and the files they point to.
// Writes: Sanity project PUBLIC_SANITY_PROJECT_ID, dataset PUBLIC_SANITY_DATASET (from .env), using
//         SANITY_WRITE_TOKEN (Editor). No packages needed: plain HTTP to the Sanity API.
//
// Safe to run again: files already in Sanity (same SHA-1) are reused, not uploaded twice, and documents have
// fixed ids, so they are replaced in place. Run with --dry to see what would be written.
//
// Document types (the /dashboard edits these):
//   siteSettings  (id "siteSettings")  name, studio, wallText, heroLine, bio[], skills[], education[], tools[],
//                                      commissions{}, email, instagram{}, portrait (image), home{collage, selected, ring}
//   collection    (id "collection-<slug>")  title, slug, order, description, theme ("paper" | "night"), bandFocus,
//                                      cover {artwork ref, imageKey}, coverVideo (file), coverPoster (image)
//   artwork       (id "artwork-<slug>")     title, slug, year, medium, collection ref, order, sourceFolder,
//                                      images[] {_key, image, alt, source}, videos[] {_key, file, poster, label, source}
//   A "pick" (home lists, collection cover) = { artwork: reference, imageKey: the _key of one of its images }.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = path.resolve(import.meta.dirname, "..");
process.loadEnvFile(path.join(ROOT, ".env"));
const PROJECT = process.env.PUBLIC_SANITY_PROJECT_ID;
const DATASET = process.env.PUBLIC_SANITY_DATASET;
const TOKEN = process.env.SANITY_WRITE_TOKEN;
const DRY = process.argv.includes("--dry");
if (!PROJECT || !DATASET || !TOKEN) throw new Error("Missing Sanity settings in .env");

const API = `https://${PROJECT}.api.sanity.io/v2025-02-19`;
const auth = { Authorization: `Bearer ${TOKEN}` };
const art = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/art.json"), "utf8"));
const site = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/site.json"), "utf8"));
const WALL_TEXT = "JOSH’S STUDIO ARTS";   // the words on the curved wall of the home room

async function call(url, init = {}, tries = 4) {
  for (let n = 1; ; n++) {
    try {
      const res = await fetch(url, { ...init, headers: { ...auth, ...(init.headers || {}) } });
      if (res.ok) return res.json();
      const body = await res.text();
      if (res.status < 500 && res.status !== 429) throw Object.assign(new Error(`${res.status} ${body.slice(0, 300)}`), { fatal: true });
      throw new Error(`${res.status} ${body.slice(0, 200)}`);
    } catch (e) {
      if (e.fatal || n >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1500 * n));
    }
  }
}

// Upload a file once; reuse the existing asset when Sanity already has the same bytes.
const uploaded = new Map();
async function asset(rel, kind) {
  if (uploaded.has(rel)) return uploaded.get(rel);
  const file = path.join(ROOT, rel);
  const buf = fs.readFileSync(file);
  const sha1 = crypto.createHash("sha1").update(buf).digest("hex");
  const type = kind === "image" ? "sanity.imageAsset" : "sanity.fileAsset";
  const q = encodeURIComponent(`*[_type == "${type}" && sha1hash == $h][0]._id`);
  const found = (await call(`${API}/data/query/${DATASET}?query=${q}&%24h=${encodeURIComponent(JSON.stringify(sha1))}`)).result;
  let id = found;
  if (!id && DRY) id = `dry-${kind}-${sha1.slice(0, 8)}`;
  if (!id) {
    const mime = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4" }[path.extname(file).toLowerCase()];
    const res = await call(`${API}/assets/${kind === "image" ? "images" : "files"}/${DATASET}?filename=${encodeURIComponent(path.basename(file))}`,
      { method: "POST", headers: { "Content-Type": mime }, body: buf });
    id = res.document._id;
    process.stdout.write(kind === "image" ? "+" : "V");
  } else process.stdout.write(".");
  const ref = { _type: kind, asset: { _type: "reference", _ref: id } };
  uploaded.set(rel, ref);
  return ref;
}

// Run uploads a few at a time.
async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) { const n = i++; out[n] = await fn(items[n], n); } }));
  return out;
}

const key = (n) => `img${String(n + 1).padStart(2, "0")}`;
const artworkId = (slug) => `artwork-${slug}`;
const pick = (p, n) => {
  const g = art.collections.find((c) => c.slug === p.collection).groups.find((x) => x.slug === p.group);
  return { _type: "pick", _key: `p${n}`, artwork: { _type: "reference", _ref: artworkId(g.slug) }, imageKey: key(p.index) };
};

console.log(`Sanity ${PROJECT}/${DATASET}${DRY ? " (dry run: nothing written)" : ""}`);
const docs = [];

// Artworks (each of Joshua's folders), with their images and videos.
const jobs = [];
for (const c of art.collections) for (const [gi, g] of c.groups.entries()) jobs.push({ c, g, gi });
process.stdout.write(`Images and videos for ${jobs.length} artworks: `);
const artworks = await pool(jobs, 4, async ({ c, g, gi }) => ({
  _id: artworkId(g.slug), _type: "artwork",
  title: g.title, slug: { _type: "slug", current: g.slug }, year: g.year, medium: g.medium,
  collection: { _type: "reference", _ref: `collection-${c.slug}` }, order: gi + 1, sourceFolder: g.folder,
  images: await Promise.all(g.images.map(async (img, n) => ({ _type: "artImage", _key: key(n), image: await asset(`src/${img.file}`, "image"), alt: img.alt, source: img.source }))),
  videos: await Promise.all(g.videos.map(async (v, n) => ({
    _type: "artVideo", _key: `vid${n + 1}`, file: await asset(`public${v.src}`, "file"),
    poster: await asset(`src/${v.poster}`, "image"), label: v.label, source: v.source,
  }))),
}));
docs.push(...artworks);
console.log();

// Collections, in Joshua's order.
for (const [ci, c] of art.collections.entries()) {
  const g = c.groups.find((x) => x.slug === c.cover.group);
  const doc = {
    _id: `collection-${c.slug}`, _type: "collection",
    title: c.title, slug: { _type: "slug", current: c.slug }, order: ci + 1, description: c.description,
    theme: c.slug === "wyld" ? "night" : "paper", bandFocus: c.bandFocus,
    cover: { _type: "pick", artwork: { _type: "reference", _ref: artworkId(g.slug) }, imageKey: key(g.images.findIndex((i) => i.file === c.cover.file)) },
  };
  if (c.coverVideo) {
    doc.coverVideo = await asset(`public${c.coverVideo.src}`, "file");
    doc.coverPoster = await asset(`src/${c.coverVideo.poster}`, "image");
  }
  docs.push(doc);
}

// Site settings: Joshua's text, the home picks and the wall text.
const { _about, url, ...text } = site;
docs.push({
  _id: "siteSettings", _type: "siteSettings", ...text,
  wallText: WALL_TEXT,
  portrait: await asset("src/assets/site/joshua.webp", "image"),
  skills: site.skills.map((s, n) => ({ _type: "skill", _key: `s${n}`, ...s })),
  education: site.education.map((s, n) => ({ _type: "school", _key: `e${n}`, ...s })),
  tools: site.tools.map((s, n) => ({ _type: "tool", _key: `t${n}`, ...s })),
  reviews: [],
  home: { collage: art.home.collage.map(pick), selected: art.home.selected.map(pick), ring: art.home.ring.map(pick) },
});
console.log();

// Every pick must point at a real image.
for (const d of docs.filter((x) => x._type !== "artwork")) {
  const picks = d._type === "collection" ? [d.cover] : [...d.home.collage, ...d.home.selected, ...d.home.ring];
  for (const p of picks) {
    const a = artworks.find((x) => x._id === p.artwork._ref);
    if (!a || !a.images.some((i) => i._key === p.imageKey)) throw new Error(`Broken pick in ${d._id}: ${p.artwork._ref} ${p.imageKey}`);
  }
}

if (DRY) {
  console.log(`Would write ${docs.length} documents: ${artworks.length} artworks, ${art.collections.length} collections, 1 site settings.`);
} else {
  const res = await call(`${API}/data/mutate/${DATASET}?returnIds=true&visibility=sync`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mutations: docs.map((d) => ({ createOrReplace: d })) }),
  });
  console.log(`Wrote ${res.results.length} documents (transaction ${res.transactionId}).`);
}
console.log(`${uploaded.size} files referenced.`);
