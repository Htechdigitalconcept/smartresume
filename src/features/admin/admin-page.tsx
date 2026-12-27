import { BarChart3, Clock, Eye, EyeOff, Lock, LogIn, Megaphone, PauseCircle, PlayCircle, RefreshCw, Send, Star, Trash2, TrendingUp, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Badge, Callout, Card, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/form';
import { useAuthDialog } from '@/features/auth/auth-dialog';
import { useSync } from '@/hooks/use-sync';
import {
  createNotice,
  deleteNotice,
  fetchAdminNotices,
  setNoticeActive,
  type Notice,
} from '@/lib/admin/notices';
import {
  fetchAdminStats,
  fetchAdminUsers,
  type AdminStatsResult,
  type AdminUsersResult,
} from '@/lib/admin/stats';
import {
  deleteReview,
  fetchAdminReviews,
  setReviewHidden,
  type Review,
} from '@/lib/reviews';

const dayLabel = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/**
 * Owner console (kept at an unlisted address): activity counts, the account
 * list, and scheduled in-app notices. Document content is never shown.
 * Signed-out and non-admin visitors just see an access notice.
 */
export function AdminPage() {
  const { email } = useSync();
  const auth = useAuthDialog();
  // Keyed by the account they were fetched for, so switching accounts never
  // flashes another account's numbers (and no effect-time state resets).
  const [loaded, setLoaded] = useState<{ email: string; result: AdminStatsResult } | null>(null);
  const [usersLoaded, setUsersLoaded] = useState<{ email: string; result: AdminUsersResult } | null>(null);
  const [noticesLoaded, setNoticesLoaded] = useState<{ email: string; notices: Notice[] | null; error: string | null } | null>(null);
  const [reviewsLoaded, setReviewsLoaded] = useState<{ email: string; reviews: Review[] | null; error: string | null } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    void fetchAdminStats().then((result) => {
      if (!cancelled) setLoaded({ email, result });
    });
    void fetchAdminUsers().then((result) => {
      if (!cancelled) setUsersLoaded({ email, result });
    });
    void fetchAdminNotices().then((result) => {
      if (!cancelled) {
        setNoticesLoaded(result.status === 'ok' ? { email, notices: result.notices, error: null } : { email, notices: null, error: result.message });
      }
    });
    void fetchAdminReviews().then((result) => {
      if (!cancelled) {
        setReviewsLoaded(result.status === 'ok' ? { email, reviews: result.reviews, error: null } : { email, reviews: null, error: result.message });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [email]);

  const result = email && loaded?.email === email ? loaded.result : null;
  const usersResult = email && usersLoaded?.email === email ? usersLoaded.result : null;
  const noticesState = email && noticesLoaded?.email === email ? noticesLoaded : null;
  const reviewsState = email && reviewsLoaded?.email === email ? reviewsLoaded : null;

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

  const refresh = async () => {
    if (!email) return;
    setRefreshing(true);
    const [freshStats, freshUsers] = await Promise.all([fetchAdminStats(), fetchAdminUsers()]);
    setLoaded({ email, result: freshStats });
    setUsersLoaded({ email, result: freshUsers });
    await Promise.all([reloadNotices(), reloadReviews()]);
    setRefreshing(false);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader
        title="Noaccess"
        description="Owner console: activity counts, your users, and notices shown inside the app. Nobody's documents are ever shown here."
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

          <Card className="mt-6 p-5">
            <h2 className="font-semibold">Users</h2>
            <UsersList result={usersResult} />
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
            <ReviewsPanel reviews={reviewsState?.reviews ?? null} error={reviewsState?.error ?? null} onChanged={() => void reloadReviews()} />
          </Card>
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

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function UsersList({ result }: { result: AdminUsersResult | null }) {
  if (result === null) return <p className="mt-2 text-sm text-muted-foreground">Loading users…</p>;
  if (result.status === 'not-admin') return <p className="mt-2 text-sm text-muted-foreground">The admin role is needed to list users.</p>;
  if (result.status === 'error') return <p className="mt-2 text-sm text-rose-700">Couldn’t load users: {result.message}</p>;
  if (result.users.length === 0) return <p className="mt-2 text-sm text-muted-foreground">No accounts yet.</p>;
  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground">
        {result.users.length} account{result.users.length === 1 ? '' : 's'} (newest first)
      </p>
      <div className="mt-3 max-h-96 overflow-y-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium">Email</th>
              <th className="hidden py-1.5 pr-3 font-medium sm:table-cell">Provider</th>
              <th className="hidden py-1.5 pr-3 font-medium md:table-cell">Joined</th>
              <th className="py-1.5 font-medium">Last sign-in</th>
            </tr>
          </thead>
          <tbody>
            {result.users.map((u) => (
              <tr key={u.email} className="border-b border-slate-50 last:border-0">
                <td className="max-w-56 truncate py-1.5 pr-3 font-medium">{u.email}</td>
                <td className="hidden py-1.5 pr-3 sm:table-cell">
                  {u.provider ? <Badge tone="brand">{u.provider}</Badge> : '—'}
                </td>
                <td className="hidden py-1.5 pr-3 text-muted-foreground md:table-cell">{fmtDate(u.created_at)}</td>
                <td className="py-1.5 text-muted-foreground">{u.last_sign_in_at ? fmtDate(u.last_sign_in_at) : 'Never'}</td>
              </tr>
            ))}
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

function ReviewsPanel({
  reviews,
  error,
  onChanged,
}: {
  reviews: Review[] | null;
  error: string | null;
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
  if (reviews.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">No reviews yet — they appear here once users rate the app from the homepage.</p>;
  }

  return (
    <div className="mt-3">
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
