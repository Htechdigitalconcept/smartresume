import { describe, expect, it } from 'vitest';
import { simulateParsing } from '@/lib/ats/parse-sim';
import { createResume } from '@/lib/model/factory';
import type { Resume } from '@/lib/model/schema';

function resumeWith(sectionTitle: string, extra: Partial<Resume['profile']> = {}): Resume {
  const resume = createResume({
    name: 'Test',
    profile: { fullName: 'Jane Doe', headline: 'Accountant', email: 'jane@example.com', phone: '+234 800 000 0000', location: 'Lagos', ...extra },
  });
  for (const section of resume.sections) {
    if (section.type === 'summary') section.content = 'Accountant with five years of experience.';
    if (section.type === 'experience') {
      section.title = sectionTitle;
      section.items = [
        {
          id: 'exp-1',
          title: 'Accountant',
          organization: 'Acme',
          location: 'Lagos',
          start: '2021-03',
          end: '',
          current: true,
          bullets: [{ id: 'b-1', text: 'Reconciled accounts monthly' }],
        },
      ];
    }
    if (section.type === 'skills') {
      section.items = [{ id: 'sk-1', name: '', skills: ['Sage', 'C#'] }];
    }
  }
  return resume;
}

const byId = (resume: Resume) => Object.fromEntries(simulateParsing(resume).map((s) => [s.id, s]));

describe('ATS parse simulation', () => {
  it('extracts everything cleanly with standard headings', () => {
    const sims = byId(resumeWith('Work Experience'));
    expect(sims.workday?.score).toBe(100);
    expect(sims.workday?.warnings).toEqual([]);
    expect(sims.workday?.contact.email).toBe('jane@example.com');
    expect(sims.lever?.experienceCount).toBe(1);
    expect(sims.lever?.skillsCount).toBe(2);
  });

  it('strict systems lose renamed headings; flexible ones keep them', () => {
    const sims = byId(resumeWith('Where I have worked'));
    expect(sims.workday?.unrecognisedTitles).toEqual(['Where I have worked']);
    expect(sims.workday?.score).toBeLessThan(100);
    expect(sims.lever?.unrecognisedTitles).toEqual([]);
    expect(sims.lever?.sections.find((s) => s.title === 'Where I have worked')?.recognised).toBe(true);
  });

  it('warns only symbol-sensitive Taleo about C# skills', () => {
    const sims = byId(resumeWith('Work Experience'));
    expect(sims.taleo?.warnings.join(' ')).toMatch(/C#/);
    expect(sims.greenhouse?.warnings.join(' ')).not.toMatch(/C#/);
  });

  it('penalises missing contact fields and year-only dates on strict systems', () => {
    const resume = resumeWith('Work Experience', { email: '', phone: '' });
    const experience = resume.sections.find((s) => s.type === 'experience');
    if (experience?.type === 'experience') experience.items[0]!.start = '2021';
    const sims = byId(resume);
    expect(sims.workday?.score).toBeLessThanOrEqual(65);
    expect(sims.workday?.warnings.join(' ')).toMatch(/no month/);
    expect(sims.greenhouse?.warnings.join(' ')).not.toMatch(/no month/);
  });

  it('excludes hidden sections from every system', () => {
    const resume = resumeWith('Work Experience');
    const skills = resume.sections.find((s) => s.type === 'skills');
    if (skills) skills.visible = false;
    for (const sim of simulateParsing(resume)) {
      expect(sim.sections.some((s) => s.type === 'skills')).toBe(false);
      expect(sim.skillsCount).toBe(0);
    }
  });
});
