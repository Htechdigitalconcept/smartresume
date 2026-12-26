/** When the app syncs, and when it must not. Supabase is replaced; storage and the sync engine are real. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createResume } from '@/lib/model/factory';
import { wipeAllData } from '@/lib/storage/backup';
import { listResumes, saveResume } from '@/lib/storage/repo';
import type { RemoteDoc, RemoteStore } from '@/lib/sync/engine';
import type * as Controller from '@/lib/sync/controller';
import { saveSyncMemory } from '@/lib/sync/memory';

type Session = { user: { id: string; email: string; created_at?: string; user_metadata?: Record<string, unknown> } } | null;
const cloud = vi.hoisted(() => ({
  rows: [] as RemoteDoc[],
  failure: null as Error | null,
  signIn: (_: Session) => {},
  erased: [] as string[],
  oauth: 0,
  idTokens: [] as { provider: string; token: string; nonce?: string }[],
  idError: null as { code?: string; message: string } | null,
}));

vi.mock('@/lib/sync/config', () => ({ syncConfig: { url: 'https://db.example', key: 'k' }, googleClientId: null }));
vi.mock('@/lib/sync/supabase', () => ({
  supabase: () => ({
    auth: {
      onAuthStateChange: (listener: (event: string, session: Session) => void) => (cloud.signIn = (session) => listener('', session)),
      signOut: async () => (cloud.signIn(null), { error: null }),
      signInWithOAuth: async () => (cloud.oauth++, { error: null }),
      signInWithIdToken: async (args: { provider: string; token: string; nonce?: string }) => (cloud.idTokens.push(args), { error: cloud.idError }),
    },
    from: () => ({ delete: () => ({ eq: async (_: string, id: string) => (cloud.failure ? { error: cloud.failure } : (cloud.erased.push(id), { error: null })) }) }),
  }),
  supabaseStore: (): RemoteStore => ({
    list: async () => {
      if (cloud.failure) throw cloud.failure;
      return cloud.rows;
    },
    fetch: async (items) => cloud.rows.filter((r) => items.some((i) => i.id === r.id)),
    upsert: async (docs) => (cloud.rows.push(...docs), docs),
  }),
}));

const me: Session = { user: { id: 'me', email: 'me@example.com' } };
let controller: typeof Controller;
const settled = (check: () => void) => vi.waitFor(check, { timeout: 3000 });

beforeEach(async () => {
  await wipeAllData();
  Object.assign(cloud, { rows: [], failure: null, erased: [], oauth: 0, idTokens: [], idError: null });
  vi.stubGlobal('window', { location: { hash: '', search: '', origin: 'https://cv.example' }, addEventListener: () => undefined });
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => undefined });
  vi.stubGlobal('navigator', { onLine: true });
  vi.resetModules();
  controller = await import('@/lib/sync/controller');
  await controller.startSync();
});

describe('sync', () => {
  it('uploads after sign-in', async () => {
    await saveResume(createResume({ name: 'Mine' }));
    cloud.signIn(me);
    await settled(() => expect(controller.getSyncState()).toMatchObject({ status: 'idle', email: 'me@example.com', lastSyncedAt: expect.stringMatching(/^20/) }));
    expect(cloud.rows.map((r) => (r.data as { name: string }).name)).toEqual(['Mine']);
  });

  it('never uploads another person’s documents without asking', async () => {
    await saveResume(createResume({ name: 'Someone else’s' }));
    await saveSyncMemory({ userId: 'someone-else', lastSyncedAt: '', base: {} });
    cloud.signIn(me);
    await settled(() => expect(controller.getSyncState().status).toBe('other-account'));
    expect(cloud.rows).toEqual([]);

    await controller.syncNow({ adopt: true });
    expect(cloud.rows).toHaveLength(1);
  });

  it('says why it failed, and recovers', async () => {
    cloud.failure = new Error('Database is paused');
    cloud.signIn(me);
    await settled(() => expect(controller.getSyncState()).toMatchObject({ status: 'error', message: 'Database is paused' }));
    vi.stubGlobal('navigator', { onLine: false });
    await controller.syncNow();
    expect(controller.getSyncState().message).toMatch(/offline/);
    cloud.failure = null;
    await controller.syncNow();
    expect(controller.getSyncState().status).toBe('idle');
  });

  it('does nothing when signed out', async () => {
    await saveResume(createResume());
    await controller.syncNow();
    expect(cloud.rows).toEqual([]);
  });

  it('deletes the cloud copy, keeps the documents here and signs out', async () => {
    await saveResume(createResume());
    cloud.signIn(me);
    await settled(() => expect(controller.getSyncState().lastSyncedAt).not.toBe(''));
    await controller.deleteCloudCopy();
    expect(cloud.erased).toEqual(['me']);
    expect(controller.getSyncState()).toMatchObject({ email: null, lastSyncedAt: '' });
    expect(await listResumes()).toHaveLength(1);
  });

  it('stays signed in when the cloud copy could not be deleted', async () => {
    cloud.signIn(me);
    await settled(() => expect(controller.getSyncState().lastSyncedAt).not.toBe(''));
    cloud.failure = new Error('no');
    await expect(controller.deleteCloudCopy()).rejects.toThrow('no');
    expect(controller.getSyncState().email).toBe('me@example.com');
  });

  it('carries the provider profile name and avatar, and clears them on sign-out', async () => {
    cloud.signIn({
      user: {
        id: 'g1',
        email: 'ada@gmail.com',
        created_at: '2026-12-26T09:30:00.000Z',
        user_metadata: { full_name: 'Ada Lovelace', avatar_url: 'https://example.com/ada.jpg' },
      },
    });
    await settled(() =>
      expect(controller.getSyncState()).toMatchObject({
        email: 'ada@gmail.com',
        name: 'Ada Lovelace',
        avatarUrl: 'https://example.com/ada.jpg',
        createdAt: '2026-12-26T09:30:00.000Z',
      }),
    );
    cloud.signIn(null);
    await settled(() => expect(controller.getSyncState()).toMatchObject({ email: null, name: null, avatarUrl: null, createdAt: null }));
  });
});

describe('Google sign-in preflight', () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubSettings = (body: unknown) =>
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => body })));

  it('refuses politely, without redirecting, when Google is not enabled', async () => {
    stubSettings({ external: { google: false } });
    await expect(controller.signInWithGoogle()).rejects.toThrow(/Google sign-in isn’t enabled/);
    expect(cloud.oauth).toBe(0);
  });

  it('redirects when Google is enabled', async () => {
    stubSettings({ external: { google: true } });
    await controller.signInWithGoogle();
    expect(cloud.oauth).toBe(1);
  });

  it('redirects anyway when the settings check is inconclusive', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    await controller.signInWithGoogle();
    expect(cloud.oauth).toBe(1);
  });
});

describe('Google sign-in token exchange (on-site GIS flow)', () => {
  it('exchanges the credential with Supabase without any redirect', async () => {
    await controller.signInWithGoogleToken('id-token-123', 'raw-nonce');
    expect(cloud.idTokens).toEqual([{ provider: 'google', token: 'id-token-123', nonce: 'raw-nonce' }]);
    expect(cloud.oauth).toBe(0);
  });

  it('omits the nonce when none was hashed for Google', async () => {
    await controller.signInWithGoogleToken('id-token-123');
    expect(cloud.idTokens).toEqual([{ provider: 'google', token: 'id-token-123' }]);
  });

  it('maps a disabled Google provider to the friendly message', async () => {
    cloud.idError = { code: 'provider_not_enabled', message: 'provider is not enabled' };
    await expect(controller.signInWithGoogleToken('id-token-123')).rejects.toThrow(/Google sign-in isn’t enabled/);
  });

  it('passes other errors through as-is', async () => {
    cloud.idError = { message: 'Invalid token' };
    await expect(controller.signInWithGoogleToken('id-token-123')).rejects.toThrow('Invalid token');
  });
});

describe('failed sign-in links', () => {
  it('reads the reason from the query even behind a #sync fragment, surfaces it, and strips it from the address', async () => {
    const replaced: string[] = [];
    vi.stubGlobal('window', {
      location: {
        hash: '#sync',
        search: '?error=access_denied&error_description=Email+link+is+invalid+or+has+expired',
        href: 'https://cv.example/settings?error=access_denied&error_description=Email+link+is+invalid+or+has+expired#sync',
        origin: 'https://cv.example',
      },
      history: {
        replaceState: (_state: unknown, _title: string, url: string) => {
          replaced.push(url);
        },
      },
      addEventListener: () => undefined,
    });
    vi.resetModules();
    controller = await import('@/lib/sync/controller');
    await controller.startSync();
    expect(controller.getSyncState()).toMatchObject({ status: 'error', message: 'Email link is invalid or has expired' });
    expect(replaced).toHaveLength(1);
    expect(replaced[0]).not.toContain('error');
    expect(replaced[0]).toContain('/settings');
    expect(replaced[0]).toContain('#sync');
  });
});
