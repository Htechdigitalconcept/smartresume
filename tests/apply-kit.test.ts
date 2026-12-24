import { describe, expect, it } from 'vitest';
import { applyKitChecklist, letterPlainText } from '@/features/applications/apply-kit';
import { createCoverLetter, createJob } from '@/lib/model/factory';

describe('apply kit', () => {
  it('builds a plain-text cover letter in reading order', () => {
    const letter = createCoverLetter({ company: 'Acme', greeting: 'Dear Hiring Manager,', paragraphs: ['Para one.', 'Para two.'], signOff: 'Kind regards,' });
    const text = letterPlainText(letter, 'Jane Doe');
    expect(text).toContain('Acme');
    expect(text).toContain('Dear Hiring Manager,');
    expect(text.indexOf('Para one.')).toBeLessThan(text.indexOf('Para two.'));
    expect(text.endsWith('Jane Doe')).toBe(true);
  });

  it('writes a checklist naming the role, dates and kit contents', () => {
    const job = createJob({
      title: 'Accounts Officer',
      company: 'Acme Nigeria Ltd',
      url: 'https://example.com/job',
      closingOn: '2027-01-31',
      appliedOn: '2026-12-20',
      followUpOn: '2026-12-27',
      notes: 'Spoke to Mrs Bello.',
    });
    const text = applyKitChecklist(job, true);
    expect(text).toContain('Accounts Officer');
    expect(text).toContain('Acme Nigeria Ltd');
    expect(text).toContain('https://example.com/job');
    expect(text).toContain('Cover letter (PDF + text)');
    expect(text).toContain('Spoke to Mrs Bello.');
    expect(applyKitChecklist(job, false)).toContain('none linked');
  });

  it('includes saved application answers, skipping blanks', () => {
    const job = createJob({ title: 'Accountant', company: 'Acme' });
    const text = applyKitChecklist(job, false, [
      { question: 'Notice period', answer: 'One month' },
      { question: 'Salary expectation', answer: '' },
      { question: 'NYSC status', answer: 'Completed in 2023' },
    ]);
    expect(text).toContain('Notice period: One month');
    expect(text).toContain('NYSC status: Completed in 2023');
    expect(text).not.toContain('Salary expectation');
  });
});
