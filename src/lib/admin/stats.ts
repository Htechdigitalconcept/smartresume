/** Admin dashboard data: one aggregate RPC, counts only. */
import { supabase } from '../sync/supabase';
import { syncConfig } from '../sync/config';
import { reportInstall } from '../analytics/install';

export interface AdminDayCount {
  day: string;
  count: number;
}

export interface AdminReferrerCount {
  referrer_id: string;
  installs: number;
}

/** One day of recorded app traffic. */
export interface AdminTrafficDay {
  day: string;
  visitors: number;
  views: number;
}

/** Page views per app area over the last 30 days. */
export interface AdminAreaCount {
  area: string;
  views: number;
}

/** Traffic totals. Null/absent until the traffic migration runs. */
export interface AdminTrafficStats {
  visitors_today: number;
  views_today: number;
  visitors_7d: number;
  views_7d: number;
  visitors_30d: number;
  views_30d: number;
}

/** Review totals + post-download prompt funnel. Absent until the trends migration runs. */
export interface AdminReviewStats {
  total: number;
  visible: number;
  average: number;
  /** Accounts shown the one-time post-download review prompt (user metadata). */
  prompted: number;
  /** …of those, accounts that went on to write a review. */
  prompted_and_reviewed: number;
}

export interface AdminStats {
  generated_at: string;
  accounts: { total: number; new_7d: number; new_30d: number };
  installs: {
    total: number;
    signed_in: number;
    accounts: number;
    new_7d: number;
    new_30d: number;
    active_7d: number;
    active_30d: number;
  };
  documents: {
    resumes: number;
    jobs: number;
    letters: number;
    updated_7d: number;
    updated_30d: number;
  };
  signups_14d: AdminDayCount[];
  top_referrers: AdminReferrerCount[];
  /** Trend series from the Phase-1 migration; undefined on older RPC versions. */
  installs_14d?: AdminDayCount[];
  documents_updated_14d?: AdminDayCount[];
  reviews?: AdminReviewStats;
  /** Recorded app traffic; null/absent until the traffic migration runs. */
  traffic?: AdminTrafficStats | null;
  traffic_30d?: AdminTrafficDay[] | null;
  top_areas_30d?: AdminAreaCount[] | null;
}

/** The 30-day traffic record as CSV (day, visitors, page views). */
export function buildTrafficCsv(days: AdminTrafficDay[]): string {
  return [
    'day,visitors,views',
    ...days.map((d) => `${d.day},${d.visitors},${d.views}`),
  ].join('\n');
}

/** The owner-console user list as CSV (identity + counts-only activity). */
export function buildUsersCsv(users: AdminUser[]): string {
  const esc = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const rows = users.map((u) =>
    [
      u.email,
      u.provider ?? '',
      u.created_at,
      u.last_sign_in_at ?? '',
      u.resumes === undefined ? '' : String(u.resumes),
      u.jobs === undefined ? '' : String(u.jobs),
      u.letters === undefined ? '' : String(u.letters),
      u.reviewed ? 'yes' : 'no',
      u.onboarded ? 'yes' : 'no',
    ]
      .map(esc)
      .join(','),
  );
  return ['email,provider,joined,last_sign_in_at,resumes,jobs,letters,reviewed,onboarded', ...rows].join('\n');
}

export type AdminStatsResult =
  | { status: 'ok'; stats: AdminStats }
  | { status: 'not-admin' }
  | { status: 'error'; message: string };

export interface AdminUser {
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  provider: string | null;
  /** Counts-only activity from the Phase-2 RPC; absent on older versions. */
  resumes?: number;
  jobs?: number;
  letters?: number;
  reviewed?: boolean;
  onboarded?: boolean;
}

export type AdminUsersResult =
  | { status: 'ok'; users: AdminUser[] }
  | { status: 'not-admin' }
  | { status: 'error'; message: string };

/**
 * Calls the `admin_stats` RPC (see
 * supabase/migrations/20261226000000_admin_stats.sql). A signed-in user
 * without the admin role gets `{ status: 'not-admin' }` — their session is
 * still valid, so the page can simply say so.
 */
export async function fetchAdminStats(): Promise<AdminStatsResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const db = supabase();
  const { data: userData, error: userError } = await db.auth.getUser();
  if (userError || !userData.user) {
    return { status: 'error', message: 'You need to sign in first.' };
  }
  // Refresh the install's account link for this browser on the way through.
  void reportInstall(userData.user.id);
  const { data, error } = await db.rpc('admin_stats');
  if (error) {
    // 42501 = insufficient_privilege: a valid session without the admin role.
    if (error.code === '42501' || /admin only/i.test(error.message)) return { status: 'not-admin' };
    return { status: 'error', message: error.message };
  }
  return { status: 'ok', stats: data as AdminStats };
}

/** The account list (newest first) from the `admin_users` RPC. Owner-only. */
export async function fetchAdminUsers(): Promise<AdminUsersResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const db = supabase();
  const { data, error } = await db.rpc('admin_users');
  if (error) {
    if (error.code === '42501' || /admin only/i.test(error.message)) return { status: 'not-admin' };
    return { status: 'error', message: error.message };
  }
  return { status: 'ok', users: Array.isArray(data) ? (data as AdminUser[]) : [] };
}
