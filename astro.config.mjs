// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";

// Static site. Pages build to /path.html so URLs have no trailing slash; Cloudflare serves /about from about.html
// (wrangler.jsonc, html_handling "drop-trailing-slash").
export default defineConfig({
  site: "https://joshstudio.org",
  trailingSlash: "never",
  build: { format: "file", inlineStylesheets: "auto" },
  image: { responsiveStyles: false },
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  // React only for the /dashboard app; the public site ships no React.
  integrations: [react()],
  // In development the dashboard API runs in `npx wrangler dev` (port 8787); astro dev forwards /api to it.
  vite: { server: { proxy: { "/api": "http://localhost:8787" } } },
});
