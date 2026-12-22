/** Creates letter text with the configured AI provider, or with the built-in rules. */
import { factCheck, type FactCheck } from '@/lib/ai/guard';
import { resumeFacts, letterTask, runTask } from '@/lib/ai/tasks';
import type { ActiveProvider } from '@/lib/ai/settings';
import { resumeToPlainText } from '@/lib/model/query';
import type { CoverLetter, JobPosting, Resume } from '@/lib/model/schema';
import { draftLetter, type LetterDraft } from '@/lib/writing/letter';

export interface Generated extends LetterDraft {
  source: 'rules' | 'ai';
}

export async function generateLetter(
  letter: CoverLetter,
  resume: Resume,
  job: JobPosting | null,
  active: ActiveProvider | null,
  signal?: AbortSignal,
): Promise<Generated> {
  if (!active) {
    return {
      ...draftLetter({
        resume,
        job,
        company: letter.company,
        role: letter.role,
        hiringManager: letter.hiringManager,
        companyNotes: letter.companyNotes,
        tone: letter.tone,
      }),
      source: 'rules',
    };
  }
  const task = letterTask({
    resume,
    job,
    company: letter.company,
    role: letter.role,
    manager: letter.hiringManager,
    notes: letter.companyNotes,
    tone: letter.tone,
  });
  const { data } = await runTask(active, task, signal);
  return { ...data, source: 'ai' };
}

/** Figures and names in the letter that appear in none of the material it was written from. */
export function letterConcerns(letter: CoverLetter, resume: Resume, job: JobPosting | null): FactCheck {
  const sources = [
    resumeFacts(resume, 20000),
    resumeToPlainText(resume, { includeContact: true }),
    job ? `${job.title} ${job.company} ${job.description}` : '',
    letter.company,
    letter.role,
    letter.hiringManager,
    letter.companyNotes,
    letter.companyAddress,
  ].join('\n');
  return factCheck(sources, letter.paragraphs.join('\n'));
}
