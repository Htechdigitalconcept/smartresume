/** Runs the real src/sw.js with a small stand-in for the browser's cache and network. */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';

const SCOPE = 'https://cv.example/app/';
const source = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');

type Handler = (event: Record<string, unknown>) => void;
let stores: Map<string, Map<string, Response>>;
let network: Record<string, () => Response>;
let requested: string[];

const page = (text: string, status = 200) => () => new Response(text, { status, headers: { 'content-type': 'text/html' } });
const code = (text: string) => () => new Response(text, { headers: { 'content-type': 'text/javascript' } });

/** Installs and activates a build made of these files. */
async function deploy(files: Record<string, string>, core: string[]) {
  const urlOf = (r: string | URL | { url: string }) => (typeof r === 'string' ? r : 'url' in r ? r.url : r.href);
  const open = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      match: async (r: string) => store.get(urlOf(r))?.clone(),
      put: async (r: string, response: Response) => void store.set(urlOf(r), response),
      delete: async (r: string) => store.delete(urlOf(r)),
      keys: async () => [...store.keys()].map((url) => ({ url })),
    };
  };
  const handlers: Record<string, Handler> = {};
  let skipped = false;
  runInNewContext(source.replace('__FILES__', JSON.stringify(files)).replace('__CORE__', JSON.stringify(core)), {
    URL,
    Response,
    Error,
    caches: {
      open: async (name: string) => open(name),
      has: async (name: string) => stores.has(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      match: async (r: string) => [...stores.values()].map((s) => s.get(urlOf(r))).find(Boolean)?.clone(),
    },
    fetch: async (r: string | URL | { url: string }) => {
      const url = urlOf(r);
      requested.push(url.slice(SCOPE.length));
      const answer = network[url.slice(SCOPE.length)];
      if (!answer) throw new TypeError('offline');
      return answer();
    },
    self: {
      registration: { scope: SCOPE },
      clients: { claim: async () => undefined },
      skipWaiting: async () => void (skipped = true),
      addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
    },
  });
  const run = async (type: string, extra: Record<string, unknown> = {}) => {
    const waits: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    handlers[type]!({ ...extra, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
    const response = await answer;
    await Promise.all(waits);
    return response;
  };
  await run('install');
  await run('activate');
  return {
    skipped,
    /** undefined when the request is left to the browser */
    get: async (path: string, mode = 'no-cors') => (await run('fetch', { request: { method: 'GET', url: SCOPE + path, mode } }))?.text(),
  };
}

const FILES = { 'index.html': 'v1', 'assets/app-1.js': '', 'assets/font-1.ttf': '', 'ocr/worker.js': 'w1' };
const CORE = ['index.html', 'assets/app-1.js'];

beforeEach(() => {
  stores = new Map();
  requested = [];
  network = { '': page('page 1'), 'resumes/7': page('page 1'), 'assets/app-1.js': code('app 1'), 'assets/font-1.ttf': code('font 1'), 'ocr/worker.js': code('ocr 1') };
});

describe('working offline', () => {
  it('opens the app, at any address, after a single visit', async () => {
    const sw = await deploy(FILES, CORE);
    network = {};
    expect(await sw.get('resumes/7', 'navigate')).toBe('page 1');
    expect(await sw.get('assets/app-1.js')).toBe('app 1');
  });

  it('keeps large files once they have been used', async () => {
    const sw = await deploy(FILES, CORE);
    await sw.get('assets/font-1.ttf');
    network = {};
    expect(await sw.get('assets/font-1.ttf')).toBe('font 1');
    await expect(sw.get('ocr/worker.js')).rejects.toThrow('offline');
  });

  it('shows the saved page while the host is failing, and never saves the error', async () => {
    const sw = await deploy(FILES, CORE);
    network['resumes/7'] = page('503 Service Unavailable', 503);
    expect(await sw.get('resumes/7', 'navigate')).toBe('page 1');
    network = {};
    expect(await sw.get('resumes/7', 'navigate')).toBe('page 1');
  });

  it('doesn’t save the app’s page in place of a missing file', async () => {
    const sw = await deploy(FILES, CORE);
    network['assets/font-1.ttf'] = page('page 1');
    await sw.get('assets/font-1.ttf');
    network['assets/font-1.ttf'] = code('font 1');
    expect(await sw.get('assets/font-1.ttf')).toBe('font 1');
  });

  it('leaves the AI server and unknown files to the browser', async () => {
    const sw = await deploy(FILES, CORE);
    expect(await sw.get('api/ai')).toBeUndefined();
    expect(await sw.get('assets/newer-build.js')).toBeUndefined();
  });
});

describe('a new version', () => {
  it('replaces changed files, reuses the rest and drops what is gone', async () => {
    const old = await deploy(FILES, CORE);
    await old.get('assets/font-1.ttf');
    await old.get('ocr/worker.js');
    network = { ...network, '': page('page 2'), 'assets/app-2.js': code('app 2'), 'ocr/worker.js': code('ocr 2') };
    requested = [];
    const sw = await deploy({ 'index.html': 'v2', 'assets/app-2.js': '', 'assets/font-1.ttf': '', 'ocr/worker.js': 'w2' }, ['index.html', 'assets/app-2.js']);
    expect(requested.sort()).toEqual(['', 'assets/app-2.js']);
    expect(await sw.get('ocr/worker.js')).toBe('ocr 2');
    network = {};
    expect(await sw.get('assets/font-1.ttf')).toBe('font 1');
    expect(await sw.get('', 'navigate')).toBe('page 2');
    expect([...stores.get('smartresume')!.keys()].some((k) => k.includes('app-1'))).toBe(false);
  });

  it('takes over at once only from the first, broken version', async () => {
    expect((await deploy(FILES, CORE)).skipped).toBe(false);
    stores.set('smartresume-v1', new Map());
    expect((await deploy(FILES, CORE)).skipped).toBe(true);
    expect([...stores.keys()]).toEqual(['smartresume']);
  });

  it('isn’t installed half-finished', async () => {
    delete network['assets/app-1.js'];
    await expect(deploy(FILES, CORE)).rejects.toThrow('offline');
  });
});
