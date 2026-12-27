import {
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
import { markOnboarded, syncNow } from '@/lib/sync/controller';
import { EXAMPLES } from '@/lib/examples/library';
import { TEMPLATE_LIST } from '@/lib/templates/registry';
import { templateImage } from '@/lib/templates/images';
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

  const list = resumes.data ?? [];
  const recent = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);

  // New-member onboarding: shown once per account — completion is stored in the
  // account's own metadata, so it never repeats on any device — and only while
  // the account is fresh (under 30 days) with no resume yet. A per-device flag
  // hides it instantly, before the metadata round-trip lands.
  const welcomeKey = sync.email ? `smartresume:welcome-seen:${sync.email}` : null;
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [now] = useState(() => Date.now());
  const accountAgeMs = sync.createdAt ? now - Date.parse(sync.createdAt) : Number.POSITIVE_INFINITY;
  const showOnboarding =
    Boolean(sync.email) &&
    !sync.onboardedAt &&
    !welcomeDismissed &&
    !(welcomeKey ? safeFlag(welcomeKey) : true) &&
    !resumes.loading &&
    list.length === 0 &&
    accountAgeMs >= 0 &&
    accountAgeMs < 30 * 86_400_000;
  const finishOnboarding = () => {
    setWelcomeDismissed(true);
    if (welcomeKey) {
      try {
        localStorage.setItem(welcomeKey, '1');
      } catch {
        // Private mode: the dismissal still applies for this visit.
      }
    }
    // Persist on the account itself; if this fails, the local flag above still
    // hides it on this device.
    void markOnboarded().catch(() => undefined);
  };
  // The tour itself: three tappable steps, then a little celebration.
  const [tourStep, setTourStep] = useState(0);
  const [tourDone, setTourDone] = useState(false);
  const [pickedTemplate, setPickedTemplate] = useState<string | null>(null);
  const tourTemplates = TEMPLATE_LIST.filter((t) => !t.premium).slice(0, 3);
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
      {showOnboarding && (
        <section
          aria-labelledby="welcome-heading"
          className="relative overflow-hidden rounded-xl border border-brand-200 bg-gradient-to-br from-brand-50 via-white to-amber-50 px-4 py-4 shadow-card sm:px-5"
        >
          <Button variant="ghost" size="icon-sm" className="absolute right-2 top-2" aria-label="Dismiss welcome message" onClick={finishOnboarding}>
            <X />
          </Button>

          <div className="flex items-start gap-3 pr-8">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-card">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 id="welcome-heading" className="text-base font-bold text-slate-900 sm:text-lg">
                Welcome to SmartResume{firstName ? `, ${firstName}` : ''}!
              </h2>
              <p className="mt-0.5 max-w-xl text-sm text-slate-600">
                Your free account is ready — cloud backup is on, and Premium templates + Test Sprint are unlocked.
                A 60-second tour, then it’s yours:
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-valuemin={0} aria-valuemax={3} aria-valuenow={tourDone ? 3 : tourStep + 1} aria-label="Tour progress">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-amber-500 transition-all duration-500 ease-out"
                style={{ width: `${tourDone ? 100 : ((tourStep + 1) / 3) * 100}%` }}
              />
            </div>
            <span className="shrink-0 text-xs font-semibold text-brand-700">
              {tourDone ? 'All done!' : `Step ${tourStep + 1} of 3`}
            </span>
          </div>

          {tourDone ? (
            <div key="done" className="animate-hero-pop relative mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-6 text-center">
              <Sparkles aria-hidden className="absolute left-[12%] top-3 size-4 animate-pulse text-amber-400" />
              <Sparkles aria-hidden className="absolute right-[14%] top-5 size-5 animate-pulse text-brand-400 [animation-delay:300ms]" />
              <CheckCircle2 aria-hidden className="mx-auto size-10 text-emerald-600" />
              <p className="mt-2 text-base font-bold text-slate-900">
                You’re all set{firstName ? `, ${firstName}` : ''}!
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                Your dashboard is ready — create, import or kick some tyres in Test Sprint whenever you like.
                This tour won’t show again.
              </p>
              <Button className="mt-4" onClick={finishOnboarding}>
                Let’s go
              </Button>
            </div>
          ) : (
            <>
              <div key={tourStep} className="animate-slide-in mt-4 min-h-36" aria-live="polite">
                {tourStep === 0 && (
                  <div>
                    <p className="font-semibold text-slate-900">
                      1. Pick a starting look <span className="font-normal text-slate-500">(go on — tap one!)</span>
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      40 ATS-safe templates, switchable any time without touching your words. Premium designs are
                      unlocked on your account too.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {tourTemplates.map((template) => (
                        <button
                          key={template.id}
                          type="button"
                          onClick={() => setPickedTemplate(template.id)}
                          aria-pressed={pickedTemplate === template.id}
                          aria-label={`Pick the ${template.name} template`}
                          className={
                            pickedTemplate === template.id
                              ? 'relative w-28 overflow-hidden rounded-lg text-left shadow-pop ring-2 ring-brand-600 ring-offset-2 transition-transform hover:-translate-y-0.5'
                              : 'relative w-28 overflow-hidden rounded-lg text-left opacity-85 shadow-card transition hover:-translate-y-0.5 hover:opacity-100'
                          }
                        >
                          <img src={templateImage(template.id)} alt="" className="h-20 w-full object-cover object-top" loading="lazy" />
                          <span className="block truncate bg-white px-2 py-1 text-[11px] font-medium text-slate-700">{template.name}</span>
                          {pickedTemplate === template.id && (
                            <span aria-hidden className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-brand-600 text-white">
                              <Check className="size-3" />
                            </span>
                          )}
                        </button>
                      ))}
                      <div className="flex w-40 flex-col justify-center gap-1.5">
                        <Button size="sm" onClick={onCreate}>
                          <FilePlus2 /> Create my CV
                        </Button>
                        <span className="text-xs text-slate-400">
                          {pickedTemplate
                            ? `${tourTemplates.find((t) => t.id === pickedTemplate)?.name} it is — great taste.`
                            : 'No rush — you can change designs later.'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {tourStep === 1 && (
                  <div>
                    <p className="font-semibold text-slate-900">2. Already have a CV? Bring it with you</p>
                    <p className="mt-1 text-sm text-slate-600">
                      Drop in a PDF, Word file, photo or LinkedIn export — it’s read on your device, then you can
                      check and tailor it like any other resume.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <div
                        aria-hidden
                        className="flex items-center gap-2 rounded-xl border-2 border-dashed border-brand-300 bg-white/70 px-4 py-3 text-sm font-medium text-brand-700"
                      >
                        <FileUp className="size-5 animate-bounce" /> Drop your CV here
                      </div>
                      <Button asChild size="sm" variant="secondary">
                        <Link to="/import">Import my CV</Link>
                      </Button>
                      <div className="flex gap-1.5">
                        {['PDF', 'Word', 'Photo', 'LinkedIn'].map((kind) => (
                          <Badge key={kind} tone="neutral">{kind}</Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {tourStep === 2 && (
                  <div>
                    <p className="font-semibold text-slate-900">3. Steal the structure, own the story</p>
                    <p className="mt-1 text-sm text-slate-600">
                      50 complete examples show exactly what great looks like — borrow the pattern, then rebuild it
                      with your facts. And your first Test Sprint question is free, no sign-in needed.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {EXAMPLES.slice(0, 6).map((example) => (
                        <Badge key={example.id} tone="brand">{example.role}</Badge>
                      ))}
                      <span className="text-xs text-slate-400">+44 more</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button asChild size="sm">
                        <Link to="/examples">Browse 50 examples</Link>
                      </Button>
                      <Button asChild size="sm" variant="secondary">
                        <Link to="/test-sprint">
                          <GraduationCap /> Try a free Test Sprint question
                        </Link>
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between gap-3">
                {tourStep === 0 ? (
                  <span aria-hidden className="w-20" />
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => setTourStep(tourStep - 1)}>
                    <ChevronLeft /> Back
                  </Button>
                )}
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Tour steps">
                  {['Pick a template', 'Import your CV', 'See examples'].map((label, i) => (
                    <button
                      key={label}
                      type="button"
                      role="tab"
                      aria-selected={tourStep === i}
                      aria-label={`Step ${i + 1}: ${label}`}
                      onClick={() => setTourStep(i)}
                      className={
                        tourStep === i
                          ? 'h-2 w-6 rounded-full bg-brand-600 transition-all'
                          : 'h-2 w-2 rounded-full bg-brand-200 transition-all hover:bg-brand-300'
                      }
                    />
                  ))}
                </div>
                {tourStep < 2 ? (
                  <Button size="sm" onClick={() => setTourStep((s) => s + 1)}>
                    Next <ChevronRight />
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => setTourDone(true)}>
                    Finish tour <Check className="size-4" />
                  </Button>
                )}
              </div>
            </>
          )}
        </section>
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
