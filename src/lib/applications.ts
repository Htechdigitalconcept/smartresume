/** Application tracking: stages, follow-up dates and what was sent. */
import type { ApplicationStatus, CoverLetter, JobPosting, Resume } from '@/lib/model/schema';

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
