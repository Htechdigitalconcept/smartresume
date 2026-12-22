import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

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

// Extra hostnames allowed to reach the dev/preview server, e.g. ALLOWED_HOSTS=.example.dev
const allowedHosts = process.env.ALLOWED_HOSTS?.split(',').filter(Boolean);

export default defineConfig({
  // Set VITE_BASE_PATH=/repo-name/ when deploying to GitHub Pages project sites.
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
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
});
