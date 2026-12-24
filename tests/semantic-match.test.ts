import { describe, expect, it } from 'vitest';
import { matchResume } from '@/lib/ats/match';
import { findRelatedEvidence } from '@/lib/ats/semantic';
import { createResume } from '@/lib/model/factory';
import type { Resume } from '@/lib/model/schema';

function resumeWith(skills: string[], bullets: string[]): Resume {
  return createResume({
    name: 'Test',
    profile: { fullName: 'Jane Doe', headline: 'Analyst', email: 'jane@example.com' },
    sections: [
      {
        id: 'sec-exp',
        type: 'experience',
        title: 'Work Experience',
        visible: true,
        items: [
          {
            id: 'exp-1',
            title: 'Analyst',
            organization: 'Acme',
            location: 'Lagos',
            start: '2021-01',
            end: '',
            current: true,
            bullets: bullets.map((text, i) => ({ id: `b-${i}`, text })),
          },
        ],
      },
      {
        id: 'sec-skills',
        type: 'skills',
        title: 'Skills',
        visible: true,
        items: [{ id: 'sk-1', name: '', skills }],
      },
    ] as Resume['sections'],
  });
}

describe('semantic related evidence', () => {
  it('credits a sibling tool from the same family at half weight', () => {
    const ev = findRelatedEvidence('Microsoft SQL Server', 'I build reports with MySQL every week');
    expect(ev).toMatchObject({ evidence: 'MySQL', credit: 0.5, basis: 'related skill' });
  });

  it('expands acronyms the resume spells out', () => {
    const ev = findRelatedEvidence('KPI', 'key performance indicators reviewed monthly');
    expect(ev).toMatchObject({ evidence: 'key performance indicator', credit: 0.7, basis: 'expanded acronym' });
  });

  it('finds acronyms the resume abbreviates', () => {
    const ev = findRelatedEvidence('service level agreement', 'we track every SLA weekly');
    expect(ev?.basis).toBe('expanded acronym');
  });

  it('credits shared concepts in a different word order', () => {
    const ev = findRelatedEvidence('stakeholder management', 'managed stakeholders across departments');
    expect(ev?.basis).toBe('shared words');
    expect(ev!.credit).toBeGreaterThan(0);
    expect(ev!.credit).toBeLessThan(1);
  });

  it('returns nothing for unrelated skills', () => {
    expect(findRelatedEvidence('Kubernetes', 'I bake bread and manage a small team café rota')).toBeUndefined();
  });
});

describe('match score with semantic credit', () => {
  it('raises the keyword score partially for related evidence, and says so', () => {
    const resume = resumeWith(['MySQL'], ['Built weekly reports for the finance team']);
    const job = { title: 'Data Analyst', description: 'We need strong Microsoft SQL Server skills. You will write SQL Server reports daily.' };
    const match = matchResume(resume, job);
    const related = match.related.find((r) => r.term.toLowerCase().includes('sql server'));
    expect(related).toBeTruthy();
    expect(related!.evidence).toBe('MySQL');
    // The exact term stays on the missing list: related evidence earns
    // partial credit but never counts as the full match.
    expect(match.missing.map((k) => k.term)).toContain('Microsoft SQL Server');
    const part = match.parts.find((p) => p.label === 'Skills and keywords');
    expect(part?.score).toBeGreaterThan(0);
    expect(part?.detail).toMatch(/related/);
  });

  it('gives no related credit when nothing related is shown', () => {
    const resume = resumeWith(['Microsoft Excel'], ['Answered phones and filed documents']);
    const job = { title: 'Engineer', description: 'Kubernetes experience is essential. You will run Kubernetes clusters daily.' };
    const match = matchResume(resume, job);
    expect(match.related.some((r) => r.term === 'Kubernetes')).toBe(false);
  });
});
