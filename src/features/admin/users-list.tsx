/** The account list: search/filter, activity badges, CSV export. */

import { Check, Download, Star } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form';
import { buildUsersCsv, type AdminUser, type AdminUsersResult } from '@/lib/admin/stats';
import { fmtDate } from './admin-shared';
const ACTIVITY_OPTIONS = [
  { value: 'all', label: 'All activity' },
  { value: 'active', label: 'Active (30d)' },
  { value: 'dormant', label: 'Dormant (30d+)' },
  { value: 'never', label: 'Never signed in' },
] as const;

type ActivityFilter = (typeof ACTIVITY_OPTIONS)[number]['value'];

export function UsersList({ result, nowIso }: { result: AdminUsersResult | null; nowIso: string }) {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('all');
  const [activity, setActivity] = useState<ActivityFilter>('all');

  if (result === null) return <p className="mt-2 text-sm text-muted-foreground">Loading users…</p>;
  if (result.status === 'not-admin') return <p className="mt-2 text-sm text-muted-foreground">The admin role is needed to list users.</p>;
  if (result.status === 'error') return <p className="mt-2 text-sm text-rose-700">Couldn’t load users: {result.message}</p>;
  if (result.users.length === 0) return <p className="mt-2 text-sm text-muted-foreground">No accounts yet.</p>;

  const now = new Date(nowIso).getTime();
  const activityOf = (u: AdminUser): Exclude<ActivityFilter, 'all'> => {
    if (!u.last_sign_in_at) return 'never';
    return now - Date.parse(u.last_sign_in_at) > 30 * 86_400_000 ? 'dormant' : 'active';
  };
  const providers = [...new Set(result.users.map((u) => u.provider ?? '—'))].sort();
  const needle = query.trim().toLowerCase();
  const filtered = result.users.filter(
    (u) =>
      (!needle || u.email.toLowerCase().includes(needle)) &&
      (provider === 'all' || (u.provider ?? '—') === provider) &&
      (activity === 'all' || activityOf(u) === activity),
  );

  const exportCsv = () => {
    try {
      const blob = new Blob([buildUsersCsv(filtered)], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'smartresume-users.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Clipboard download unavailable here; the list itself is still readable.
    }
  };

  const selectClass = 'h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm';

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div>
          <label htmlFor="user-search" className="sr-only">Search users</label>
          <Input
            id="user-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by email…"
            className="w-56"
          />
        </div>
        <div>
          <label htmlFor="user-provider" className="sr-only">Provider</label>
          <select id="user-provider" value={provider} onChange={(e) => setProvider(e.target.value)} className={selectClass}>
            <option value="all">All providers</option>
            {providers.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="user-activity" className="sr-only">Activity</label>
          <select
            id="user-activity"
            value={activity}
            onChange={(e) => setActivity(e.target.value as ActivityFilter)}
            className={selectClass}
          >
            {ACTIVITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={exportCsv} disabled={filtered.length === 0}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {filtered.length} of {result.users.length} account{result.users.length === 1 ? '' : 's'}
        {filtered.length === result.users.length ? ' (newest first)' : ' matching'}
      </p>
      <div className="mt-3 max-h-96 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium">Email</th>
              <th className="hidden py-1.5 pr-3 font-medium sm:table-cell">Provider</th>
              <th className="hidden py-1.5 pr-3 font-medium md:table-cell">Joined</th>
              <th className="py-1.5 pr-3 font-medium">Last sign-in</th>
              <th className="hidden py-1.5 pr-3 font-medium sm:table-cell" title="Resumes / Jobs / Letters">Docs</th>
              <th className="hidden py-1.5 font-medium lg:table-cell">Flags</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-3 text-muted-foreground">No accounts match these filters.</td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u.email} className="border-b border-slate-50 last:border-0">
                  <td className="max-w-56 truncate py-1.5 pr-3 font-medium">{u.email}</td>
                  <td className="hidden py-1.5 pr-3 sm:table-cell">
                    {u.provider ? <Badge tone="brand">{u.provider}</Badge> : '—'}
                  </td>
                  <td className="hidden py-1.5 pr-3 text-muted-foreground md:table-cell">{fmtDate(u.created_at)}</td>
                  <td className="py-1.5 text-muted-foreground">{u.last_sign_in_at ? fmtDate(u.last_sign_in_at) : 'Never'}</td>
                  <td
                    className="hidden py-1.5 pr-3 tabular-nums text-muted-foreground sm:table-cell"
                    title={u.resumes === undefined ? 'Run migration 20261230000000_admin_users_activity.sql' : `Resumes ${u.resumes} · Jobs ${u.jobs ?? 0} · Letters ${u.letters ?? 0}`}
                  >
                    {u.resumes === undefined ? '—' : `${u.resumes}/${u.jobs ?? 0}/${u.letters ?? 0}`}
                  </td>
                  <td className="hidden py-1.5 lg:table-cell">
                    <span className="flex flex-wrap gap-1">
                      {u.reviewed && (
                        <Badge tone="brand"><Star className="size-3" /> Reviewed</Badge>
                      )}
                      {u.onboarded && (
                        <Badge tone="green"><Check className="size-3" /> Onboarded</Badge>
                      )}
                      {!u.reviewed && !u.onboarded && '—'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
