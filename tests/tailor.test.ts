/** Tailoring must never put a claim into a resume that the person didn't make or approve. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildProposal } from '@/features/ai/proposals';
import { acceptedBullets, draftBullets, draftSummary } from '@/features/ai/review';
import { planTailoring } from '@/features/match/tailor-dialog';
import type { ActiveProvider } from '@/lib/ai/settings';
import { matchResume } from '@/lib/ats/match';
import { applyWording, tailorResume } from '@/lib/ats/tailor';
import { createJob, createResume } from '@/lib/model/factory';
import { experienceItems, resumeToPlainText, summaryText } from '@/lib/model/query';
import type { Resume } from '@/lib/model/schema';
import { buildSummaries } from '@/lib/writing/summary';
import { sampleResume } from './helpers/fixtures';

const job = createJob({ title: 'Consultant Cardiologist', company: 'Mayo Clinic', description: 'You will use Jest, Kubernetes and React. Experience with accessibility testing is required.' });
const active: ActiveProvider = { id: 'groq', config: { apiKey: 'k', model: 'm', baseUrl: '' } };
const modelSays = (content: unknown) => vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] }));
const tailor = (resume: Resume, addSkills: string[] = []) => {
  const match = matchResume(resume, job);
  return tailorResume(resume, job, [...match.matched, ...match.missing], { addSkills, reorderBullets: true, reorderSkills: true });
};
const bulletsOf = (resume: Resume) => experienceItems(resume).map((i) => i.bullets.map((b) => b.text));
const words = (resume: Resume) => resumeToPlainText(resume).split(/\s+/).sort();

afterEach(() => vi.unstubAllGlobals());

describe('the tailored copy', () => {
  it('only reorders what is there, and adds only confirmed skills', () => {
    const resume = sampleResume();
    const before = structuredClone(resume);
    const copy = tailor(resume);
    expect(copy.id).not.toBe(resume.id);
    expect(words(copy)).toEqual(words(resume));
    expect(copy.profile.headline).toBe('Senior Software Engineer');
    expect(resume).toEqual(before);
    // The advert mentions accessibility and Jest.
    expect(bulletsOf(copy)[1]![0]).toMatch(/Jest/);
    expect(resumeToPlainText(tailor(resume, ['Kubernetes']))).toContain('Kubernetes');
  });

  it('replaces approved bullets instead of adding near-duplicates', () => {
    const copy = tailor(sampleResume());
    const [first, ...rest] = experienceItems(copy)[0]!.bullets;
    const result = applyWording(copy, { bullets: new Map([[first!.id, 'Better wording']]) });
    expect(bulletsOf(result)[0]).toEqual(['Better wording', ...rest.map((b) => b.text)]);
    expect(bulletsOf(result)[1]).toEqual(bulletsOf(copy)[1]);
  });

  it('changes the headline and summary only when told to', () => {
    const copy = tailor(sampleResume());
    expect(applyWording(copy, {})).toEqual(copy);
    expect(applyWording(copy, { summary: '  ', headline: '' })).toEqual(copy);
    const changed = applyWording(copy, { summary: 'New summary', headline: 'Lead Engineer' });
    expect(changed.profile.headline).toBe('Lead Engineer');
    expect(summaryText(changed)).toBe('New summary');
    const without = createResume({ sections: [] });
    expect(summaryText(applyWording(without, { summary: 'First one' }))).toBe('First one');
  });
});

describe('suggestions for review', () => {
  it('without AI, never calls the person by the title they are applying for', async () => {
    for (const resume of [sampleResume(), sampleResume({ sections: sampleResume().sections.filter((s) => s.type === 'skills'), profile: {} })]) {
      const copy = tailor(resume);
      const { summary } = planTailoring(copy, { summary: true, bullets: false });
      const proposal = await buildProposal(copy, summary!, null, job);
      const text = JSON.stringify(proposal);
      expect(text).not.toMatch(/Cardiologist|Results-driven|proven|Mayo/);
    }
  });

  it('without AI, puts the skills and results this job wants first', () => {
    const relevance = (text: string) => (/Python|Mentored/.test(text) ? 1 : 0);
    const [plain] = buildSummaries(sampleResume());
    const [fitted] = buildSummaries(sampleResume(), relevance);
    expect(plain).not.toMatch(/Python|Mentored/);
    expect(fitted).toMatch(/Skilled in Python/);
    expect(fitted).toMatch(/Mentored 3 interns/);
  });

  it('checks the AI’s summary, and doesn’t choose one with invented claims', async () => {
    modelSays({ summaries: ['Engineer who performed 9999 surgeries at Mayo Clinic.', 'Engineer who works as a Consultant Cardiologist.'] });
    const copy = tailor(sampleResume());
    const proposal = await buildProposal(copy, planTailoring(copy, { summary: true, bullets: false }).summary!, active, job);
    if (proposal.kind !== 'summary') throw new Error('expected a summary');
    expect(proposal.options[0]!.check).toMatchObject({ newNumbers: ['9999'], newTerms: expect.arrayContaining(['Mayo']) });
    expect(proposal.options[1]!.check!.newTerms).toContain('Cardiologist');
    expect(draftSummary(proposal.options, true).choice).toBeNull();
  });

  it('keeps the first summary that passes the check', () => {
    const bad = { text: 'a', check: { newNumbers: ['9'], newTerms: [] } };
    expect(draftSummary([bad, { text: 'b', check: null }], true).choice).toBe(1);
  });

  it('rewrites the bullets of the latest job, leaving suspicious ones unticked', async () => {
    const copy = tailor(sampleResume());
    const plan = planTailoring(copy, { summary: false, bullets: true });
    const originals = experienceItems(copy)[0]!.bullets;
    expect(plan).toMatchObject({ summary: null, latestJob: 'Senior Software Engineer at Kọ́là Payments' });
    modelSays({ bullets: originals.map((b, i) => ({ improved: i === 0 ? `${b.text} and grew revenue by 73%` : `Successfully ${b.text}` })) });
    const proposal = await buildProposal(copy, plan.bullets!, active, job);
    if (proposal.kind !== 'bullets') throw new Error('expected bullets');
    const accepted = acceptedBullets(draftBullets(proposal.rows));
    expect([...accepted.keys()]).toEqual(originals.slice(1).map((b) => b.id));
    const result = bulletsOf(applyWording(copy, { bullets: accepted }))[0]!;
    expect(result).toHaveLength(originals.length);
    expect(result.join()).not.toContain('73%');
  });

  it('asks for no bullets when the latest job has none', () => {
    expect(planTailoring(createResume(), { summary: true, bullets: true }).bullets).toBeNull();
  });
});
