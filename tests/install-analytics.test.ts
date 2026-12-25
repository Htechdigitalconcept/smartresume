// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  captureReferral,
  dueForShareNudge,
  getOrCreateInstallId,
  parseReferrer,
  planInstallPing,
  recordShareNudge,
  reportInstallWith,
  sendInstallPing,
  type InstallReportState,
} from '@/lib/analytics/install';
import { destroyDatabase } from '@/lib/storage/db';

const EMPTY: InstallReportState = { firstReportedAt: '', lastReportedAt: '', accountId: '', referrerSent: false };
const T0 = Date.parse('2026-12-25T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const iso = (ms: number) => new Date(ms).toISOString();

afterEach(async () => {
  window.history.replaceState(null, '', '/');
  await destroyDatabase();
});

describe('planInstallPing', () => {
  it('first report claims first_seen and last_seen, without an account', () => {
    const planned = planInstallPing('inst-1', EMPTY, null, T0);
    expect(planned?.row).toEqual({ install_id: 'inst-1', first_seen: iso(T0), last_seen: iso(T0) });
    expect(planned?.next).toEqual({ firstReportedAt: iso(T0), lastReportedAt: iso(T0), accountId: '', referrerSent: false });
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
    const state: InstallReportState = { firstReportedAt: iso(T0), lastReportedAt: iso(T0), accountId: 'user-1', referrerSent: true };
    const planned = planInstallPing('inst-1', state, null, T0 + DAY);
    expect(planned?.row).toEqual({ install_id: 'inst-1', last_seen: iso(T0 + DAY) });
    expect(planned?.next.accountId).toBe('user-1');
    expect(planned?.next.firstReportedAt).toBe(iso(T0));
  });

  it('switching to a different account re-links', () => {
    const state: InstallReportState = { firstReportedAt: iso(T0), lastReportedAt: iso(T0), accountId: 'user-1', referrerSent: false };
    const planned = planInstallPing('inst-1', state, 'user-2', T0 + 1000);
    expect(planned?.row.account_id).toBe('user-2');
    expect(planned?.next.accountId).toBe('user-2');
  });

  it('a captured referral is due immediately, sent once, then never again', () => {
    const first = planInstallPing('inst-1', EMPTY, null, T0, 'inst-friend')!;
    expect(first.row).toEqual({ install_id: 'inst-1', first_seen: iso(T0), last_seen: iso(T0), referrer_id: 'inst-friend' });
    expect(first.next.referrerSent).toBe(true);
    expect(planInstallPing('inst-1', first.next, null, T0 + 1000, 'inst-friend')).toBeNull();

    // A referral captured after the first report still goes out, once.
    const reported: InstallReportState = { ...first.next, referrerSent: false };
    const sent = planInstallPing('inst-1', reported, null, T0 + 2000, 'inst-friend')!;
    expect(sent.row).toEqual({ install_id: 'inst-1', last_seen: iso(T0 + 2000), referrer_id: 'inst-friend' });
    expect(sent.next.referrerSent).toBe(true);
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

describe('referral capture', () => {
  it('only accepts well-formed ref params', () => {
    expect(parseReferrer('?ref=abc-123')).toBe('abc-123');
    expect(parseReferrer('?other=1&ref=XYZ-9')).toBe('XYZ-9');
    expect(parseReferrer('?ref=')).toBe('');
    expect(parseReferrer('?ref=not%20valid!')).toBe('');
    expect(parseReferrer(`?ref=${'a'.repeat(65)}`)).toBe('');
    expect(parseReferrer('')).toBe('');
  });

  it('stores the first referral, strips the param, and never credits itself', async () => {
    window.history.replaceState(null, '', '/?ref=friend-1');
    expect(await captureReferral()).toBe('friend-1');
    expect(window.location.search).toBe('');

    // A later referral does not overwrite the first.
    window.history.replaceState(null, '', '/?ref=friend-2');
    expect(await captureReferral()).toBe('friend-1');

    // Our own code is ignored.
    await destroyDatabase();
    const own = await getOrCreateInstallId();
    window.history.replaceState(null, '', `/?ref=${own}`);
    expect(await captureReferral()).toBe('');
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

  it('includes a captured referrer in the first report only', async () => {
    window.history.replaceState(null, '', '/?ref=friend-7');
    expect(await captureReferral()).toBe('friend-7');

    const bodies: Record<string, string>[] = [];
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      bodies.push(JSON.parse(String(init?.body)) as Record<string, string>);
      return { ok: true } as Response;
    }) as typeof fetch;
    const config = { url: 'https://example.supabase.co', key: 'anon-key' };

    await reportInstallWith(null, config, fetchFn);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ referrer_id: 'friend-7' });

    await reportInstallWith(null, config, fetchFn);
    expect(bodies).toHaveLength(1);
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

describe('share nudge throttle', () => {
  it('is due at first, quiet for a week, then due again', async () => {
    expect(await dueForShareNudge(T0)).toBe(true);
    await recordShareNudge(T0);
    expect(await dueForShareNudge(T0 + DAY)).toBe(false);
    expect(await dueForShareNudge(T0 + WEEK - 1)).toBe(false);
    expect(await dueForShareNudge(T0 + WEEK)).toBe(true);
  });
});
