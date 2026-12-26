import {
  BriefcaseBusiness,
  Check,
  Cloud,
  FilePlus2,
  FileText,
  FileUp,
  GraduationCap,
  LayoutTemplate,
  Mail,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { useStored } from '@/hooks/use-stored';
import { useSync } from '@/hooks/use-sync';
import { syncNow } from '@/lib/sync/controller';
import { listJobs, listLetters, listResumes } from '@/lib/storage/repo';
import { timeAgo } from '@/lib/utils';

/**
 * The signed-in home (`/`): a proper account dashboard that welcomes the user back,
 * shows their work at a glance and keeps their account front and centre. This is the
 * surface paid plans, referrals and account features will grow from — signing in makes
 * you a SmartResume user, not just a synced browser.
 */

const initialsOf = (name: string | null, email: string | null) => {
  const parts = (name ?? email ?? '').trim().split(/[\s@._-]+/).filter(Boolean);
  const letters = `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`;
  return (letters || '?').toUpperCase();
};

const safeFlag = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

function StatCard({ to, icon: Icon, value, label, hint }: { to: string; icon: LucideIcon; value: number | undefined; label: string; hint: string }) {
  return (
    <Link to={to} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-brand-300">
      <span className="flex items-center justify-between">
        <span className="rounded-lg bg-brand-50 p-2 text-brand-600 group-hover:bg-brand-100">
          <Icon className="size-4.5" aria-hidden />
        </span>
        <span className="text-2xl font-bold tracking-tight text-slate-900">{value ?? '…'}</span>
      </span>
      <span className="mt-2 block text-sm font-semibold text-slate-900">{label}</span>
      <span className="block text-xs text-slate-500">{hint}</span>
    </Link>
  );
}

function QuickAction({ to, icon: Icon, title, children, premium = false }: { to: string; icon: LucideIcon; title: string; children: string; premium?: boolean }) {
  return (
    <Link to={to} className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-card transition hover:border-brand-300">
      <span className="rounded-lg bg-brand-50 p-2 text-brand-600 group-hover:bg-brand-100">
        <Icon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
          {title}
          {premium && (
            <Badge tone="amber">
              <Sparkles className="size-3" aria-hidden /> Premium
            </Badge>
          )}
        </span>
        <span className="block text-xs text-slate-500">{children}</span>
      </span>
    </Link>
  );
}

export function WelcomeDashboard({ onCreate, onSample }: { onCreate: () => void; onSample: () => void }) {
  const sync = useSync();
  const resumes = useStored(['resumes'], listResumes);
  const jobs = useStored(['jobs'], listJobs);
  const letters = useStored(['letters'], listLetters);

  const name = sync.name?.trim() || null;
  const firstName = name ? name.split(/\s+/)[0] : null;

  // New-member welcome: shown once, while the account is under a week old. Welcome
  // emails need a custom domain (still on the roadmap), so this in-app banner is how
  // every newcomer — Google or email/password — gets greeted today.
  const welcomeKey = sync.email ? `smartresume:welcome-seen:${sync.email}` : null;
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [now] = useState(() => Date.now());
  const accountAgeMs = sync.createdAt ? now - Date.parse(sync.createdAt) : Number.POSITIVE_INFINITY;
  const isNewMember = accountAgeMs >= 0 && accountAgeMs < 7 * 86_400_000;
  const welcomeSeen = welcomeDismissed || (welcomeKey ? safeFlag(welcomeKey) : true);
  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    if (welcomeKey) {
      try {
        localStorage.setItem(welcomeKey, '1');
      } catch {
        // Private mode: the dismissal still applies for this visit.
      }
    }
  };
  const list = resumes.data ?? [];
  const recent = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const syncLine =
    sync.status === 'syncing'
      ? 'Syncing your work…'
      : sync.status === 'error' && sync.message
        ? sync.message
        : sync.lastSyncedAt
          ? `Last synced ${timeAgo(sync.lastSyncedAt)}`
          : 'Not synced yet on this device';

  return (
    <div className="space-y-5">
      {isNewMember && !welcomeSeen && (
        <div className="relative rounded-xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white px-4 py-4 shadow-card sm:px-5">
          <Button variant="ghost" size="icon-sm" className="absolute right-2 top-2" aria-label="Dismiss welcome message" onClick={dismissWelcome}>
            <X />
          </Button>
          <p className="flex items-center gap-2 pr-8 text-base font-bold text-slate-900">
            <Sparkles className="size-5 shrink-0 text-brand-600" aria-hidden />
            Welcome to SmartResume{firstName ? `, ${firstName}` : ''}!
          </p>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            Your free account is ready — everything backs up to the cloud and Premium templates and Test Sprint are unlocked. Three quick ways to get your first application out:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={onCreate}>
              <FilePlus2 /> Create your first CV
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link to="/import">
                <FileUp /> Import an existing CV
              </Link>
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link to="/examples">See examples</Link>
            </Button>
          </div>
        </div>
      )}
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : 'Welcome to SmartResume'}
        description={
          sync.email
            ? `Signed in as ${sync.email}. Your work is backed up and follows you across devices.`
            : 'Your work is backed up and follows you across devices.'
        }
        actions={
          sync.avatarUrl ? (
            <img src={sync.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-12 shrink-0 rounded-full object-cover shadow-card" />
          ) : (
            <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-base font-bold text-white shadow-card">
              {initialsOf(name, sync.email)}
            </span>
          )
        }
      />

      <Card>
        <CardBody className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="rounded-lg bg-brand-50 p-2 text-brand-600">
              <Cloud className="size-4.5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{sync.email ?? 'Your account'}</p>
              <p className={`text-xs ${sync.status === 'error' ? 'text-rose-600' : 'text-slate-500'}`}>{syncLine}</p>
            </div>
          </div>
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-600">
            <li className="flex items-center gap-1">
              <Check className="size-3.5 text-brand-600" aria-hidden /> Premium templates unlocked
            </li>
            <li className="flex items-center gap-1">
              <Check className="size-3.5 text-brand-600" aria-hidden /> Premium Test Sprint unlocked
            </li>
            <li className="flex items-center gap-1">
              <Check className="size-3.5 text-brand-600" aria-hidden /> Cloud backup on
            </li>
          </ul>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" loading={sync.status === 'syncing'} onClick={() => void syncNow()}>
              <RefreshCw /> Sync now
            </Button>
            <Button asChild size="sm">
              <Link to="/settings#sync">Manage account</Link>
            </Button>
          </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard to="/dashboard" icon={FileText} value={resumes.data?.length} label="Resumes" hint="View, edit and download" />
        <StatCard to="/applications" icon={BriefcaseBusiness} value={jobs.data?.length} label="Applications" hint="Jobs you are tracking" />
        <StatCard to="/letters" icon={Mail} value={letters.data?.length} label="Cover letters" hint="Drafts ready to send" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader
            title="Recent resumes"
            description={list.length ? undefined : 'Your workspace starts here'}
            action={
              list.length ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/dashboard">View all</Link>
                </Button>
              ) : undefined
            }
          />
          <CardBody>
            {resumes.loading ? (
              <p className="text-sm text-slate-500">Loading your resumes…</p>
            ) : recent.length ? (
              <ul className="divide-y divide-slate-100">
                {recent.map((resume) => (
                  <li key={resume.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="rounded-lg bg-brand-50 p-2 text-brand-600">
                      <FileText className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/resumes/${resume.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:text-brand-700">
                        {resume.name}
                      </Link>
                      <p className="text-xs text-slate-500">Edited {timeAgo(resume.updatedAt)}</p>
                    </div>
                    <Button asChild variant="ghost" size="sm">
                      <Link to={`/resumes/${resume.id}/check`}>
                        <ScanSearch /> Check
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="secondary">
                      <Link to={`/resumes/${resume.id}`}>Open</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <ol className="space-y-3 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="font-bold text-brand-600">1.</span>
                  <span>
                    <button type="button" onClick={onCreate} className="font-semibold text-brand-700 hover:underline">
                      Create your first CV
                    </button>{' '}
                    from a template,{' '}
                    <Link to="/import" className="font-semibold text-brand-700 hover:underline">
                      import an existing one
                    </Link>
                    , or{' '}
                    <button type="button" onClick={onSample} className="font-semibold text-brand-700 hover:underline">
                      explore with a sample
                    </button>
                    .
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-bold text-brand-600">2.</span>
                  <span>
                    Run the resume check to see exactly how hiring software reads it, then fix the blockers it finds.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-bold text-brand-600">3.</span>
                  <span>
                    <Link to="/match" className="font-semibold text-brand-700 hover:underline">
                      Tailor a copy for each job
                    </Link>{' '}
                    and track every application to offer.
                  </span>
                </li>
              </ol>
            )}
          </CardBody>
        </Card>

        <aside className="space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
            <QuickAction to="/import" icon={FileUp} title="Import CV">
              Bring a PDF, Word file or LinkedIn export
            </QuickAction>
            <QuickAction to="/match" icon={Target} title="Match a job">
              Compare an advert with your resume
            </QuickAction>
            <QuickAction to="/templates" icon={LayoutTemplate} title="Templates">
              Change the look any time
            </QuickAction>
            <QuickAction to="/applications" icon={BriefcaseBusiness} title="Applications">
              Every job, exactly where you left it
            </QuickAction>
            <QuickAction to="/test-sprint" icon={GraduationCap} premium title="Test Sprint">
              Timed aptitude mocks for screening tests
            </QuickAction>
          </div>
          <Card>
            <CardBody className="flex gap-3">
              <span className="rounded-lg bg-brand-50 p-2 text-brand-600">
                <Sparkles className="size-4.5" aria-hidden />
              </span>
              <p className="text-sm leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-900">One master CV, tailored per job.</span> Keep your master untouched
                and spin off a checked copy for every advert — that is how applications stop disappearing into silence.
              </p>
            </CardBody>
          </Card>
          <Button variant="primary" size="lg" className="w-full" onClick={onCreate}>
            <FilePlus2 /> New resume
          </Button>
        </aside>
      </div>

      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
        <Sparkles className="size-3.5" aria-hidden />
        Your account keeps this dashboard, your cloud backup, Premium templates and Test Sprint together — on every device you sign in on.
      </p>
    </div>
  );
}
