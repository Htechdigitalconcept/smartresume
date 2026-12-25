/** Application tracking: stages, follow-up dates, board columns and contacts. */
import { newId, nowIso } from '@/lib/model/ids';
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type CoverLetter,
  type JobPosting,
  type Resume,
} from '@/lib/model/schema';
import type { Contact } from '@/lib/storage/settings';

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  saved: 'Not applied yet',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
  closed: 'Closed',
};

export const FOLLOW_UP_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, '0');

/** Today's date where the person is, as YYYY-MM-DD. */
export const localDate = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return localDate(new Date(year, month - 1, day + days));
}

export const formatDay = (date: string) => {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Waiting on the employer, so worth chasing. */
const waiting = (job: JobPosting) => job.status === 'applied' || job.status === 'interview';

export const followUpDue = (job: JobPosting, today = localDate()) => waiting(job) && job.followUpOn !== '' && job.followUpOn <= today;

/** Longest overdue first. */
export const dueFollowUps = (jobs: JobPosting[], today = localDate()) =>
  jobs.filter((job) => followUpDue(job, today)).sort((a, b) => a.followUpOn.localeCompare(b.followUpOn));

/** Number of calendar days from today until a YYYY-MM-DD date (negative if past). */
export function daysUntil(date: string, today = localDate()): number {
  const toMs = (d: string) => {
    const [y = 0, m = 1, day = 1] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toMs(date) - toMs(today)) / 86_400_000);
}

/** Open jobs whose closing date is today or within the next `days` days. */
export const closingSoon = (job: JobPosting, today = localDate(), days = 7) =>
  job.status === 'saved' && job.closingOn !== '' && daysUntil(job.closingOn, today) >= 0 && daysUntil(job.closingOn, today) <= days;

/**
 * What changes when the stage does. Moving past "saved" records the date, and the resume
 * and letter written for this job if there are any; the user can change all of them.
 */
export function moveTo(job: JobPosting, status: ApplicationStatus, resumes: Resume[], letters: CoverLetter[], today = localDate()): JobPosting {
  const next = { ...job, status };
  if (status === 'saved') return { ...next, appliedOn: '', followUpOn: '' };
  // Once they've replied, the old reminder to chase them no longer applies.
  if (status === 'interview' || status === 'offer' || status === 'closed') next.followUpOn = '';
  if (job.status === 'saved' && status !== 'closed') {
    next.appliedOn ||= today;
    if (status === 'applied') next.followUpOn ||= addDays(today, FOLLOW_UP_DAYS);
    next.resumeId ||= resumes.find((r) => r.target.jobId === job.id)?.id ?? '';
    next.letterId ||= letters.find((l) => l.jobId === job.id)?.id ?? '';
  }
  return next;
}

export const jobLabel = (job: Pick<JobPosting, 'title' | 'company'>) => [job.title, job.company].filter(Boolean).join(' · ') || 'Untitled job';

/** Short stage names for board column headers (the select labels are wordier). */
export const BOARD_LABELS: Record<ApplicationStatus, string> = {
  saved: 'Saved',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
  closed: 'Closed',
};

/** Jobs ordered for display in a board column: earliest closing date first (no date last), then most recently updated. */
export function sortBoardColumn(jobs: JobPosting[]): JobPosting[] {
  return [...jobs].sort((a, b) => {
    const da = a.closingOn || '9999-12-31';
    const db = b.closingOn || '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function groupJobsByStatus(jobs: JobPosting[]): Record<ApplicationStatus, JobPosting[]> {
  const groups = Object.fromEntries(
    APPLICATION_STATUSES.map((s) => [s, [] as JobPosting[]]),
  ) as Record<ApplicationStatus, JobPosting[]>;
  for (const job of jobs) groups[job.status].push(job);
  for (const status of APPLICATION_STATUSES) groups[status] = sortBoardColumn(groups[status]);
  return groups;
}

// --- Contacts: the people met through applications, linked to jobs. ---

/** Adds a contact at the front of the list, filling ids and defaults. */
export function addContact(contacts: Contact[], partial: Partial<Contact>): { contacts: Contact[]; contact: Contact } {
  const contact: Contact = {
    id: newId(),
    name: '',
    role: '',
    company: '',
    email: '',
    phone: '',
    notes: '',
    createdAt: nowIso(),
    ...partial,
  };
  if (!contact.id) contact.id = newId();
  if (!contact.createdAt) contact.createdAt = nowIso();
  return { contacts: [contact, ...contacts], contact };
}

export const updateContact = (contacts: Contact[], id: string, patch: Partial<Contact>): Contact[] =>
  contacts.map((c) => (c.id === id ? { ...c, ...patch, id: c.id, createdAt: c.createdAt } : c));

export const removeContact = (contacts: Contact[], id: string): Contact[] => contacts.filter((c) => c.id !== id);

/** The same job with a contact unlinked (used when the contact is deleted). */
export const withoutContact = (job: JobPosting, contactId: string): JobPosting => ({
  ...job,
  contactIds: job.contactIds.filter((id) => id !== contactId),
});

/** Links or unlinks a contact on a job, returning the updated job. */
export function toggleContact(job: JobPosting, contactId: string): JobPosting {
  return job.contactIds.includes(contactId)
    ? withoutContact(job, contactId)
    : { ...job, contactIds: [...job.contactIds, contactId] };
}

/** Resolves a job's linked contacts in link order, skipping ids that no longer exist. */
export function contactsForJob(job: JobPosting, contacts: Contact[]): Contact[] {
  const byId = new Map(contacts.map((c) => [c.id, c]));
  return job.contactIds.map((id) => byId.get(id)).filter((c): c is Contact => Boolean(c));
}

export const jobsForContact = (contactId: string, jobs: JobPosting[]): JobPosting[] =>
  jobs.filter((j) => j.contactIds.includes(contactId));

export const contactLabel = (contact: Contact): string =>
  [contact.name, contact.role, contact.company].filter(Boolean).join(' · ') || 'Unnamed contact';

/**
 * Reads a rough monthly amount out of free-text pay ("₦300k", "₦1.2m",
 * "$2,000", "250000") for pipeline stats. Returns null when there is no
 * number to read — the words as typed always stay the source of truth.
 */
export function parseSalaryAmount(raw: string): number | null {
  const match = raw.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*([km])?\b/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const suffix = match[2]?.toLowerCase();
  return Math.round(value * (suffix === 'm' ? 1_000_000 : suffix === 'k' ? 1_000 : 1));
}

export interface TrackerStats {
  total: number;
  /** applications actually sent (past "saved", or an applied date recorded) */
  applied: number;
  interviews: number;
  offers: number;
  /** (interviews + offers) as a percentage of applications sent */
  interviewRate: number;
  overdueFollowUps: number;
  /** average days since applying across jobs still waiting on a reply */
  avgWaitDays: number | null;
  /** jobs with any offered pay recorded */
  salaryOffers: number;
  /** highest parseable offered pay, keeping the words as typed */
  topOffer: { amount: number; raw: string } | null;
}

/** Pipeline analytics-lite, computed from what the tracker already stores. */
export function trackerStats(jobs: JobPosting[], today = localDate()): TrackerStats {
  const sent = jobs.filter((j) => j.status !== 'saved' || j.appliedOn !== '');
  const interviews = jobs.filter((j) => j.status === 'interview' || j.status === 'offer').length;
  const waitingOnReply = jobs.filter((j) => waiting(j) && j.appliedOn !== '');
  const avgWaitDays = waitingOnReply.length
    ? Math.round(waitingOnReply.reduce((sum, j) => sum + Math.max(0, daysUntil(today, j.appliedOn)), 0) / waitingOnReply.length)
    : null;
  let salaryOffers = 0;
  let topOffer: TrackerStats['topOffer'] = null;
  for (const job of jobs) {
    const raw = job.offeredSalary.trim();
    if (!raw) continue;
    salaryOffers += 1;
    const amount = parseSalaryAmount(raw);
    if (amount !== null && (topOffer === null || amount > topOffer.amount)) topOffer = { amount, raw };
  }
  return {
    total: jobs.length,
    applied: sent.length,
    interviews,
    offers: jobs.filter((j) => j.status === 'offer').length,
    interviewRate: sent.length ? Math.round((interviews / sent.length) * 100) : 0,
    overdueFollowUps: dueFollowUps(jobs, today).length,
    avgWaitDays,
    salaryOffers,
    topOffer,
  };
}
