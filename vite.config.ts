import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Files for reading photos and scans of CVs, served from this site: the CSP forbids
 * third-party scripts, and images stay on the device. Copied from node_modules so no
 * binaries are kept in git. Browsers only fetch them when a picture is imported.
 */
const OCR_FILES: Record<string, string> = Object.fromEntries(
  [
    'tesseract.js/dist/worker.min.js',
    'tesseract.js/dist/worker.min.js.LICENSE.txt',
    'tesseract.js-core/tesseract-core-lstm.wasm.js',
    'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
    'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    'tesseract.js-core/LICENSE',
    '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
    // Image decoders some scanned PDFs need.
    'pdfjs-dist/wasm/jbig2.wasm',
    'pdfjs-dist/wasm/openjpeg.wasm',
    'pdfjs-dist/wasm/qcms_bg.wasm',
    'pdfjs-dist/wasm/LICENSE_JBIG2',
    'pdfjs-dist/wasm/LICENSE_OPENJPEG',
    'pdfjs-dist/wasm/LICENSE_QCMS',
  ].map((path) => [path.split('/').at(-1)!, fileURLToPath(new URL(`./node_modules/${path}`, import.meta.url))]),
);

const contentType = (name: string) => (name.endsWith('.js') ? 'text/javascript' : name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');

/** Serves /api/job in dev and preview, like api/job.ts does on Vercel. */
function jobFetch(): Plugin {
  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/api/job') return next();
    void (async () => {
      const { fetchJobPage } = await import('./src/lib/jobs/fetch');
      res.setHeader('content-type', 'application/json; charset=utf-8');
      try {
        const job = await fetchJobPage(url.searchParams.get('url') ?? '');
        res.end(JSON.stringify(job));
      } catch (error) {
        res.statusCode = 502;
        res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Could not fetch that page.' }));
      }
    })();
  };
  return {
    name: 'smartresume:job-fetch',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

function ocrAssets(): Plugin {
  return {
    name: 'smartresume:ocr-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = /\/ocr\/([\w.-]+)$/.exec(req.url?.split('?')[0] ?? '')?.[1];
        if (!name || !OCR_FILES[name]) return next();
        res.setHeader('content-type', contentType(name));
        res.end(readFileSync(OCR_FILES[name]));
      });
    },
    generateBundle() {
      for (const [name, path] of Object.entries(OCR_FILES)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(path) });
    },
  };
}

/**
 * Content-Security-Policy for production builds. Resume data lives in the browser,
 * so we forbid third-party scripts entirely. `connect-src` allows HTTPS APIs (the
 * user's chosen AI provider / Supabase) and a local Ollama server.
 * Not applied in dev because Vite's HMR client needs inline scripts.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' https: http://localhost:* http://127.0.0.1:* data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'smartresume:csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<!--csp-->', `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}

/** Parts of jsPDF that this app never calls. */
const UNUSED = /^assets\/(html2canvas|purify\.es|index\.es)-/;

/** What the app needs to start: the page, its code and the typeface of the interface. */
const CORE = /^(index\.html|favicon\.svg|apple-touch-icon\.png|icon-(192|512)\.png|manifest\.webmanifest|assets\/.+\.(js|css)|assets\/inter-latin-wght-normal.+\.woff2)$/;

/** Writes sw.js, telling it every file in this build. */
function serviceWorker(): Plugin {
  let outDir = '';
  return {
    name: 'smartresume:service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle: {
      order: 'post',
      handler() {
        const files: Record<string, string> = {};
        for (const entry of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
          const path = join(entry.parentPath, entry.name).slice(outDir.length + 1).split(sep).join('/');
          if (!entry.isFile() || /LICENSE/.test(path) || UNUSED.test(path) || path === 'sw.js') continue;
          files[path] = path.startsWith('assets/') ? '' : createHash('sha256').update(readFileSync(join(outDir, path))).digest('hex').slice(0, 12);
        }
        const core = Object.keys(files).filter((path) => CORE.test(path));
        const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8');
        writeFileSync(join(outDir, 'sw.js'), source.replace('__FILES__', JSON.stringify(files)).replace('__CORE__', JSON.stringify(core)));
      },
    },
  };
}

/** Where this copy of the site lives. Search engines and link previews need the full address. */
const siteUrl = (process.env.SITE_URL?.trim() || 'https://smartresumes.vercel.app').replace(/\/+$/, '');

function siteAddress(): Plugin {
  return {
    name: 'smartresume:site-address',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('__SITE_URL__', siteUrl) },
  };
}

/** A secret Supabase key in a VITE_ variable would be published to every visitor. */
function refuseSecretKeys(env: Record<string, string>) {
  for (const name of ['VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY']) {
    const key = env[name]?.trim() ?? '';
    const claims = Buffer.from(key.split('.')[1] ?? '', 'base64url').toString();
    if (key.startsWith('sb_secret_') || claims.includes('"service_role"'))
      throw new Error(`${name} is a secret key. Use the publishable key: everything in VITE_ variables is public.`);
  }
}

// Extra hostnames allowed to reach the dev/preview server, e.g. ALLOWED_HOSTS=.example.dev
// Defaults to `true` (any host) so sandboxed previews such as
// `5173-<sandbox>.e2b.app` load without manual setup; set ALLOWED_HOSTS to a
// comma-separated list to restrict the dev/preview server again.
const envAllowedHosts = process.env.ALLOWED_HOSTS?.split(',').map((h) => h.trim()).filter(Boolean);
const allowedHosts: boolean | string[] =
  !envAllowedHosts || envAllowedHosts.includes('true') || envAllowedHosts.includes('*') ? true : envAllowedHosts;

export default defineConfig(({ mode }) => {
  refuseSecretKeys(loadEnv(mode, process.cwd(), 'VITE_'));
  return {
    // Set VITE_BASE_PATH=/repo-name/ when deploying to GitHub Pages project sites.
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [react(), tailwindcss(), contentSecurityPolicy(), siteAddress(), ocrAssets(), jobFetch(), serviceWorker()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      allowedHosts,
    },
    build: {
      target: 'es2022',
      // Fonts and PDF tooling are intentionally lazy-loaded; a few vendor chunks are large by nature.
      chunkSizeWarningLimit: 1200,
    },
    worker: {
      format: 'es',
    },
  };
});
