// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { createElement } from 'react';

afterEach(() => cleanup());

beforeEach(() => {
  signedInEmail = 'owner@example.com';
});

const fetchAdminStats = vi.fn();
const fetchAdminUsers = vi.fn();
const fetchAdminNotices = vi.fn();
const fetchAdminReviews = vi.fn();
const fetchSupportMessages = vi.fn();
const setSupportDone = vi.fn();
const fetchAuditEntries = vi.fn();

let signedInEmail: string | null = 'owner@example.com';

vi.mock('@/hooks/use-sync', () => ({
  useSync: () => ({ email: signedInEmail }),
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

vi.mock('@/lib/support', async (importOriginal) => {
  const actual = await importOriginal<typeof SupportModule>();
  return {
    ...actual,
    fetchSupportMessages: (...args: unknown[]) => fetchSupportMessages(...args),
    setSupportDone: (...args: unknown[]) => setSupportDone(...args),
    deleteSupportMessage: vi.fn(async () => ({ status: 'ok' })),
  };
});

vi.mock('@/lib/admin/audit', async (importOriginal) => {
  const actual = await importOriginal<typeof AuditModule>();
  return {
    ...actual,
    fetchAuditEntries: (...args: unknown[]) => fetchAuditEntries(...args),
    logAdminAction: vi.fn(async () => undefined),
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
import type * as SupportModule from '@/lib/support';
import type * as AuditModule from '@/lib/admin/audit';
import { buildTrafficCsv, buildUsersCsv } from '@/lib/admin/stats';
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
  traffic: { visitors_today: 23, views_today: 91, visitors_7d: 64, views_7d: 402, visitors_30d: 456, views_30d: 7891 },
  traffic_30d: [
    { day: '2026-12-13', visitors: 4, views: 19 },
    { day: '2026-12-26', visitors: 23, views: 91 },
  ],
  top_areas_30d: [
    { area: 'editor', views: 321 },
    { area: 'templates', views: 210 },
  ],
};

const sampleReviews = [
  { id: 'r1', user_id: 'u1', author_name: 'Adaeze', rating: 5, message: 'Brilliant templates', hidden: false, created_at: '2026-12-20T10:00:00Z', updated_at: '2026-12-20T10:00:00Z' },
  { id: 'r2', user_id: 'u2', author_name: 'Bola', rating: 4, message: 'Clean and fast', hidden: false, created_at: '2026-12-21T10:00:00Z', updated_at: '2026-12-21T10:00:00Z' },
  { id: 'r3', user_id: 'u3', author_name: 'Ex', rating: 5, message: 'Hidden gem', hidden: true, created_at: '2026-12-22T10:00:00Z', updated_at: '2026-12-22T10:00:00Z' },
];

const sampleUsers = [
  { email: 'ada@example.com', created_at: '2026-12-20T09:00:00Z', last_sign_in_at: '2026-12-26T08:00:00Z', provider: 'google', resumes: 12, jobs: 3, letters: 1, reviewed: true, onboarded: true },
  { email: 'bola@example.com', created_at: '2026-12-10T09:00:00Z', last_sign_in_at: null, provider: 'email', resumes: 0, jobs: 0, letters: 0, reviewed: false, onboarded: false },
];

const sampleSupport = [
  { id: 's1', name: 'Funmi', email: 'funmi@example.com', message: 'My PDF download button does nothing.', done: false, created_at: '2026-12-25T10:00:00Z' },
];

const sampleAudit = [
  { id: 'a1', actor_email: 'owner@example.com', action: 'notice.create', target: 'Holiday hours notice', created_at: '2026-12-26T09:00:00Z' },
];

describe('admin page', () => {
  it('shows aggregate counts, users and notices for an admin', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'ok', stats: fixture });
    fetchAdminUsers.mockResolvedValue({ status: 'ok', users: sampleUsers });
    fetchAdminReviews.mockResolvedValue({ status: 'ok', reviews: sampleReviews });
    fetchSupportMessages.mockResolvedValue({ status: 'ok', messages: sampleSupport });
    fetchAuditEntries.mockResolvedValue({ status: 'ok', entries: sampleAudit });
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
    // Traffic: totals, charts, top areas and the daily record.
    expect(screen.getByText('App traffic')).toBeTruthy();
    expect(screen.getByText('Visitors today')).toBeTruthy();
    expect(screen.getByText('Page views (30d)')).toBeTruthy();
    expect(screen.getByText('7,891')).toBeTruthy();
    expect(screen.getByText('456')).toBeTruthy();
    expect(screen.getByText('Visitors by day — last 30 days')).toBeTruthy();
    expect(screen.getByText('Page views by day — last 30 days')).toBeTruthy();
    expect(screen.getByText('Most visited areas — last 30 days')).toBeTruthy();
    expect(screen.getByText('Editor')).toBeTruthy();
    expect(screen.getByText('321 views')).toBeTruthy();
    expect(screen.getByText('Daily record — last 14 days')).toBeTruthy();
    expect(screen.getByText('Traffic recording (traffic)')).toBeTruthy();
    expect(screen.getByText('Recording')).toBeTruthy();
    expect(screen.getByText(/3 of 12 prompted users have reviewed \(25%\)/)).toBeTruthy();
    // Phase 2: per-user activity, support inbox, audit log, extra health rows.
    expect(screen.getByText('12/3/1')).toBeTruthy();
    expect(screen.getByText('Reviewed')).toBeTruthy();
    expect(screen.getByText('Onboarded')).toBeTruthy();
    expect(screen.getByText('Support inbox table')).toBeTruthy();
    expect(screen.getByText('Owner audit log')).toBeTruthy();
    expect(await screen.findByText(/My PDF download button does nothing/)).toBeTruthy();
    expect(screen.getByText('1 open of 1 message')).toBeTruthy();
    expect(await screen.findByText('Published a notice')).toBeTruthy();
    setSupportDone.mockResolvedValue({ status: 'ok' });
    fireEvent.click(screen.getByRole('button', { name: 'Mark message done' }));
    expect(setSupportDone).toHaveBeenCalledWith('s1', true);
  });

  it('shows a migration hint instead of traffic numbers until the traffic migration runs', async () => {
    const withoutTraffic: AdminStats = { ...fixture, traffic: undefined, traffic_30d: undefined, top_areas_30d: undefined };
    fetchAdminStats.mockResolvedValue({ status: 'ok', stats: withoutTraffic });
    fetchAdminUsers.mockResolvedValue({ status: 'ok', users: sampleUsers });
    fetchAdminReviews.mockResolvedValue({ status: 'ok', reviews: sampleReviews });
    fetchSupportMessages.mockResolvedValue({ status: 'ok', messages: sampleSupport });
    fetchAuditEntries.mockResolvedValue({ status: 'ok', entries: sampleAudit });
    fetchAdminNotices.mockResolvedValue({ status: 'ok', notices: [] });
    render(createElement(AdminPage));
    expect(await screen.findByText(/start recording traffic/)).toBeTruthy();
    expect(screen.getByText('Traffic recording (traffic)')).toBeTruthy();
    expect(screen.queryByText('Visitors today')).toBeNull();
  });

  it('filters the user list by search, provider and activity', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'ok', stats: fixture });
    fetchAdminUsers.mockResolvedValue({ status: 'ok', users: sampleUsers });
    fetchAdminReviews.mockResolvedValue({ status: 'ok', reviews: sampleReviews });
    fetchSupportMessages.mockResolvedValue({ status: 'ok', messages: sampleSupport });
    fetchAuditEntries.mockResolvedValue({ status: 'ok', entries: sampleAudit });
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

  it('shows only "No access found." to a signed-in non-admin — no details leak', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'not-admin' });
    fetchAdminUsers.mockResolvedValue({ status: 'not-admin' });
    fetchAdminNotices.mockResolvedValue({ status: 'ok', notices: [] });
    fetchAdminReviews.mockResolvedValue({ status: 'ok', reviews: [] });
    fetchSupportMessages.mockResolvedValue({ status: 'ok', messages: [] });
    fetchAuditEntries.mockResolvedValue({ status: 'ok', entries: [] });
    render(createElement(AdminPage));
    expect(await screen.findByText('No access found.')).toBeTruthy();
    expect(screen.queryByText(/Owner console/)).toBeNull();
    expect(screen.queryByText(/not marked as an admin/)).toBeNull();
    expect(screen.queryByText(/Sign in to continue/)).toBeNull();
    expect(screen.queryByText('System health')).toBeNull();
  });
});

describe('admin page access denial', () => {
  it('shows the same flat denial when signed out, without probing any RPC', async () => {
    signedInEmail = null;
    render(createElement(AdminPage));
    expect(await screen.findByText('No access found.')).toBeTruthy();
    expect(screen.queryByText(/Owner console/)).toBeNull();
    expect(screen.queryByText(/Sign in to continue/)).toBeNull();
    expect(fetchAdminStats).not.toHaveBeenCalled();
  });

  it('hides underlying error details behind the same denial', async () => {
    fetchAdminStats.mockResolvedValue({ status: 'error', message: 'relation "secret_table" does not exist' });
    render(createElement(AdminPage));
    expect(await screen.findByText('No access found.')).toBeTruthy();
    expect(screen.queryByText(/secret_table/)).toBeNull();
  });
});

describe('buildTrafficCsv', () => {
  it('writes one row per day with the fixed header', () => {
    const csv = buildTrafficCsv([
      { day: '2026-12-25', visitors: 9, views: 41 },
      { day: '2026-12-26', visitors: 23, views: 91 },
    ]);
    expect(csv).toBe(['day,visitors,views', '2026-12-25,9,41', '2026-12-26,23,91'].join('\n'));
  });

  it('is just the header when there are no days', () => {
    expect(buildTrafficCsv([])).toBe('day,visitors,views');
  });
});

describe('buildUsersCsv', () => {
  it('quotes every field and leaves missing values empty', () => {
    const csv = buildUsersCsv([
      { email: 'a"b@example.com', created_at: '2026-12-20T09:00:00Z', last_sign_in_at: null, provider: 'google' },
    ]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('email,provider,joined,last_sign_in_at,resumes,jobs,letters,reviewed,onboarded');
    expect(lines[1]).toBe(
      ['"a""b@example.com"', '"google"', '"2026-12-20T09:00:00Z"', '""', '""', '""', '""', '"no"', '"no"'].join(','),
    );
  });
});
