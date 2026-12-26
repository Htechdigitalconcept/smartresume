// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { createElement } from 'react';

afterEach(() => cleanup());

const fetchAdminStats = vi.fn();
const fetchAdminUsers = vi.fn();
const fetchAdminNotices = vi.fn();

vi.mock('@/hooks/use-sync', () => ({
  useSync: () => ({ email: 'owner@example.com' }),
}));

vi.mock('@/lib/admin/stats', async (importOriginal) => {
  const actual = await importOriginal<typeof StatsModule>();
  return {
    ...actual,
    fetchAdminStats: (...args: unknown[]) => fetchAdminStats(...args),
    fetchAdminUsers: (...args: unknown[]) => fetchAdminUsers(...args),
  };
});

vi.mock('@/lib/admin/notices', async (importOriginal) => {
  const actual = await importOriginal<typeof NoticesModule>();
  return {
    ...actual,
    fetchAdminNotices: (...args: unknown[]) => fetchAdminNotices(...args),
    createNotice: vi.fn(async () => ({ status: 'ok' })),
    setNoticeActive: vi.fn(async () => ({ status: 'ok' })),
    deleteNotice: vi.fn(async () => ({ status: 'ok' })),
  };
});

import { AdminPage } from '@/features/admin/admin-page';
import type * as NoticesModule from '@/lib/admin/notices';
import type * as StatsModule from '@/lib/admin/stats';
import type { AdminStats } from '@/lib/admin/stats';

const fixture: AdminStats = {
  generated_at: '2026-12-26T10:00:00.000Z',
  accounts: { total: 128, new_7d: 9, new_30d: 31 },
  installs: { total: 402, signed_in: 177, accounts: 121, new_7d: 12, new_30d: 44, active_7d: 63, active_30d: 150 },
  documents: { resumes: 310, jobs: 96, letters: 41, updated_7d: 58, updated_30d: 190 },
  signups_14d: [
    { day: '2026-12-13', count: 2 },
    { day: '2026-12-26', count: 5 },
  ],
  top_referrers: [{ referrer_id: 'lagos-ads', installs: 17 }],
};

describe('admin page', () => {
  it('shows aggregate counts, users and notices for an admin', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'ok', stats: fixture });
    fetchAdminUsers.mockResolvedValue({
      status: 'ok',
      users: [
        { email: 'ada@example.com', created_at: '2026-12-20T09:00:00Z', last_sign_in_at: '2026-12-26T08:00:00Z', provider: 'google' },
        { email: 'bola@example.com', created_at: '2026-12-10T09:00:00Z', last_sign_in_at: null, provider: 'email' },
      ],
    });
    fetchAdminNotices.mockResolvedValue({
      status: 'ok',
      notices: [
        {
          id: 'n1',
          message: 'Maintenance window tonight',
          starts_at: '2026-12-26T09:00:00Z',
          ends_at: '2026-12-26T12:00:00Z',
          active: true,
          created_at: '2026-12-26T08:00:00Z',
        },
      ],
    });
    render(createElement(AdminPage));
    expect(await screen.findByText('128')).toBeTruthy();
    expect(screen.getByText('402')).toBeTruthy();
    expect(screen.getByText('310')).toBeTruthy();
    expect(screen.getByText(/ref=lagos-ads/)).toBeTruthy();
    expect(await screen.findByText('ada@example.com')).toBeTruthy();
    expect(screen.getByText('bola@example.com')).toBeTruthy();
    expect(await screen.findByText('Maintenance window tonight')).toBeTruthy();
    expect(screen.getByText('Showing now')).toBeTruthy();
  });

  it('explains when the signed-in account is not an admin', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'not-admin' });
    fetchAdminUsers.mockResolvedValue({ status: 'not-admin' });
    fetchAdminNotices.mockResolvedValue({ status: 'ok', notices: [] });
    render(createElement(AdminPage));
    expect(await screen.findByText(/this account is not marked as an admin/)).toBeTruthy();
  });
});
