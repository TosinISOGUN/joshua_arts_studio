// Structured data (schema.org JSON-LD) shared by the pages.
import { site, abs, collections, groupUrl, collectionUrl, type Collection, type Group } from "./art";

// Search results and share cards show about 160 characters: keep whole sentences where they fill the space well,
// otherwise cut at a word.
export function snippet(text: string, max = 160) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  let whole = "";
  for (const s of t.split(/(?<=[.!?])\s+/)) {
    const next = whole ? `${whole} ${s}` : s;
    if (next.length > max) break;
    whole = next;
  }
  if (whole.length >= 110) return whole;
  return `${t.slice(0, t.lastIndexOf(" ", max - 3)).replace(/[\s,;:.]+$/, "")}...`;
}

export const personId = abs("/#joshua");
export const websiteId = abs("/#website");

export function person() {
  return {
    "@type": "Person",
    "@id": personId,
    name: site.name,
    alternateName: site.shortName,
    url: site.url,
    image: abs("/og/about.jpg"),
    jobTitle: site.role,
    description: site.homeIntro,
    email: `mailto:${site.email}`,
    nationality: { "@type": "Country", name: "Canada" },
    knowsAbout: site.skills.map((s) => s.name),
    alumniOf: site.education.map((e) => ({ "@type": "EducationalOrganization", name: e.school })),
    sameAs: [site.instagram.url],
  };
}

export function website() {
  return {
    "@type": "WebSite",
    "@id": websiteId,
    name: site.studio,
    alternateName: site.name,
    url: site.url,
    inLanguage: "en-CA",
    publisher: { "@id": personId },
  };
}

export function breadcrumbs(items: [string, string][]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
  };
}

export function collectionPage(c: Collection) {
  return {
    "@type": "CollectionPage",
    "@id": abs(collectionUrl(c.slug)),
    name: `${c.title} by ${site.name}`,
    description: c.description,
    url: abs(collectionUrl(c.slug)),
    isPartOf: { "@id": websiteId },
    author: { "@id": personId },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: c.groups.length,
      itemListElement: c.groups.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: abs(groupUrl(c.slug, g.slug)), name: g.title })),
    },
  };
}

const artform = (medium: string) =>
  /typography|layout|vector|prototype|photoshop/i.test(medium) ? "Graphic design" : /traditional/i.test(medium) ? "Drawing" : "Digital illustration";

export function artwork(c: Collection, g: Group, imageUrls: string[]) {
  return {
    "@type": "VisualArtwork",
    "@id": abs(groupUrl(c.slug, g.slug)),
    name: g.title,
    url: abs(groupUrl(c.slug, g.slug)),
    description: g.images[0]?.alt,
    creator: { "@id": personId },
    dateCreated: g.year.split("-")[0],
    artform: artform(g.medium),
    artMedium: g.medium,
    image: imageUrls,
    isPartOf: { "@id": abs(collectionUrl(c.slug)) },
    ...(g.videos.length ? { video: g.videos.map((v) => ({ "@type": "VideoObject", name: v.label, contentUrl: abs(v.src), uploadDate: v.uploaded, description: v.label, thumbnailUrl: imageUrls[0] })) } : {}),
  };
}

export const allCollectionsList = () => ({
  "@type": "ItemList",
  itemListElement: collections.map((c, i) => ({ "@type": "ListItem", position: i + 1, url: abs(collectionUrl(c.slug)), name: c.title })),
});
