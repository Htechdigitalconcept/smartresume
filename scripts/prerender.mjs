/**
 * Static per-example pages + sitemap for search engines, written into dist/ after
 * `vite build` (part of `npm run build`; or run `npm run prerender` after a build).
 * SITE_URL overrides the canonical domain, like the siteAddress plugin in vite.config.ts.
 */
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const siteUrl = (process.env.SITE_URL?.trim() || 'https://smartresumes.vercel.app').replace(/\/+$/, '');
const server = await createServer({ root, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false } });
try {
  const { prerenderExamples } = await server.ssrLoadModule('/scripts/prerender.entry.ts');
  prerenderExamples(root, siteUrl);
} finally {
  await server.close();
}
