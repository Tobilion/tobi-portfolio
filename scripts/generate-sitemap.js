import { writeFileSync, readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Keep the fallback in sync with the canonical URL in index.html. Do not derive
// this from VERCEL_URL (the per-deployment hostname, which previously wrote
// preview URLs into the live files) or VERCEL_PROJECT_PRODUCTION_URL (the
// project-name domain, which here resolves to an unrelated site). SITE_URL is
// an optional override for previews or a future custom domain.
const domain = process.env.SITE_URL || "tobijagun.vercel.app";
const baseUrl = `https://${domain}`;

// ── sitemap.xml ───────────────────────────────────────────────────────────
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${new Date().toISOString().split("T")[0]}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;

writeFileSync(resolve(__dirname, "..", "dist", "sitemap.xml"), sitemap, "utf-8");

// ── robots.txt ────────────────────────────────────────────────────────────
const robots = `User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;

writeFileSync(resolve(__dirname, "..", "dist", "robots.txt"), robots, "utf-8");

console.log(`✓ Generated sitemap + robots.txt for ${baseUrl}`);
