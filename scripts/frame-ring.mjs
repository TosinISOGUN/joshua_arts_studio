// Bakes a gallery frame into each hero ring picture: src/assets/ring/<artwork>--<image>.webp (transparent margin, alpha WebP).
//
// Why baked and not CSS: the ring turns in 3D, and browsers do not antialias the outer edge of a 3D-turned box,
// so CSS frames looked jagged as they swung past the edges of the screen. A frame drawn inside an image with a
// transparent margin has its visible edge inside the texture, where the GPU smooths it like any other pixel.
//
// Runs before every build (npm run build). It reads the ring picks from Sanity, so when Joshua changes them in the
// dashboard the next build frames the new works. Unchanged picks are reused (manifest.json). `--force` redraws all.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const FORCE = process.argv.includes("--force");
const PROJECT = process.env.PUBLIC_SANITY_PROJECT_ID || "6r5xr1xl";
const DATASET = process.env.PUBLIC_SANITY_DATASET || "production";
const OUT = path.join(ROOT, "src", "assets", "ring");
fs.mkdirSync(OUT, { recursive: true });
// Records which work and frame each file holds, so a changed ring pick is redrawn.
const MANIFEST = path.join(OUT, "manifest.json");
const done = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {};

const ART_H = 900;   // artwork height inside the frame
const F = 70;        // moulding width
const M = 26;        // transparent margin (room for the wall shadow, and the smooth edge)

// Moulding profiles, outer edge to sight edge. Light falls from the upper left.
const STYLES = {
  gilt: { stops: [[0, "#5a3f12"], [0.06, "#e9cf7e"], [0.16, "#b48a35"], [0.3, "#7d5b1d"], [0.46, "#d9b866"], [0.62, "#fbeaa6"], [0.76, "#b78f3c"], [0.86, "#6e5018"], [0.92, "#e7c97a"], [1, "#4a3410"]], grain: 0.10 },
  walnut: { stops: [[0, "#1d120b"], [0.08, "#6a4630"], [0.22, "#4a2f1e"], [0.5, "#5d3c27"], [0.74, "#3a2416"], [0.84, "#24160d"], [0.88, "#d4b062"], [0.93, "#8a6a2c"], [1, "#2a1a0e"]], grain: 0.34, wood: true },
  black: { stops: [[0, "#050506"], [0.1, "#3a3a3f"], [0.24, "#141416"], [0.6, "#1d1d20"], [0.8, "#0c0c0d"], [0.86, "#e1c06d"], [0.92, "#9b7b32"], [1, "#0a0a0b"]], grain: 0.05 },
  oak: { stops: [[0, "#8c7454"], [0.08, "#e8d8bc"], [0.3, "#d5c09d"], [0.6, "#cbb38d"], [0.82, "#b39873"], [0.9, "#f3e8d4"], [1, "#7d6648"]], grain: 0.22, wood: true },
};
const ORDER = ["gilt", "walnut", "black", "oak"];

const grad = (id, x1, y1, x2, y2, stops) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;

function frameSvg(W, H, aw, ah, style) {
  const s = STYLES[style];
  const x0 = M, y0 = M, x1 = M + W, y1 = M + H;               // outer edge of the frame
  const ix0 = x0 + F, iy0 = y0 + F, ix1 = x1 - F, iy1 = y1 - F;  // sight edge
  const sides = {
    top: { box: [x0, y0, W, F], pts: `${x0},${y0} ${x1},${y0} ${ix1},${iy0} ${ix0},${iy0}`, g: [0, y0, 0, iy0], light: "rgba(255,255,255,.16)", along: "h" },
    left: { box: [x0, y0, F, H], pts: `${x0},${y0} ${ix0},${iy0} ${ix0},${iy1} ${x0},${y1}`, g: [x0, 0, ix0, 0], light: "rgba(255,255,255,.05)", along: "v" },
    right: { box: [ix1, y0, F, H], pts: `${x1},${y0} ${x1},${y1} ${ix1},${iy1} ${ix1},${iy0}`, g: [x1, 0, ix1, 0], light: "rgba(0,0,0,.16)", along: "v" },
    bottom: { box: [x0, iy1, W, F], pts: `${x0},${y1} ${ix0},${iy1} ${ix1},${iy1} ${x1},${y1}`, g: [0, y1, 0, iy1], light: "rgba(0,0,0,.26)", along: "h" },
  };
  const defs = Object.entries(sides).map(([k, v]) => grad(`p-${k}`, ...v.g, s.stops)).join("");
  // Grain runs along each side: stretched noise, horizontal on top and bottom, vertical on the sides.
  const fq = s.wood ? ["0.0035 0.09", "0.09 0.0035"] : ["0.6 0.6", "0.6 0.6"];
  const noise = (id, f) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="3" seed="${style.length * 7}"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 0.95"/></filter>`;
  const body = Object.entries(sides).map(([k, v]) => `
    <clipPath id="c-${k}"><polygon points="${v.pts}"/></clipPath>
    <polygon points="${v.pts}" fill="url(#p-${k})"/>
    <rect x="${v.box[0]}" y="${v.box[1]}" width="${v.box[2]}" height="${v.box[3]}" filter="url(#n-${v.along})" opacity="${s.grain}" clip-path="url(#c-${k})"/>
    <polygon points="${v.pts}" fill="${v.light}"/>`).join("");
  // Mitre seams and the shadow the moulding throws onto the work.
  const seam = (a, b, c, d) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="rgba(0,0,0,.28)" stroke-width="1.6"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 2 * M}" height="${H + 2 * M}">
  <defs>${defs}${noise("n-h", fq[0])}${noise("n-v", fq[1])}
    <linearGradient id="sh-t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <linearGradient id="sh-l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".26"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  </defs>
  <rect x="${ix0}" y="${iy0}" width="${aw}" height="${Math.round(F * 0.32)}" fill="url(#sh-t)"/>
  <rect x="${ix0}" y="${iy0}" width="${Math.round(F * 0.22)}" height="${ah}" fill="url(#sh-l)"/>
  ${body}
  ${seam(x0, y0, ix0, iy0)}${seam(x1, y0, ix1, iy0)}${seam(x0, y1, ix0, iy1)}${seam(x1, y1, ix1, iy1)}
</svg>`;
}

const shadowSvg = (W, H) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 2 * M}" height="${H + 2 * M}">
  <filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <rect x="${M + 4}" y="${M + 12}" width="${W - 8}" height="${H - 8}" fill="rgba(24,20,12,.42)" filter="url(#b)"/>
</svg>`;

// Network calls retry a few times, so one dropped connection does not fail a build.
async function get(url) {
  for (let n = 1; ; n++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; }
    catch (e) { if (n >= 4) throw e; await new Promise((r) => setTimeout(r, 1500 * n)); }
  }
}

// The ring picks, in order: the image each one names (or the artwork's first image, the same fallback the site
// uses). Each framed file is named after its work and image (<artwork slug>--<image key>.webp), not its position,
// so hiding or deleting one work never shifts the other pictures onto the wrong links. HeroRing.astro builds the
// same name with ringFile().
const Q = `*[_id == "siteSettings"][0].home.ring[]{
  "slug": artwork->slug.current,
  "key": coalesce(artwork->images[_key == ^.imageKey][0]._key, artwork->images[0]._key),
  "url": coalesce(artwork->images[_key == ^.imageKey][0].image.asset->url, artwork->images[0].image.asset->url)
}`;
const res = await get(`https://${PROJECT}.api.sanity.io/v2025-02-19/data/query/${DATASET}?query=${encodeURIComponent(Q)}&perspective=published`);
const picks = ((await res.json()).result ?? []).filter((p) => p?.slug && p.key && p.url);
const name = (p) => `${p.slug}--${p.key}.webp`;

// Files no pick uses any more are removed.
const keep = new Set(picks.map(name));
for (const f of fs.readdirSync(OUT)) {
  if (f.endsWith(".webp") && !keep.has(f)) { fs.unlinkSync(path.join(OUT, f)); delete done[f]; }
}

for (const [n, p] of picks.entries()) {
  const file = p.url;
  const out = path.join(OUT, name(p));
  const style = ORDER[n % ORDER.length];
  const key = `${file} ${style} v2`;
  if (!FORCE && fs.existsSync(out) && done[path.basename(out)] === key) continue;
  // A large enough copy from the Sanity CDN (the art is drawn 900 px high inside the frame).
  const src = Buffer.from(await (await get(`${file}?w=1600&h=1600&fit=max`)).arrayBuffer());
  const m = await sharp(src).metadata();
  const aspect = Math.min(1.7, Math.max(0.6, m.width / m.height)); // same limits the ring uses
  const aw = Math.round(ART_H * aspect), ah = ART_H;
  const W = aw + 2 * F, H = ah + 2 * F;
  const artBuf = await sharp(src).resize(aw, ah, { fit: "cover", position: "centre" }).toBuffer();
  await sharp({ create: { width: W + 2 * M, height: H + 2 * M, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: Buffer.from(shadowSvg(W, H)), left: 0, top: 0 },
      { input: artBuf, left: M + F, top: M + F },
      { input: Buffer.from(frameSvg(W, H, aw, ah, style)), left: 0, top: 0 },
    ])
    .webp({ quality: 86, alphaQuality: 90, effort: 5 })
    .toFile(out);
  done[path.basename(out)] = key;
  fs.writeFileSync(MANIFEST, JSON.stringify(done, null, 1));
  console.log(`${path.basename(out)}  ${style.padEnd(6)}  ${W + 2 * M}x${H + 2 * M}  ${file.split("/").pop()}`);
}
fs.writeFileSync(MANIFEST, JSON.stringify(done, null, 1));
console.log(`Ring: ${picks.length} framed pictures.`);
