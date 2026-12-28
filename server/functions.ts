/**
 * Rate-limited write endpoints shared by every host: install reporting and
 * the support inbox. Browsers used to write those tables directly with the
 * anon key (anyone could, as often as they liked); now they POST here and
 * the function validates the shape, rate-limits by network address (hashed,
 * hourly buckets in `api_rate_limits` via the `rate_hit` RPC), and writes
 * with the service key. See supabase/migrations/20261234000000_hardening.sql.
 */
import { fingerprint } from '../worker/limiter.js';
import { fromThisSite, json } from './handler.js';

export interface FunctionEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export interface FunctionConfig {
  url: string;
  /** Service-role key when set (writes bypass RLS); the anon key otherwise. */
  key: string;
}

export function functionConfigFrom(env: FunctionEnv): FunctionConfig | null {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key =
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    env.SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    '';
  return url && key ? { url, key } : null;
}

const restHeaders = (config: FunctionConfig, extra: Record<string, string> = {}) => ({
  apikey: config.key,
  Authorization: `Bearer ${config.key}`,
  'content-type': 'application/json',
  ...extra,
});

const logFailure = (what: string, error: unknown) =>
  console.error(`${what}:`, (error instanceof Error ? error.message : String(error)).slice(0, 200));

/**
 * Counts one hit in this hour's bucket and reports whether the limit is now
 * exceeded. Fails open: if the counter itself is unreachable, reporting and
 * support keep working rather than breaking with the limiter.
 */
async function overRateLimit(
  config: FunctionConfig,
  bucket: string,
  limit: number,
  fetchFn: typeof fetch,
  now: Date,
): Promise<boolean> {
  const windowStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours())).toISOString();
  try {
    const response = await fetchFn(`${config.url}/rest/v1/rpc/rate_hit`, {
      method: 'POST',
      headers: restHeaders(config),
      body: JSON.stringify({ p_bucket: bucket, p_window_start: windowStart }),
    });
    if (!response.ok) return false;
    const hits = Number(await response.json().catch(() => 1));
    return Number.isFinite(hits) && hits > limit;
  } catch (error) {
    logFailure('Rate limiting failed', error);
    return false;
  }
}

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const isoOrNow = (value: unknown, now: Date): string => {
  if (typeof value !== 'string') return now.toISOString();
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? now.toISOString() : new Date(parsed).toISOString();
};

interface InstallBody {
  install_id?: unknown;
  first_seen?: unknown;
  last_seen?: unknown;
  account_id?: unknown;
  referrer_id?: unknown;
}

/** POST {install_id, first_seen?, last_seen, account_id?, referrer_id?} → upserts one install row. */
export async function handleInstall(
  request: Request,
  config: FunctionConfig | null,
  ip: string,
  fetchFn: typeof fetch = fetch,
  now = new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  if (!config) return json({ ok: false, error: 'Not set up.' }, 503);
  if (!fromThisSite(request)) return json({ ok: false, error: 'Requests must come from this site.' }, 403);

  let body: InstallBody;
  try {
    body = (await request.json()) as InstallBody;
  } catch {
    return json({ ok: false, error: 'Send JSON.' }, 400);
  }
  if (typeof body.install_id !== 'string' || !ID_RE.test(body.install_id)) {
    return json({ ok: false, error: 'Bad install id.' }, 400);
  }

  if (await overRateLimit(config, `install:${await fingerprint(ip)}`, 60, fetchFn, now)) {
    return json({ ok: false, error: 'Too many reports.' }, 429);
  }

  const row: Record<string, string> = {
    install_id: body.install_id,
    last_seen: isoOrNow(body.last_seen, now),
    ...(typeof body.first_seen === 'string' ? { first_seen: isoOrNow(body.first_seen, now) } : {}),
    ...(typeof body.account_id === 'string' && UUID_RE.test(body.account_id) ? { account_id: body.account_id } : {}),
    ...(typeof body.referrer_id === 'string' && ID_RE.test(body.referrer_id) ? { referrer_id: body.referrer_id } : {}),
  };

  try {
    const response = await fetchFn(`${config.url}/rest/v1/installs?on_conflict=install_id`, {
      method: 'POST',
      headers: restHeaders(config, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(row),
    });
    if (!response.ok) throw new Error(`Installs table answered ${response.status}`);
    return json({ ok: true });
  } catch (error) {
    logFailure('Recording install failed', error);
    return json({ ok: false, error: 'Could not record.' }, 502);
  }
}

interface SupportBody {
  name?: unknown;
  email?: unknown;
  message?: unknown;
  /** Honeypot: real forms leave this empty; bots that fill every field are dropped silently. */
  website?: unknown;
}

/** POST {name, email, message} → stores one support message for the owner. */
export async function handleSupport(
  request: Request,
  config: FunctionConfig | null,
  ip: string,
  fetchFn: typeof fetch = fetch,
  now = new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  if (!config) return json({ ok: false, error: 'Not set up.' }, 503);
  if (!fromThisSite(request)) return json({ ok: false, error: 'Requests must come from this site.' }, 403);

  let body: SupportBody;
  try {
    body = (await request.json()) as SupportBody;
  } catch {
    return json({ ok: false, error: 'Send JSON.' }, 400);
  }
  if (typeof body.website === 'string' && body.website.trim()) return json({ ok: true });

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!name || name.length > 80) return json({ ok: false, error: 'Tell us your name (up to 80 characters).' }, 400);
  if (!EMAIL_RE.test(email) || email.length > 254) return json({ ok: false, error: 'That email address doesn’t look right.' }, 400);
  if (!message || message.length > 2000) return json({ ok: false, error: 'Write a short message (up to 2,000 characters).' }, 400);

  if (await overRateLimit(config, `support:${await fingerprint(ip)}`, 5, fetchFn, now)) {
    return json({ ok: false, error: 'Too many messages sent recently. Please wait a bit and try again.' }, 429);
  }

  try {
    const response = await fetchFn(`${config.url}/rest/v1/support_messages`, {
      method: 'POST',
      headers: restHeaders(config, { Prefer: 'return=minimal' }),
      body: JSON.stringify({ name, email, message }),
    });
    if (!response.ok) throw new Error(`Support table answered ${response.status}`);
    return json({ ok: true });
  } catch (error) {
    logFailure('Storing support message failed', error);
    return json({ ok: false, error: 'Could not send.' }, 502);
  }
}
