// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { createElement } from 'react';

afterEach(() => cleanup());

const fetchAdminStats = vi.fn();

vi.mock('@/hooks/use-sync', () => ({
  useSync: () => ({ email: 'owner@example.com' }),
}));

vi.mock('@/lib/admin/stats', async (importOriginal) => {
  const actual = await importOriginal<typeof StatsModule>();
  return {
    ...actual,
    fetchAdminStats: (...args: unknown[]) => fetchAdminStats(...args),
  };
});

import { AdminPage } from '@/features/admin/admin-page';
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
  it('shows aggregate counts for an admin', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'ok', stats: fixture });
    render(createElement(AdminPage));
    expect(await screen.findByText('128')).toBeTruthy();
    expect(screen.getByText('402')).toBeTruthy();
    expect(screen.getByText('310')).toBeTruthy();
    expect(screen.getByText(/ref=lagos-ads/)).toBeTruthy();
  });

  it('explains when the signed-in account is not an admin', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'not-admin' });
    render(createElement(AdminPage));
    expect(await screen.findByText(/this account is not marked as an admin/)).toBeTruthy();
  });
});
