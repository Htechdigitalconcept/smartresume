import {
  Book,
  BookOpenText,
  Bookmark,
  Cloud,
  Copy,
  FilePlus2,
  FileUp,
  GraduationCap,
  LayoutTemplate,
  Mail,
  MoreHorizontal,
  Pencil,
  PencilLine,
  ScanSearch,
  Sparkles,
  Target,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ResumeThumbnail } from '@/components/resume/preview';
import { Button } from '@/components/ui/button';
import { Callout, Card, CardBody, CardHeader, EmptyState, PageHeader, Spinner, PremiumBadge } from '@/components/ui/card';
import { useConfirm, usePrompt } from '@/components/ui/confirm';
import { useAuthDialog } from '@/features/auth/auth-dialog';
import { Dropdown, MenuItem, MenuSeparator } from '@/components/ui/overlay';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { useDeletionNote, useSync } from '@/hooks/use-sync';
import { dueFollowUps, jobLabel } from '@/lib/applications';
import type { Resume } from '@/lib/model/schema';
import { deleteResume, duplicateAndSave, listActivity, listJobs, listResumes, saveResume } from '@/lib/storage/repo';
import { TEMPLATE_LIST } from '@/lib/templates/registry';
import { errorMessage, plural, timeAgo } from '@/lib/utils';
import { download, resumeExport } from '../export/export-menu';
import { LandingPage } from '../landing/landing-page';
import { createSample, NewResumeDialog } from './new-resume';
import { WelcomeDashboard } from './welcome-dashboard';
import { UnreadableNotice } from './unreadable-notice';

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
            <PremiumBadge />
          )}
        </span>
        <span className="block text-xs text-slate-500">{children}</span>
      </span>
    </Link>
  );
}

/**
 * The home route (`/`): signed-in users get their welcome dashboard; everyone else gets
 * the landing page. A signed-out visitor who already has work saved on this device gets
 * a "welcome back" strip on the landing page pointing at their workspace (`/dashboard`),
 * so local-first users never lose their way home.
 */
export function HomePage() {
  const sync = useSync();
  const resumes = useStored(['resumes'], listResumes);
  const [creating, setCreating] = useState(false);
  const [sessionWaited, setSessionWaited] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const navigate = useNavigate();
  const signedIn = Boolean(sync.email);
  useDocumentTitle(signedIn ? 'Welcome · SmartResume' : 'Free CV Maker & ATS-Friendly Resume Builder');

  // The stored-session check normally resolves at once; if it ever stalls, stop waiting
  // after a few seconds rather than trapping the visitor on a spinner forever.
  useEffect(() => {
    if (sync.ready || signedIn) return;
    const timer = setTimeout(() => setSessionWaited(true), 3500);
    return () => clearTimeout(timer);
  }, [sync.ready, signedIn]);

  const trySample = async () => {
    const resume = await createSample();
    await navigate(`/resumes/${resume.id}`);
  };

  if (signedIn) {
    return (
      <>
        <WelcomeDashboard onCreate={() => setCreating(true)} onSample={() => void trySample()} />
        <NewResumeDialog open={creating} onOpenChange={setCreating} />
      </>
    );
  }
  // Wait for the stored-session check so signed-in users don't flash the landing page.
  if (sync.enabled && !sync.ready && !sessionWaited) return <Spinner />;
  // A failed sign-in link lands back here signed-out, with the reason in the sync state — say it out loud.
  const showNotice = sync.status === 'error' && sync.message.length > 0 && !noticeDismissed;
  return (
    <>
      {showNotice && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-rose-800">
            <span className="font-semibold">Sign-in didn’t complete.</span> {sync.message}
          </p>
          <Button variant="ghost" size="icon-sm" aria-label="Dismiss sign-in message" onClick={() => setNoticeDismissed(true)}>
            <X />
          </Button>
        </div>
      )}
      <LandingPage onCreate={() => setCreating(true)} onSample={() => void trySample()} returning={resumes.data?.length ?? 0} />
      <NewResumeDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

export function DashboardPage() {
  const resumes = useStored(['resumes'], listResumes);
  const sync = useSync();
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  const trySample = async () => {
    const resume = await createSample();
    await navigate(`/resumes/${resume.id}`);
  };

  const list = resumes.data ?? [];
  useDocumentTitle('Your resumes');
  return (
    <>
      <PageHeader
        title="Your resumes"
        description={
          sync.email
            ? 'Saved on this device and synced to your account.'
            : sync.enabled
              ? 'Saved on this device. Sign in free to back up and sync across devices.'
              : 'Saved privately on this device.'
        }
        actions={
          <>
            <Button asChild>
              <Link to="/import">
                <FileUp /> Import CV
              </Link>
            </Button>
            <Button variant="primary" onClick={() => setCreating(true)}>
              <FilePlus2 /> New resume
            </Button>
          </>
        }
      />

      {resumes.error && <p className="mb-4 text-sm text-rose-600">Could not read saved resumes: {resumes.error.message}</p>}

      <UnreadableNotice />
      <FollowUps />
      <SyncBanner />

      {resumes.loading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Welcome onCreate={() => setCreating(true)} onSample={() => void trySample()} />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-3">
            {list.map((resume) => (
              <ResumeCard key={resume.id} resume={resume} />
            ))}
          </ul>
          <aside className="space-y-4">
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-1">
              <QuickAction to="/match" icon={Target} title="Match a job">
                Compare a job advert with your resume
              </QuickAction>
              <QuickAction to="/letters/new" icon={Mail} title="Cover letter">
                Draft one from your resume
              </QuickAction>
              <QuickAction to="/test-sprint" icon={GraduationCap} premium title="Test Sprint">
                Timed aptitude mocks for screening tests
              </QuickAction>
              <QuickAction to="/templates" icon={LayoutTemplate} title="Templates">
                Change the look any time
              </QuickAction>
              <QuickAction to="/examples" icon={BookOpenText} title="Examples">
                Strong bullets you can adapt
              </QuickAction>
              <QuickAction to="/bullets" icon={Bookmark} title="Bullet Bank">
                Reuse your proven achievement lines
              </QuickAction>
            </div>
            <RecentActivity />
          </aside>
        </div>
      )}
      <NewResumeDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

function FollowUps() {
  const jobs = useStored(['jobs'], listJobs);
  const due = dueFollowUps(jobs.data ?? []);
  const first = due[0];
  if (!first) return null;
  return (
    <Callout
      tone="warning"
      className="mb-4"
      title={due.length === 1 ? 'An application is due a follow-up' : `${due.length} applications are due a follow-up`}
      action={
        <Button asChild size="sm">
          <Link to={`/applications?job=${first.id}`}>See applications</Link>
        </Button>
      }
    >
      {due.slice(0, 3).map(jobLabel).join('; ')}
    </Callout>
  );
}

const SYNC_BANNER_DISMISSED = 'smartresume:sync-banner-dismissed';

/** One-time reminder for signed-out users: signing in backs their work up across devices. */
function SyncBanner() {
  const sync = useSync();
  const auth = useAuthDialog();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(SYNC_BANNER_DISMISSED) === '1';
    } catch {
      return false;
    }
  });
  if (!sync.enabled || sync.email || dismissed) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3">
      <Cloud className="size-5 shrink-0 text-brand-700" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-slate-700">
        <span className="font-semibold">Back up your work.</span> Create a free account (Google or email &amp; password) to sync your CVs,
        letters and tracker across phone and laptop — and unlock Premium templates, Word downloads, hosted AI help and Test Sprint packs.
      </p>
      <Button size="sm" variant="primary" onClick={() => (auth ? auth.openAuth('signup') : navigate('/settings#sync'))}>
        Sign in free
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Dismiss sign-in reminder"
        onClick={() => {
          try {
            localStorage.setItem(SYNC_BANNER_DISMISSED, '1');
          } catch {
            // Private mode: just hide it for this visit.
          }
          setDismissed(true);
        }}
      >
        <X />
      </Button>
    </div>
  );
}

function Welcome({ onCreate, onSample }: { onCreate: () => void; onSample: () => void }) {
  return (
    <div className="space-y-6">
      <EmptyState
        icon={Sparkles}
        title="Build a resume that gets read"
        action={
          <>
            <Button variant="primary" size="lg" onClick={onCreate}>
              <FilePlus2 /> Create a resume
            </Button>
            <Button asChild size="lg">
              <Link to="/import">
                <FileUp /> Import my CV
              </Link>
            </Button>
            <button type="button" onClick={onSample} className="mt-1 w-full text-sm font-medium text-brand-700 underline underline-offset-2">
              Or explore with a sample resume
            </button>
          </>
        }
      >
        ATS-friendly templates, a live preview that matches the PDF exactly, and honest writing help. Free, private, and it works on your phone.
      </EmptyState>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <QuickAction to="/templates" icon={LayoutTemplate} title={`${TEMPLATE_LIST.length} clean templates`}>
          Single-column layouts that screening software can read
        </QuickAction>
        <QuickAction to="/match" icon={Target} title="Tailor to each job">
          See missing keywords and requirements
        </QuickAction>
        <QuickAction to="/settings" icon={Sparkles} title="Optional AI">
          Bring your own key, or run AI free on your computer
        </QuickAction>
        <QuickAction to="/examples" icon={BookOpenText} title="Example resumes">
          See strong bullets and summaries by role
        </QuickAction>
        <QuickAction to="/bullets" icon={Bookmark} title="Bullet Bank">
          Keep proven achievement lines ready to reuse
        </QuickAction>
        <QuickAction to="/guide" icon={Book} title="User guide">
          Every feature, explained step by step
        </QuickAction>
      </div>
    </div>
  );
}

function ResumeCard({ resume }: { resume: Resume }) {
  const premiumGate = usePremiumGate({ message: 'Word (.docx) downloads are Premium — free with a free sign-in while Premium launches. PDF downloads stay free.' });
  const confirm = useConfirm();
  const prompt = usePrompt();
  const navigate = useNavigate();
  const deletionNote = useDeletionNote();

  const rename = async () => {
    const name = await prompt({ title: 'Rename resume', label: 'Name', initial: resume.name });
    if (name) await saveResume({ ...resume, name });
  };
  const duplicate = async () => {
    const copy = await duplicateAndSave(resume.id);
    toast.success(`Created “${copy.name}”`);
  };
  const remove = async () => {
    if (await confirm({ title: `Delete “${resume.name}”?`, description: `This removes the resume and its version history from this device.${deletionNote}`, confirmLabel: 'Delete', danger: true })) {
      await deleteResume(resume.id);
      toast.success('Resume deleted');
    }
  };
  const save = async (format: 'pdf' | 'docx') => {
    if (format === 'docx' && premiumGate(true)) return;
    try {
      await download(resumeExport(resume), format);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <li className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card transition hover:shadow-pop">
      <Link to={`/resumes/${resume.id}`} className="block border-b border-slate-100 bg-slate-100 p-2.5 sm:p-4" aria-label={`Edit ${resume.name}`}>
        <ResumeThumbnail resume={resume} className="rounded-sm shadow-card" />
      </Link>
      <div className="flex items-start gap-1 p-2.5 sm:p-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{resume.name}</h2>
          <p className="text-xs text-slate-500">Edited {timeAgo(resume.updatedAt)}</p>
        </div>
        <Dropdown
          trigger={
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${resume.name}`}>
              <MoreHorizontal />
            </Button>
          }
        >
          <MenuItem onSelect={() => void navigate(`/resumes/${resume.id}`)}>
            <PencilLine /> Edit
          </MenuItem>
          <MenuItem onSelect={() => void navigate(`/resumes/${resume.id}/check`)}>
            <ScanSearch /> Check
          </MenuItem>
          <MenuItem onSelect={() => void rename()}>
            <Pencil /> Rename
          </MenuItem>
          <MenuItem onSelect={() => void duplicate()}>
            <Copy /> Duplicate
          </MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => void save('pdf')}>Download PDF</MenuItem>
          <MenuItem onSelect={() => void save('docx')}>Download Word <PremiumBadge /></MenuItem>
          <MenuSeparator />
          <MenuItem danger onSelect={() => void remove()}>
            <Trash2 /> Delete
          </MenuItem>
        </Dropdown>
      </div>
    </li>
  );
}

function RecentActivity() {
  const activity = useStored(['activity'], () => listActivity(8));
  return (
    <Card>
      <CardHeader title="Recent activity" description={activity.data ? plural(activity.data.length, 'recent item') : undefined} />
      <CardBody>
        {!activity.data?.length ? (
          <p className="text-sm text-slate-500">Nothing yet.</p>
        ) : (
          <ol className="space-y-3">
            {activity.data.map((entry) => (
              <li key={entry.id} className="text-[13px]">
                <p className="text-slate-700">{entry.message}</p>
                <p className="text-xs text-slate-400">{timeAgo(entry.at)}</p>
              </li>
            ))}
          </ol>
        )}
      </CardBody>
    </Card>
  );
}
