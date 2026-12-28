/**
 * Counts built-in AI requests per day. On Cloudflare it runs in one Durable Object so the
 * limits hold across locations. Only today's counts are kept, and addresses are stored as
 * salted hashes with a salt that is thrown away each day.
 */

export interface Limits {
  device: number;
  network: number;
  total: number;
  /** per signed-in account, when the caller is verified (see server/auth.ts) */
  user: number;
}

export interface LimitRequest {
  action: 'take' | 'peek' | 'refund';
  /** UTC date, YYYY-MM-DD */
  day: string;
  ip: string;
  device: string;
  /** Verified account id, when the request carried a valid sign-in token. */
  user?: string;
  limits: Limits;
}

export interface LimitReply {
  ok: boolean;
  blockedBy?: keyof Limits;
  /** requests left for this caller today, after this one */
  remaining: number;
}

export interface LimiterStorage {
  get<T>(key: string): Promise<T | undefined>;
  get<T>(keys: string[]): Promise<Map<string, T>>;
  put(entries: Record<string, unknown>): Promise<void>;
  deleteAll(): Promise<unknown>;
}

/**
 * One household or office usually shares an IPv6 /64, and can pick any address inside
 * it, so the whole block counts as one network.
 */
export function networkOf(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1]!;
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const after = tail ? tail.split(':') : [];
    groups.push(...Array<string>(Math.max(0, 8 - groups.length - after.length)).fill('0'), ...after);
  }
  return groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':');
}

export async function fingerprint(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class AiLimiter {
  private readonly storage: LimiterStorage;

  constructor(state: { storage: LimiterStorage }) {
    this.storage = state.storage;
  }

  private async saltFor(day: string): Promise<string> {
    const stored = await this.storage.get<string>(['day', 'salt']);
    if (stored.get('day') === day) return stored.get('salt')!;
    await this.storage.deleteAll();
    const salt = crypto.randomUUID();
    await this.storage.put({ day, salt });
    return salt;
  }

  async count({ action, day, ip, device, user, limits }: LimitRequest): Promise<LimitReply> {
    const salt = await this.saltFor(day);
    const network = await fingerprint(`${salt}:${networkOf(ip)}`);
    const keys: Record<keyof Limits, string> = {
      device: `d:${device ? await fingerprint(`${salt}:${device}`) : network}`,
      network: `n:${network}`,
      total: 'total',
      user: `u:${user ? await fingerprint(`${salt}:${user}`) : network}`,
    };
    // A verified account is counted by account instead of by browser: device
    // ids are chosen by the client, account ids are proven by the token.
    const scopes: (keyof Limits)[] = ['total', 'network', user ? 'user' : 'device'];
    // No other awaits between this read and the write below, so two requests can't both
    // take the last place.
    const counts = await this.storage.get<number>(scopes.map((scope) => keys[scope]));
    const used = (scope: keyof Limits) => counts.get(keys[scope]) ?? 0;
    const left = (extra = 0) => Math.max(0, Math.min(...scopes.map((scope) => limits[scope] - used(scope) - extra)));

    if (action === 'peek') return { ok: true, remaining: left() };
    if (action === 'take') {
      const blockedBy = scopes.find((scope) => used(scope) >= limits[scope]);
      if (blockedBy) return { ok: false, blockedBy, remaining: 0 };
    }
    const step = action === 'take' ? 1 : -1;
    const remaining = left(step);
    await this.storage.put(Object.fromEntries(scopes.map((scope) => [keys[scope], Math.max(0, used(scope) + step)])));
    return { ok: true, remaining };
  }

  async fetch(request: Request): Promise<Response> {
    return Response.json(await this.count((await request.json()) as LimitRequest));
  }
}

function memoryStorage(): LimiterStorage {
  const data = new Map<string, unknown>();
  return {
    get: (async (key: string | string[]) =>
      Array.isArray(key) ? new Map(key.filter((k) => data.has(k)).map((k) => [k, data.get(k)])) : data.get(key)) as LimiterStorage['get'],
    async put(entries) {
      for (const [key, value] of Object.entries(entries)) data.set(key, value);
    },
    async deleteAll() {
      data.clear();
    },
  };
}

/** The same counts held in memory, for hosts without Durable Objects. Lost when the process stops. */
export function memoryCounter(): (request: LimitRequest) => Promise<LimitReply> {
  const limiter = new AiLimiter({ storage: memoryStorage() });
  // A Durable Object handles one request at a time; here they have to queue.
  let last: Promise<unknown> = Promise.resolve();
  return (request) => {
    const reply = last.then(() => limiter.count(request));
    last = reply.catch(() => undefined);
    return reply;
  };
}
