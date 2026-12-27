// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { DialogProvider } from '@/components/ui/confirm';
import { AuthDialog, AuthDialogProvider } from '@/features/auth/auth-dialog';
import { DashboardPage, HomePage } from '@/features/dashboard/dashboard-page';
import { TemplatePicker } from '@/features/editor/design-panel';
import { SyncCard } from '@/features/settings/sync-card';
import { TemplatesPage } from '@/features/templates/templates-page';
import { ExportMenu, resumeExport } from '@/features/export/export-menu';
import { createSampleResume } from '@/lib/model/sample';
import { resumeSchema } from '@/lib/model/schema';
import { database, destroyDatabase } from '@/lib/storage/db';
import { isLockedPremium } from '@/lib/templates/registry';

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

const authFns = vi.hoisted(() => ({
  signInWithPassword: vi.fn(async (): Promise<void> => {}),
  signUpWithPassword: vi.fn(async (): Promise<'session' | 'confirm'> => 'session'),
  signInWithGoogle: vi.fn(async (): Promise<void> => {}),
  sendPasswordReset: vi.fn(async (): Promise<void> => {}),
  sendSignInEmail: vi.fn(async (): Promise<void> => {}),
  verifySignInCode: vi.fn(async (): Promise<void> => {}),
  markOnboarded: vi.fn(async (): Promise<void> => {}),
}));
vi.mock('@/lib/sync/controller', () => ({
  ...authFns,
  syncNow: vi.fn(async (): Promise<void> => {}),
  signOut: vi.fn(async (): Promise<void> => {}),
  deleteCloudCopy: vi.fn(async (): Promise<void> => {}),
}));

const toastWarning = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({
  toast: { warning: toastWarning, success: vi.fn(), error: vi.fn(), info: vi.fn(), message: vi.fn() },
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
  toastWarning.mockClear();
  syncState.email = null;
  syncState.name = null;
  syncState.avatarUrl = null;
  syncState.enabled = true;
  syncState.ready = true;
  syncState.status = 'idle';
  syncState.message = '';
  syncState.createdAt = null;
  syncState.onboardedAt = null;
  authFns.markOnboarded.mockClear();
  localStorage.removeItem('smartresume:welcome-seen:ada@example.com');
  localStorage.removeItem('smartresume:sync-banner-dismissed');
  authFns.signInWithPassword.mockResolvedValue(undefined);
  authFns.signUpWithPassword.mockResolvedValue('session');
  authFns.signInWithGoogle.mockResolvedValue(undefined);
  authFns.sendPasswordReset.mockResolvedValue(undefined);
  authFns.sendSignInEmail.mockResolvedValue(undefined);
  authFns.verifySignInCode.mockResolvedValue(undefined);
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
    // Starter templates are free for everyone — selectable even signed out.
    fireEvent.click(await screen.findByRole('radio', { name: /Modern Professional/ }));
    expect(onSelect).toHaveBeenCalledWith('modern');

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
    fireEvent.click(await screen.findByRole('button', { name: /All templates/ }));
    const button = await screen.findByRole('heading', { name: 'Onyx' });
    expect(button).toBeTruthy();
    fireEvent.click(useTemplateButtonFor('Onyx')!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lets a signed-out visitor use a free starter template without signing in', async () => {
    render(withProviders(createElement(TemplatesPage), '/templates'));
    expect(await screen.findByRole('heading', { name: 'Modern Professional' })).toBeTruthy();
    fireEvent.click(useTemplateButtonFor('Modern Professional')!);
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('opens the creator for a premium template once signed in', async () => {
    syncState.email = 'ada@example.com';
    render(withProviders(createElement(TemplatesPage), '/templates'));
    fireEvent.click(await screen.findByRole('button', { name: /All templates/ }));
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
          createElement(Route, {
            path: '/',
            element: createElement(AuthDialogProvider, null, createElement(DialogProvider, null, createElement(DashboardPage))),
          }),
        ),
      ),
    );
  };

  it('prompts signed-out users to back up, and remembers dismissal', async () => {
    await renderDashboard();
    expect(await screen.findByText(/Back up your work/, undefined, { timeout: 8000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(await screen.findByRole('button', { name: /Continue with Google/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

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

describe('branded auth dialog', () => {
  const renderDialog = (onOpenChange = vi.fn(), initialMode: 'signin' | 'signup' = 'signin') =>
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(AuthDialog, { open: true, onOpenChange, initialMode }),
      ),
    );

  const fillCredentials = () => {
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/), { target: { value: 'correct-horse-1' } });
  };

  it('offers Google, switches to create-account, and closes on successful sign-up', async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange, 'signup');
    expect(await screen.findByRole('button', { name: /Continue with Google/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Create account' })).toBeTruthy();
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Create free account' }));

    expect(await screen.findByText(/SmartResume/)).toBeTruthy();
    expect(authFns.signUpWithPassword).toHaveBeenCalledWith('ada@example.com', 'correct-horse-1');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('asks the user to confirm their email when the project requires it', async () => {
    authFns.signUpWithPassword.mockResolvedValue('confirm');
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange, 'signup');
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Create free account' }));
    expect(await screen.findByText(/Check your email to confirm/)).toBeTruthy();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('shows a friendly error for wrong credentials and stays open', async () => {
    authFns.signInWithPassword.mockRejectedValue(new Error('Incorrect email or password.'));
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);
    fillCredentials();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Incorrect email or password/)).toBeTruthy();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('keeps the email-code fallback for older link-only accounts', async () => {
    renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: /email code instead/ }));
    expect(screen.getByRole('button', { name: /Email me a sign-in code/ })).toBeTruthy();
  });
});

describe('home route by sign-in state', () => {
  const renderHome = async (withResume: boolean) => {
    if (withResume) {
      const stamp = '2026-12-25T10:00:00.000Z';
      const resume = resumeSchema.parse({ id: 'r-home', name: 'Ada CV', createdAt: stamp, updatedAt: stamp });
      await (await database()).put('resumes', resume);
    }
    return render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/'] },
        createElement(DialogProvider, null, createElement(HomePage)),
      ),
    );
  };

  it('welcomes a signed-in user to their dashboard with their work', async () => {
    syncState.email = 'ada@example.com';
    syncState.name = 'Ada Lovelace';
    await renderHome(true);
    expect(await screen.findByRole('heading', { name: 'Welcome back, Ada' }, { timeout: 8000 })).toBeTruthy();
    expect(screen.getAllByText(/ada@example\.com/)).toHaveLength(2);
    expect(screen.getByText(/Premium templates, Word downloads \+ built-in AI unlocked/)).toBeTruthy();
    expect(screen.getByText('Recent resumes')).toBeTruthy();
    expect(await screen.findByText('Ada CV')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1, name: /Get past the software/ })).toBeNull();
  });

  it('shows signed-out returning visitors the landing page with a way back to their saved work', async () => {
    await renderHome(true);
    expect(await screen.findByRole('heading', { level: 1, name: /Get past the software/ }, { timeout: 8000 })).toBeTruthy();
    expect(await screen.findByText(/Welcome back/)).toBeTruthy();
    const workspace = screen.getByRole('link', { name: /Open your workspace/ });
    expect(workspace.getAttribute('href')).toBe('/dashboard');
  });

  it('shows the dashboard as soon as a session is known, even before sync reports ready', async () => {
    syncState.email = 'ada@example.com';
    syncState.name = 'Ada Lovelace';
    syncState.ready = false;
    await renderHome(false);
    expect(await screen.findByRole('heading', { name: 'Welcome back, Ada' }, { timeout: 8000 })).toBeTruthy();
  });

  it('explains a failed sign-in link instead of silently landing back on the marketing page', async () => {
    syncState.status = 'error';
    syncState.message = 'Email link is invalid or has expired.';
    await renderHome(false);
    expect(await screen.findByRole('heading', { level: 1, name: /Get past the software/ }, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/Email link is invalid/)).toBeTruthy();
  });
});

describe('new-member welcome', () => {
  const renderHome = () =>
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/'] },
        createElement(DialogProvider, null, createElement(HomePage)),
      ),
    );

  it('onboards a brand-new member once, and finishing it sticks everywhere', async () => {
    syncState.email = 'ada@example.com';
    syncState.name = 'Ada Lovelace';
    syncState.createdAt = new Date().toISOString();
    renderHome();
    expect(await screen.findByText(/Welcome to SmartResume, Ada!/, undefined, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByText(/Step 1 of 3/)).toBeTruthy();
    // Step 1 is interactive: picking a template reacts.
    fireEvent.click(screen.getByRole('button', { name: 'Pick the Modern Professional template' }));
    expect(await screen.findByText(/great taste/)).toBeTruthy();
    // Walk the tour to the finish.
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/Already have a CV\? Bring it with you/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/Steal the structure, own the story/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Finish tour/ }));
    expect(await screen.findByText(/all set/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Let.s go/ }));
    expect(screen.queryByText(/Welcome to SmartResume, Ada!/)).toBeNull();
    expect(localStorage.getItem('smartresume:welcome-seen:ada@example.com')).toBe('1');
    expect(authFns.markOnboarded).toHaveBeenCalledTimes(1);
  });

  it('never onboards a member whose account already completed onboarding', async () => {
    syncState.email = 'ada@example.com';
    syncState.createdAt = new Date().toISOString();
    syncState.onboardedAt = new Date().toISOString();
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Welcome to SmartResume' }, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('does not onboard accounts older than a month', async () => {
    syncState.email = 'ada@example.com';
    syncState.createdAt = new Date(Date.now() - 30 * 86_400_000).toISOString();
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Welcome to SmartResume' }, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('skips the welcome for a new member who already saw it on this device', async () => {
    localStorage.setItem('smartresume:welcome-seen:ada@example.com', '1');
    syncState.email = 'ada@example.com';
    syncState.createdAt = new Date().toISOString();
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Welcome to SmartResume' }, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });
});

describe('Word download gate', () => {
  it('blocks DOCX downloads while signed out with a Premium explanation', async () => {
    const source = resumeExport(createSampleResume('modern'));
    render(withProviders(createElement(ExportMenu, { source }), '/templates'));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Download' }));
    const wordItem = await screen.findByRole('menuitem', { name: /Word/ });
    fireEvent.click(wordItem);
    expect(toastWarning).toHaveBeenCalledWith(
      expect.stringContaining('Word (.docx) downloads are Premium'),
      expect.objectContaining({ action: expect.objectContaining({ label: 'Sign in' }) }),
    );
  });

  it('allows DOCX downloads once signed in (free while Premium launches)', async () => {
    syncState.email = 'ada@example.com';
    const source = resumeExport(createSampleResume('modern'));
    render(withProviders(createElement(ExportMenu, { source }), '/templates'));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Download' }));
    const wordItem = await screen.findByRole('menuitem', { name: /Word/ });
    fireEvent.click(wordItem);
    // Not gated: no Premium warning toast.
    expect(toastWarning).not.toHaveBeenCalledWith(expect.stringContaining('Word (.docx) downloads are Premium'), expect.anything());
  });
});
