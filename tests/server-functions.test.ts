/** The rate-limited install/support functions, with Supabase replaced by a stand-in. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleInstall, handleSupport, type FunctionConfig } from '../server/functions';

const SITE = 'https://cv.example';
const config: FunctionConfig = { url: 'https://db.example', key: 'service-key' };

function request(path: string, body: unknown) {
  return new Request(`${SITE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: SITE, host: 'cv.example' },
    body: JSON.stringify(body),
  });
}

let hits = 1;
const calls: { url: string; init: RequestInit }[] = [];
const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  calls.push({ url: String(input), init: init ?? {} });
  if (String(input).includes('/rpc/rate_hit')) return Response.json(hits);
  return new Response(null, { status: 201 });
}) as unknown as typeof fetch;

beforeEach(() => {
  hits = 1;
  calls.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('handleInstall', () => {
  it('validates, rate-limits, then upserts with the service key', async () => {
    const response = await handleInstall(
      request('/api/install', { install_id: 'inst-1', last_seen: '2026-12-26T10:00:00Z', account_id: '123e4567-e89b-12d3-a456-426614174000', referrer_id: 'friend-1' }),
      config,
      '1.2.3.4',
      fetchFn,
    );
    expect(response.status).toBe(200);
    const write = calls.find((c) => c.url.includes('/rest/v1/installs'));
    expect(write?.url).toContain('on_conflict=install_id');
    const headers = write!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer service-key');
    expect(JSON.parse(String(write!.init.body))).toEqual({
      install_id: 'inst-1',
      last_seen: '2026-12-26T10:00:00.000Z',
      account_id: '123e4567-e89b-12d3-a456-426614174000',
      referrer_id: 'friend-1',
    });
    // The network address only ever appears hashed, inside the bucket name.
    const bucket = JSON.parse(String(calls[0]!.init.body)).p_bucket as string;
    expect(bucket).toMatch(/^install:[0-9a-f]+$/);
    expect(bucket).not.toContain('1.2.3.4');
  });

  it('rejects malformed install ids and drops bad optional fields', async () => {
    expect((await handleInstall(request('/api/install', { install_id: 'not ok!' }), config, '1.2.3.4', fetchFn)).status).toBe(400);
    const response = await handleInstall(
      request('/api/install', { install_id: 'inst-2', last_seen: 'junk', account_id: 'x', referrer_id: 'has spaces' }),
      config,
      '1.2.3.4',
      fetchFn,
    );
    expect(response.status).toBe(200);
    const write = calls.find((c) => c.url.includes('/rest/v1/installs'));
    const row = JSON.parse(String(write!.init.body));
    expect(row).toHaveProperty('install_id', 'inst-2');
    expect(row).not.toHaveProperty('account_id');
    expect(row).not.toHaveProperty('referrer_id');
  });

  it('rate-limits floods from one address', async () => {
    hits = 61;
    const response = await handleInstall(request('/api/install', { install_id: 'inst-1' }), config, '1.2.3.4', fetchFn);
    expect(response.status).toBe(429);
    expect(calls.some((c) => c.url.includes('/rest/v1/installs'))).toBe(false);
  });
});

describe('handleSupport', () => {
  const valid = { name: 'Adaeze', email: 'ada@example.com', message: 'My PDF button does nothing.' };

  it('stores a valid message', async () => {
    const response = await handleSupport(request('/api/support', valid), config, '1.2.3.4', fetchFn);
    expect(response.status).toBe(200);
    const write = calls.find((c) => c.url.includes('/rest/v1/support_messages'));
    expect(JSON.parse(String(write!.init.body))).toEqual(valid);
  });

  it('silently drops honeypot submissions', async () => {
    const response = await handleSupport(request('/api/support', { ...valid, website: 'https://spam.example' }), config, '1.2.3.4', fetchFn);
    expect(response.status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  it('refuses malformed messages', async () => {
    expect((await handleSupport(request('/api/support', { ...valid, email: 'nope' }), config, '1.2.3.4', fetchFn)).status).toBe(400);
    expect((await handleSupport(request('/api/support', { ...valid, message: 'x'.repeat(2001) }), config, '1.2.3.4', fetchFn)).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('rate-limits floods from one address', async () => {
    hits = 6;
    const response = await handleSupport(request('/api/support', valid), config, '1.2.3.4', fetchFn);
    expect(response.status).toBe(429);
    expect(calls.some((c) => c.url.includes('/rest/v1/support_messages'))).toBe(false);
  });

  it('reports not-set-up when the deployment has no backend configured', async () => {
    const response = await handleSupport(request('/api/support', valid), null, '1.2.3.4', fetchFn);
    expect(response.status).toBe(503);
  });
});
