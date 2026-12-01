// Talks to the Worker (/api/*). The Worker checks the login and holds the Sanity token.
export type Ref = { _type: "reference"; _ref: string };
export type Pick = { _type: "pick"; _key: string; artwork: Ref; imageKey: string };
export type ArtImage = { _type: "artImage"; _key: string; image: { _type: "image"; asset: Ref }; alt: string; source?: string; url?: string };
export type ArtVideo = { _type: "artVideo"; _key: string; label: string; file?: { _type: "file"; asset: Ref }; poster?: { _type: "image"; asset: Ref }; source?: string; url?: string; posterUrl?: string };
export type Artwork = {
  _id: string; _type: "artwork"; title: string; slug: { current: string }; year: string; medium: string;
  collection: Ref; order: number; hidden?: boolean; images: ArtImage[]; videos?: ArtVideo[];
};
export type Collection = {
  _id: string; _type: "collection"; title: string; slug: { current: string }; order: number; description: string;
  theme: "paper" | "night"; bandFocus?: string; hidden?: boolean; cover?: { _type: "pick"; artwork: Ref; imageKey: string };
  // Optional moving cover: plays on the home page band. The poster (or the cover image) shows while it loads.
  coverVideo?: { _type: "file"; asset: Ref }; coverPoster?: { _type: "image"; asset: Ref }; coverVideoUrl?: string; coverPosterUrl?: string;
  // Optional picture uploaded just for the cover; when set it is used instead of the picked one.
  coverImage?: { _type: "image"; asset: Ref }; coverImageUrl?: string;
};
export type Item = { _key: string; [k: string]: string };
// A client's words. `artwork` optionally links the piece it was about; hidden reviews stay off the site.
export type Review = { _key: string; _type: "review"; quote: string; name: string; context?: string; artwork?: Ref; hidden?: boolean };
export type Site = {
  _id: "siteSettings"; name: string; studio: string; wallText: string; heroLine: string; homeIntro: string; bio: string[];
  skills: Item[]; education: Item[]; tools: Item[]; commissions: { lede: string; takes: string[]; pricing: string };
  email: string; instagram: { handle: string; url: string };
  home: { collage: Pick[]; selected: Pick[]; ring: Pick[] }; reviews?: Review[];
  cta?: { headline?: string; highlight?: string; sub?: string };   // the invitation band (home and Commissions)
  lastEditedAt?: string; lastPublishedAt?: string; lastPublishedBy?: string;
};
export type Content = { site: Site; collections: Collection[]; artworks: Artwork[]; assets: { portrait?: string } };
export type Mutation = Record<string, unknown>;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", ...init });
  const body = await res.json().catch(() => ({}));
  // Signed out (or the login expired): the dashboard shows a button that reloads the page, which brings up the login.
  if (res.status === 401) throw new Error("Please sign in. Reload this page to see the login screen.");
  if (!res.ok) throw new Error(body.error || `Something went wrong (${res.status})`);
  return body as T;
}

export const api = {
  me: () => call<{ email: string }>("/api/me"),
  // One quiet retry: a slow connection to Sanity should not show an error straight away.
  content: () => call<Content>("/api/content").catch(() => call<Content>("/api/content")),
  // Every save also stamps siteSettings.lastEditedAt, which drives the "changes not on the website yet" state.
  save: (mutations: Mutation[]) =>
    call<{ ok: true }>("/api/mutate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mutations: [...mutations, { patch: { id: "siteSettings", set: { lastEditedAt: new Date().toISOString() } } }] }),
    }),
  upload: (file: File, kind: "image" | "file" = "image") =>
    call<{ id: string; url: string; width: number; height: number }>(`/api/upload?kind=${kind}&filename=${encodeURIComponent(file.name)}`, {
      method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file,
    }),
  publish: () => call<{ ok: true; at: string }>("/api/publish", { method: "POST" }),
};

// Helpers shared by the screens.
export const key = () => Math.random().toString(36).slice(2, 10);
export const ref = (id: string): Ref => ({ _type: "reference", _ref: id });
export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "untitled";
export const uniqueId = (prefix: string, base: string, taken: Set<string>) => {
  let id = `${prefix}-${base}`, n = 2;
  while (taken.has(id)) id = `${prefix}-${base}-${n++}`;
  return id;
};
// Square or sized thumbnail from the Sanity image CDN.
export const thumb = (url: string | undefined, w = 320, h?: number) =>
  url ? `${url}?w=${w}${h ? `&h=${h}&fit=crop` : "&fit=max"}&auto=format&q=75` : "";
export const pickImage = (content: Content, p?: { artwork: Ref; imageKey: string }) => {
  if (!p) return undefined;
  const a = content.artworks.find((x) => x._id === p.artwork._ref);
  return a ? { artwork: a, image: a.images.find((i) => i._key === p.imageKey) ?? a.images[0] } : undefined;
};
