// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { DialogProvider } from '@/components/ui/confirm';
import { DashboardPage } from '@/features/dashboard/dashboard-page';
import { TemplatePicker } from '@/features/editor/design-panel';
import { SyncCard } from '@/features/settings/sync-card';
import { TemplatesPage } from '@/features/templates/templates-page';
import { resumeSchema } from '@/lib/model/schema';
import { database, destroyDatabase } from '@/lib/storage/db';
import { isLockedPremium } from '@/lib/templates/registry';

const syncState = vi.hoisted(() => ({
  enabled: true,
  ready: true,
  email: null as string | null,
  status: 'idle' as const,
  lastSyncedAt: '',
  message: '',
}));
vi.mock('@/hooks/use-sync', () => ({
  useSync: () => syncState,
  useDeletionNote: () => '',
}));

const CLOUD_COUNTS = { resume: 3, job: 2, letter: 1 };
vi.mock('@/lib/sync/supabase', () => ({
  supabase: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: (_col: string, kind: string) =>
            Promise.resolve({ count: (CLOUD_COUNTS as Record<string, number>)[kind] ?? 0 }),
        }),
      }),
    }),
  }),
}));

const withProviders = (element: ReturnType<typeof createElement>, path = '/') =>
  createElement(
    MemoryRouter,
    { initialEntries: [path] },
    createElement(Routes, null, createElement(Route, { path: path === '/' ? '/' : '/templates', element })),
  );

beforeEach(() => {
  syncState.email = null;
  syncState.enabled = true;
  localStorage.removeItem('smartresume:sync-banner-dismissed');
});

afterEach(async () => {
  cleanup();
  localStorage.removeItem('smartresume:sync-banner-dismissed');
  await destroyDatabase();
});

describe('premium lock rule', () => {
  it('locks premium templates only for signed-out users when sign-in exists', () => {
    expect(isLockedPremium(true, true, null)).toBe(true);
    expect(isLockedPremium(true, true, 'ada@example.com')).toBe(false);
    expect(isLockedPremium(true, false, null)).toBe(false);
    expect(isLockedPremium(false, true, null)).toBe(false);
    expect(isLockedPremium(undefined, true, null)).toBe(false);
  });
});

describe('premium gate in the template picker', () => {
  const renderPicker = (onSelect = vi.fn()) =>
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(TemplatePicker, { value: 'modern', onSelect }),
      ),
    );

  it('blocks a premium template while signed out, allows it once signed in', async () => {
    const onSelect = vi.fn();
    renderPicker(onSelect);
    fireEvent.click(await screen.findByRole('radio', { name: /Onyx/ }));
    expect(onSelect).not.toHaveBeenCalled();

    cleanup();
    syncState.email = 'ada@example.com';
    renderPicker(onSelect);
    fireEvent.click(await screen.findByRole('radio', { name: /Onyx/ }));
    expect(onSelect).toHaveBeenCalledWith('onyx');
  });
});

describe('premium gate on the templates page', () => {
  const useTemplateButtonFor = (name: string) =>
    screen
      .getAllByRole('button', { name: 'Use this template' })
      .find((b) => b.closest('div')?.parentElement?.textContent?.includes(name));

  it('does not open the creator for a premium template while signed out', async () => {
    render(withProviders(createElement(TemplatesPage), '/templates'));
    const button = await screen.findByRole('heading', { name: 'Onyx' });
    expect(button).toBeTruthy();
    fireEvent.click(useTemplateButtonFor('Onyx')!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the creator for a premium template once signed in', async () => {
    syncState.email = 'ada@example.com';
    render(withProviders(createElement(TemplatesPage), '/templates'));
    expect(await screen.findByRole('heading', { name: 'Onyx' })).toBeTruthy();
    fireEvent.click(useTemplateButtonFor('Onyx')!);
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});

describe('dashboard sign-in banner', () => {
  const renderDashboard = async () => {
    const stamp = '2026-12-25T10:00:00.000Z';
    const resume = resumeSchema.parse({ id: 'r-banner', name: 'Ada CV', createdAt: stamp, updatedAt: stamp });
    await (await database()).put('resumes', resume);
    return render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/'] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/', element: createElement(DialogProvider, null, createElement(DashboardPage)) }),
        ),
      ),
    );
  };

  it('prompts signed-out users to back up, and remembers dismissal', async () => {
    await renderDashboard();
    expect(await screen.findByText(/Back up your work/, undefined, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in free' }).getAttribute('href')).toBe('/settings#sync');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss sign-in reminder' }));
    expect(screen.queryByText(/Back up your work/)).toBeNull();
    expect(localStorage.getItem('smartresume:sync-banner-dismissed')).toBe('1');

    cleanup();
    await renderDashboard();
    expect(await screen.findByText(/Your resumes/, undefined, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByText(/Back up your work/)).toBeNull();
  });

  it('never shows for signed-in users', async () => {
    syncState.email = 'ada@example.com';
    await renderDashboard();
    expect(await screen.findByText(/Your resumes/, undefined, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByText(/Back up your work/)).toBeNull();
  });
});

describe('account centre counts', () => {
  it('shows how many documents the account holds once signed in', async () => {
    syncState.email = 'ada@example.com';
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(DialogProvider, null, createElement(SyncCard)),
      ),
    );
    expect(await screen.findByText(/In your account: 3 resumes, 2 jobs and 1 letter/, undefined, { timeout: 8000 })).toBeTruthy();
  });
});
