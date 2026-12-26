import { BarChart3, Clock, Lock, LogIn, RefreshCw, TrendingUp, Users } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Badge, Callout, Card, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuthDialog } from '@/features/auth/auth-dialog';
import { useSync } from '@/hooks/use-sync';
import { fetchAdminStats, type AdminStatsResult } from '@/lib/admin/stats';

const dayLabel = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/**
 * Activity overview for the site owner. Deliberately aggregates only —
 * account/install/document counts, never anyone's document content.
 * Signed-out and non-admin visitors just see an access notice.
 */
export function AdminPage() {
  const { email } = useSync();
  const auth = useAuthDialog();
  // Keyed by the account it was fetched for, so switching accounts never
  // flashes another account's numbers (and no effect-time state resets).
  const [loaded, setLoaded] = useState<{ email: string; result: AdminStatsResult } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    void fetchAdminStats().then((result) => {
      if (!cancelled) setLoaded({ email, result });
    });
    return () => {
      cancelled = true;
    };
  }, [email]);

  const result = email && loaded?.email === email ? loaded.result : null;

  const refresh = async () => {
    if (!email) return;
    setRefreshing(true);
    const fresh = await fetchAdminStats();
    setLoaded({ email, result: fresh });
    setRefreshing(false);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader
        title="Admin"
        description="Website activity at a glance. Counts only — nobody's documents are ever shown here."
        actions={email ? <Badge tone="amber">Owner</Badge> : undefined}
      />

      {!email ? (
        <Card className="p-6 sm:p-8">
          <div className="mx-auto max-w-md text-center">
            <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
            <h2 className="mt-3 text-lg font-semibold">Sign in to continue</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              This page is for the site owner. Sign in with the admin account to see activity counts.
            </p>
            <Button className="mt-4" onClick={() => auth?.openAuth('signin')}>
              <LogIn className="h-4 w-4" /> Sign in
            </Button>
          </div>
        </Card>
      ) : result === null ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading activity…</Card>
      ) : result.status === 'not-admin' ? (
        <Callout tone="warning">
          <strong>Admin access required.</strong> Signed in as {email}, but this account is not marked as an admin.
          Ask the site owner to mark it (see the admin migration in the repo), then refresh.
        </Callout>
      ) : result.status === 'error' ? (
        <Callout tone="error">
          <strong>Couldn’t load activity.</strong> {result.message}
        </Callout>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              Updated {new Date(result.stats.generated_at).toLocaleString()}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={refreshing}>
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <AdminStat label="Accounts" value={result.stats.accounts.total} hint={`+${result.stats.accounts.new_30d} in 30 days`} icon={<Users className="h-4 w-4" />} />
            <AdminStat label="Installs" value={result.stats.installs.total} hint={`${result.stats.installs.accounts} signed-in accounts`} icon={<BarChart3 className="h-4 w-4" />} />
            <AdminStat label="Active installs (30d)" value={result.stats.installs.active_30d} hint={`+${result.stats.installs.new_30d} new in 30 days`} icon={<TrendingUp className="h-4 w-4" />} />
            <AdminStat
              label="Documents"
              value={result.stats.documents.resumes + result.stats.documents.jobs + result.stats.documents.letters}
              hint={`${result.stats.documents.updated_30d} updated in 30 days`}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="font-semibold">New accounts — last 14 days</h2>
              <SignupsChart days={result.stats.signups_14d} />
            </Card>
            <Card className="p-5">
              <h2 className="font-semibold">Where installs come from</h2>
              {result.stats.top_referrers.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No referral links seen yet. Share links like ?ref=yourname to track a source.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {result.stats.top_referrers.map((r) => (
                    <li key={r.referrer_id} className="flex items-center justify-between gap-3">
                      <code className="truncate rounded bg-muted px-1.5 py-0.5 text-xs">?ref={r.referrer_id}</code>
                      <span className="text-muted-foreground">
                        {r.installs} install{r.installs === 1 ? '' : 's'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <h2 className="mt-6 font-semibold">Content created</h2>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><dt>Resumes</dt><dd className="font-medium">{result.stats.documents.resumes}</dd></div>
                <div className="flex justify-between"><dt>Job applications</dt><dd className="font-medium">{result.stats.documents.jobs}</dd></div>
                <div className="flex justify-between"><dt>Cover letters</dt><dd className="font-medium">{result.stats.documents.letters}</dd></div>
                <div className="flex justify-between text-muted-foreground"><dt>Documents updated (7d)</dt><dd>{result.stats.documents.updated_7d}</dd></div>
                <div className="flex justify-between text-muted-foreground"><dt>Signed-in installs</dt><dd>{result.stats.installs.signed_in}</dd></div>
                <div className="flex justify-between text-muted-foreground"><dt>Active installs (7d)</dt><dd>{result.stats.installs.active_7d}</dd></div>
              </dl>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function AdminStat({ label, value, hint, icon }: { label: string; value: number; hint: string; icon?: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-3xl font-semibold tabular-nums">{value.toLocaleString()}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>
    </Card>
  );
}

function SignupsChart({ days }: { days: { day: string; count: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <div className="mt-4">
      <div className="flex h-28 items-end gap-1" role="img" aria-label={`New accounts per day for the last ${days.length} days`}>
        {days.map((d) => (
          <div key={d.day} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${dayLabel(d.day)}: ${d.count}`}>
            <span className="text-[10px] leading-none text-muted-foreground">{d.count > 0 ? d.count : ''}</span>
            <div
              className="w-full rounded-t-sm bg-primary/80"
              style={{ height: `${Math.max(3, (d.count / max) * 84)}px` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-[10px] text-muted-foreground">
        {days.map((d, i) => (
          <span key={d.day} className="flex-1 text-center">
            {i === 0 || i === days.length - 1 ? dayLabel(d.day) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}
