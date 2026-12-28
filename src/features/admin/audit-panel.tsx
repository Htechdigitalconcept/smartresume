/** Owner activity trail: console actions, newest first. */

import { type AuditEntry } from '@/lib/admin/audit';
import { fmtDateTime } from './admin-shared';
const ACTION_LABELS: Record<string, string> = {
  'notice.create': 'Published a notice',
  'notice.pause': 'Paused a notice',
  'notice.resume': 'Resumed a notice',
  'notice.delete': 'Deleted a notice',
  'review.hide': 'Hid a review',
  'review.show': 'Showed a review',
  'review.delete': 'Deleted a review',
  'support.done': 'Marked a support message done',
  'support.reopen': 'Reopened a support message',
  'support.delete': 'Deleted a support message',
};

export function AuditPanel({ entries, error }: { entries: AuditEntry[] | null; error: string | null }) {
  if (error) {
    return (
      <p className="mt-3 text-sm text-rose-700">
        Couldn’t load the audit log: {error}. Have you run migration 20261232000000_admin_audit.sql?
      </p>
    );
  }
  if (entries === null) return <p className="mt-3 text-sm text-muted-foreground">Loading owner activity…</p>;
  if (entries.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">No owner actions recorded yet — publishing a notice or hiding a review will appear here.</p>;
  }
  return (
    <ul className="mt-3 divide-y divide-slate-100">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm">
          <span className="font-medium">{ACTION_LABELS[entry.action] ?? entry.action}</span>
          {entry.target && <span className="max-w-72 truncate text-muted-foreground" title={entry.target}>{entry.target}</span>}
          <span className="text-xs text-muted-foreground">
            {entry.actor_email} · {fmtDateTime(entry.created_at)}
          </span>
        </li>
      ))}
    </ul>
  );
}
