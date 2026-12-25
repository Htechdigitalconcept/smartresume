// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getOrCreateInstallId,
  planInstallPing,
  reportInstallWith,
  sendInstallPing,
  type InstallReportState,
} from '@/lib/analytics/install';
import { destroyDatabase } from '@/lib/storage/db';

const EMPTY: InstallReportState = { firstReportedAt: '', lastReportedAt: '', accountId: '' };
const T0 = Date.parse('2026-12-25T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();

afterEach(async () => {
  await destroyDatabase();
});

describe('planInstallPing', () => {
  it('first report claims first_seen and last_seen, without an account', () => {
    const planned = planInstallPing('inst-1', EMPTY, null, T0);
    expect(planned?.row).toEqual({ install_id: 'inst-1', first_seen: iso(T0), last_seen: iso(T0) });
    expect(planned?.next).toEqual({ firstReportedAt: iso(T0), lastReportedAt: iso(T0), accountId: '' });
  });

  it('nothing is due again immediately', () => {
    const first = planInstallPing('inst-1', EMPTY, null, T0)!;
    expect(planInstallPing('inst-1', first.next, null, T0 + 1000)).toBeNull();
    expect(planInstallPing('inst-1', first.next, null, T0 + DAY - 1)).toBeNull();
  });

  it('linking an account sends account_id without touching first_seen', () => {
    const first = planInstallPing('inst-1', EMPTY, null, T0)!;
    const linked = planInstallPing('inst-1', first.next, 'user-1', T0 + 5000);
    expect(linked?.row).toEqual({ install_id: 'inst-1', last_seen: iso(T0 + 5000), account_id: 'user-1' });
    expect(linked?.next.accountId).toBe('user-1');
    // Same account again: not due.
    expect(planInstallPing('inst-1', linked!.next, 'user-1', T0 + 6000)).toBeNull();
  });

  it('a daily anonymous refresh never unlinks the known account', () => {
    const state: InstallReportState = { firstReportedAt: iso(T0), lastReportedAt: iso(T0), accountId: 'user-1' };
    const planned = planInstallPing('inst-1', state, null, T0 + DAY);
    expect(planned?.row).toEqual({ install_id: 'inst-1', last_seen: iso(T0 + DAY) });
    expect(planned?.next.accountId).toBe('user-1');
    expect(planned?.next.firstReportedAt).toBe(iso(T0));
  });

  it('switching to a different account re-links', () => {
    const state: InstallReportState = { firstReportedAt: iso(T0), lastReportedAt: iso(T0), accountId: 'user-1' };
    const planned = planInstallPing('inst-1', state, 'user-2', T0 + 1000);
    expect(planned?.row.account_id).toBe('user-2');
    expect(planned?.next.accountId).toBe('user-2');
  });
});

describe('sendInstallPing', () => {
  const config = { url: 'https://example.supabase.co', key: 'anon-key' };

  it('upserts to the installs table with merge-duplicates', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} });
      return { ok: true } as Response;
    }) as typeof fetch;

    expect(await sendInstallPing({ install_id: 'inst-1', last_seen: iso(T0) }, config, fetchFn)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://example.supabase.co/rest/v1/installs?on_conflict=install_id');
    expect(calls[0]!.init.method).toBe('POST');
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.apikey).toBe('anon-key');
    expect(headers.Prefer).toContain('merge-duplicates');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ install_id: 'inst-1', last_seen: iso(T0) });
  });

  it('reports failure without throwing (offline, missing table, server error)', async () => {
    const throwing = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const failing = (async () => ({ ok: false }) as Response) as unknown as typeof fetch;
    expect(await sendInstallPing({ install_id: 'i' }, config, throwing)).toBe(false);
    expect(await sendInstallPing({ install_id: 'i' }, config, failing)).toBe(false);
  });
});

describe('install id + reporting flow', () => {
  it('keeps one id per install and recreates it after a wipe', async () => {
    const first = await getOrCreateInstallId();
    expect(first.length).toBeGreaterThan(0);
    expect(await getOrCreateInstallId()).toBe(first);
    await destroyDatabase();
    expect(await getOrCreateInstallId()).not.toBe(first);
  });

  it('reports once anonymously, stays quiet, then reports the account link', async () => {
    const bodies: Record<string, string>[] = [];
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      bodies.push(JSON.parse(String(init?.body)) as Record<string, string>);
      return { ok: true } as Response;
    }) as typeof fetch;
    const config = { url: 'https://example.supabase.co', key: 'anon-key' };

    await reportInstallWith(null, config, fetchFn);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ first_seen: expect.any(String), last_seen: expect.any(String) });
    expect(bodies[0]).not.toHaveProperty('account_id');
    const installId = bodies[0]!.install_id;
    expect(installId).toBeTruthy();

    await reportInstallWith(null, config, fetchFn);
    expect(bodies).toHaveLength(1);

    await reportInstallWith('user-9', config, fetchFn);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatchObject({ install_id: installId, account_id: 'user-9' });
    expect(bodies[1]).not.toHaveProperty('first_seen');
  });

  it('does not record progress when the server rejects, so it retries next launch', async () => {
    let calls = 0;
    const fetchFn = (async () => {
      calls++;
      return { ok: false } as Response;
    }) as unknown as typeof fetch;
    const config = { url: 'https://example.supabase.co', key: 'anon-key' };

    await reportInstallWith(null, config, fetchFn);
    await reportInstallWith(null, config, fetchFn);
    expect(calls).toBe(2);
  });
});
