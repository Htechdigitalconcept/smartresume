import { BellRing, BookmarkPlus, BriefcaseBusiness, Calculator, Check, ChevronDown, Copy, Download, ExternalLink, GripVertical, LayoutGrid, List, Mail, MessageCircleQuestion, Package, Plus, Target, Trash2, Users } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, EmptyState, PageHeader, Spinner, type Tone } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input, Select, Textarea, TextField } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { useStored } from '@/hooks/use-stored';
import { useDeletionNote } from '@/hooks/use-sync';
import {
  addContact,
  addDays,
  BOARD_LABELS,
  closingSoon,
  contactLabel,
  contactsForJob,
  daysUntil,
  dueFollowUps,
  followUpDue,
  FOLLOW_UP_DAYS,
  formatDay,
  groupJobsByStatus,
  jobLabel,
  jobsForContact,
  localDate,
  moveTo,
  parseSalaryAmount,
  removeContact,
  STATUS_LABELS,
  toggleContact as toggleJobContact,
  trackerStats,
  updateContact,
  withoutContact,
} from '@/lib/applications';
import { createJob } from '@/lib/model/factory';
import { APPLICATION_STATUSES, type ApplicationStatus, type CoverLetter, type JobPosting, type Resume } from '@/lib/model/schema';
import { deleteJob, getJob, getResume, getVersion, listJobs, listLetters, listResumes, logActivity, saveJob, saveVersion } from '@/lib/storage/repo';
import { loadPreferences, savePreferences, type Contact } from '@/lib/storage/settings';
import { dueForShareNudge, recordShareNudge, shareInvite } from '@/lib/analytics/install';
import { cn, errorMessage, safeWebUrl } from '@/lib/utils';
import { download, resumeExport } from '../export/export-menu';
import { downloadApplyKit } from './apply-kit';
import { MessageDialog } from './message-dialog';

const TONES: Record<ApplicationStatus, Tone> = { saved: 'neutral', applied: 'brand', interview: 'amber', offer: 'green', closed: 'neutral' };

interface Library {
  resumes: Resume[];
  letters: CoverLetter[];
}

export function ApplicationsPage() {
  useDocumentTitle('Applications');
  const jobs = useStored(['jobs'], listJobs);
  const resumes = useStored(['resumes'], listResumes);
  const letters = useStored(['letters'], listLetters);
  const preferences = useStored(['settings'], loadPreferences);
  // Resumes and letters can be large and are only needed inside an expanded
  // card (or when a stage move picks a default to send), so they load in the
  // background instead of holding the whole tracker behind a spinner. Moves
  // and sent-version snapshots fall back to reading from storage directly.
  const library = useMemo<Library>(
    () => ({ resumes: resumes.data ?? [], letters: letters.data ?? [] }),
    [resumes.data, letters.data],
  );
  if (jobs.loading || preferences.loading) return <Spinner />;
  return (
    <Tracker
      jobs={jobs.data ?? []}
      library={library}
      contacts={preferences.data?.contacts ?? []}
      onContactsChange={async (next) => {
        try {
          const current = await loadPreferences();
          await savePreferences({ ...current, contacts: next });
        } catch (error) {
          toast.error(errorMessage(error));
        }
      }}
    />
  );
}

/** Saves only what changed onto the latest copy, keeping a copy of the resume that was sent. */
async function changeJob(id: string, change: (job: JobPosting) => JobPosting, library: Library) {
  const current = await getJob(id);
  if (!current) return;
  const next = change(current);
  const sent =
    library.resumes.find((r) => r.id === next.resumeId) ??
    (next.resumeId ? await getResume(next.resumeId) : undefined);
  const newlySent = next.status !== 'saved' && sent && (current.status === 'saved' || current.resumeId !== next.resumeId);
  if (newlySent) next.sentVersionId = (await saveVersion(sent, 'manual', `Sent to ${next.company || next.title || 'an employer'}`)).id;
  else if (next.status === 'saved' || !next.resumeId) next.sentVersionId = '';
  await saveJob(next);
}

/** The one-click saver for job pages, pointed back at this copy of the app. */
/**
 * Chrome Web Store listing for the Job Saver extension. Paste the listing URL
 * here once published (see extension/STORE.md) and the save dialog switches
 * from the manual .zip install to true one-click "Add to Chrome". Empty until then.
 */
const EXTENSION_STORE_URL = '';

function bookmarkletCode(): string {
  const base = `${window.location.origin}/applications`;
  return (
    `javascript:(()=>{const m=(s)=>document.querySelector(s)?.content||'';` +
    `const title=(m('meta[property="og:title"]')||document.title).slice(0,140);` +
    `const sel=window.getSelection()?.toString()||'';` +
    `const desc=(sel||m('meta[name="description"]')||m('meta[property="og:description"]')).slice(0,6000);` +
    `window.open('${base}?save=1&title='+encodeURIComponent(title)+'&url='+encodeURIComponent(location.href)+'&description='+encodeURIComponent(desc),'_blank');})()`
  );
}

function Tracker({
  jobs,
  library,
  contacts,
  onContactsChange,
}: {
  jobs: JobPosting[];
  library: Library;
  contacts: Contact[];
  onContactsChange: (next: Contact[]) => Promise<void>;
}) {
  const [params, setParams] = useSearchParams();
  const focus = params.get('job') ?? '';
  const [filter, setFilter] = useState<ApplicationStatus | 'all' | 'closing'>('all');
  const [search, setSearch] = useState('');
  const [section, setSection] = useState<'jobs' | 'contacts'>('jobs');
  const [view, setView] = useState<'list' | 'board'>(() => {
    try {
      return localStorage.getItem('smartresume-tracker-view') === 'board' ? 'board' : 'list';
    } catch {
      return 'list';
    }
  });
  const changeView = (next: 'list' | 'board') => {
    setView(next);
    try {
      localStorage.setItem('smartresume-tracker-view', next);
    } catch {
      // storage unavailable (private mode) — the toggle still works for this visit
    }
  };
  // ?save=1&title=…&url=…&description=… arrives from the bookmarklet on a job page.
  const [prefill] = useState(() =>
    params.get('save')
      ? {
          title: params.get('title') ?? '',
          company: '',
          url: params.get('url') ?? '',
          description: (params.get('description') ?? '').slice(0, 8000),
        }
      : undefined,
  );
  const [adding, setAdding] = useState(Boolean(prefill));
  const [savingHelp, setSavingHelp] = useState(false);
  useEffect(() => {
    if (params.get('save')) setParams(new URLSearchParams(), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const due = useMemo(() => dueFollowUps(jobs), [jobs]);
  const counts = useMemo(() => {
    const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
    let closing = 0;
    for (const job of jobs) {
      byStatus[job.status] += 1;
      if (closingSoon(job)) closing += 1;
    }
    return { byStatus, closing };
  }, [jobs]);
  const stats = useMemo(() => trackerStats(jobs), [jobs]);
  const shown = useMemo(() => {
    const tokens = search.toLowerCase().split(/\s+/).filter(Boolean);
    const next = jobs.filter((j) => {
      if (filter === 'closing' ? !closingSoon(j) : filter !== 'all' && j.status !== filter) return false;
      if (!tokens.length) return true;
      const haystack = `${j.title} ${j.company}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
    // The job linked to comes first; in "Closes soon", sort earliest deadline first.
    if (filter === 'closing') next.sort((a, b) => a.closingOn.localeCompare(b.closingOn));
    else next.sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
    return next;
  }, [jobs, filter, focus, search]);
  const closingCount = counts.closing;

  // Stable callbacks (and memoized cards below) so unrelated state changes —
  // filtering, dragging over a board column — don't re-render every card.
  const run = useCallback(
    (id: string, change: (job: JobPosting) => JobPosting) =>
      changeJob(id, change, library).catch((e: unknown) => toast.error(errorMessage(e))),
    [library],
  );
  const toggleContactForJob = useCallback(
    (jobId: string, contactId: string) => run(jobId, (j) => toggleJobContact(j, contactId)),
    [run],
  );
  const moveJob = useCallback(
    async (job: JobPosting, status: ApplicationStatus) => {
      // The library may still be loading in the background; fall back to a
      // direct read so the default resume/letter picks behave as before.
      const resumes = library.resumes.length ? library.resumes : await listResumes().catch(() => []);
      const letters = library.letters.length ? library.letters : await listLetters().catch(() => []);
      await run(job.id, (j) => moveTo(j, status, resumes, letters));
      // The happiest moment in the tracker: an offer. Once a week at most, ask for a share.
      if (status === 'offer' && job.status !== 'offer' && (await dueForShareNudge())) {
        await recordShareNudge();
        toast.success('Congratulations on the offer! Know someone still searching? Share SmartResume with them.', {
          duration: 7000,
          action: {
            label: 'Share',
            onClick: () => void shareInvite().then((r) => r === 'copied' && toast.success('Share link copied — paste it anywhere.')),
          },
        });
      }
    },
    [library, run],
  );
  const deleteContact = async (contact: Contact) => {
    await onContactsChange(removeContact(contacts, contact.id));
    for (const job of jobsForContact(contact.id, jobs)) run(job.id, (j) => withoutContact(j, contact.id));
    toast.success('Contact deleted.');
  };

  return (
    <>
      <PageHeader
        title="Applications"
        description="Where you’ve applied, what you sent and when to follow up."
        actions={
          <>
            <Button variant="secondary" onClick={() => setSavingHelp(true)}>
              <BookmarkPlus /> Save from web
            </Button>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus /> Add application
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Applications or contacts">
        <TrackerTab active={section === 'jobs'} onClick={() => setSection('jobs')}>
          <BriefcaseBusiness className="size-4" aria-hidden /> Applications ({jobs.length})
        </TrackerTab>
        <TrackerTab active={section === 'contacts'} onClick={() => setSection('contacts')}>
          <Users className="size-4" aria-hidden /> Contacts ({contacts.length})
        </TrackerTab>
      </div>

      {section === 'contacts' ? (
        <ContactsManager contacts={contacts} jobs={jobs} onChange={onContactsChange} onDelete={(c) => void deleteContact(c)} />
      ) : (
        <>
      {due.length > 0 && (
        <Card className="mb-4 border-amber-200">
          <CardBody className="space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <BellRing className="size-4" aria-hidden /> Time to follow up
            </h2>
            <ul className="space-y-2">
              {due.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="mr-auto">
                    {jobLabel(job)} <span className="text-slate-500">· due {formatDay(job.followUpOn)}</span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => void run(job.id, (j) => ({ ...j, followUpOn: '' }))}>
                    Done
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void run(job.id, (j) => ({ ...j, followUpOn: addDays(localDate(), FOLLOW_UP_DAYS) }))}>
                    Remind me in a week
                  </Button>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      {jobs.length > 0 && (
        <Card className="mb-4">
          <CardBody>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              {[
                { label: 'Applied', value: `${stats.applied}` },
                { label: 'Reached interview', value: `${stats.interviews} (${stats.interviewRate}%)` },
                { label: 'Offers', value: `${stats.offers}` },
                ...(stats.avgWaitDays !== null ? [{ label: 'Waiting on reply', value: `avg ${stats.avgWaitDays}d` }] : []),
                ...(stats.overdueFollowUps > 0 ? [{ label: 'Follow-ups overdue', value: `${stats.overdueFollowUps}` }] : []),
                ...(stats.topOffer ? [{ label: 'Highest offer', value: stats.topOffer.raw }] : []),
              ].map((tile) => (
                <div key={tile.label} className="min-w-0">
                  <p className="truncate text-lg leading-tight font-bold text-slate-900" title={tile.value}>
                    {tile.value}
                  </p>
                  <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">{tile.label}</p>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {jobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="No applications yet"
          action={
            <>
              <Button variant="primary" onClick={() => setAdding(true)}>
                <Plus /> Add application
              </Button>
              <Button asChild>
                <Link to="/match">
                  <Target /> Match a job advert
                </Link>
              </Button>
            </>
          }
        >
          Jobs you save on the Job match page appear here too.
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Tracker view" className="flex gap-1.5">
              <ViewToggle active={view === 'list'} onClick={() => changeView('list')}>
                <List className="size-4" aria-hidden /> List
              </ViewToggle>
              <ViewToggle active={view === 'board'} onClick={() => changeView('board')}>
                <LayoutGrid className="size-4" aria-hidden /> Board
              </ViewToggle>
            </div>
            {view === 'board' && (
              <p className="text-[13px] text-slate-500">
                <span className="hidden md:inline">Drag cards between columns — or use the stage menu on each card.</span>
                <span className="md:hidden">Use the stage menu on each card to move it.</span>
              </p>
            )}
          </div>
          {view === 'board' ? (
            <JobBoard jobs={jobs} library={library} contacts={contacts} run={run} moveJob={moveJob} onToggleContact={toggleContactForJob} />
          ) : (
            <>
          <div className="mb-3 sm:max-w-xs">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by job title or company…"
              aria-label="Search applications"
            />
          </div>
          <div role="group" aria-label="Show" className="mb-3 flex flex-wrap gap-1.5">
            {(['all', ...APPLICATION_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filter === status}
                onClick={() => setFilter(status)}
                className={`rounded-full border px-3 py-1 text-[13px] ${filter === status ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
              >
                {status === 'all' ? 'All' : STATUS_LABELS[status]} {status === 'all' ? jobs.length : counts.byStatus[status]}
              </button>
            ))}
            {closingCount > 0 && (
              <button
                type="button"
                aria-pressed={filter === 'closing'}
                onClick={() => setFilter('closing')}
                className={`rounded-full border px-3 py-1 text-[13px] ${filter === 'closing' ? 'border-amber-500 bg-amber-50 text-amber-900' : 'border-amber-300 text-amber-800 hover:bg-amber-50'}`}
              >
                Closes soon {closingCount}
              </button>
            )}
          </div>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {shown.map((job) => (
              <li key={job.id}>
                <Application job={job} library={library} startOpen={job.id === focus} run={run} contacts={contacts} onToggleContact={toggleContactForJob} />
              </li>
            ))}
          </ul>
          {!shown.length && (
            <p className="text-sm text-slate-500">
              {search.trim() ? 'No applications match your search.' : 'Nothing at this stage.'}
            </p>
          )}
            </>
          )}
        </>
      )}
        </>
      )}
      <AddDialog open={adding} onOpenChange={setAdding} library={library} initial={prefill} />
      <SaveFromWebDialog open={savingHelp} onOpenChange={setSavingHelp} />
    </>
  );
}

function SaveFromWebDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  const code = open ? bookmarkletCode() : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy did not work — long-press the button below instead.');
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Save jobs in one click">
      <div className="space-y-4 text-sm text-slate-600">
        <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
          <p className="text-base font-semibold text-slate-900">Easiest: the Job Saver extension</p>
          <p className="mt-1">
            One click on the SmartResume toolbar icon saves the job you're viewing — title, link and advert text filled in.
          </p>
          {EXTENSION_STORE_URL ? (
            <a
              href={EXTENSION_STORE_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700"
            >
              <Download className="size-4" aria-hidden /> Add to Chrome — one click
            </a>
          ) : (
            <>
              <a
                href="/smartresume-job-saver.zip"
                download
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700"
              >
                <Download className="size-4" aria-hidden /> Download extension (.zip)
              </a>
              <ol className="mt-3 list-decimal space-y-1 pl-5">
                <li>Unzip the download.</li>
                <li>
                  Open <span className="font-medium text-slate-800">chrome://extensions</span> and switch on{' '}
                  <span className="font-medium text-slate-800">Developer mode</span> (top right).
                </li>
                <li>
                  Click <span className="font-medium text-slate-800">Load unpacked</span> and choose the unzipped folder.
                </li>
                <li>Pin the SmartResume icon to your toolbar.</li>
              </ol>
              <p className="mt-2 text-[13px] text-slate-500">For Chrome, Edge and Brave. One-click store install is on its way.</p>
            </>
          )}
        </div>
        <div>
          <p className="font-medium text-slate-800">Or use the bookmarklet — no install</p>
          <p className="mt-1">
            Drag the button below to your bookmarks bar. Then, on any job advert page, click it and the job opens here ready to
            save — title, link and advert text filled in.
          </p>
        <div className="flex flex-wrap items-center gap-2">
          <a
            ref={(el) => {
              // Set imperatively: React blocks javascript: hrefs in JSX.
              if (el) el.setAttribute('href', code);
            }}
            href="#save-job"
            onClick={(e) => e.preventDefault()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <BookmarkPlus className="size-4" aria-hidden /> Save job to SmartCV
          </a>
          <Button size="sm" variant="secondary" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy code'}
          </Button>
        </div>
        <p className="text-[13px] text-slate-500">
          Tip: select the job description text before clicking — the saver uses your selection when the page hides its text from
          scripts. No store approval needed either way.
        </p>
        </div>
      </div>
    </Dialog>
  );
}

/** Keeps what is being typed locally and saves it when the field is left. */
function useDraft(value: string, commit: (next: string) => void) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    // Changed elsewhere, for example by sync.
    setSeen(value);
    setDraft(value);
  }
  const latest = useRef({ draft, value, commit });
  useEffect(() => {
    latest.current = { draft, value, commit };
  });
  const flush = () => {
    const { draft, value, commit } = latest.current;
    if (draft !== value) commit(draft);
  };
  useEffect(() => () => flush(), []);
  return { value: draft, onChange: (next: string) => setDraft(next), onBlur: flush };
}

function SavedInput({ value, commit, ...props }: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'onBlur'> & { value: string; commit: (next: string) => void }) {
  const draft = useDraft(value, commit);
  return <Input {...props} value={draft.value} onChange={(e) => draft.onChange(e.target.value)} onBlur={draft.onBlur} />;
}

function SavedTextarea({ value, commit, ...props }: Omit<ComponentProps<typeof Textarea>, 'value' | 'onChange' | 'onBlur'> & { value: string; commit: (next: string) => void }) {
  const draft = useDraft(value, commit);
  return <Textarea {...props} value={draft.value} onChange={(e) => draft.onChange(e.target.value)} onBlur={draft.onBlur} />;
}

const Application = memo(function Application({
  job,
  library,
  startOpen,
  narrow = false,
  run,
  contacts,
  onToggleContact,
}: {
  job: JobPosting;
  library: Library;
  startOpen: boolean;
  /** Board columns are narrow at every viewport: stack the Details fields in one column. */
  narrow?: boolean;
  run: (id: string, change: (job: JobPosting) => JobPosting) => Promise<unknown>;
  contacts: Contact[];
  onToggleContact: (jobId: string, contactId: string) => void;
}) {
  const [open, setOpen] = useState(startOpen);
  const [messaging, setMessaging] = useState(false);
  const [kitBusy, setKitBusy] = useState(false);
  const confirm = useConfirm();
  const deletionNote = useDeletionNote();
  const version = useStored(['versions'], async () => (job.sentVersionId ? await getVersion(job.sentVersionId) : undefined), [job.sentVersionId]);
  const patch = (values: Partial<JobPosting>) => void run(job.id, (j) => ({ ...j, ...values }));
  const resume = library.resumes.find((r) => r.id === job.resumeId);
  const letter = library.letters.find((l) => l.id === job.letterId);
  const sent = version.data;
  const linked = contactsForJob(job, contacts);
  const offeredAmount = parseSalaryAmount(job.offeredSalary);

  const summary = [
    job.appliedOn && `Applied ${formatDay(job.appliedOn)}`,
    job.followUpOn && `follow up ${formatDay(job.followUpOn)}`,
    job.status !== 'saved' && resume && `sent “${resume.name}”`,
    job.status !== 'saved' && letter && 'with a letter',
    job.offeredSalary && `offered ${job.offeredSalary}`,
    linked.length > 0 && `with ${linked.map((c) => c.name || 'a contact').join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const remove = async () => {
    const description = `The job advert, notes and interview prep are deleted. This cannot be undone.${deletionNote}`;
    if (await confirm({ title: 'Delete this application?', description, confirmLabel: 'Delete', danger: true })) await deleteJob(job.id);
  };

  return (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-start gap-2">
          <div className="mr-auto min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">{job.title || 'Untitled job'}</h3>
            <p className="truncate text-[13px] text-slate-500">{job.company || 'No company given'}</p>
          </div>
          {closingSoon(job) && (
            <Badge tone="amber">{daysUntil(job.closingOn) === 0 ? 'Closes today' : `Closes in ${daysUntil(job.closingOn)}d`}</Badge>
          )}
          {followUpDue(job) && <Badge tone="amber">Follow up</Badge>}
          <Badge tone={TONES[job.status]}>{STATUS_LABELS[job.status]}</Badge>
        </div>
        {summary && <p className="text-xs text-slate-500">{summary}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label={`Stage of ${jobLabel(job)}`}
            className="w-auto"
            value={job.status}
            onChange={(e) => void run(job.id, (j) => moveTo(j, e.target.value as ApplicationStatus, library.resumes, library.letters))}
          >
            {APPLICATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
            <ChevronDown className={open ? '' : '-rotate-90'} /> Details
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMessaging(true)}>
            <Mail /> Draft message
          </Button>
          <Button
            size="sm"
            variant="ghost"
            loading={kitBusy}
            disabled={!resume}
            title={resume ? 'CV + cover letter + checklist as one ZIP' : 'Choose the resume to send first (in Details)'}
            onClick={() => {
              if (!resume) return;
              setKitBusy(true);
              downloadApplyKit(job, resume, letter)
                .then(async (file) => {
                  await logActivity('export', `Downloaded apply kit for ${jobLabel(job)}`, resume.id);
                  toast.success(`Apply kit downloaded: ${file}`);
                })
                .catch((e: unknown) => toast.error(errorMessage(e)))
                .finally(() => setKitBusy(false));
            }}
          >
            <Package /> Apply kit
          </Button>
          {safeWebUrl(job.url) && (
            <Button asChild size="sm" variant="ghost">
              <a href={safeWebUrl(job.url)} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open advert
              </a>
            </Button>
          )}
          {offeredAmount !== null && (
            <Button asChild size="sm" variant="ghost">
              <Link to={`/paye?gross=${offeredAmount}`}>
                <Calculator /> Take-home check
              </Link>
            </Button>
          )}
          {job.status !== 'closed' && (
            <Button asChild size="sm" variant="ghost" className="ml-auto">
              <Link to={`/interview/${job.id}`}>
                <MessageCircleQuestion /> Interview prep
              </Link>
            </Button>
          )}
        </div>

        {messaging && (
          <MessageDialog
            job={job}
            resume={resume}
            initialKind={job.status === 'interview' ? 'thank-you' : job.status === 'saved' ? 'apply' : 'follow-up'}
            onClose={() => setMessaging(false)}
          />
        )}

        {open && (
          <div className={cn('grid grid-cols-1 gap-3 border-t border-slate-100 pt-3', !narrow && 'sm:grid-cols-2')}>
            <Field label="Job title">{(a11y) => <SavedInput {...a11y} value={job.title} commit={(title) => patch({ title })} />}</Field>
            <Field label="Company">{(a11y) => <SavedInput {...a11y} value={job.company} commit={(company) => patch({ company })} />}</Field>
            <Field label="Applied on">{(a11y) => <Input {...a11y} type="date" value={job.appliedOn} onChange={(e) => patch({ appliedOn: e.target.value })} />}</Field>
            <Field label="Follow up on">{(a11y) => <Input {...a11y} type="date" value={job.followUpOn} onChange={(e) => patch({ followUpOn: e.target.value })} />}</Field>
            <Field label="Closing date">{(a11y) => <Input {...a11y} type="date" value={job.closingOn} onChange={(e) => patch({ closingOn: e.target.value })} />}</Field>
            <Field label="Application URL">
              {(a11y) => <SavedInput {...a11y} type="url" value={job.url} commit={(url) => patch({ url })} placeholder="https://…" />}
            </Field>
            <Field label="Advertised pay">
              {(a11y) => <SavedInput {...a11y} value={job.advertisedSalary} commit={(advertisedSalary) => patch({ advertisedSalary })} placeholder="e.g. ₦300k–400k/month" />}
            </Field>
            <Field label="Your expected pay">
              {(a11y) => <SavedInput {...a11y} value={job.expectedSalary} commit={(expectedSalary) => patch({ expectedSalary })} placeholder="e.g. ₦450k/month" />}
            </Field>
            <Field label="Offered pay">
              {(a11y) => <SavedInput {...a11y} value={job.offeredSalary} commit={(offeredSalary) => patch({ offeredSalary })} placeholder="e.g. ₦400k/month" />}
            </Field>
            <Field label="Resume sent">
              {(a11y) => (
                <Select {...a11y} value={resume?.id ?? ''} onChange={(e) => patch({ resumeId: e.target.value })}>
                  <option value="">{job.resumeId && !resume ? 'A resume since deleted' : 'Not recorded'}</option>
                  {library.resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Cover letter sent">
              {(a11y) => (
                <Select {...a11y} value={letter?.id ?? ''} onChange={(e) => patch({ letterId: e.target.value })}>
                  <option value="">None</option>
                  {library.letters.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field
              label="Contacts"
              className={narrow ? undefined : 'sm:col-span-2'}
              hint={contacts.length ? undefined : 'Add people in the Contacts tab first, then link them here.'}
            >
              {(a11y) => (
                <div {...a11y} className="flex flex-wrap gap-1.5">
                  {contacts.map((c) => {
                    const active = job.contactIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleContact(job.id, c.id)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
                        )}
                      >
                        {active && <Check className="size-3.5" aria-hidden />}
                        {contactLabel(c)}
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>
            <Field label="Notes" className={narrow ? undefined : 'sm:col-span-2'}>
              {(a11y) => <SavedTextarea {...a11y} rows={3} value={job.notes} commit={(notes) => patch({ notes })} placeholder="e.g. Spoke to Mrs Bello; interview at the Ikeja office" />}
            </Field>
            {sent && (
              <Callout tone="info" className={narrow ? undefined : 'sm:col-span-2'}>
                <p>A copy of the resume was saved on {formatDay(localDate(new Date(sent.createdAt)))}, so you can see what you sent even if you edit it later.</p>
                <Button size="sm" variant="secondary" className="mt-1" onClick={() => void download(resumeExport(sent.data), 'pdf').catch((e: unknown) => toast.error(errorMessage(e)))}>
                  <Download /> Download that copy
                </Button>
              </Callout>
            )}
            <div className={cn('flex flex-wrap gap-2', !narrow && 'sm:col-span-2')}>
              <Button asChild size="sm">
                <Link to={`/match?job=${job.id}${resume ? `&resume=${resume.id}` : ''}`}>
                  <Target /> Job advert and match
                </Link>
              </Button>
              {letter && (
                <Button asChild size="sm" variant="ghost">
                  <Link to={`/letters/${letter.id}`}>Open the letter</Link>
                </Button>
              )}
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => void remove()}>
                <Trash2 /> Delete
              </Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
});

const blank = { title: '', company: '', description: '', url: '', closingOn: '', advertisedSalary: '', status: 'applied' as ApplicationStatus };

function AddDialog({
  open,
  onOpenChange,
  library,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  library: Library;
  initial?: Partial<typeof blank>;
}) {
  const [form, setForm] = useState(() => (initial ? { ...blank, ...initial, status: 'saved' as ApplicationStatus } : blank));
  const set = (values: Partial<typeof blank>) => setForm((f) => ({ ...f, ...values }));

  const add = async () => {
    try {
      const { status, ...details } = form;
      const job = await saveJob(createJob(details));
      await changeJob(job.id, (j) => moveTo(j, status, library.resumes, library.letters), library);
      setForm(blank);
      onOpenChange(false);
      toast.success('Application added');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Add an application">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <TextField label="Job title" value={form.title} onValue={(title) => set({ title })} placeholder="e.g. Accounts Officer" />
        <TextField label="Company" value={form.company} onValue={(company) => set({ company })} placeholder="e.g. Acme Nigeria Ltd" />
        <Field label="Stage">
          {(a11y) => (
            <Select {...a11y} value={form.status} onChange={(e) => set({ status: e.target.value as ApplicationStatus })}>
              {APPLICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label="Closing date (optional)" type="date" value={form.closingOn} onValue={(closingOn) => set({ closingOn })} />
          <TextField label="Application URL (optional)" type="url" value={form.url} onValue={(url) => set({ url })} placeholder="https://…" />
          <TextField label="Advertised pay (optional)" value={form.advertisedSalary} onValue={(advertisedSalary) => set({ advertisedSalary })} placeholder="e.g. ₦300k–400k/month" />
        </div>
        <Field label="Job advert (optional)" hint="Needed for matching and interview prep.">
          {(a11y) => <Textarea {...a11y} rows={4} value={form.description} onChange={(e) => set({ description: e.target.value })} />}
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={!form.title.trim() && !form.company.trim()}>
            Add
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function TrackerTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
      )}
    >
      {children}
    </button>
  );
}

function ViewToggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium whitespace-nowrap transition-colors',
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700',
      )}
    >
      {children}
    </button>
  );
}

function JobBoard({
  jobs,
  library,
  contacts,
  run,
  moveJob,
  onToggleContact,
}: {
  jobs: JobPosting[];
  library: Library;
  contacts: Contact[];
  run: (id: string, change: (job: JobPosting) => JobPosting) => Promise<unknown>;
  moveJob: (job: JobPosting, status: ApplicationStatus) => Promise<unknown>;
  onToggleContact: (jobId: string, contactId: string) => void;
}) {
  const groups = useMemo(() => groupJobsByStatus(jobs), [jobs]);
  const [dragId, setDragId] = useState('');
  const [over, setOver] = useState<ApplicationStatus | null>(null);
  const [expandedId, setExpandedId] = useState('');
  // Stable handlers so memoized cards don't re-render while dragging over columns.
  const handleExpand = useCallback((id: string) => setExpandedId(id), []);
  const handleDragStart = useCallback((id: string) => setDragId(id), []);
  const handleDragEnd = useCallback(() => {
    setOver(null);
    setDragId('');
  }, []);

  const drop = (status: ApplicationStatus) => {
    const job = jobs.find((j) => j.id === dragId);
    if (job && job.status !== status) void moveJob(job, status);
    setOver(null);
    setDragId('');
  };

  return (
    // Phones stack the stages vertically (empty ones hidden) — sideways
    // scrolling five columns and touch-dragging between them work badly.
    // From md up it is the classic horizontal Kanban with drag-and-drop.
    <div className="flex flex-col gap-3 pb-2 md:flex-row md:items-start md:gap-3 md:overflow-x-auto">
      {APPLICATION_STATUSES.map((status) => (
        <section
          key={status}
          aria-label={BOARD_LABELS[status]}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setOver(status);
          }}
          onDragLeave={() => setOver((o) => (o === status ? null : o))}
          onDrop={(e) => {
            e.preventDefault();
            drop(status);
          }}
          className={cn(
            'w-full rounded-xl border border-slate-200 bg-slate-50 p-2 transition-colors md:w-[290px] md:shrink-0',
            groups[status].length === 0 && 'hidden md:block',
            over === status && 'border-brand-500 bg-brand-50',
          )}
        >
          <header className="flex items-center justify-between px-1 py-1">
            <h3 className="text-[13px] font-semibold text-slate-800">{BOARD_LABELS[status]}</h3>
            <Badge tone={TONES[status]}>{groups[status].length}</Badge>
          </header>
          <ul className="space-y-2">
            {groups[status].map((job) =>
              expandedId === job.id ? (
                <li key={job.id}>
                  <Application job={job} library={library} startOpen narrow run={run} contacts={contacts} onToggleContact={onToggleContact} />
                </li>
              ) : (
                <li key={job.id}>
                  <BoardCard
                    job={job}
                    contacts={contacts}
                    onMove={moveJob}
                    onExpand={handleExpand}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                </li>
              ),
            )}
            {groups[status].length === 0 && <li className="px-1 py-3 text-center text-xs text-slate-400">No jobs here</li>}
          </ul>
        </section>
      ))}
    </div>
  );
}

const BoardCard = memo(function BoardCard({
  job,
  contacts,
  onMove,
  onExpand,
  onDragStart,
  onDragEnd,
}: {
  job: JobPosting;
  contacts: Contact[];
  onMove: (job: JobPosting, status: ApplicationStatus) => void;
  onExpand: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
}) {
  const linked = contactsForJob(job, contacts);
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', job.id);
        e.dataTransfer.effectAllowed = 'move';
        onDragStart(job.id);
      }}
      onDragEnd={onDragEnd}
      className="cursor-grab rounded-lg border border-slate-200 bg-white p-3 shadow-card active:cursor-grabbing"
    >
      <div className="flex items-start gap-1.5">
        <GripVertical className="mt-0.5 size-4 shrink-0 text-slate-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold text-slate-900">{job.title || 'Untitled job'}</h4>
          <p className="truncate text-[13px] text-slate-500">{job.company || 'No company given'}</p>
        </div>
        {safeWebUrl(job.url) && (
          <a
            href={safeWebUrl(job.url)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open advert for ${jobLabel(job)}`}
            className="shrink-0 text-slate-400 hover:text-brand-700"
          >
            <ExternalLink className="size-4" />
          </a>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {closingSoon(job) && (
          <Badge tone="amber">{daysUntil(job.closingOn) === 0 ? 'Closes today' : `Closes in ${daysUntil(job.closingOn)}d`}</Badge>
        )}
        {followUpDue(job) && <Badge tone="amber">Follow up</Badge>}
        {job.appliedOn && <span className="text-xs text-slate-500">Applied {formatDay(job.appliedOn)}</span>}
        {!job.appliedOn && job.closingOn && !closingSoon(job) && (
          <span className="text-xs text-slate-500">Closes {formatDay(job.closingOn)}</span>
        )}
      </div>
      {linked.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {linked.map((c) => (
            <Badge key={c.id} tone="brand">
              <Users className="size-3" aria-hidden /> {c.name || 'Contact'}
            </Badge>
          ))}
        </div>
      )}
      <div className="mt-2.5 flex items-center gap-2">
        <Select
          aria-label={`Stage of ${jobLabel(job)}`}
          className="w-auto min-w-0 flex-1"
          value={job.status}
          onChange={(e) => onMove(job, e.target.value as ApplicationStatus)}
        >
          {APPLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
        <Button size="sm" variant="ghost" onClick={() => onExpand(job.id)}>
          Details
        </Button>
      </div>
    </div>
  );
});

const CONTACT_BLANK = { name: '', role: '', company: '', email: '', phone: '', notes: '' };

function ContactsManager({
  contacts,
  jobs,
  onChange,
  onDelete,
}: {
  contacts: Contact[];
  jobs: JobPosting[];
  onChange: (next: Contact[]) => Promise<void>;
  onDelete: (contact: Contact) => void;
}) {
  const [form, setForm] = useState(CONTACT_BLANK);
  const [editingId, setEditingId] = useState('');
  const confirm = useConfirm();
  const set = (key: keyof typeof CONTACT_BLANK) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const handleDelete = async (c: Contact) => {
    const linked = jobsForContact(c.id, jobs).length;
    const ok = await confirm({
      title: 'Delete this contact?',
      description: `${contactLabel(c)}${linked ? ` will also be unlinked from ${linked} application${linked === 1 ? '' : 's'}` : ''}. This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (ok) onDelete(c);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      if (editingId) {
        await onChange(updateContact(contacts, editingId, form));
        toast.success('Contact updated.');
      } else {
        await onChange(addContact(contacts, form).contacts);
        toast.success('Contact added.');
      }
      setForm(CONTACT_BLANK);
      setEditingId('');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const edit = (c: Contact) => {
    setEditingId(c.id);
    setForm({ name: c.name, role: c.role, company: c.company, email: c.email, phone: c.phone, notes: c.notes });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          icon={Users}
          title={editingId ? 'Edit contact' : 'Add a contact'}
          description="Recruiters, hiring managers, referrers — anyone you may need to chase or thank. Link contacts to applications from each job's Details."
        />
        <CardBody>
          <form onSubmit={(e) => void submit(e)} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField label="Name" value={form.name} onValue={set('name')} placeholder="e.g. Mrs Bello" />
              <TextField label="Role" value={form.role} onValue={set('role')} placeholder="e.g. HR Manager" />
              <TextField label="Company" value={form.company} onValue={set('company')} placeholder="e.g. Acme Nigeria Ltd" />
              <TextField label="Email" type="email" value={form.email} onValue={set('email')} placeholder="name@company.com" />
              <TextField label="Phone" type="tel" value={form.phone} onValue={set('phone')} placeholder="0803…" />
            </div>
            <Field label="Notes">
              {(a11y) => <Textarea {...a11y} rows={2} value={form.notes} onChange={(e) => set('notes')(e.target.value)} placeholder="e.g. Met at the Ikeja office; prefers email" />}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" disabled={!form.name.trim()}>
                <Plus /> {editingId ? 'Save changes' : 'Add contact'}
              </Button>
              {editingId && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEditingId('');
                    setForm(CONTACT_BLANK);
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={`Your contacts (${contacts.length})`} description="Saved on this device and included in backups, like everything else." />
        <CardBody>
          {contacts.length === 0 ? (
            <EmptyState icon={Users} title="No contacts yet">
              Add the first person above — for example the recruiter who called you — then link them to the application so their
              name is right there when you follow up.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {contacts.map((c) => {
                const linkedJobs = jobsForContact(c.id, jobs);
                const reach = [c.email, c.phone].filter(Boolean).join(' · ');
                return (
                  <li key={c.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">{contactLabel(c)}</p>
                      {reach && <p className="text-[13px] text-slate-500">{reach}</p>}
                      {c.notes && <p className="mt-0.5 text-sm text-slate-600">{c.notes}</p>}
                      <p className="mt-0.5 text-xs text-slate-400">
                        {linkedJobs.length ? `Linked: ${linkedJobs.map(jobLabel).join(' · ')}` : 'Not linked to any application yet'}
                      </p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => edit(c)}>
                      Edit
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete ${contactLabel(c)}`} onClick={() => void handleDelete(c)}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
