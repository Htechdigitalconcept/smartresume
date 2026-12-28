/**
 * One-click application tailoring: the Job Match page's review-then-save flow
 * without the per-suggestion review. Builds a tailored copy of the resume
 * (summary + latest-job bullets reworded for the advert, fact-checked the
 * same way as the reviewed flow) and drafts the matching cover letter from
 * the tailored copy. Each step keeps going when another fails, and every
 * accepted wording still passes the same `safe()` fact checks as the
 * reviewed dialog — anything doubtful keeps the original text.
 *
 * Nothing is saved here; the caller persists the returned resume + letter.
 */
import { applyWording, type ReviewedWording } from '@/lib/ats/tailor';
import type { ActiveProvider } from '@/lib/ai/settings';
import { errorMessage } from '@/lib/utils';
import { planTailoring } from '../match/tailor-dialog';
import { generateLetter, type Generated } from '../letters/generate';
import { createCoverLetter, duplicateResume } from '@/lib/model/factory';
import type { JobPosting, Resume } from '@/lib/model/schema';
import { buildProposal } from './proposals';
import { acceptedBullets, draftBullets, draftSummary } from './review';

export interface TailorApplicationDeps {
  buildProposal?: typeof buildProposal;
  generateLetter?: typeof generateLetter;
}

export interface TailorApplicationResult {
  /** The tailored copy (not yet saved). */
  resume: Resume;
  /** The drafted letter wording, or null when that step failed. */
  letter: Generated | null;
  /** Non-fatal step failures, human-readable; the kept-original note included. */
  errors: string[];
}

export async function tailorApplication({
  resume,
  job,
  active,
  signal,
  onStep,
  deps,
}: {
  resume: Resume;
  job: JobPosting;
  active: ActiveProvider | null;
  signal?: AbortSignal;
  onStep?: (step: string) => void;
  deps?: TailorApplicationDeps;
}): Promise<TailorApplicationResult> {
  const build = deps?.buildProposal ?? buildProposal;
  const generate = deps?.generateLetter ?? generateLetter;
  const errors: string[] = [];

  onStep?.('Preparing your tailored copy…');
  const suffix = [job.title, job.company].filter(Boolean).join(' at ');
  const copy = duplicateResume(resume, suffix ? `${resume.name} – ${suffix}` : `${resume.name} – tailored`);
  copy.target = { ...copy.target, jobId: job.id, role: job.title || copy.target.role };

  const plan = planTailoring(copy, { summary: true, bullets: true });
  const wording: ReviewedWording = {};

  if (plan.summary) {
    onStep?.(active ? 'Rewriting your summary for this advert…' : 'Sharpening your summary…');
    try {
      const proposal = await build(copy, plan.summary, active, job, signal);
      if (proposal.kind === 'summary') {
        const draft = draftSummary(proposal.options, true);
        if (draft.choice !== null) wording.summary = draft.drafts[draft.choice];
      }
    } catch (error) {
      errors.push(`Summary kept as it is (${errorMessage(error)})`);
    }
  }

  if (plan.bullets) {
    onStep?.(active ? 'Rewording your latest job’s bullets…' : 'Tidying your latest job’s bullets…');
    try {
      const proposal = await build(copy, plan.bullets, active, job, signal);
      if (proposal.kind === 'bullets') {
        const accepted = acceptedBullets(draftBullets(proposal.rows));
        if (accepted.size) wording.bullets = accepted;
      }
    } catch (error) {
      errors.push(`Bullets kept as they are (${errorMessage(error)})`);
    }
  }

  const tailored = applyWording(copy, wording);

  onStep?.(active ? 'Drafting your cover letter…' : 'Writing your cover letter draft…');
  let letter: Generated | null = null;
  try {
    const shell = createCoverLetter({
      name: `Cover letter — ${suffix || 'application'}`,
      resumeId: tailored.id,
      jobId: job.id,
      company: job.company,
      role: job.title,
    });
    letter = await generate(shell, tailored, job, active, signal);
  } catch (error) {
    errors.push(`Cover letter not drafted (${errorMessage(error)})`);
  }

  return { resume: tailored, letter, errors };
}
