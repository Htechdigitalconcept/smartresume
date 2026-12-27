/** App notices: owner-scheduled banner messages shown inside SmartResume. */
import { supabase } from '../sync/supabase';
import { syncConfig } from '../sync/config';
import { logAdminAction } from './audit';

export interface Notice {
  id: string;
  message: string;
  starts_at: string;
  ends_at: string;
  active: boolean;
  created_at: string;
}

const isRunning = (notice: Notice, at: Date): boolean =>
  notice.active &&
  new Date(notice.starts_at).getTime() <= at.getTime() &&
  new Date(notice.ends_at).getTime() > at.getTime();

/** The notice to show right now: newest running one, or null. Pure — unit-tested. */
export function pickCurrentNotice(notices: Notice[], at: Date): Notice | null {
  const running = notices
    .filter((n) => isRunning(n, at))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return running[0] ?? null;
}

/**
 * The currently-running notice for the in-app banner, or null when there is
 * none (or notices are unavailable — the banner simply stays hidden).
 */
export async function fetchCurrentNotice(at: Date = new Date()): Promise<Notice | null> {
  if (!syncConfig) return null;
  // Offline the request can only fail (and the app must work offline), so skip it.
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const { data, error } = await supabase()
      .from('notices')
      .select('id,message,starts_at,ends_at,active,created_at')
      .eq('active', true)
      .lte('starts_at', at.toISOString())
      .gt('ends_at', at.toISOString())
      .order('created_at', { ascending: false })
      .limit(5);
    if (error || !data) return null;
    return pickCurrentNotice(data as Notice[], at);
  } catch {
    return null;
  }
}

export type AdminNoticesResult =
  | { status: 'ok'; notices: Notice[] }
  | { status: 'error'; message: string };

/** Every notice (including scheduled/ended ones) for the owner console. */
export async function fetchAdminNotices(): Promise<AdminNoticesResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { data, error } = await supabase()
    .from('notices')
    .select('id,message,starts_at,ends_at,active,created_at')
    .order('created_at', { ascending: false });
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok', notices: (data ?? []) as Notice[] };
}

export interface NewNotice {
  message: string;
  startsAt: string;
  endsAt: string;
}

export type NoticeWriteResult =
  | { status: 'ok'; notice?: Notice }
  | { status: 'error'; message: string };

const writeError = (message: string): NoticeWriteResult => ({
  status: 'error',
  message: /row-level security|permission/i.test(message)
    ? 'Only the admin account can manage notices.'
    : message,
});

/** Publish a notice with a start/end window. */
export async function createNotice(input: NewNotice): Promise<NoticeWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const message = input.message.trim();
  if (!message) return { status: 'error', message: 'Write a message first.' };
  if (new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()) {
    return { status: 'error', message: 'The end time must be after the start time.' };
  }
  const { data, error } = await supabase()
    .from('notices')
    .insert({ message, starts_at: input.startsAt, ends_at: input.endsAt, active: true })
    .select('id,message,starts_at,ends_at,active,created_at')
    .single();
  if (error) return writeError(error.message);
  void logAdminAction('notice.create', message);
  return { status: 'ok', notice: data as Notice };
}

/** Pause or resume a notice without changing its time window. */
export async function setNoticeActive(id: string, active: boolean): Promise<NoticeWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { error } = await supabase().from('notices').update({ active }).eq('id', id);
  if (error) return writeError(error.message);
  void logAdminAction(active ? 'notice.resume' : 'notice.pause', id);
  return { status: 'ok' };
}

/** Remove a notice for good. */
export async function deleteNotice(id: string): Promise<NoticeWriteResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { error } = await supabase().from('notices').delete().eq('id', id);
  if (error) return writeError(error.message);
  void logAdminAction('notice.delete', id);
  return { status: 'ok' };
}
