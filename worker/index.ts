// Cloudflare Worker in front of the static site. Only /api/*, /media/* and /send-enquiry reach it (run_worker_first in
// wrangler.jsonc); every other file is served straight from the static assets.
//
// /api/*   The dashboard's server side. Holds the Sanity write token as a Cloudflare secret, so it never reaches a
//          browser. Every request must carry a valid Cloudflare Access login (verified below).
// /media/* Answers byte-range requests with 206 (Safari only plays <video> that way).
// /send-enquiry  The public enquiry form, emailed to Joshua (worker/enquiry.ts).
//
// Settings (wrangler.jsonc "vars" and Cloudflare secrets):
//   SANITY_PROJECT_ID, SANITY_DATASET          which Sanity dataset to edit
//   SANITY_WRITE_TOKEN (secret)                Editor token
//   DEPLOY_HOOK_URL (secret)                   Cloudflare deploy hook; "Publish" calls it to rebuild the site
//   ACCESS_TEAM_DOMAIN, ACCESS_AUD             Cloudflare Access team URL and the application's audience tag
//   DEV_NO_AUTH = "1"                          local development only (.dev.vars), skips the Access check
import { enquiry, type EnquiryEnv } from "./enquiry";

interface Env extends EnquiryEnv {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  SANITY_PROJECT_ID: string; SANITY_DATASET: string; SANITY_WRITE_TOKEN?: string; DEPLOY_HOOK_URL?: string;
  ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string; DEV_NO_AUTH?: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await api(req, url, env); }
      catch (e) { return json({ error: e instanceof Error ? e.message : "Something went wrong" }, 500); }
    }
    if (url.pathname === "/send-enquiry") {
      try { return await enquiry(req, env); }
      catch (e) { console.error(e); return json({ error: "send-failed" }, 500); }
    }
    return media(req, env);
  },
};

// ---------- Login (Cloudflare Access) ----------
// Access puts a signed JWT in the Cf-Access-Jwt-Assertion header after the email one-time code. We check its
// signature against the team's public keys, its audience and its expiry.
let keys: { at: number; set: Record<string, CryptoKey> } | null = null;
async function accessKeys(team: string) {
  if (keys && Date.now() - keys.at < 3600_000) return keys.set;
  const res = await fetch(`${team.replace(/\/$/, "")}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("Could not load login keys");
  const { keys: jwks } = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
  const set: Record<string, CryptoKey> = {};
  for (const k of jwks) set[k.kid] = await crypto.subtle.importKey("jwk", k, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  keys = { at: Date.now(), set };
  return set;
}
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function user(req: Request, env: Env): Promise<string | null> {
  if (env.DEV_NO_AUTH === "1") return "dev@localhost";
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  const token = req.headers.get("Cf-Access-Jwt-Assertion") || /CF_Authorization=([^;]+)/.exec(req.headers.get("Cookie") || "")?.[1];
  if (!token) return null;
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  const head = JSON.parse(new TextDecoder().decode(b64(h)));
  const key = (await accessKeys(env.ACCESS_TEAM_DOMAIN))[head.kid];
  if (!key) return null;
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return null;
  const claims = JSON.parse(new TextDecoder().decode(b64(p)));
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(env.ACCESS_AUD) || claims.exp * 1000 < Date.now()) return null;
  return claims.email || "signed in";
}

// ---------- Sanity ----------
function sanity(env: Env, path: string, init: RequestInit = {}) {
  if (!env.SANITY_WRITE_TOKEN) throw new Error("The Sanity token is not set on Cloudflare");
  return fetch(`https://${env.SANITY_PROJECT_ID}.api.sanity.io/v2025-02-19${path}`, {
    ...init, headers: { Authorization: `Bearer ${env.SANITY_WRITE_TOKEN}`, ...(init.headers || {}) },
  });
}

// Everything the dashboard shows, including hidden collections and works.
const CONTENT = `{
  "site": *[_id == "siteSettings"][0],
  "collections": *[_type == "collection"] | order(order asc){ ..., "coverVideoUrl": coverVideo.asset->url, "coverPosterUrl": coverPoster.asset->url, "coverImageUrl": coverImage.asset->url },
  "artworks": *[_type == "artwork"] | order(order asc){ ..., "images": images[]{ ..., "url": image.asset->url }, "videos": videos[]{ ..., "url": file.asset->url, "posterUrl": poster.asset->url } },
  "assets": *[_id == "siteSettings"][0]{ "portrait": portrait.asset->url }
}`;

// The dashboard may only write these documents and fields types; anything else is refused.
const ALLOWED_ID = /^(siteSettings|collection-[a-z0-9-]+|artwork-[a-z0-9-]+)$/;
const ALLOWED_TYPE = new Set(["siteSettings", "collection", "artwork"]);
function checkMutation(m: Record<string, any>) {
  const [op, body] = Object.entries(m)[0] ?? [];
  if (!["create", "createOrReplace", "createIfNotExists", "patch", "delete"].includes(op)) throw new Error(`Not allowed: ${op}`);
  const id = body?._id ?? body?.id;
  if (!ALLOWED_ID.test(String(id))) throw new Error(`Not allowed: ${id}`);
  if (body?._type && !ALLOWED_TYPE.has(body._type)) throw new Error(`Not allowed: ${body._type}`);
}

async function api(req: Request, url: URL, env: Env): Promise<Response> {
  const who = await user(req, env);
  if (!who) return json({ error: "Please sign in" }, 401);
  const route = `${req.method} ${url.pathname}`;

  if (route === "GET /api/me") return json({ email: who });

  if (route === "GET /api/content") {
    const res = await sanity(env, `/data/query/${env.SANITY_DATASET}?query=${encodeURIComponent(CONTENT)}&perspective=published`);
    if (!res.ok) return json({ error: `Sanity ${res.status}` }, 502);
    return json((await res.json() as { result: unknown }).result);
  }

  if (route === "POST /api/mutate") {
    const { mutations } = (await req.json()) as { mutations: Record<string, any>[] };
    if (!Array.isArray(mutations) || !mutations.length || mutations.length > 200) return json({ error: "No changes" }, 400);
    try { mutations.forEach(checkMutation); } catch (e) { return json({ error: (e as Error).message }, 403); }
    const res = await sanity(env, `/data/mutate/${env.SANITY_DATASET}?returnIds=true&visibility=sync`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mutations }),
    });
    const body = await res.json() as Record<string, any>;
    if (!res.ok) return json({ error: body?.error?.description || `Sanity ${res.status}` }, res.status === 409 ? 409 : 502);
    return json({ ok: true, transactionId: body.transactionId });
  }

  if (route === "POST /api/upload") {
    const kind = url.searchParams.get("kind") === "file" ? "files" : "images";
    const name = (url.searchParams.get("filename") || "upload").slice(0, 120);
    const type = req.headers.get("Content-Type") || "application/octet-stream";
    if (kind === "images" && !/^image\/(jpeg|png|webp|gif|avif|tiff)$/.test(type)) return json({ error: "That file is not an image" }, 400);
    if (kind === "files" && !/^video\/(mp4|webm|quicktime)$/.test(type)) return json({ error: "That file is not a video" }, 400);
    const res = await sanity(env, `/assets/${kind}/${env.SANITY_DATASET}?filename=${encodeURIComponent(name)}`, {
      method: "POST", headers: { "Content-Type": type }, body: req.body,
    });
    const body = await res.json() as Record<string, any>;
    if (!res.ok) return json({ error: body?.error?.description || `Upload failed (${res.status})` }, 502);
    const d = body.document;
    return json({ id: d._id, url: d.url, width: d.metadata?.dimensions?.width, height: d.metadata?.dimensions?.height });
  }

  if (route === "POST /api/publish") {
    if (!env.DEPLOY_HOOK_URL) return json({ error: "Publishing is not set up yet" }, 503);
    const res = await fetch(env.DEPLOY_HOOK_URL, { method: "POST" });
    if (!res.ok) return json({ error: `Could not start the update (${res.status})` }, 502);
    const at = new Date().toISOString();
    await sanity(env, `/data/mutate/${env.SANITY_DATASET}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mutations: [{ patch: { id: "siteSettings", set: { lastPublishedAt: at, lastPublishedBy: who } } }] }),
    });
    return json({ ok: true, at });
  }

  return json({ error: "Not found" }, 404);
}

// ---------- Media with byte ranges ----------
async function media(req: Request, env: Env): Promise<Response> {
  const range = req.headers.get("range");
  const res = await env.ASSETS.fetch(req);
  if (res.status !== 200) return res;
  const headers = new Headers(res.headers);
  headers.set("Accept-Ranges", "bytes");
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || req.method !== "GET") return new Response(res.body, { status: 200, headers });
  const body = await res.arrayBuffer();
  const size = body.byteLength;
  const start = m[1] === "" ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] !== "" && m[2] !== "" ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}
