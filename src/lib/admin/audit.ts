/** Owner audit log: a best-effort record of console actions (see 20261232000000_admin_audit.sql). */
import { supabase } from '../sync/supabase';
import { syncConfig } from '../sync/config';
import { getSyncState } from '../sync/controller';

export interface AuditEntry {
  id: string;
  actor_email: string;
  action: string;
  target: string;
  created_at: string;
}

/**
 * Records one owner action. Fire-and-forget by design: it runs after the real
 * action already succeeded, so any failure (offline, table not migrated yet,
 * signed out) is swallowed and never surfaces to the owner as an error.
 */
export async function logAdminAction(action: string, target = ''): Promise<void> {
  if (!syncConfig) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const actor = getSyncState().email;
  if (!actor) return;
  try {
    await supabase().from('admin_audit').insert({
      actor_email: actor,
      action,
      target: target.slice(0, 200),
    });
  } catch {
    // Best-effort only — see above.
  }
}

export type AdminAuditResult =
  | { status: 'ok'; entries: AuditEntry[] }
  | { status: 'error'; message: string };

/** Recent owner actions, newest first. Owner-only (RLS + is_admin policy). */
export async function fetchAuditEntries(limit = 50): Promise<AdminAuditResult> {
  if (!syncConfig) return { status: 'error', message: 'Cloud sync is not set up for this site.' };
  const { data, error } = await supabase()
    .from('admin_audit')
    .select('id,actor_email,action,target,created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok', entries: (data ?? []) as AuditEntry[] };
}
