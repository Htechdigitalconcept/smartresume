/** System-health card: which console pieces answered, and the migration that fixes the rest. */

import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { type Notice } from '@/lib/admin/notices';
import { type AdminUsersResult } from '@/lib/admin/stats';
import { type Review } from '@/lib/reviews';
import { type SupportMessage } from '@/lib/support';
import { type AuditEntry } from '@/lib/admin/audit';
type HealthStatus = 'ok' | 'bad' | 'pending';

export function HealthCard({
  trendsReady,
  trafficReady,
  usersResult,
  noticesState,
  reviewsState,
  supportState,
  auditState,
}: {
  trendsReady: boolean;
  trafficReady: boolean;
  usersResult: AdminUsersResult | null;
  noticesState: { notices: Notice[] | null; error: string | null } | null;
  reviewsState: { reviews: Review[] | null; error: string | null } | null;
  supportState: { messages: SupportMessage[] | null; error: string | null } | null;
  auditState: { entries: AuditEntry[] | null; error: string | null } | null;
}) {
  const items: { label: string; status: HealthStatus; hint: string }[] = [
    // This card only renders once admin_stats() has answered, so core is up.
    { label: 'Database & stats (admin_stats)', status: 'ok', hint: 'Responding' },
    {
      label: 'User accounts (admin_users)',
      status: usersResult === null ? 'pending' : usersResult.status === 'ok' ? 'ok' : 'bad',
      hint: usersResult === null ? 'Checking…' : usersResult.status === 'ok' ? 'Responding' : 'Run migration 20261227000000_admin_users_notices.sql',
    },
    {
      label: 'Notices table',
      status: noticesState === null || noticesState.notices === null ? 'pending' : noticesState.error ? 'bad' : 'ok',
      hint: noticesState?.error ? 'Run migration 20261227000000_admin_users_notices.sql' : 'Responding',
    },
    {
      label: 'Reviews table',
      status: reviewsState === null || reviewsState.reviews === null ? 'pending' : reviewsState.error ? 'bad' : 'ok',
      hint: reviewsState?.error ? 'Run migration 20261228000000_reviews.sql' : 'Responding',
    },
    {
      label: 'Support inbox table',
      status: supportState === null || supportState.messages === null ? 'pending' : supportState.error ? 'bad' : 'ok',
      hint: supportState?.error ? 'Run migration 20261231000000_support_messages.sql' : 'Responding',
    },
    {
      label: 'Owner audit log',
      status: auditState === null || auditState.entries === null ? 'pending' : auditState.error ? 'bad' : 'ok',
      hint: auditState?.error ? 'Run migration 20261232000000_admin_audit.sql' : 'Responding',
    },
    {
      label: 'Trend charts (admin_trends)',
      status: trendsReady ? 'ok' : 'bad',
      hint: trendsReady ? 'Responding' : 'Run migration 20261229000000_admin_trends.sql',
    },
    {
      label: 'Traffic recording (traffic)',
      status: trafficReady ? 'ok' : 'bad',
      hint: trafficReady ? 'Recording' : 'Run migration 20261233000000_traffic.sql',
    },
  ];
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h2 className="font-semibold">System health</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Green means that piece answered just now. Red links to the migration that fixes it.
      </p>
      <ul className="mt-3 space-y-2.5 text-sm">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-2.5">
            {item.status === 'ok' ? (
              <CheckCircle2 className="size-4.5 shrink-0 text-emerald-600" aria-hidden />
            ) : item.status === 'bad' ? (
              <XCircle className="size-4.5 shrink-0 text-rose-600" aria-hidden />
            ) : (
              <Clock className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{item.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>
            </span>
            <span className="sr-only">{item.status === 'ok' ? 'healthy' : item.status === 'bad' ? 'needs attention' : 'checking'}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
