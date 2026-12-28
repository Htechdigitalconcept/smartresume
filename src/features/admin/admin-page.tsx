import { Activity, BarChart3, Check, CheckCircle2, Clock, Download, Eye, EyeOff, History, Inbox, Lock, Megaphone, PauseCircle, PlayCircle, RefreshCw, Send, Star, Trash2, TrendingUp, Users, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Badge, Callout, Card, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/form';
import { useSync } from '@/hooks/use-sync';
import {
  createNotice,
  deleteNotice,
  fetchAdminNotices,
  setNoticeActive,
  type Notice,
} from '@/lib/admin/notices';
import {
  buildTrafficCsv,
  buildUsersCsv,
  fetchAdminStats,
  fetchAdminUsers,
  type AdminDayCount,
  type AdminReviewStats,
  type AdminStats,
  type AdminUser,
  type AdminStatsResult,
  type AdminUsersResult,
} from '@/lib/admin/stats';
import { TRAFFIC_AREA_LABELS } from '@/lib/analytics/traffic';
import {
  deleteReview,
  fetchAdminReviews,
  setReviewHidden,
  type Review,
} from '@/lib/reviews';
import {
  deleteSupportMessage,
  fetchSupportMessages,
  setSupportDone,
  type SupportMessage,
} from '@/lib/support';
import { fetchAuditEntries, type AuditEntry } from '@/lib/admin/audit';

const dayLabel = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/**
 * Owner console (kept at an unlisted address): activity counts, the account
 * list, and scheduled in-app notices. Document content is never shown.
 * Unverified visitors see only a generic "No access found." — nothing
 * about this page's purpose, the account, or how access works.
 */
function NoAccessFound() {
  return (
    <Card className="p-8 sm:p-10">
      <div className="mx-auto max-w-md text-center">
        <Lock className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
        <h1 className="mt-3 text-lg font-semibold">No access found.</h1>
        <p className="mt-1 text-sm text-muted-foreground">Nothing is available here.</p>
      </div>
    </Card>
  );
}

export function AdminPage() {
  const { email } = useSync();
  // Keyed by the account they were fetched for, so switching accounts never
  // flashes another account's numbers (and no effect-time state resets).
  const [loaded, setLoaded] = useState<{ email: string; result: AdminStatsResult } | null>(null);
  const [usersLoaded, setUsersLoaded] = useState<{ email: string; result: AdminUsersResult } | null>(null);
  const [noticesLoaded, setNoticesLoaded] = useState<{ email: string; notices: Notice[] | null; error: string | null } | null>(null);
  const [reviewsLoaded, setReviewsLoaded] = useState<{ email: string; reviews: Review[] | null; error: string | null } | null>(null);
  const [supportLoaded, setSupportLoaded] = useState<{ email: string; messages: SupportMessage[] | null; error: string | null } | null>(null);
  const [auditLoaded, setAuditLoaded] = useState<{ email: string; entries: AuditEntry[] | null; error: string | null } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    void fetchAdminStats().then(async (result) => {
      if (cancelled) return;
      setLoaded({ email, result });
      if (result.status === 'error') {
        // Details stay in the owner's console log, never on the page itself.
        console.error('Owner console: stats unavailable', result.message);
      }
      // Only a verified owner session fetches the rest — everyone else stops here.
      if (result.status !== 'ok') return;
      const [users, notices, reviews, support, audit] = await Promise.all([
        fetchAdminUsers(),
        fetchAdminNotices(),
        fetchAdminReviews(),
        fetchSupportMessages(),
        fetchAuditEntries(),
      ]);
      if (cancelled) return;
      setUsersLoaded({ email, result: users });
      setNoticesLoaded(notices.status === 'ok' ? { email, notices: notices.notices, error: null } : { email, notices: null, error: notices.message });
      setReviewsLoaded(reviews.status === 'ok' ? { email, reviews: reviews.reviews, error: null } : { email, reviews: null, error: reviews.message });
      setSupportLoaded(support.status === 'ok' ? { email, messages: support.messages, error: null } : { email, messages: null, error: support.message });
      setAuditLoaded(audit.status === 'ok' ? { email, entries: audit.entries, error: null } : { email, entries: null, error: audit.message });
    });
    return () => {
      cancelled = true;
    };
  }, [email]);

  const result = email && loaded?.email === email ? loaded.result : null;
  const usersResult = email && usersLoaded?.email === email ? usersLoaded.result : null;
  const noticesState = email && noticesLoaded?.email === email ? noticesLoaded : null;
  const reviewsState = email && reviewsLoaded?.email === email ? reviewsLoaded : null;
  const supportState = email && supportLoaded?.email === email ? supportLoaded : null;
  const auditState = email && auditLoaded?.email === email ? auditLoaded : null;

  const reloadNotices = async () => {
    if (!email) return;
    const fresh = await fetchAdminNotices();
    setNoticesLoaded(fresh.status === 'ok' ? { email, notices: fresh.notices, error: null } : { email, notices: null, error: fresh.message });
  };

  const reloadReviews = async () => {
    if (!email) return;
    const fresh = await fetchAdminReviews();
    setReviewsLoaded(fresh.status === 'ok' ? { email, reviews: fresh.reviews, error: null } : { email, reviews: null, error: fresh.message });
  };

  const reloadSupport = async () => {
    if (!email) return;
    const fresh = await fetchSupportMessages();
    setSupportLoaded(fresh.status === 'ok' ? { email, messages: fresh.messages, error: null } : { email, messages: null, error: fresh.message });
  };

  const reloadAudit = async () => {
    if (!email) return;
    const fresh = await fetchAuditEntries();
    setAuditLoaded(fresh.status === 'ok' ? { email, entries: fresh.entries, error: null } : { email, entries: null, error: fresh.message });
  };

  const refresh = async () => {
    if (!email) return;
    setRefreshing(true);
    const [freshStats, freshUsers] = await Promise.all([fetchAdminStats(), fetchAdminUsers()]);
    setLoaded({ email, result: freshStats });
    setUsersLoaded({ email, result: freshUsers });
    await Promise.all([reloadNotices(), reloadReviews(), reloadSupport(), reloadAudit()]);
    setRefreshing(false);
  };

  // Every unverified state — signed out, still loading, signed in without
  // the owner role, or a failed check — gets the same flat response: no
  // title, no account details, no hints about what lives here or how in.
  if (!email || result === null || result.status !== 'ok') {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <NoAccessFound />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader
        title="Noaccess"
        description="Owner console: app traffic, activity counts, your users, and notices shown inside the app. Nobody's documents are ever shown here."
        actions={<Badge tone="amber">Owner</Badge>}
      />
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

          <div className="mt-6 grid gap-6 md:grid-cols-3">
            <TrendCard title="New accounts — last 14 days" days={result.stats.signups_14d} />
            <TrendCard title="New installs — last 14 days" days={result.stats.installs_14d} />
            <TrendCard title="Documents updated — last 14 days" days={result.stats.documents_updated_14d} />
          </div>

          <TrafficCard stats={result.stats} />

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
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
            <HealthCard
              trendsReady={result.stats.installs_14d !== undefined}
              trafficReady={Boolean(result.stats.traffic)}
              usersResult={usersResult}
              noticesState={noticesState}
              reviewsState={reviewsState}
              supportState={supportState}
              auditState={auditState}
            />
          </div>

          <Card className="mt-6 p-5">
            <h2 className="font-semibold">Users</h2>
            <UsersList result={usersResult} nowIso={result.stats.generated_at} />
          </Card>

          <Card className="mt-6 p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Inbox className="h-4 w-4 text-muted-foreground" /> Support inbox
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Messages from the contact form in Settings. Reply by email, then mark them done.
            </p>
            <SupportPanel messages={supportState?.messages ?? null} error={supportState?.error ?? null} onChanged={() => void reloadSupport()} />
          </Card>

          <Card className="mt-6 p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Megaphone className="h-4 w-4 text-muted-foreground" /> Notices shown in the app
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Write a message and a time window. It appears as a banner at the top of the app for everyone
              while the window is running — perfect for outage warnings, launches, or deadline reminders.
            </p>
            <NoticesPanel generatedAt={result.stats.generated_at} notices={noticesState?.notices ?? null} error={noticesState?.error ?? null} onChanged={() => void reloadNotices()} />
          </Card>

          <Card className="mt-6 p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Star className="h-4 w-4 text-muted-foreground" /> Homepage reviews
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              What signed-in users have posted. Hide anything that shouldn’t be public, or delete it for good.
            </p>
            <ReviewsPanel reviews={reviewsState?.reviews ?? null} error={reviewsState?.error ?? null} promptStats={result.stats.reviews} onChanged={() => void reloadReviews()} />
          </Card>

          <Card className="mt-6 p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <History className="h-4 w-4 text-muted-foreground" /> Owner activity
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A trail of console actions — notices published, reviews moderated, support handled.
            </p>
            <AuditPanel entries={auditState?.entries ?? null} error={auditState?.error ?? null} />
          </Card>
      </>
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

function TrendCard({ title, days }: { title: string; days: AdminDayCount[] | undefined }) {
  return (
    <Card className="p-5">
      <h2 className="font-semibold">{title}</h2>
      {days ? (
        <DayCountChart days={days} label={title} />
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Run migration <code className="rounded bg-muted px-1 py-0.5 text-xs">20261229000000_admin_trends.sql</code> to
          enable this chart.
        </p>
      )}
    </Card>
  );
}

/**
 * Recorded app traffic: anonymous daily visitors and page views (bucketed by
 * app area), with the last 30 days as charts and the last 14 days as a table.
 * Hidden behind a migration hint until the traffic migration has run.
 */
function TrafficCard({ stats }: { stats: AdminStats }) {
  const traffic = stats.traffic;
  const days = stats.traffic_30d ?? [];
  const topAreas = stats.top_areas_30d ?? [];
  const maxViews = Math.max(1, ...topAreas.map((a) => a.views));

  const installsByDay = new Map((stats.installs_14d ?? []).map((d) => [d.day, d.count]));
  const signupsByDay = new Map((stats.signups_14d ?? []).map((d) => [d.day, d.count]));
  const recordRows = [...days].slice(-14).reverse();

  const downloadCsv = () => {
    const blob = new Blob([buildTrafficCsv(days)], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'smartresume-traffic-30d.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const miniStats: { label: string; value: number; hint: string }[] = traffic
    ? [
        { label: 'Visitors today', value: traffic.visitors_today, hint: `${traffic.visitors_7d} in 7 days` },
        { label: 'Page views today', value: traffic.views_today, hint: `${traffic.views_7d} in 7 days` },
        { label: 'Visitors (30d)', value: traffic.visitors_30d, hint: 'unique installs' },
        { label: 'Page views (30d)', value: traffic.views_30d, hint: 'across all areas' },
      ]
    : [];

  return (
    <Card className="mt-6 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Activity className="h-4 w-4 text-muted-foreground" /> App traffic
        </h2>
        {traffic ? (
          <Button variant="outline" size="sm" onClick={downloadCsv}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Anonymous visits counted against the install ID — visitors per day and page views per area of the
        app. No URLs, no document content, and this console itself is excluded.
      </p>
      {!traffic ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Run migration <code className="rounded bg-muted px-1 py-0.5 text-xs">20261233000000_traffic.sql</code> to
          start recording traffic. Counts begin from the first visit after it runs.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {miniStats.map((s) => (
              <div key={s.label} className="rounded-lg bg-muted/50 p-3">
                <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.label}</div>
                <div className="mt-0.5 text-2xl font-semibold tabular-nums">{s.value.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground">{s.hint}</div>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium">Visitors by day — last 30 days</h3>
              <DayCountChart days={days.map((d) => ({ day: d.day, count: d.visitors }))} label="Visitors per day" />
            </div>
            <div>
              <h3 className="text-sm font-medium">Page views by day — last 30 days</h3>
              <DayCountChart days={days.map((d) => ({ day: d.day, count: d.views }))} label="Page views per day" />
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium">Most visited areas — last 30 days</h3>
              {topAreas.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No traffic recorded yet.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {topAreas.map((a) => (
                    <li key={a.area}>
                      <div className="flex items-center justify-between gap-3">
                        <span>{TRAFFIC_AREA_LABELS[a.area] ?? a.area}</span>
                        <span className="text-muted-foreground">
                          {a.views.toLocaleString()} view{a.views === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-muted">
                        <div className="h-1.5 rounded-full bg-brand-500/80" style={{ width: `${Math.max(2, (a.views / maxViews) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-sm font-medium">Daily record — last 14 days</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-1.5 pr-3 font-medium">Date</th>
                      <th className="py-1.5 pr-3 font-medium">Visitors</th>
                      <th className="py-1.5 pr-3 font-medium">Views</th>
                      <th className="py-1.5 pr-3 font-medium">New installs</th>
                      <th className="py-1.5 font-medium">New accounts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recordRows.map((d) => (
                      <tr key={d.day} className="border-b border-muted last:border-0">
                        <td className="py-1.5 pr-3 whitespace-nowrap">{dayLabel(d.day)}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{d.visitors}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{d.views}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{installsByDay.get(d.day) ?? '—'}</td>
                        <td className="py-1.5 tabular-nums">{signupsByDay.get(d.day) ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

type HealthStatus = 'ok' | 'bad' | 'pending';

function HealthCard({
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
    <Card className="p-5">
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

function DayCountChart({ days, label }: { days: AdminDayCount[]; label: string }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <div className="mt-4">
      <div className="flex h-28 items-end gap-1" role="img" aria-label={`${label}: per day for the last ${days.length} days`}>
        {days.map((d) => (
          <div key={d.day} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${dayLabel(d.day)}: ${d.count}`}>
            <span className="text-[10px] leading-none text-muted-foreground">{d.count > 0 ? d.count : ''}</span>
            <div
              className="w-full rounded-t-sm bg-brand-500/80"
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

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const ACTIVITY_OPTIONS = [
  { value: 'all', label: 'All activity' },
  { value: 'active', label: 'Active (30d)' },
  { value: 'dormant', label: 'Dormant (30d+)' },
  { value: 'never', label: 'Never signed in' },
] as const;

type ActivityFilter = (typeof ACTIVITY_OPTIONS)[number]['value'];

function UsersList({ result, nowIso }: { result: AdminUsersResult | null; nowIso: string }) {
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

type NoticeStatus = { label: string; tone: 'green' | 'brand' | 'neutral' };

const noticeStatus = (notice: Notice, now: Date): NoticeStatus => {
  if (!notice.active) return { label: 'Off', tone: 'neutral' };
  if (now.getTime() < new Date(notice.starts_at).getTime()) return { label: 'Scheduled', tone: 'brand' };
  if (now.getTime() > new Date(notice.ends_at).getTime()) return { label: 'Ended', tone: 'neutral' };
  return { label: 'Showing now', tone: 'green' };
};

function NoticesPanel({
  generatedAt,
  notices,
  error,
  onChanged,
}: {
  generatedAt: string;
  notices: Notice[] | null;
  error: string | null;
  onChanged: () => void;
}) {
  const [message, setMessage] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const now = new Date(generatedAt);

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    const startsAt = startLocal ? new Date(startLocal).toISOString() : new Date().toISOString();
    const endFallback = new Date();
    endFallback.setDate(endFallback.getDate() + 7);
    const endsAt = endLocal ? new Date(endLocal).toISOString() : endFallback.toISOString();
    const outcome = await createNotice({ message, startsAt, endsAt });
    setBusy(false);
    if (outcome.status === 'ok') {
      setFeedback({ tone: 'success', text: 'Notice published. It will appear in the app during its time window.' });
      setMessage('');
      setStartLocal('');
      setEndLocal('');
      onChanged();
    } else {
      setFeedback({ tone: 'error', text: outcome.message });
    }
  };

  const toggle = async (notice: Notice) => {
    const outcome = await setNoticeActive(notice.id, !notice.active);
    if (outcome.status === 'ok') onChanged();
    else setFeedback({ tone: 'error', text: outcome.message });
  };

  const remove = async (notice: Notice) => {
    const outcome = await deleteNotice(notice.id);
    if (outcome.status === 'ok') onChanged();
    else setFeedback({ tone: 'error', text: outcome.message });
  };

  return (
    <div className="mt-4">
      <form onSubmit={(e) => void publish(e)} className="space-y-3">
        <div>
          <label htmlFor="notice-message" className="text-sm font-medium">Message</label>
          <Textarea
            id="notice-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="e.g. We’ll be offline for maintenance Sunday 2–4am. Your work stays saved on your device."
            className="mt-1"
          />
          <p className="mt-1 text-xs text-muted-foreground">{message.length}/500</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="notice-start" className="text-sm font-medium">Show from</label>
            <Input id="notice-start" type="datetime-local" value={startLocal} onChange={(e) => setStartLocal(e.target.value)} className="mt-1" />
            <p className="mt-1 text-xs text-muted-foreground">Leave empty for right now.</p>
          </div>
          <div>
            <label htmlFor="notice-end" className="text-sm font-medium">Show until</label>
            <Input id="notice-end" type="datetime-local" value={endLocal} onChange={(e) => setEndLocal(e.target.value)} className="mt-1" />
            <p className="mt-1 text-xs text-muted-foreground">Leave empty for 7 days from the start.</p>
          </div>
        </div>
        {feedback && (
          <Callout tone={feedback.tone === 'success' ? 'success' : 'error'}>{feedback.text}</Callout>
        )}
        <Button type="submit" disabled={busy || !message.trim()}>
          <Send className="h-4 w-4" /> {busy ? 'Publishing…' : 'Publish notice'}
        </Button>
      </form>

      <h3 className="mt-6 font-medium">All notices</h3>
      {error ? (
        <p className="mt-2 text-sm text-rose-700">Couldn’t load notices: {error}. Have you run the latest migration?</p>
      ) : notices === null ? (
        <p className="mt-2 text-sm text-muted-foreground">Loading notices…</p>
      ) : notices.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No notices yet. Publish your first one above.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {notices.map((notice) => {
            const status = noticeStatus(notice, now);
            return (
              <li key={notice.id} className="flex flex-wrap items-start gap-3 py-3">
                <div className="min-w-48 flex-1">
                  <p className="text-sm">{notice.message}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {fmtDateTime(notice.starts_at)} → {fmtDateTime(notice.ends_at)}
                  </p>
                </div>
                <Badge tone={status.tone}>{status.label}</Badge>
                <div className="flex gap-1">
                  <Button type="button" variant="outline" size="sm" onClick={() => void toggle(notice)} aria-label={notice.active ? 'Pause notice' : 'Resume notice'}>
                    {notice.active ? <PauseCircle className="h-3.5 w-3.5" /> : <PlayCircle className="h-3.5 w-3.5" />}
                    {notice.active ? 'Pause' : 'Resume'}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => void remove(notice)} aria-label="Delete notice">
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SupportPanel({
  messages,
  error,
  onChanged,
}: {
  messages: SupportMessage[] | null;
  error: string | null;
  onChanged: () => void;
}) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const toggleDone = async (message: SupportMessage) => {
    const outcome = await setSupportDone(message.id, !message.done);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  const remove = async (message: SupportMessage) => {
    const outcome = await deleteSupportMessage(message.id);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  if (error) {
    return (
      <p className="mt-3 text-sm text-rose-700">
        Couldn’t load support messages: {error}. Have you run migration 20261231000000_support_messages.sql?
      </p>
    );
  }
  if (messages === null) return <p className="mt-3 text-sm text-muted-foreground">Loading support messages…</p>;
  if (messages.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">No support messages yet — they arrive from the contact form in Settings.</p>;
  }

  const openCount = messages.filter((m) => !m.done).length;
  return (
    <div className="mt-3">
      {feedback && (
        <div className="mb-3">
          <Callout tone="error">{feedback}</Callout>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {openCount} open of {messages.length} message{messages.length === 1 ? '' : 's'}
      </p>
      <ul className="mt-2 divide-y divide-slate-100">
        {messages.map((message) => (
          <li key={message.id} className="flex flex-wrap items-start gap-3 py-3">
            <div className="min-w-48 flex-1">
              <p className="text-sm font-medium">
                {message.name}{' '}
                <a href={`mailto:${message.email}`} className="font-normal text-brand-700 hover:underline">
                  {message.email}
                </a>{' '}
                <span className="font-normal text-muted-foreground">· {fmtDateTime(message.created_at)}</span>
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{message.message}</p>
              {message.done && (
                <p className="mt-1.5">
                  <Badge tone="green">Done</Badge>
                </p>
              )}
            </div>
            <div className="flex gap-1">
              <Button type="button" variant="outline" size="sm" onClick={() => void toggleDone(message)} aria-label={message.done ? 'Reopen message' : 'Mark message done'}>
                <Check className="h-3.5 w-3.5" /> {message.done ? 'Reopen' : 'Mark done'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void remove(message)} aria-label="Delete message">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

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

function AuditPanel({ entries, error }: { entries: AuditEntry[] | null; error: string | null }) {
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

function ReviewsPanel({
  reviews,
  error,
  promptStats,
  onChanged,
}: {
  reviews: Review[] | null;
  error: string | null;
  promptStats?: AdminReviewStats;
  onChanged: () => void;
}) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const toggleHidden = async (review: Review) => {
    const outcome = await setReviewHidden(review.id, !review.hidden);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  const remove = async (review: Review) => {
    const outcome = await deleteReview(review.id);
    if (outcome.status === 'ok') {
      setFeedback(null);
      onChanged();
    } else setFeedback(outcome.message);
  };

  if (error) {
    return <p className="mt-3 text-sm text-rose-700">Couldn’t load reviews: {error}. Have you run the latest migration?</p>;
  }
  if (reviews === null) return <p className="mt-3 text-sm text-muted-foreground">Loading reviews…</p>;
  const visible = reviews.filter((r) => !r.hidden);
  const average = visible.length ? visible.reduce((sum, r) => sum + r.rating, 0) / visible.length : 0;
  const distribution = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: reviews.filter((r) => r.rating === stars).length,
  }));
  const distMax = Math.max(1, ...distribution.map((d) => d.count));
  const summary = (
    <div className="rounded-xl bg-slate-50 p-4">
      <p className="text-sm">
        <strong>{visible.length ? average.toFixed(1) : '—'}</strong> average from {visible.length} public
        review{visible.length === 1 ? '' : 's'}
        {' · '}
        {reviews.length} total
        {reviews.length - visible.length > 0 && ` · ${reviews.length - visible.length} hidden`}
      </p>
      <div className="mt-3 space-y-1">
        {distribution.map(({ stars, count }) => (
          <div key={stars} className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="w-7 shrink-0">{stars}★</span>
            <div className="h-2 flex-1 overflow-hidden rounded bg-slate-200">
              <div className="h-full rounded bg-amber-400" style={{ width: `${(count / distMax) * 100}%` }} />
            </div>
            <span className="w-8 shrink-0 text-right tabular-nums">{count}</span>
          </div>
        ))}
      </div>
      {promptStats && (
        <p className="mt-3 text-xs text-muted-foreground">
          {promptStats.prompted > 0
            ? `Post-download prompt: ${promptStats.prompted_and_reviewed} of ${promptStats.prompted} prompted users have reviewed (${Math.round((promptStats.prompted_and_reviewed / promptStats.prompted) * 100)}%).`
            : 'No post-download review prompts recorded yet.'}
        </p>
      )}
    </div>
  );

  if (reviews.length === 0) {
    return (
      <div className="mt-3 space-y-3">
        {summary}
        <p className="text-sm text-muted-foreground">
          No reviews yet — they appear here once users rate the app (homepage or the post-download prompt).
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-3">
      {summary}
      {feedback && (
        <div className="mb-3">
          <Callout tone="error">{feedback}</Callout>
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {reviews.map((review) => (
          <li key={review.id} className="flex flex-wrap items-start gap-3 py-3">
            <div className="min-w-48 flex-1">
              <p className="text-sm font-medium">{review.author_name}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${review.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      aria-hidden
                      className={`size-3.5 ${star <= review.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`}
                    />
                  ))}
                </span>
                {fmtDate(review.created_at)}
                {review.hidden && <Badge tone="red">Hidden</Badge>}
              </p>
              <p className="mt-1 text-sm leading-relaxed">{review.message}</p>
            </div>
            <div className="flex gap-1">
              <Button type="button" variant="outline" size="sm" onClick={() => void toggleHidden(review)} aria-label={review.hidden ? 'Show review on homepage' : 'Hide review from homepage'}>
                {review.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {review.hidden ? 'Show' : 'Hide'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void remove(review)} aria-label="Delete review">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
