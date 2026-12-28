/** Tracker list view: jobs, follow-ups, contacts and the board toggle composed. */

import {
  BellRing,
  BookmarkPlus,
  BriefcaseBusiness,
  LayoutGrid,
  List,
  Plus,
  Target,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, EmptyState, PageHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/form';
import {
  addDays,
  closingSoon,
  dueFollowUps,
  FOLLOW_UP_DAYS,
  formatDay,
  jobLabel,
  jobsForContact,
  localDate,
  moveTo,
  removeContact,
  STATUS_LABELS,
  toggleContact as toggleJobContact,
  trackerStats,
  withoutContact,
} from '@/lib/applications';
import { APPLICATION_STATUSES, type ApplicationStatus, type JobPosting } from '@/lib/model/schema';
import { listLetters, listResumes } from '@/lib/storage/repo';
import { type Contact } from '@/lib/storage/settings';
import { dueForShareNudge, recordShareNudge, shareInvite } from '@/lib/analytics/install';
import { errorMessage } from '@/lib/utils';
import { Application } from './application-card';
import { AddDialog } from './add-dialog';
import { JobBoard, TrackerTab, ViewToggle } from './job-board';
import { ContactsManager } from './contacts-manager';
import { SaveFromWebDialog } from './save-from-web';
import { changeJob, type Library } from './tracker-shared';
export function Tracker({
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
