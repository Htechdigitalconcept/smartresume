import { describe, expect, it } from 'vitest';
import {
  answeredPairs,
  answersToFacts,
  buildResumeFromDraft,
  parseContact,
  ruleDraft,
  type DraftData,
} from '../src/lib/ai/draft';

describe('parseContact', () => {
  it('pulls email and phone out of free text', () => {
    const contact = parseContact('Ada Lovelace · ada@example.com · +44 20 7946 0958 · London');
    expect(contact.email).toBe('ada@example.com');
    expect(contact.phone).toContain('7946');
    expect(contact.location).toContain('London');
  });

  it('leaves a bare location alone', () => {
    const contact = parseContact('Lagos, Nigeria');
    expect(contact.email).toBe('');
    expect(contact.phone).toBe('');
    expect(contact.location).toBe('Lagos, Nigeria');
  });
});

describe('answeredPairs / answersToFacts', () => {
  it('produces ordered Q/A pairs and a facts block', () => {
    const pairs = answeredPairs({ name: 'Ada Lovelace', target: '', skills: 'TypeScript, React' });
    expect(pairs[0]?.answer).toBe('Ada Lovelace');
    const facts = answersToFacts(pairs);
    expect(facts).toContain('Ada Lovelace');
    expect(facts).toContain('TypeScript, React');
  });
});

describe('ruleDraft', () => {
  const answers = {
    name: 'Ada Lovelace',
    target: 'Frontend Engineer',
    contact: 'ada@example.com · London',
    job: 'Frontend Engineer at Brightweb. Built design systems.',
    achievements: 'Grew activation 24%. Shipped 12 releases.',
    skills: 'TypeScript, React; CSS.',
    education: 'BSc Computer Science, University of London (2019)',
  };

  it('organises answers without inventing facts', () => {
    const draft = ruleDraft(answers);
    expect(draft.fullName).toBe('Ada Lovelace');
    expect(draft.headline).toBe('Frontend Engineer');
    expect(draft.email).toBe('ada@example.com');
    expect(draft.experience[0]?.title).toBe('Frontend Engineer');
    expect(draft.experience[0]?.organization).toBe('Brightweb');
    expect(draft.experience[0]?.bullets.join(' ')).toContain('Grew activation');
    expect(draft.skills[0]?.skills).toContain('TypeScript');
    expect(draft.skills[0]?.skills).toContain('React');
    expect(draft.education[0]?.school).toContain('University of London');
  });

  it('handles as much blank as the user gives', () => {
    const draft = ruleDraft({ name: 'Ada' });
    expect(draft.fullName).toBe('Ada');
    expect(draft.experience).toEqual([]);
    expect(draft.skills).toEqual([]);
    expect(draft.education).toEqual([]);
  });
});

describe('buildResumeFromDraft', () => {
  const draft: DraftData = {
    fullName: 'Ada Lovelace',
    headline: 'Frontend Engineer',
    email: 'ada@example.com',
    phone: '',
    location: 'London',
    summary: 'Engineer who ships.',
    experience: [
      { title: 'Frontend Engineer', organization: 'Brightweb', location: '', bullets: ['Grew activation 24%.'] },
    ],
    skills: [{ name: 'Skills', skills: ['TypeScript', 'React'] }],
    education: [
      { degree: 'BSc', field: 'Computer Science', school: 'University of London', location: '', grade: '' },
    ],
  };

  it('creates a valid resume with sections', () => {
    const resume = buildResumeFromDraft(draft, 'modern');
    expect(resume.profile.fullName).toBe('Ada Lovelace');
    expect(resume.profile.headline).toBe('Frontend Engineer');
    expect(resume.design.templateId).toBe('modern');
    const types = resume.sections.map((s) => s.type);
    expect(types).toContain('summary');
    expect(types).toContain('experience');
    expect(types).toContain('skills');
    expect(types).toContain('education');
    const exp = resume.sections.find((s) => s.type === 'experience');
    expect(exp?.items[0]?.title).toBe('Frontend Engineer');
    expect(exp?.items[0]?.bullets.map((b) => b.text ?? b).join(' ')).toContain('Grew activation');
  });

  it('names the resume after the person', () => {
    const resume = buildResumeFromDraft(draft, 'modern');
    expect(resume.name).toContain('Ada Lovelace');
  });
});
