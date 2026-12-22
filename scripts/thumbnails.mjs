/**
 * Renders the template previews in public/templates from the real PDF export of a sample
 * resume, so the gallery shows exactly what users download. Run after changing templates:
 *
 *   npm run thumbnails
 */
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false } });
try {
  const { renderThumbnails } = await server.ssrLoadModule('/scripts/thumbnails.entry.ts');
  await renderThumbnails(root);
} finally {
  await server.close();
}
