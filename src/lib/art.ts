// Content access. Today it reads src/data/*.json (written by scripts/prepare-art.mjs);
// when Sanity is connected, only this file changes.
import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import art from "../data/art.json";
import site from "../data/site.json";

export { site };

export type Img = { file: string; width: number; height: number; alt: string; source: string };
export type Video = { src: string; poster: string; label: string };
export type Group = { slug: string; title: string; year: string; medium: string; images: Img[]; videos: Video[] };
export type Collection = { slug: string; title: string; description: string; bandFocus: string; cover: { group: string; file: string }; coverVideo?: { src: string; poster: string }; groups: Group[] };

export const collections = art.collections as Collection[];

const files = import.meta.glob<{ default: ImageMetadata }>("/src/assets/**/*.webp", { eager: true });
export function meta(file: string): ImageMetadata {
  const m = files["/src/" + file];
  if (!m) throw new Error("Missing image " + file);
  return m.default;
}

export const collection = (slug: string) => collections.find((c) => c.slug === slug)!;
export const groupUrl = (c: string, g: string) => `/work/${c}/${g}`;
export const collectionUrl = (c: string) => `/work/${c}`;
export const vtName = (c: string, g: string) => `art-${c}-${g}`.slice(0, 120);

type Pick = { collection: string; group: string; index: number };
export function resolvePick(p: Pick) {
  const c = collection(p.collection);
  const g = c.groups.find((x) => x.slug === p.group)!;
  return { c, g, img: g.images[p.index] };
}
export const home = {
  collage: art.home.collage.map(resolvePick),
  selected: art.home.selected.map(resolvePick),
  ring: ((art.home as { ring?: Pick[] }).ring ?? []).map(resolvePick),
};

// Responsive WebP set for one master image.
const STEPS = [360, 560, 800, 1100, 1500, 2000, 2400];
export async function srcset(file: string, max = 2400) {
  const m = meta(file);
  const widths = STEPS.filter((w) => w < m.width && w <= max);
  if (m.width <= max) widths.push(m.width);
  else widths.push(max);
  const unique = [...new Set(widths)];
  const set = await Promise.all(unique.map(async (w) => {
    const r = await getImage({ src: m, width: w, format: "webp", quality: 80 });
    return `${r.src} ${w}w`;
  }));
  const fallback = await getImage({ src: m, width: Math.min(1100, m.width), format: "webp", quality: 80 });
  return { src: fallback.src, srcset: set.join(", "), width: m.width, height: m.height };
}

// Absolute URL helpers for SEO.
export const abs = (p: string) => new URL(p, site.url).href;
export const ogFor = (c: string, g?: string) => abs(g ? `/og/${c}/${g}.jpg` : `/og/${c}.jpg`);

export const countLabel = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const plainYear = (y: string) => y.replace("-", " to ");
