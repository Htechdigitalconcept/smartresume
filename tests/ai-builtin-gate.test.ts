// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAiProvider } from '@/features/ai/use-ai';
import type * as Builtin from '@/lib/ai/builtin';
import { saveAiSettings } from '@/lib/ai/settings';

const syncState = vi.hoisted(() => ({
  enabled: true,
  ready: true,
  email: null as string | null,
  name: null as string | null,
  avatarUrl: null as string | null,
  createdAt: null as string | null,
  onboardedAt: null as string | null,
  status: 'idle' as 'idle' | 'syncing' | 'error' | 'other-account',
  lastSyncedAt: '',
  message: '',
}));
vi.mock('@/hooks/use-sync', () => ({
  useSync: () => syncState,
  useDeletionNote: () => '',
}));

// The built-in AI is not deployed in tests; the gate must not depend on it.
vi.mock('@/lib/ai/builtin', async (importOriginal) => {
  const actual = await importOriginal<typeof Builtin>();
  return { ...actual, builtinStatus: async () => null };
});

beforeEach(async () => {
  syncState.email = null;
  await saveAiSettings({ provider: 'builtin', configs: {}, rememberKeys: true });
});
afterEach(() => cleanup());

describe('hosted built-in AI gate', () => {
  it('falls back to the rule-based assistant while signed out', async () => {
    const { result } = renderHook(() => useAiProvider());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.builtinLocked).toBe(true);
    expect(result.current.active).toBeNull();
    expect(result.current.label).toBe('Rule-based assistant');
  });

  it('activates the hosted AI once signed in (free while Premium launches)', async () => {
    syncState.email = 'ada@example.com';
    const { result } = renderHook(() => useAiProvider());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.builtinLocked).toBe(false);
    expect(result.current.active?.id).toBe('builtin');
  });

  it('never gates a bring-your-own-key provider', async () => {
    await saveAiSettings({ provider: 'groq', configs: { groq: { apiKey: 'test-key', model: '', baseUrl: '' } }, rememberKeys: true });
    const { result } = renderHook(() => useAiProvider());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.active?.id).toBe('groq');
  });
});
