// Turns Joshua's original files into web masters and one data file.
//
// Input:  ../assets/web_artwork/<Category>/<Category>/<Title. Year. Medium>/<files>   (originals, kept out of git)
//         ../assets/Signiture and profile picture/
//         content/art-meta.json   (collection order and text, title fixes, image order, home picks, alt text)
// Output: src/assets/art/<collection>/<group>/<nn>.webp   (max 2400 px, metadata stripped; Astro makes the sizes)
//         public/og/<collection>/<group>.jpg               (1200 x 630 share images)
//         public/media/*.mp4 + poster                       (video, compressed)
//         src/assets/site/*, public/icons/*                 (portrait, signature mask, favicons)
//         src/data/art.json
//
// Run again whenever Joshua sends new work. Existing outputs are reused unless --force is given.
// When Sanity takes over, art.json is the import file.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const ASSETS = path.resolve(ROOT, "..", "assets");
const ART_IN = path.join(ASSETS, "web_artwork");
const FORCE = process.argv.includes("--force");
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "art-meta.json"), "utf8"));

const slugify = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const mkdir = (p) => fs.mkdirSync(p, { recursive: true });
const fresh = (out) => FORCE || !fs.existsSync(out);
const IMG = /\.(jpe?g|png|webp)$/i;
const VID = /\.(mp4|mov|webm)$/i;
const BG = { r: 238, g: 239, b: 235 }; // matches --paper in the site

function parseFolder(name) {
  const m = name.match(/^(.*?)\s*\.\s*(\d{4}(?:\s*-\s*\d{4})?)\s*\.\s*(.+)$/);
  if (!m) throw new Error(`Folder name is not "Title. Year. Medium": ${name}`);
  const rawTitle = m[1].trim();
  const title = meta.titleFix[rawTitle] ?? rawTitle;
  const year = m[2].replace(/\s+/g, "");
  const rawMedium = m[3].trim();
  const medium = meta.mediumFix[rawMedium] ?? rawMedium.charAt(0).toUpperCase() + rawMedium.slice(1);
  return { title, year, medium };
}

async function master(src, out) {
  if (!fresh(out)) return sharp(out).metadata();
  mkdir(path.dirname(out));
  await sharp(src, { limitInputPixels: false })
    .rotate()
    .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86, effort: 5 })
    .toFile(out);
  return sharp(out).metadata();
}

async function ogImage(src, out) {
  if (!fresh(out)) return;
  mkdir(path.dirname(out));
  const art = await sharp(src).resize({ width: 1120, height: 570, fit: "inside" }).toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: BG } })
    .composite([{ input: art, gravity: "center" }])
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(out);
}

function video(src, base) {
  const mp4 = path.join(ROOT, "public", "media", `${base}.mp4`);
  const poster = path.join(ROOT, "src", "assets", "media", `${base}-poster.webp`);
  mkdir(path.dirname(mp4)); mkdir(path.dirname(poster));
  if (fresh(mp4)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-vf", "scale=960:-2", "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", mp4]);
  if (fresh(poster)) {
    const tmp = poster.replace(/\.webp$/, ".png");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "3", "-i", src, "-frames:v", "1", tmp]);
    execFileSync(process.execPath, ["-e", `require("sharp")(${JSON.stringify(tmp)}).resize(1600).webp({quality:84}).toFile(${JSON.stringify(poster)}).then(()=>require("fs").unlinkSync(${JSON.stringify(tmp)}))`], { cwd: ROOT });
  }
  return { src: `/media/${base}.mp4`, poster: path.relative(path.join(ROOT, "src"), poster).replace(/\\/g, "/") };
}

const missingAlt = [];
const collections = [];
for (const c of meta.collections) {
  const dir = path.join(ART_IN, c.folder, c.folder);
  const groups = [];
  for (const folder of fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort((a, b) => a.localeCompare(b))) {
    const info = parseFolder(folder);
    const slug = slugify(info.title);
    const files = fs.readdirSync(path.join(dir, folder)).filter((f) => IMG.test(f) || VID.test(f));
    const order = meta.order[info.title] ?? [];
    files.sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      return a.localeCompare(b, undefined, { numeric: true });
    });
    const images = [], videos = [];
    let n = 0;
    for (const f of files) {
      const src = path.join(dir, folder, f);
      if (VID.test(f)) {
        const v = video(src, `${c.slug}-${slug}`);
        videos.push({ ...v, label: meta.videos[f] ?? info.title, source: f });
        continue;
      }
      n++;
      const rel = `assets/art/${c.slug}/${slug}/${String(n).padStart(2, "0")}.webp`;
      const m = await master(src, path.join(ROOT, "src", rel));
      const alt = meta.alts[f];
      if (!alt) missingAlt.push(`${c.slug}/${slug}: ${f}`);
      images.push({ file: rel, width: m.width, height: m.height, alt: alt ?? info.title, source: f });
      if (n === 1) await ogImage(path.join(ROOT, "src", rel), path.join(ROOT, "public", "og", c.slug, `${slug}.jpg`));
    }
    groups.push({ slug, ...info, folder, images, videos });
    process.stdout.write(".");
  }
  const coverGroup = groups.find((g) => g.images.some((i) => i.source === c.cover)) ?? groups[0];
  const cover = coverGroup.images.find((i) => i.source === c.cover) ?? coverGroup.images[0];
  await ogImage(path.join(ROOT, "src", cover.file), path.join(ROOT, "public", "og", `${c.slug}.jpg`));
  // Optional moving cover for the home page band: a silent loop at the source resolution.
  let coverVideo;
  if (c.coverVideo) {
    const vg = groups.find((g) => g.videos.some((v) => v.source === c.coverVideo));
    if (!vg) throw new Error(`Cover video not found: ${c.coverVideo}`);
    const out = path.join(ROOT, "public", "media", `${c.slug}-cover.mp4`);
    // coverTrim [start, end] in seconds keeps only that part of the clip (e.g. without the logo sting).
    const trim = c.coverTrim ? ["-ss", String(c.coverTrim[0]), "-to", String(c.coverTrim[1])] : [];
    if (fresh(out)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(dir, vg.folder, c.coverVideo), ...trim, "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
    // Poster: the first moment of the loop itself, so the still matches what plays.
    const posterOut = path.join(ROOT, "src", "assets", "media", `${c.slug}-cover-poster.webp`);
    if (fresh(posterOut)) {
      const frame = execFileSync("ffmpeg", ["-loglevel", "error", "-ss", "0.4", "-i", out, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], { maxBuffer: 64 << 20 });
      await sharp(frame).resize(1600).webp({ quality: 84 }).toFile(posterOut);
    }
    coverVideo = { src: `/media/${c.slug}-cover.mp4`, poster: path.relative(path.join(ROOT, "src"), posterOut).split(path.sep).join("/") };
  }
  collections.push({ slug: c.slug, title: c.title, description: c.description, bandFocus: c.bandFocus, cover: { group: coverGroup.slug, file: cover.file }, ...(coverVideo ? { coverVideo } : {}), groups });
}

// Home picks point at images by their original file name.
const find = (source) => {
  for (const c of collections) for (const g of c.groups) { const i = g.images.findIndex((x) => x.source === source); if (i !== -1) return { collection: c.slug, group: g.slug, index: i }; }
  throw new Error(`Home pick not found: ${source}`);
};
const home = { collage: meta.home.collage.map(find), selected: meta.home.selected.map(find), ring: (meta.home.ring ?? []).map(find) };

// Portrait, signature (as a recolourable mask) and icons.
const SITE_IN = path.join(ASSETS, "Signiture and profile picture");
const siteOut = path.join(ROOT, "src", "assets", "site");
mkdir(siteOut); mkdir(path.join(ROOT, "public", "icons"));
await sharp(path.join(SITE_IN, "Screenshot_20261128_122548_Instagram.jpg")).webp({ quality: 88 }).toFile(path.join(siteOut, "joshua.webp"));
const sigTrim = await sharp(path.join(SITE_IN, "Signiture .png")).trim().resize({ width: 900 }).png().toBuffer();
// The signature keeps its transparency; the site recolours it with CSS mask-image.
const sigMeta = await sharp(sigTrim).metadata();
await sharp(sigTrim).toFile(path.join(ROOT, "public", "signature.png"));
const icon = async (size, file, pad) => {
  const inner = Math.round(size * (1 - pad * 2));
  const mark = await sharp(sigTrim).resize({ width: inner, height: inner, fit: "inside" }).png().toBuffer();
  const mm = await sharp(mark).metadata();
  const cream = await sharp({ create: { width: mm.width, height: mm.height, channels: 4, background: "#efe9dc" } }).composite([{ input: mark, blend: "dest-in" }]).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: "#1b1c20" } }).composite([{ input: cream, gravity: "center" }]).png().toFile(path.join(ROOT, "public", "icons", file));
};
await icon(32, "favicon-32.png", 0.1);
await icon(180, "apple-touch-icon.png", 0.16);
await icon(512, "icon-512.png", 0.16);

// Share images for the home and About pages.
await ogImage(path.join(siteOut, "joshua.webp"), path.join(ROOT, "public", "og", "about.jpg"));
{
  const out = path.join(ROOT, "public", "og", "home.jpg");
  if (fresh(out)) {
    const picks = home.collage.map((p) => { const c = collections.find((x) => x.slug === p.collection); return c.groups.find((g) => g.slug === p.group).images[p.index].file; });
    const tiles = await Promise.all(picks.map((f, n) => sharp(path.join(ROOT, "src", f)).resize(236, 236, { fit: "cover" }).extend({ top: 8, bottom: 8, left: 8, right: 8, background: "#fbfbf8" })
      .rotate([-5, 3, -2, 4, -3][n], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()));
    await sharp({ create: { width: 1200, height: 630, channels: 3, background: BG } })
      .composite(tiles.map((t, n) => ({ input: t, left: 22 + n * 232, top: n % 2 ? 210 : 170 })))
      .jpeg({ quality: 84, mozjpeg: true }).toFile(out);
  }
}

const out = { generated: new Date().toISOString().slice(0, 10), signature: { width: sigMeta.width, height: sigMeta.height }, collections, home };
fs.writeFileSync(path.join(ROOT, "src", "data", "art.json"), JSON.stringify(out, null, 1));
const total = collections.reduce((s, c) => s + c.groups.reduce((t, g) => t + g.images.length, 0), 0);
console.log(`\n${collections.length} collections, ${collections.reduce((s, c) => s + c.groups.length, 0)} groups, ${total} images.`);
if (missingAlt.length) console.log("Missing alt text:\n  " + missingAlt.join("\n  "));
