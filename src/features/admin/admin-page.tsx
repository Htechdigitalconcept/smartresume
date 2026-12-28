/** Owner console page: verifies the owner role, then composes the panels. */

import { BarChart3, Clock, History, Inbox, Lock, Megaphone, RefreshCw, Star, TrendingUp, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useSync } from '@/hooks/use-sync';
import { fetchAdminNotices, type Notice } from '@/lib/admin/notices';
import { fetchAdminStats, fetchAdminUsers, type AdminStatsResult, type AdminUsersResult } from '@/lib/admin/stats';
import { fetchAdminReviews, type Review } from '@/lib/reviews';
import { fetchSupportMessages, type SupportMessage } from '@/lib/support';
import { fetchAuditEntries, type AuditEntry } from '@/lib/admin/audit';
import { AdminStat, TrendCard } from './admin-shared';
import { TrafficCard } from './traffic-card';
import { HealthCard } from './health-card';
import { UsersList } from './users-list';
import { NoticesPanel } from './notices-panel';
import { SupportPanel } from './support-panel';
import { AuditPanel } from './audit-panel';
import { ReviewsPanel } from './reviews-panel';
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
      <div className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
        <NoAccessFound />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
      <PageHeader
        title="Noaccess"
        description="Owner console: app traffic, activity counts, your users, and notices shown inside the app. Nobody's documents are ever shown here."
        actions={<Badge tone="amber">Owner</Badge>}
      />
      <>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              Updated {new Date(result.stats.generated_at).toLocaleString()}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={refreshing}>
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
            <Card className="min-w-0 p-4 sm:p-5">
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

          <Card className="mt-6 p-4 sm:p-5">
            <h2 className="font-semibold">Users</h2>
            <UsersList result={usersResult} nowIso={result.stats.generated_at} />
          </Card>

          <Card className="mt-6 p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Inbox className="h-4 w-4 text-muted-foreground" /> Support inbox
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Messages from the contact form in Settings. Reply by email, then mark them done.
            </p>
            <SupportPanel messages={supportState?.messages ?? null} error={supportState?.error ?? null} onChanged={() => void reloadSupport()} />
          </Card>

          <Card className="mt-6 p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Megaphone className="h-4 w-4 text-muted-foreground" /> Notices shown in the app
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Write a message and a time window. It appears as a banner at the top of the app for everyone
              while the window is running — perfect for outage warnings, launches, or deadline reminders.
            </p>
            <NoticesPanel generatedAt={result.stats.generated_at} notices={noticesState?.notices ?? null} error={noticesState?.error ?? null} onChanged={() => void reloadNotices()} />
          </Card>

          <Card className="mt-6 p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Star className="h-4 w-4 text-muted-foreground" /> Homepage reviews
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              What signed-in users have posted. Hide anything that shouldn’t be public, or delete it for good.
            </p>
            <ReviewsPanel reviews={reviewsState?.reviews ?? null} error={reviewsState?.error ?? null} promptStats={result.stats.reviews} onChanged={() => void reloadReviews()} />
          </Card>

          <Card className="mt-6 p-4 sm:p-5">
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
