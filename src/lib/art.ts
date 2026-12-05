// Content access: everything the site shows comes from Sanity, fetched once per build.
// Joshua edits it in /dashboard; publishing there rebuilds the site. The dataset is public (it holds only what
// the website shows), so no token is needed to read it.
//
// Pages use the shapes below and never talk to Sanity themselves. Images are Sanity CDN URLs; `srcset()` builds
// responsive WebP sizes from them. Local files (the framed ring pictures, the signature) still go through astro:assets.
import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";

const PROJECT = import.meta.env.PUBLIC_SANITY_PROJECT_ID || "6r5xr1xl";
const DATASET = import.meta.env.PUBLIC_SANITY_DATASET || "production";
const SITE_URL = "https://joshstudio.org";

export type Img = { key: string; file: string; width: number; height: number; alt: string; source: string };
export type Video = { src: string; poster: string; label: string; uploaded?: string };
export type Group = { slug: string; title: string; year: string; medium: string; images: Img[]; videos: Video[] };
export type Collection = {
  slug: string; title: string; description: string; theme: "paper" | "night"; bandFocus: string;
  cover: { group: string; file: string; alt: string }; coverVideo?: { src: string; poster: string }; groups: Group[];
};
// A client review; `work` is the piece it was about, when it is still on the site.
export type Review = { quote: string; name: string; context?: string; work?: { collection: string; group: string; title: string } };
type Pick = { collection: string; group: string; imageKey: string };
type Site = {
  name: string; shortName: string; studio: string; url: string; role: string; wallText: string; heroLine: string;
  homeIntro: string; bio: string[]; skills: { name: string; detail?: string }[]; education: { school: string; program: string }[];
  tools: { name: string; for: string }[]; commissions: { lede: string; takes: string[]; pricing: string };
  email: string; instagram: { handle: string; url: string }; reviews: Review[]; portrait?: string;
  cta?: { headline?: string; highlight?: string; sub?: string };
};

const pickQ = `{"collection": artwork->collection->slug.current, "group": artwork->slug.current, imageKey}`;
const QUERY = `{
  "site": *[_id == "siteSettings"][0]{
    name, shortName, studio, role, wallText, heroLine, homeIntro, bio, skills[]{name, detail}, education[]{school, program},
    tools[]{name, for}, commissions, email, instagram, cta,
    "reviews": reviews[hidden != true && defined(quote) && defined(name)]{ quote, name, context,
      "work": artwork->{ "collection": collection->slug.current, "group": slug.current, title } },
    "portrait": portrait.asset->url,
    "home": home{ "collage": collage[]${pickQ}, "selected": selected[]${pickQ}, "ring": ring[]${pickQ} }
  },
  "collections": *[_type == "collection" && hidden != true] | order(order asc){
    "slug": slug.current, title, description, theme, bandFocus,
    "cover": cover{ "group": artwork->slug.current, imageKey },
    "coverImage": coverImage.asset->url,
    "coverVideo": coverVideo.asset->url, "coverPoster": coverPoster.asset->url,
    "groups": *[_type == "artwork" && references(^._id) && hidden != true && count(images) > 0] | order(order asc){
      "slug": slug.current, title, year, medium,
      "images": images[]{ "key": _key, alt, source, "file": image.asset->url,
        "width": image.asset->metadata.dimensions.width, "height": image.asset->metadata.dimensions.height },
      "videos": coalesce(videos[defined(file.asset)]{ "src": file.asset->url, "poster": poster.asset->url, "uploaded": file.asset->_createdAt, label }, [])
    }
  }
}`;

async function load() {
  const url = `https://${PROJECT}.api.sanity.io/v2025-02-19/data/query/${DATASET}?query=${encodeURIComponent(QUERY)}&perspective=published`;
  for (let n = 1; ; n++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Sanity ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return (await res.json()).result;
    } catch (e) {
      if (n >= 4) throw e;
      await new Promise((r) => setTimeout(r, 1000 * n));
    }
  }
}
const data = await load();
if (!data?.site || !data.collections?.length) throw new Error("Sanity returned no content");

export const site: Site = { ...data.site, url: SITE_URL, wallText: data.site.wallText || "JOSH’S STUDIO ARTS", reviews: [] };

// Hidden collections and works, and works without images, never reach the site; neither do empty collections.
export const collections: Collection[] = data.collections.filter((c: any) => c.groups?.length).map((c: any) => {
  // A video without its own still uses the work's main image.
  const groups: Group[] = c.groups.map((g: any) => ({ ...g, images: g.images ?? [],
    videos: (g.videos ?? []).map((v: any) => ({ ...v, poster: v.poster || g.images[0].file, label: v.label || g.title })) }));
  const coverGroup = groups.find((g) => g.slug === c.cover?.group) ?? groups[0];
  const coverImg = coverGroup.images.find((i) => i.key === c.cover?.imageKey) ?? coverGroup.images[0];
  // A picture uploaded just for the cover (not one of the works) wins over the one picked from the works.
  const coverFile: string = c.coverImage || coverImg.file;
  const coverAlt: string = c.coverImage ? c.title : coverImg.alt;
  return {
    slug: c.slug, title: c.title, description: c.description, theme: c.theme === "night" ? "night" : "paper",
    bandFocus: c.bandFocus || "50% 50%", cover: { group: coverGroup.slug, file: coverFile, alt: coverAlt },
    ...(c.coverVideo ? { coverVideo: { src: c.coverVideo, poster: c.coverPoster || coverFile } } : {}),
    groups,
  };
});

// Reviews: a link to the piece is kept only while that piece is on the site.
site.reviews = (data.site.reviews ?? []).map((r: any): Review => {
  const w = r.work;
  const live = w && collections.find((c) => c.slug === w.collection)?.groups.some((g) => g.slug === w.group);
  return { quote: r.quote, name: r.name, ...(r.context ? { context: r.context } : {}), ...(live ? { work: w } : {}) };
});

// The invitation band's headline, split around the red word. Until Joshua edits it, today's wording.
// The dashboard (src/dashboard/Texts.tsx) uses the same defaults.
export const CTA_DEFAULT = { headline: "Have a creature or character in mind?", highlight: "creature" };
export function ctaParts() {
  const headline = site.cta?.headline?.trim() || CTA_DEFAULT.headline;
  const highlight = site.cta?.headline?.trim() ? (site.cta?.highlight ?? "").trim() : CTA_DEFAULT.highlight;
  return splitOnWord(headline, highlight);
}
// Splits text around the first whole-word match of `word` ("a" never matches inside "Have").
export function splitOnWord(text: string, word: string) {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = word ? new RegExp(`(^|[^\\p{L}\\p{N}])(${esc})(?=$|[^\\p{L}\\p{N}])`, "u").exec(text) : null;
  if (!m) return { before: text, word: "", after: "" };
  const at = m.index + m[1].length;
  return { before: text.slice(0, at), word: m[2], after: text.slice(at + m[2].length) };
}

// Local images (framed ring pictures, portrait fallback) handled by astro:assets.
const files = import.meta.glob<{ default: ImageMetadata }>("/src/assets/{ring,site}/*.webp", { eager: true });
export function meta(file: string): ImageMetadata {
  const m = files["/src/" + file];
  if (!m) throw new Error("Missing image " + file);
  return m.default;
}

export const collection = (slug: string) => collections.find((c) => c.slug === slug)!;
export const groupUrl = (c: string, g: string) => `/work/${c}/${g}`;
export const collectionUrl = (c: string) => `/work/${c}`;
export const vtName = (c: string, g: string) => `art-${c}-${g}`.slice(0, 120);

// A home pick names an artwork and one of its images; a pick whose artwork was removed is skipped.
export function resolvePick(p: Pick) {
  const c = collections.find((x) => x.slug === p.collection);
  const g = c?.groups.find((x) => x.slug === p.group);
  const img = g?.images.find((i) => i.key === p.imageKey) ?? g?.images[0];
  return c && g && img ? { c, g, img } : null;
}
const picks = (list?: Pick[]) => (list ?? []).map(resolvePick).filter((x): x is NonNullable<typeof x> => !!x);
export const home = { collage: picks(data.site.home?.collage), selected: picks(data.site.home?.selected), ring: picks(data.site.home?.ring) };

// Sanity CDN image URL with transforms (sizes, format), e.g. sanityImg(url, { w: 1200 }).
const isSanity = (u: string) => u.startsWith("https://cdn.sanity.io/images/");
export function sanityImg(url: string, p: Record<string, string | number> = {}) {
  const q = new URLSearchParams({ fm: "webp", q: "80", fit: "max", ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) });
  return `${url}?${q}`;
}
// Sanity image URLs carry their size: ...-940x724.webp
const dims = (u: string) => { const m = /-(\d+)x(\d+)\.\w+$/.exec(u); return m ? { width: +m[1], height: +m[2] } : { width: 1600, height: 1600 }; };

// Responsive WebP set for one image (Sanity URL or a local file under src/).
const STEPS = [360, 560, 800, 1100, 1500, 2000, 2400];
export async function srcset(file: string, max = 2400) {
  if (isSanity(file)) {
    const { width, height } = dims(file);
    const widths = [...new Set([...STEPS.filter((w) => w < width && w <= max), Math.min(width, max)])];
    return { src: sanityImg(file, { w: Math.min(1100, width) }), srcset: widths.map((w) => `${sanityImg(file, { w })} ${w}w`).join(", "), width, height };
  }
  const m = meta(file);
  const widths = [...new Set([...STEPS.filter((w) => w < m.width && w <= max), Math.min(m.width, max)])];
  const set = await Promise.all(widths.map(async (w) => `${(await getImage({ src: m, width: w, format: "webp", quality: 80 })).src} ${w}w`));
  const fallback = await getImage({ src: m, width: Math.min(1100, m.width), format: "webp", quality: 80 });
  return { src: fallback.src, srcset: set.join(", "), width: m.width, height: m.height };
}
// A single sized URL for posters and backgrounds.
export const sized = async (file: string, w: number) => (isSanity(file) ? sanityImg(file, { w }) : (await srcset(file, w)).src);

// Absolute URL helpers for SEO.
export const abs = (p: string) => new URL(p, SITE_URL).href;
// Share image (1200 x 630) for a collection or artwork: the work centred on the paper colour.
const og = (file: string) => `${file}?${new URLSearchParams({ w: "1200", h: "630", fit: "fill", bg: "eeefeb", fm: "jpg", q: "84" })}`;
export function ogFor(c: string, g?: string) {
  const col = collection(c);
  const file = g ? col.groups.find((x) => x.slug === g)!.images[0].file : col.cover.file;
  return og(file);
}

export const countLabel = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const plainYear = (y: string) => y.replace("-", " to ");
