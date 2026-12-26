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
