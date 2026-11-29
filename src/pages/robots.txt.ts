import type { APIRoute } from "astro";

export const GET: APIRoute = () =>
  new Response("User-agent: *\nAllow: /\nDisallow: /dashboard\n\nSitemap: https://joshstudio.org/sitemap.xml\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
