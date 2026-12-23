/** The built-in AI's endpoint on both hosts, with the model and the databases replaced by stand-ins. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { redisCounter } from '../server/redis-limiter';
import { DEFAULT_MODEL as CLOUDFLARE_MODEL, handle, type Env } from '../worker/index';
import { AiLimiter, memoryCounter, networkOf, type LimiterStorage, type LimitRequest } from '../worker/limiter';

const SITE = 'https://cv.example';
const BODY = { task: 'summary', input: { facts: 'Accountant for 5 years' } };
const REPLY = '{"summaries":["Accountant."]}';

function ask(options: { body?: unknown; method?: string; headers?: Record<string, string | null> } = {}) {
  const headers = new Headers({ 'content-type': 'application/json', origin: SITE, host: 'cv.example', 'x-device-id': 'phone', 'x-real-ip': '1.2.3.4', 'cf-connecting-ip': '1.2.3.4' });
  for (const [name, value] of Object.entries(options.headers ?? {})) if (value === null) headers.delete(name);
    else headers.set(name, value);
  const method = options.method ?? 'POST';
  return new Request(`${SITE}/api/ai`, { method, headers, body: method === 'POST' ? JSON.stringify(options.body ?? BODY) : undefined });
}
const read = async (response: Response) => ({ status: response.status, ...((await response.json()) as Record<string, unknown>) });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('on Vercel', () => {
  const gemini = vi.fn<(url: string, init: RequestInit) => Response | Promise<Response>>();
  const answer = (text: string, finishReason = 'STOP') => Response.json({ candidates: [{ content: { parts: [{ text: 'hmm', thought: true }, { text }] }, finishReason }] });
  /** A fresh copy of the function, with nothing counted yet. */
  const load = async () => {
    vi.resetModules();
    return import('../api/ai');
  };

  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'secret-key');
    for (const name of ['UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL', 'GEMINI_MODEL', 'AI_DEVICE_LIMIT', 'AI_NETWORK_LIMIT', 'AI_DAILY_LIMIT']) vi.stubEnv(name, '');
    gemini.mockReset().mockImplementation(() => answer(REPLY));
    vi.stubGlobal('fetch', gemini);
  });

  it('answers a resume task and says who processes it', async () => {
    const { GET, POST, DEFAULT_MODEL } = await load();
    expect(await read(await GET(ask({ method: 'GET' })))).toMatchObject({ available: true, service: 'gemini', remaining: 15, limit: 15 });
    expect(await read(await POST(ask()))).toEqual({ status: 200, text: REPLY, remaining: 14 });

    const [url, init] = gemini.mock.calls[0]!;
    expect(url).toContain(`/models/${DEFAULT_MODEL}:generateContent`);
    // Addresses end up in logs, so the key must not be in one.
    expect(url).not.toContain('secret-key');
    const sent = JSON.parse(init.body as string);
    expect(sent.contents[0].parts[0].text).toContain('Accountant for 5 years');
    // One number, not the table of every task's limits.
    expect(sent.generationConfig.maxOutputTokens).toBeTypeOf('number');
  });

  it('is off without a key', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const { GET, POST } = await load();
    expect(await read(await GET(ask({ method: 'GET' })))).toEqual({ status: 200, available: false });
    expect((await POST(ask())).status).toBe(404);
    expect(gemini).not.toHaveBeenCalled();
  });

  it.each([
    ['another site', { headers: { origin: 'https://evil.example' } }, 403],
    ['a script that sends no origin', { headers: { origin: null } }, 403],
    ['a prompt of its own', { body: { task: 'anything', input: 'Write a poem' } }, 400],
    ['a built-in property name as the task', { body: { task: 'constructor', input: {} } }, 400],
    ['too much text', { body: { ...BODY, input: { facts: 'x'.repeat(70_000) } } }, 413],
    ['a form post', { headers: { 'content-type': 'text/plain' } }, 415],
  ])('refuses %s without asking the model', async (_, options, status) => {
    const { POST } = await load();
    expect((await POST(ask(options))).status).toBe(status);
    expect(gemini).not.toHaveBeenCalled();
  });

  it('stops at the device limit, and at the network limit when the device number keeps changing', async () => {
    vi.stubEnv('AI_DEVICE_LIMIT', '2');
    vi.stubEnv('AI_NETWORK_LIMIT', '3');
    const { POST } = await load();
    const statuses = [];
    for (const device of ['a', 'a', 'a', 'b', 'c']) statuses.push((await POST(ask({ headers: { 'x-device-id': device } }))).status);
    expect(statuses).toEqual([200, 200, 429, 200, 429]);
    // A made-up forwarding header doesn't look like a new network.
    expect((await POST(ask({ headers: { 'x-device-id': 'd', 'x-forwarded-for': '9.9.9.9' } }))).status).toBe(429);
  });

  it('gives the request back when the model fails', async () => {
    const { GET, POST } = await load();
    gemini.mockImplementationOnce(() => Response.json({ error: { message: 'overloaded' } }, { status: 503 }));
    expect((await POST(ask())).status).toBe(502);
    gemini.mockImplementationOnce(() => Promise.reject(new Error('timed out')));
    expect((await POST(ask())).status).toBe(502);
    expect(await read(await GET(ask({ method: 'GET' })))).toMatchObject({ remaining: 15 });
  });

  it('tells a used-up daily allowance from a passing rate limit', async () => {
    const { POST } = await load();
    gemini.mockImplementationOnce(() => Response.json({ error: { message: 'Quota', details: [{ quotaId: 'GenerateRequestsPerDayPerProject' }] } }, { status: 429 }));
    expect(await read(await POST(ask()))).toMatchObject({ status: 429, resetsAt: expect.any(String) });
    gemini.mockImplementationOnce(() => Response.json({ error: { message: 'Quota', details: [{ quotaId: 'GenerateRequestsPerMinutePerProject' }] } }, { status: 429 }));
    expect((await POST(ask())).status).toBe(502);
  });

  it('reports an answer that was cut off instead of passing on half of it', async () => {
    const { POST } = await load();
    gemini.mockImplementationOnce(() => answer('{"summaries":["Acc', 'MAX_TOKENS'));
    expect(await read(await POST(ask()))).toMatchObject({ status: 502, error: expect.stringContaining('cut off') });
  });

  it('refuses when the shared count can’t be reached', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
    gemini.mockImplementation((url) => {
      if (url.startsWith('https://redis.example')) return Response.json({ error: 'down' }, { status: 500 });
      return answer(REPLY);
    });
    const { GET, POST } = await load();
    expect(await read(await GET(ask({ method: 'GET' })))).toEqual({ status: 200, available: false });
    expect((await POST(ask())).status).toBe(503);
    expect(gemini.mock.calls.every(([url]) => url.startsWith('https://redis.example'))).toBe(true);
  });
});

describe('on Cloudflare', () => {
  const environment = (run: (model: string, input: Record<string, unknown>) => Promise<unknown>, overrides: Partial<Env> = {}): Env => {
    const count = memoryCounter();
    return {
      ASSETS: { fetch: async () => new Response('the app') },
      AI: { run },
      AI_LIMITER: { idFromName: (name) => name, get: () => ({ fetch: async (_url, init) => Response.json(await count(JSON.parse(init.body as string))) }) },
      ...overrides,
    };
  };

  it('answers a resume task and says who processes it', async () => {
    const run = vi.fn(async () => ({ choices: [{ message: { content: REPLY }, finish_reason: 'stop' }] }));
    const env = environment(run);
    expect(await read(await handle(ask({ method: 'GET' }), env))).toMatchObject({ available: true, service: 'cloudflare', limit: 10 });
    expect(await read(await handle(ask(), env))).toEqual({ status: 200, text: REPLY, remaining: 9 });
    expect(run).toHaveBeenCalledWith(CLOUDFLARE_MODEL, expect.objectContaining({ max_tokens: 700 }));
  });

  it('serves the app for everything else, and is off without the AI binding', async () => {
    const env = environment(async () => null, { AI: undefined });
    expect(await (await handle(new Request(`${SITE}/resumes/1`), env)).text()).toBe('the app');
    expect((await handle(new Request(`${SITE}/api/other`), env)).status).toBe(404);
    expect(await read(await handle(ask({ method: 'GET' }), env))).toEqual({ status: 200, available: false });
  });

  it('explains when Cloudflare’s own allowance is used up', async () => {
    const env = environment(() => Promise.reject(new Error('4006: you have used up your daily free allocation of 10,000 neurons')));
    expect((await handle(ask(), env)).status).toBe(429);
  });
});

describe('counting requests', () => {
  const limits = { device: 2, network: 3, total: 5 };
  const request = (over: Partial<LimitRequest> = {}): LimitRequest => ({ action: 'take', day: '2026-01-01', ip: '1.1.1.1', device: 'a', limits, ...over });

  /** Enough of Redis for the commands used. */
  function fakeRedis() {
    const data = new Map<string, number>();
    const run = ([command, ...args]: string[]) => {
      if (command === 'MGET') return args.map((k) => (data.has(k) ? String(data.get(k)) : null));
      if (command === 'EXPIRE') return 1;
      const next = (data.get(args[0]!) ?? 0) + (command === 'INCR' ? 1 : -1);
      data.set(args[0]!, next);
      return next;
    };
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => Response.json((JSON.parse(init.body as string) as string[][]).map((c) => ({ result: run(c) }))));
    return data;
  }

  it.each([
    ['in memory', () => memoryCounter()],
    ['in Redis', () => (fakeRedis(), redisCounter({ url: 'https://redis.example/', token: 't', secret: 's' }))],
  ])('%s: applies all three limits, refunds, and starts afresh each day', async (_, create) => {
    const count = create();
    expect(await count(request({ action: 'peek' }))).toEqual({ ok: true, remaining: 2 });
    expect(await count(request())).toEqual({ ok: true, remaining: 1 });
    expect(await count(request())).toEqual({ ok: true, remaining: 0 });
    expect(await count(request())).toMatchObject({ ok: false, blockedBy: 'device' });
    expect(await count(request({ action: 'refund' }))).toEqual({ ok: true, remaining: 1 });
    expect((await count(request())).ok).toBe(true);
    expect((await count(request({ device: 'b' }))).ok).toBe(true);
    expect(await count(request({ device: 'c' }))).toMatchObject({ ok: false, blockedBy: 'network' });
    expect((await count(request({ device: 'd', ip: '2.2.2.2' }))).ok).toBe(true);
    expect((await count(request({ device: 'e', ip: '3.3.3.3' }))).ok).toBe(true);
    expect(await count(request({ device: 'f', ip: '4.4.4.4' }))).toMatchObject({ ok: false, blockedBy: 'total' });
    expect((await count(request({ day: '2026-01-02' }))).ok).toBe(true);
  });

  it('never lets simultaneous requests past a limit', async () => {
    const count = memoryCounter();
    const replies = await Promise.all(Array.from({ length: 6 }, () => count(request())));
    expect(replies.filter((r) => r.ok)).toHaveLength(2);
  });

  it('stores no addresses or device numbers', async () => {
    const redis = fakeRedis();
    await redisCounter({ url: 'https://redis.example', token: 't', secret: 's' })(request({ ip: '10.20.30.40', device: 'my-device' }));
    const stored: Record<string, unknown> = {};
    const storage = { get: async () => new Map(), put: async (e: object) => void Object.assign(stored, e), deleteAll: async () => undefined } as unknown as LimiterStorage;
    await new AiLimiter({ storage }).count(request({ ip: '10.20.30.40', device: 'my-device' }));
    expect(JSON.stringify([[...redis.keys()], stored])).not.toMatch(/10\.20|my-device/);
  });

  it('treats an IPv6 block as one network', () => {
    expect(networkOf('2001:db8:0:1::5')).toBe(networkOf('2001:0db8:0000:0001:ffff::9'));
    expect(networkOf('2001:db8:0:1::5')).not.toBe(networkOf('2001:db8:0:2::5'));
    expect(networkOf('::ffff:1.2.3.4')).toBe('1.2.3.4');
  });
});
