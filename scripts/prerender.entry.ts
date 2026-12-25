/** Loaded through Vite by prerender.mjs so that path aliases resolve. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { EXAMPLES } from '@/lib/examples/library';
import { examplePath, renderExampleHtml, sitemapXml, STATIC_PATHS } from '@/lib/seo/example-pages';

/**
 * Writes one static HTML page per example (dist/examples/<id>/index.html) plus
 * dist/sitemap.xml, so search engines get a titled, described, crawlable page at
 * /examples/<role> without waiting for JavaScript. The SPA still mounts over the
 * static content. Runs as part of `npm run build`; safe to re-run after a build
 * with `npm run prerender`.
 */
export function prerenderExamples(root: string, siteUrl: string) {
  const dist = path.join(root, 'dist');
  const template = readFileSync(path.join(dist, 'index.html'), 'utf8');
  for (const example of EXAMPLES) {
    const dir = path.join(dist, 'examples', example.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'index.html'), renderExampleHtml(template, example, siteUrl));
  }
  const paths = [
    ...STATIC_PATHS.slice(0, 2),
    ...EXAMPLES.map((e) => examplePath(e)),
    ...STATIC_PATHS.slice(2),
  ];
  writeFileSync(path.join(dist, 'sitemap.xml'), sitemapXml(paths, siteUrl));
  console.log(`prerendered ${EXAMPLES.length} example pages + sitemap.xml (${paths.length} URLs)`);
}
