/** The built-in AI's endpoint on both hosts, with the model and the databases replaced by stand-ins. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { redisCounter } from '../server/redis-limiter';
import { handleAi } from '../server/handler';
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
    for (const name of ['UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL', 'GEMINI_MODEL', 'AI_DEVICE_LIMIT', 'AI_NETWORK_LIMIT', 'AI_DAILY_LIMIT', 'AI_USER_LIMIT', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'AI_REQUIRE_ENTITLEMENT', 'TURNSTILE_SECRET_KEY']) vi.stubEnv(name, '');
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
  const limits = { device: 2, network: 3, total: 5, user: 4 };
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
  ])('%s: applies the device, network and total limits, refunds, and starts afresh each day', async (_, create) => {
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

  it.each([
    ['in memory', () => memoryCounter()],
    ['in Redis', () => (fakeRedis(), redisCounter({ url: 'https://redis.example/', token: 't', secret: 's' }))],
  ])('%s: counts verified callers by account, whatever device they claim', async (_, create) => {
    const count = create();
    const asUser = (over: Partial<LimitRequest> = {}) => request({ user: 'user-1', limits: { ...limits, user: 2 }, ...over });
    expect((await count(asUser())).ok).toBe(true);
    // A fresh device id does not buy more allowance.
    expect((await count(asUser({ device: 'other-device' }))).ok).toBe(true);
    expect(await count(asUser({ device: 'third', ip: '9.9.9.9' }))).toMatchObject({ ok: false, blockedBy: 'user' });
    // A different account still has its own allowance.
    expect((await count(asUser({ user: 'user-2' }))).ok).toBe(true);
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

describe('with sign-in protection on Vercel', () => {
  const gemini = vi.fn<(url: string, init: RequestInit) => Response | Promise<Response>>();
  const answer = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });
  let entitlementRows: unknown[] = [];

  const load = async () => {
    vi.resetModules();
    return import('../api/ai');
  };

  beforeEach(() => {
    entitlementRows = [];
    vi.stubEnv('GEMINI_API_KEY', 'secret-key');
    for (const name of ['UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL', 'GEMINI_MODEL', 'AI_DEVICE_LIMIT', 'AI_NETWORK_LIMIT', 'AI_DAILY_LIMIT', 'AI_PREMIUM_CREDITS', 'AI_PRO_CREDITS', 'SUPABASE_SERVICE_ROLE_KEY', 'TURNSTILE_SECRET_KEY']) vi.stubEnv(name, '');
    vi.stubEnv('SUPABASE_URL', 'https://db.example');
    vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key');
    gemini.mockReset().mockImplementation(() => answer(REPLY));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const href = String(url);
        if (href.includes('/auth/v1/user')) {
          const auth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? '';
          return auth === 'Bearer good-token' ? Response.json({ id: 'user-1' }) : new Response('no', { status: 401 });
        }
        if (href.includes('/rest/v1/entitlements')) return Response.json(entitlementRows);
        if (href.includes('/rpc/spend_ai_credit')) {
          const row = entitlementRows[0] as { ai_credits?: number } | undefined;
          if (row && typeof row.ai_credits === 'number') {
            row.ai_credits = Math.max(0, row.ai_credits - 1);
            return Response.json(row.ai_credits);
          }
          return Response.json(499);
        }
        return gemini(url, init ?? {});
      }),
    );
  });

  const signedIn = { headers: { authorization: 'Bearer good-token' } };

  it('refuses unsigned requests before they reach the model', async () => {
    const { POST } = await load();
    expect((await read(await POST(ask()))).status).toBe(401);
    expect(gemini).not.toHaveBeenCalled();
  });

  it('answers verified requests and reports the launch premium credit pool', async () => {
    const { GET, POST } = await load();
    expect(await read(await GET(ask({ method: 'GET', ...signedIn })))).toMatchObject({
      available: true,
      limit: 500,
      remaining: 500,
      plan: 'premium',
      credits: 500,
    });
    const posted = await read(await POST(ask(signedIn)));
    expect(posted.status).toBe(200);
    expect(posted).toMatchObject({ credits: 499, plan: 'premium' });
    expect(gemini).toHaveBeenCalledOnce();
  });

  it('spends one credit per answer, whatever device id the caller claims', async () => {
    entitlementRows = [{ plan: 'premium', status: 'active', current_period_end: null, ai_credits: 1, ai_credits_reset_at: '2030-01-01T00:00:00.000Z' }];
    const { POST } = await load();
    expect((await read(await POST(ask(signedIn)))).status).toBe(200);
    const second = await read(await POST(ask({ ...signedIn, headers: { authorization: 'Bearer good-token', 'x-device-id': 'someone-else' } })));
    expect(second.status).toBe(429);
    expect(String((second as { error?: unknown }).error)).toContain('out of built-in AI credits');
    expect(gemini).toHaveBeenCalledOnce();
  });

  it('denies accounts without a premium entitlement once charging is switched on', async () => {
    vi.stubEnv('AI_REQUIRE_ENTITLEMENT', '1');
    const { POST } = await load();
    expect((await read(await POST(ask(signedIn)))).status).toBe(403);
    expect(gemini).not.toHaveBeenCalled();

    entitlementRows = [{ plan: 'premium', status: 'active', current_period_end: null }];
    expect((await read(await POST(ask(signedIn)))).status).toBe(200);
  });

  it('still allows signed-in accounts without an entitlement row while launching', async () => {
    const { POST } = await load();
    expect((await read(await POST(ask(signedIn)))).status).toBe(200);
  });
});

describe('credit spending in the shared handler', () => {
  const reply = (text: string, cutOff = false) => ({ text, cutOff });

  function fakeService(generate: (kind: string) => Promise<{ text: string; cutOff: boolean }>) {
    const actions: string[] = [];
    return {
      actions,
      service: {
        id: 'gemini' as const,
        limits: { device: 10, network: 40, total: 250, user: 20 },
        count: async (request: LimitRequest) => {
          actions.push(request.action);
          return { ok: true, remaining: 9 };
        },
        generate: (kind: string) => generate(kind),
      },
    };
  }

  function premiumGuard(credits: number, spend: (plan: string) => Promise<number>) {
    return {
      verifyUser: async () => 'user-1',
      tierOf: async () => ({ plan: 'premium' as const, allowance: 500, credits, resetsAt: '2030-01-01T00:00:00.000Z' }),
      spendCredit: async (_request: Request, _userId: string, plan: string) => spend(plan),
    };
  }

  const post = () =>
    new Request(`${SITE}/api/ai`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: SITE, host: 'cv.example', authorization: 'Bearer good-token' },
      body: JSON.stringify(BODY),
    });
  const bodyOf = async (response: Response) => ({ status: response.status, ...((await response.json()) as Record<string, unknown>) });

  it('spends a credit only after a produced answer', async () => {
    const spend = vi.fn(async () => 7);
    const { service } = fakeService(async () => reply('done'));
    const response = await handleAi(post(), service, '1.2.3.4', new Date(), premiumGuard(8, spend));
    expect(await bodyOf(response)).toMatchObject({ status: 200, text: 'done', credits: 7, plan: 'premium' });
    expect(spend).toHaveBeenCalledOnce();
  });

  it('does not spend when generation fails, and refunds the daily count', async () => {
    const spend = vi.fn(async () => 7);
    const { service, actions } = fakeService(async () => {
      throw new Error('provider down');
    });
    const response = await handleAi(post(), service, '1.2.3.4', new Date(), premiumGuard(8, spend));
    expect(response.status).toBe(502);
    expect(spend).not.toHaveBeenCalled();
    expect(actions).toEqual(['take', 'refund']);
  });

  it('refuses before generation when the credit pool is empty', async () => {
    const spend = vi.fn(async () => 0);
    const generate = vi.fn(async () => reply('done'));
    const { service } = fakeService(generate);
    const response = await handleAi(post(), service, '1.2.3.4', new Date(), premiumGuard(0, spend));
    const body = (await bodyOf(response)) as { status: number; error?: string; resetsAt?: string };
    expect(body.status).toBe(429);
    expect(String(body.error)).toContain('out of built-in AI credits');
    expect(body.resetsAt).toBe('2030-01-01T00:00:00.000Z');
    expect(generate).not.toHaveBeenCalled();
    expect(spend).not.toHaveBeenCalled();
  });
});
