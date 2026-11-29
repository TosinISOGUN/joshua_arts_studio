// Sitemap with image entries, so every artwork can be found in image search.
import type { APIRoute } from "astro";
import { collections, collectionUrl, groupUrl, srcset, abs, site } from "../lib/art";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
type Im = { loc: string; title: string; caption: string };

export const GET: APIRoute = async () => {
  const today = new Date().toISOString().slice(0, 10);
  const entry = (path: string, images: Im[] = [], priority = "0.7") =>
    `<url><loc>${abs(path)}</loc><lastmod>${today}</lastmod><priority>${priority}</priority>` +
    images.map((i) => `<image:image><image:loc>${esc(i.loc)}</image:loc><image:title>${esc(i.title)}</image:title><image:caption>${esc(i.caption)}</image:caption></image:image>`).join("") +
    `</url>`;
  const urls = [
    entry("/", [], "1.0"),
    entry("/work", [], "0.9"),
    entry("/about", [{ loc: abs("/og/about.jpg"), title: site.name, caption: `Portrait of ${site.name}` }], "0.8"),
    entry("/commissions", [], "0.8"),
    entry("/enquire", [], "0.7"),
  ];
  for (const c of collections) {
    urls.push(entry(collectionUrl(c.slug), [], "0.9"));
    for (const g of c.groups) {
      const imgs = await Promise.all(g.images.map(async (img) => ({
        loc: abs((await srcset(img.file, 1500)).src),
        title: g.title,
        caption: `${img.alt}. ${g.medium}, ${g.year}, by ${site.name}.`,
      })));
      urls.push(entry(groupUrl(c.slug, g.slug), imgs));
    }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
