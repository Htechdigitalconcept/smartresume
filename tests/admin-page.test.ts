// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { createElement } from 'react';

afterEach(() => cleanup());

const fetchAdminStats = vi.fn();
const fetchAdminUsers = vi.fn();
const fetchAdminNotices = vi.fn();
const fetchAdminReviews = vi.fn();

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

vi.mock('@/lib/reviews', async (importOriginal) => {
  const actual = await importOriginal<typeof ReviewsModule>();
  return {
    ...actual,
    fetchAdminReviews: (...args: unknown[]) => fetchAdminReviews(...args),
    setReviewHidden: vi.fn(async () => ({ status: 'ok' })),
    deleteReview: vi.fn(async () => ({ status: 'ok' })),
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
import type * as ReviewsModule from '@/lib/reviews';
import { buildUsersCsv } from '@/lib/admin/stats';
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
  installs_14d: [
    { day: '2026-12-13', count: 1 },
    { day: '2026-12-26', count: 6 },
  ],
  documents_updated_14d: [
    { day: '2026-12-13', count: 4 },
    { day: '2026-12-26', count: 12 },
  ],
  reviews: { total: 3, visible: 2, average: 4.5, prompted: 12, prompted_and_reviewed: 3 },
};

const sampleReviews = [
  { id: 'r1', user_id: 'u1', author_name: 'Adaeze', rating: 5, message: 'Brilliant templates', hidden: false, created_at: '2026-12-20T10:00:00Z', updated_at: '2026-12-20T10:00:00Z' },
  { id: 'r2', user_id: 'u2', author_name: 'Bola', rating: 4, message: 'Clean and fast', hidden: false, created_at: '2026-12-21T10:00:00Z', updated_at: '2026-12-21T10:00:00Z' },
  { id: 'r3', user_id: 'u3', author_name: 'Ex', rating: 5, message: 'Hidden gem', hidden: true, created_at: '2026-12-22T10:00:00Z', updated_at: '2026-12-22T10:00:00Z' },
];

const sampleUsers = [
  { email: 'ada@example.com', created_at: '2026-12-20T09:00:00Z', last_sign_in_at: '2026-12-26T08:00:00Z', provider: 'google' },
  { email: 'bola@example.com', created_at: '2026-12-10T09:00:00Z', last_sign_in_at: null, provider: 'email' },
];

describe('admin page', () => {
  it('shows aggregate counts, users and notices for an admin', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'ok', stats: fixture });
    fetchAdminUsers.mockResolvedValue({ status: 'ok', users: sampleUsers });
    fetchAdminReviews.mockResolvedValue({ status: 'ok', reviews: sampleReviews });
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
    // Phase 1: trend charts, health card, reviews summary + prompt funnel.
    expect(screen.getByText('New installs — last 14 days')).toBeTruthy();
    expect(screen.getByText('Documents updated — last 14 days')).toBeTruthy();
    expect(screen.getByText('System health')).toBeTruthy();
    expect(screen.getByText('Reviews table')).toBeTruthy();
    expect(screen.getByText(/4\.5/)).toBeTruthy();
    expect(screen.getByText(/3 of 12 prompted users have reviewed \(25%\)/)).toBeTruthy();
  });

  it('filters the user list by search, provider and activity', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'ok', stats: fixture });
    fetchAdminUsers.mockResolvedValue({ status: 'ok', users: sampleUsers });
    fetchAdminReviews.mockResolvedValue({ status: 'ok', reviews: sampleReviews });
    fetchAdminNotices.mockResolvedValue({ status: 'ok', notices: [] });
    render(createElement(AdminPage));
    expect(await screen.findByText('ada@example.com')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'bola' } });
    expect(screen.queryByText('ada@example.com')).toBeNull();
    expect(screen.getByText('bola@example.com')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'google' } });
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(screen.queryByText('bola@example.com')).toBeNull();

    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Activity'), { target: { value: 'never' } });
    expect(screen.queryByText('ada@example.com')).toBeNull();
    expect(screen.getByText('bola@example.com')).toBeTruthy();

    expect(screen.getByRole('button', { name: /Export CSV/ })).toBeTruthy();
  });

  it('explains when the signed-in account is not an admin', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'not-admin' });
    fetchAdminUsers.mockResolvedValue({ status: 'not-admin' });
    fetchAdminNotices.mockResolvedValue({ status: 'ok', notices: [] });
    fetchAdminReviews.mockResolvedValue({ status: 'ok', reviews: [] });
    render(createElement(AdminPage));
    expect(await screen.findByText(/this account is not marked as an admin/)).toBeTruthy();
  });
});

describe('buildUsersCsv', () => {
  it('quotes every field and leaves missing values empty', () => {
    const csv = buildUsersCsv([
      { email: 'a"b@example.com', created_at: '2026-12-20T09:00:00Z', last_sign_in_at: null, provider: 'google' },
    ]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('email,provider,joined,last_sign_in_at');
    expect(lines[1]).toBe('"a""b@example.com","google","2026-12-20T09:00:00Z",""');
  });
});
