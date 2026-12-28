// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  TRAFFIC_AREA_LABELS,
  TRAFFIC_AREAS,
  planVisitPing,
  sendVisitPing,
  trafficAreaForPath,
} from '@/lib/analytics/traffic';

const config = { url: 'https://example.supabase.co', key: 'anon-key' };

describe('trafficAreaForPath', () => {
  it('buckets the main routes by area', () => {
    expect(trafficAreaForPath('/')).toBe('home');
    expect(trafficAreaForPath('/dashboard')).toBe('dashboard');
    expect(trafficAreaForPath('/templates')).toBe('templates');
    expect(trafficAreaForPath('/examples')).toBe('examples');
    expect(trafficAreaForPath('/bullets')).toBe('bullet-bank');
    expect(trafficAreaForPath('/import')).toBe('import');
    expect(trafficAreaForPath('/match')).toBe('job-match');
    expect(trafficAreaForPath('/applications')).toBe('tracker');
    expect(trafficAreaForPath('/test-sprint')).toBe('test-sprint');
    expect(trafficAreaForPath('/paye')).toBe('paye-checker');
    expect(trafficAreaForPath('/settings')).toBe('settings');
    expect(trafficAreaForPath('/privacy')).toBe('privacy');
    expect(trafficAreaForPath('/terms')).toBe('terms');
    expect(trafficAreaForPath('/guide')).toBe('guide');
  });

  it('collapses dynamic segments into their area, never the raw id', () => {
    expect(trafficAreaForPath('/examples/modern')).toBe('examples');
    expect(trafficAreaForPath('/interview/abc-123')).toBe('interview-prep');
    expect(trafficAreaForPath('/letters/new')).toBe('cover-letters');
    expect(trafficAreaForPath('/letters/xyz')).toBe('cover-letters');
    expect(trafficAreaForPath('/resumes/abc-123')).toBe('editor');
    expect(trafficAreaForPath('/resumes/abc-123/check')).toBe('resume-check');
    expect(trafficAreaForPath('/r/some-share-payload')).toBe('shared-resume');
  });

  it('never records the owner console', () => {
    expect(trafficAreaForPath('/noaccess')).toBeNull();
    expect(trafficAreaForPath('/noaccess/anything')).toBeNull();
  });

  it('ignores query strings and hashes, and buckets unknown paths as other', () => {
    expect(trafficAreaForPath('/templates?ref=someone')).toBe('templates');
    expect(trafficAreaForPath('/settings#sync')).toBe('settings');
    expect(trafficAreaForPath('/totally-unknown')).toBe('other');
  });

  it('every bucket is a known area with a friendly label (matches the SQL whitelist)', () => {
    const paths = ['/', '/dashboard', '/templates', '/x', '/resumes/1', '/r/abc', '/letters/2', '/guide'];
    for (const path of paths) {
      const area = trafficAreaForPath(path);
      expect(area).not.toBeNull();
      expect(TRAFFIC_AREAS).toContain(area);
      expect(TRAFFIC_AREA_LABELS[area!]).toBeTruthy();
    }
    for (const area of TRAFFIC_AREAS) expect(TRAFFIC_AREA_LABELS[area]).toBeTruthy();
  });
});

describe('planVisitPing', () => {
  it('plans a view for a fresh navigation', () => {
    expect(planVisitPing('/templates', null, 1000)).toEqual({ area: 'templates' });
  });

  it('dedupes rapid repeats of the same area', () => {
    const last = { area: 'templates', at: 1000 };
    expect(planVisitPing('/templates', last, 1200)).toBeNull();
    expect(planVisitPing('/templates', last, 1000 + 1500)).toEqual({ area: 'templates' });
  });

  it('still counts a different area right away', () => {
    expect(planVisitPing('/guide', { area: 'templates', at: 1000 }, 1100)).toEqual({ area: 'guide' });
  });

  it('skips excluded paths', () => {
    expect(planVisitPing('/noaccess', null, 1000)).toBeNull();
  });
});

describe('sendVisitPing', () => {
  it('posts the install id and area to the record_visit RPC', async () => {
    let seenUrl = '';
    let seenBody = '';
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenBody = String(init?.body ?? '');
      return { ok: true } as Response;
    }) as unknown as typeof fetch;
    expect(await sendVisitPing('templates', 'inst-1', config, fetchFn)).toBe(true);
    expect(seenUrl).toBe('https://example.supabase.co/rest/v1/rpc/record_visit');
    expect(JSON.parse(seenBody)).toEqual({ p_install_id: 'inst-1', p_area: 'templates' });
  });

  it('returns false when the server rejects or the request throws', async () => {
    const rejecting = (async () => ({ ok: false }) as Response) as unknown as typeof fetch;
    const throwing = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await sendVisitPing('home', 'inst-1', config, rejecting)).toBe(false);
    expect(await sendVisitPing('home', 'inst-1', config, throwing)).toBe(false);
  });
});
