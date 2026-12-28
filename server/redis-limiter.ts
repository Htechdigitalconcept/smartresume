/**
 * Daily counts in a Redis database reached over HTTPS (Upstash, or anything speaking its
 * REST protocol), so every copy of a serverless function shares them.
 */
import { fingerprint, networkOf, type LimitReply, type LimitRequest, type Limits } from '../worker/limiter.js';

const STATIC_SCOPES: (keyof Limits)[] = ['total', 'network'];
/** Longer than the day being counted; the date is part of the key. */
const KEEP_SECONDS = 2 * 86_400;
const TIMEOUT_MS = 5000;

export interface RedisConfig {
  url: string;
  token: string;
  /** mixed into the hashes, so stored counts can't be matched to an address */
  secret: string;
}

export function redisCounter({ url, token, secret }: RedisConfig) {
  /** Runs the commands as one transaction and returns their results. */
  const run = async (commands: (string | number)[][]): Promise<unknown[]> => {
    const response = await fetch(`${url.replace(/\/+$/, '')}/multi-exec`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as { result?: unknown; error?: string }[] | { error?: string } | null;
    if (!response.ok || !Array.isArray(body)) throw new Error(`Redis answered ${response.status}`);
    const failed = body.find((entry) => entry.error);
    if (failed) throw new Error(`Redis: ${failed.error}`);
    return body.map((entry) => entry.result);
  };

  return async ({ action, day, ip, device, user, limits }: LimitRequest): Promise<LimitReply> => {
    const hash = (value: string) => fingerprint(`${secret}:${day}:${value}`);
    const network = await hash(networkOf(ip));
    const keys: Record<keyof Limits, string> = {
      total: `smartresume:${day}:total`,
      device: `smartresume:${day}:d:${device ? await hash(`device:${device}`) : network}`,
      network: `smartresume:${day}:n:${network}`,
      user: `smartresume:${day}:u:${user ? await hash(`user:${user}`) : network}`,
    };
    // A verified account counts by account instead of by (spoofable) device id.
    const scopes: (keyof Limits)[] = [...STATIC_SCOPES, user ? 'user' : 'device'];
    const all = scopes.map((scope) => keys[scope]);
    const left = (used: number[]) => Math.max(0, Math.min(...scopes.map((scope, i) => limits[scope] - used[i]!)));
    const undo = () => run(all.map((key) => ['DECR', key]));

    if (action === 'peek') {
      const [values] = await run([['MGET', ...all]]);
      return { ok: true, remaining: left((values as (string | null)[]).map(Number)) };
    }
    if (action === 'refund') return { ok: true, remaining: left((await undo()).map(Number)) };

    // Count first, then check: two requests can't both take the last place.
    const results = await run(all.flatMap((key) => [['INCR', key], ['EXPIRE', key, KEEP_SECONDS]]));
    const used = scopes.map((_, i) => Number(results[i * 2]));
    const blockedBy = scopes.find((scope, i) => used[i]! > limits[scope]);
    if (!blockedBy) return { ok: true, remaining: left(used) };
    await undo();
    return { ok: false, blockedBy, remaining: 0 };
  };
}
