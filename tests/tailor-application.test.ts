import { describe, expect, it, vi } from 'vitest';
import { tailorApplication } from '@/features/ai/tailor-application';
import type { ActiveProvider } from '@/lib/ai/settings';
import { createJob, createResume } from '@/lib/model/factory';
import type { JobPosting, Resume } from '@/lib/model/schema';

const active: ActiveProvider = { id: 'builtin', config: { apiKey: '', model: '', baseUrl: '' } };

function resumeWithWording(): { resume: Resume; bulletId: string } {
  const resume = createResume({ name: 'Adaeze CV' });
  const summary = resume.sections.find((s) => s.type === 'summary');
  if (summary?.type === 'summary') summary.content = 'Seasoned accountant.';
  const experience = resume.sections.find((s) => s.type === 'experience');
  const item = experience?.type === 'experience' ? experience.items[0] : undefined;
  if (!item) throw new Error('fixture needs an experience item');
  item.title = 'Accountant';
  item.organization = 'Beta Ltd';
  item.bullets[0]!.text = 'Reconciled 200 supplier accounts';
  return { resume, bulletId: item.bullets[0]!.id };
}

const job: JobPosting = createJob({ title: 'Accountant', company: 'Acme Ltd', description: 'Acme needs an accountant to reconcile supplier accounts.' });

const summaryText = (resume: Resume) => {
  const section = resume.sections.find((s) => s.type === 'summary');
  return section?.type === 'summary' ? section.content : '';
};
const firstBullet = (resume: Resume) => {
  const experience = resume.sections.find((s) => s.type === 'experience');
  return experience?.type === 'experience' ? experience.items[0]?.bullets[0]?.text : undefined;
};

describe('tailorApplication', () => {
  it('accepts the safe summary and bullet suggestions and drafts the letter from the copy', async () => {
    const { resume } = resumeWithWording();
    const buildProposal = vi.fn(async (copy: Resume, request: { kind: string }) => {
      if (request.kind === 'summary') {
        return { kind: 'summary' as const, current: summaryText(copy), options: [{ text: 'Accountant who reconciles supplier accounts cleanly.', check: null }] };
      }
      const experience = copy.sections.find((s) => s.type === 'experience');
      const id = experience?.type === 'experience' ? experience.items[0]!.bullets[0]!.id : '';
      return {
        kind: 'bullets' as const,
        rows: [{ id, original: 'Reconciled 200 supplier accounts', text: 'Reconciled 200 supplier accounts every month', changes: [], questions: [], check: null }],
      };
    });
    const generateLetter = vi.fn(async () => ({
      greeting: 'Dear Hiring Manager,',
      paragraphs: ['I would love to join Acme Ltd.'],
      signOff: 'Kind regards',
      source: 'ai' as const,
    }));

    const result = await tailorApplication({ resume, job, active, deps: { buildProposal: buildProposal as never, generateLetter: generateLetter as never } });

    expect(result.resume.name).toContain('Acme Ltd');
    expect(result.resume.target.jobId).toBe(job.id);
    expect(summaryText(result.resume)).toBe('Accountant who reconciles supplier accounts cleanly.');
    expect(firstBullet(result.resume)).toBe('Reconciled 200 supplier accounts every month');
    expect(result.letter?.paragraphs).toEqual(['I would love to join Acme Ltd.']);
    expect(result.errors).toEqual([]);
    // The original resume is untouched.
    expect(summaryText(resume)).toBe('Seasoned accountant.');
    expect(firstBullet(resume)).toBe('Reconciled 200 supplier accounts');
  });

  it('keeps the original summary when the suggestion fails the fact check', async () => {
    const { resume } = resumeWithWording();
    const buildProposal = vi.fn(async (_resume: Resume, request: { kind: string }) =>
      request.kind === 'summary'
        ? { kind: 'summary' as const, current: '', options: [{ text: 'Grew revenue by 50% last year', check: { newNumbers: ['50%'], newTerms: [] } }] }
        : { kind: 'bullets' as const, rows: [] },
    );
    const generateLetter = vi.fn(async () => ({ greeting: 'Dear Hiring Manager,', paragraphs: ['P'], signOff: 'Regards', source: 'ai' as const }));

    const result = await tailorApplication({
      resume,
      job,
      active,
      deps: { buildProposal: buildProposal as never, generateLetter: generateLetter as never },
    });

    expect(summaryText(result.resume)).toBe('Seasoned accountant.');
    expect(result.errors).toEqual([]);
  });

  it('keeps going when a step fails, and reports it', async () => {
    const { resume } = resumeWithWording();
    const buildProposal = vi.fn(async (_resume: Resume, request: { kind: string }) => {
      if (request.kind === 'summary') throw new Error('AI is busy');
      return { kind: 'bullets' as const, rows: [] };
    });
    const generateLetter = vi.fn(async () => ({ greeting: 'Dear Hiring Manager,', paragraphs: ['P'], signOff: 'Regards', source: 'ai' as const }));

    const result = await tailorApplication({ resume, job, active, deps: { buildProposal: buildProposal as never, generateLetter: generateLetter as never } });

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('Summary kept as it is');
    expect(result.letter?.paragraphs).toEqual(['P']);
  });

  it('falls back to the letter step failing without losing the tailored copy', async () => {
    const { resume } = resumeWithWording();
    const buildProposal = vi.fn(async () => ({ kind: 'bullets' as const, rows: [] }));
    const generateLetter = vi.fn(async () => {
      throw new Error('letter model down');
    });

    const result = await tailorApplication({ resume, job, active, deps: { buildProposal: buildProposal as never, generateLetter: generateLetter as never } });

    expect(result.letter).toBeNull();
    expect(result.errors.some((e) => e.includes('Cover letter not drafted'))).toBe(true);
    expect(result.resume.name).toContain('Acme Ltd');
  });
});

