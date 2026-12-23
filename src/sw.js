/* global self, caches, fetch, URL, Response */
/**
 * Keeps the app working offline. The build (see serviceWorker() in vite.config.ts) fills
 * in every file of this version with a fingerprint of its content, so an updated file is
 * never confused with an old copy.
 */

/** path → fingerprint, or "" where the file name already has one */
const FILES = __FILES__;
/** The page itself and all its code, saved on the first visit. Fonts, dictionaries and the photo reader are saved when first used. */
const CORE = __CORE__;
const CACHE = 'smartresume';
const PAGE = 'index.html';

const keyFor = (path) => new URL(path + (FILES[path] ? `?v=${FILES[path]}` : ''), self.registration.scope).href;

/** Hosts answer a missing file with the app's page; that must not be saved in its place. */
const usable = (path, response) => response.ok && (path === PAGE || !(response.headers.get('content-type') || '').includes('text/html'));

async function save(path) {
  const cache = await caches.open(CACHE);
  const key = keyFor(path);
  if (await cache.match(key)) return;
  // "index.html" redirects on some hosts, so ask for the folder instead.
  const response = await fetch(new URL(path === PAGE ? './' : path, self.registration.scope), { cache: FILES[path] ? 'no-cache' : 'default' });
  if (!usable(path, response)) throw new Error(`Could not save ${path}`);
  await cache.put(key, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      await Promise.all(CORE.map(save));
      // The first version cached too little and kept old files, so replace it at once. Later
      // versions wait for open tabs to close: those still need the files they started with.
      if (await caches.has('smartresume-v1')) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('smartresume-')) await caches.delete(name);
      const cache = await caches.open(CACHE);
      const current = new Set(Object.keys(FILES).map(keyFor));
      for (const request of await cache.keys()) if (!current.has(request.url)) await cache.delete(request);
      await self.clients.claim();
    })(),
  );
});

/** The live page when there is one; the saved page when offline or while the host is failing. */
async function page(request) {
  let response;
  try {
    response = await fetch(request);
    if (response.status < 500) return response;
  } catch {
    // offline
  }
  return (await caches.match(keyFor(PAGE))) || response || Response.error();
}

async function file(event, path) {
  const cache = await caches.open(CACHE);
  const key = keyFor(path);
  const saved = await cache.match(key);
  if (saved) return saved;
  const response = await fetch(event.request, FILES[path] ? { cache: 'no-cache' } : undefined);
  if (usable(path, response)) event.waitUntil(cache.put(key, response.clone()).catch(() => undefined));
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { scope } = self.registration;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const path = request.url.slice(scope.length).split(/[?#]/)[0];
  if (path.startsWith('api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  // Anything this version doesn't know goes to the network as usual.
  else if (Object.hasOwn(FILES, path)) event.respondWith(file(event, path));
});
