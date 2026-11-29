// @ts-check
import { defineConfig } from "astro/config";

// Static site. Pages build to /path.html so URLs have no trailing slash on
// both Vercel (cleanUrls) and Cloudflare Pages (strips .html by default).
export default defineConfig({
  site: "https://joshstudio.org",
  trailingSlash: "never",
  build: { format: "file", inlineStylesheets: "auto" },
  image: { responsiveStyles: false },
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
});
