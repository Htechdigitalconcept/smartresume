/**
 * Fetches a job advert page and extracts its text. Used by the Vercel function
 * (api/job.ts), the Cloudflare worker and the Vite dev server, so pasting a
 * job link works everywhere the app runs.
 *
 * SSRF guardrails — this code runs on a server and fetches attacker-chosen URLs:
 * public http(s) only, no credentials, no private/reserved addresses, every
 * redirect hop re-validated, hostnames checked against DNS resolution where
 * the runtime allows it, and the body is streamed with a hard size cap so a
 * hostile page cannot exhaust memory.
 */
import { extractJob, type ExtractedJob } from './extract.js';

const MAX_PAGE_BYTES = 2_000_000;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const PRIVATE_MESSAGE = 'That address points inside a private network and cannot be fetched.';

/** Dotted-quad IPv4 → 32-bit int, or null when the host is not a dotted quad. */
function ipv4ToInt(host: string): number | null {
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p) || Number(p) > 255)) return null;
  const [a, b, c, d] = parts.map(Number) as [number, number, number, number];
  return (((a << 24) | (b << 16) | (c << 8) | d) >>> 0);
}

function ipv4IsPrivate(n: number): boolean {
  const a = n >>> 24;
  const b = (n >>> 16) & 0xff;
  const c = (n >>> 8) & 0xff;
  return (
    a === 0 || // "this network" / software
    a === 10 || // RFC 1918
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // CGNAT shared address space
    (a === 169 && b === 254) || // link-local (incl. cloud metadata 169.254.169.254)
    (a === 172 && b >= 16 && b <= 31) || // RFC 1918
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF protocol assignments / TEST-NET-1
    (a === 192 && b === 88 && c === 99) || // deprecated 6to4 relay anycast
    (a === 192 && b === 168) || // RFC 1918
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) || // TEST-NET-2
    (a === 203 && b === 0 && c === 113) || // TEST-NET-3
    a >= 224 // multicast + reserved
  );
}

/** Expands an IPv6 literal (with optional dotted-quad tail) to eight groups. */
function ipv6Groups(host: string): number[] | null {
  let h = host;
  const dotted = h.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const v4 = ipv4ToInt(dotted[1]!);
    if (v4 === null) return null;
    h = `${h.slice(0, -dotted[1].length)}${(v4 >>> 16).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }
  const halves = h.split('::');
  if (halves.length > 2) return null;
  const parse = (s: string) => (s ? s.split(':').map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN)) : []);
  const left = parse(halves[0]!);
  const right = halves.length === 2 ? parse(halves[1]!) : [];
  if (left.some(Number.isNaN) || right.some(Number.isNaN)) return null;
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 0) return null;
  return [...left, ...Array(Math.max(0, missing)).fill(0), ...right];
}

function ipv6IsPrivate(host: string): boolean {
  const g = ipv6Groups(host);
  if (!g) return true; // unparseable literal: refuse
  const mapped = ipv4IsPrivate(((g[6]! << 16) | g[7]!) >>> 0);
  return (
    g.every((x) => x === 0) || // unspecified ::
    (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) || // loopback ::1
    (g[0]! & 0xff00) === 0xff00 || // multicast ff00::/8
    (g[0]! & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (g[0]! & 0xfe00) === 0xfc00 || // unique-local fc00::/7
    (g[0] === 0x2001 && g[1] === 0xdb8) || // documentation 2001:db8::/32
    (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff && mapped) || // ::ffff:a.b.c.d
    (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0) && mapped) || // NAT64 well-known prefix
    (g[0] === 0x2002 && mappedFor6to4(g)) // 6to4 2002::/16 embedding the IPv4 in groups 1–2
  );
}

function mappedFor6to4(g: number[]): boolean {
  const v4 = (((g[1]! << 16) | g[2]!) >>> 0);
  return ipv4IsPrivate(v4);
}

/** True when a URL hostname is, or could resolve through, a non-public address. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  const v4 = ipv4ToInt(host);
  if (v4 !== null) return ipv4IsPrivate(v4);
  // Bare-integer IPv4 forms (the URL parser canonicalises these to dotted quads,
  // but check anyway so no runtime quirk slips through).
  if (/^\d+$/.test(host)) {
    const n = Number(host);
    if (n <= 0xffffffff) return ipv4IsPrivate(n);
    return true;
  }
  if (/^0x[0-9a-f]+$/.test(host)) return ipv4IsPrivate(parseInt(host, 16) >>> 0);
  if (host.includes(':')) return ipv6IsPrivate(host);
  return false;
}

export function validateJobUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error('That does not look like a web address. Paste the full link, starting with https://');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http(s) job links can be fetched.');
  }
  if (url.username || url.password) throw new Error('Links with a username or password cannot be fetched.');
  if (isPrivateHost(url.hostname)) throw new Error(PRIVATE_MESSAGE);
  return url;
}

/**
 * Best-effort DNS check: resolve the hostname and refuse private answers.
 * Runs only where Node's DNS is available (Vercel, dev server); workers and
 * browsers skip it and rely on the literal checks plus redirect validation.
 * Lookup failures don't block — the fetch itself will surface the real error.
 */
async function assertHostResolvesPublic(url: URL): Promise<void> {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (ipv4ToInt(host) !== null || host.includes(':') || /^\d+$/.test(host)) return;
  // Node runtimes only (Vercel functions, dev server). Workers/browsers skip.
  const node = (globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node;
  if (!node) return;
  try {
    // Variable specifier: the browser build must not try to resolve Node's DNS.
    const specifier = 'node:dns/promises';
    const dns = await import(/* @vite-ignore */ specifier);
    const lookup = (dns as { lookup?: unknown } | undefined)?.lookup as
      | ((hostname: string, options: { all: true }) => Promise<{ address: string }[]>)
      | undefined;
    if (!lookup) return;
    const entries = await lookup(host, { all: true });
    if (entries.some((entry) => isPrivateHost(entry.address))) throw new Error(PRIVATE_MESSAGE);
  } catch (error) {
    if (error instanceof Error && error.message === PRIVATE_MESSAGE) throw error;
    // DNS unavailable here — the fetch below is still redirect-validated.
  }
}

/** Reads a response with a hard cap, so a hostile page cannot exhaust memory. */
async function readCappedText(response: Response): Promise<string> {
  const tooBig = () => new Error('That page is too large to fetch. Copy the advert text instead.');
  if (!response.body) return (await response.text()).slice(0, MAX_PAGE_BYTES);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_PAGE_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw tooBig();
    }
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}

export async function fetchJobPage(input: string): Promise<ExtractedJob & { url: string }> {
  let url = validateJobUrl(input);
  let html: string;
  for (let hop = 0; ; hop++) {
    await assertHostResolvesPublic(url);
    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          'user-agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          accept: 'text/html,application/xhtml+xml,text/plain;q=0.8',
        },
        // Manual redirects: every hop is re-validated, so a public page cannot
        // bounce the server into a private address.
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new Error(
        `Could not fetch that page (${error instanceof Error ? error.message : 'network error'}). Some sites block this — copy the advert text instead.`,
        { cause: error },
      );
    }
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location');
      if (!location) throw new Error('That page redirected somewhere unreadable. Copy the advert text instead.');
      if (hop >= MAX_REDIRECTS) throw new Error('That page redirected too many times. Copy the advert text instead.');
      url = validateJobUrl(new URL(location, url).href);
      continue;
    }
    if (!response.ok) {
      throw new Error(`The page answered ${response.status}. It may need you to sign in — copy the advert text instead.`);
    }
    const type = (response.headers.get('content-type') ?? '').toLowerCase();
    if (type && !/(text\/html|application\/xhtml\+xml|text\/plain)/.test(type)) {
      throw new Error('That link does not look like a web page. Copy the advert text instead.');
    }
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > MAX_PAGE_BYTES) throw new Error('That page is too large to fetch. Copy the advert text instead.');
    html = await readCappedText(response);
    break;
  }
  const job = extractJob(html);
  if (job.text.length < 100) {
    throw new Error(
      'No readable advert text was found on that page — it may load with JavaScript. Select the advert and copy its text instead.',
    );
  }
  return { ...job, url: url.href };
}

/**
 * Browsers send Origin on every fetch; refusing other sites stops them using
 * this endpoint as an open proxy. Mirrors the built-in AI's check.
 */
export function isSameSiteRequest(request: Request): boolean {
  try {
    const origin = request.headers.get('origin') ?? '';
    if (!origin) return false;
    return new URL(origin).host === (request.headers.get('host') ?? new URL(request.url).host);
  } catch {
    return false;
  }
}

const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const DEFAULT_LIMIT = 20;

/**
 * Best-effort per-caller rate limit (per serverless instance). Enough to stop
 * scripted abuse of the fetch endpoint; the AI endpoint keeps its own counters.
 */
export function jobFetchOverLimit(key: string, limit = DEFAULT_LIMIT): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.length || now - v[v.length - 1]! > WINDOW_MS) hits.delete(k);
  }
  return recent.length > limit;
}
