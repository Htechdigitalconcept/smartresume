/** Kanban board view of the tracker, with its tab/toggle chrome. */

import { ExternalLink, GripVertical, Users } from 'lucide-react';
import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Select } from '@/components/ui/form';
import {
  BOARD_LABELS,
  closingSoon,
  contactsForJob,
  daysUntil,
  followUpDue,
  formatDay,
  groupJobsByStatus,
  jobLabel,
  STATUS_LABELS,
} from '@/lib/applications';
import { APPLICATION_STATUSES, type ApplicationStatus, type JobPosting } from '@/lib/model/schema';
import { type Contact } from '@/lib/storage/settings';
import { cn, safeWebUrl } from '@/lib/utils';
import { Application } from './application-card';
import { TONES, type Library } from './tracker-shared';
export function TrackerTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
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

export function ViewToggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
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

export function JobBoard({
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
