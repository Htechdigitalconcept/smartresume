import { describe, expect, it } from 'vitest';
import { addDays, dueFollowUps, followUpDue, jobLabel, moveTo } from '@/lib/applications';
import { layoutOcrPage } from '@/lib/import/ocr';
import { createJob } from '@/lib/model/factory';
import { createSampleResume } from '@/lib/model/sample';
import { nyscLine, nyscMet } from '@/lib/model/nysc';
import { coachQuestions, namedTools } from '@/lib/writing/coach';
import { commonQuestions } from '@/lib/writing/interview';

describe('NYSC status helpers', () => {
  it('formats completed/exempted/excluded lines with year and omits year for serving/awaiting', () => {
    expect(nyscLine({ nysc: 'completed', nyscYear: '2021' })).toBe('NYSC: Completed (2021)');
    expect(nyscLine({ nysc: 'exempted', nyscYear: '2020' })).toBe('NYSC: Exemption certificate (2020)');
    expect(nyscLine({ nysc: 'excluded', nyscYear: '2022' })).toBe('NYSC: Exclusion letter (2022)');
    expect(nyscLine({ nysc: 'serving', nyscYear: '2025' })).toBe('NYSC: Currently serving');
    expect(nyscLine({ nysc: 'awaiting', nyscYear: '2025' })).toBe('NYSC: Awaiting mobilisation');
    expect(nyscLine({ nysc: '', nyscYear: '2021' })).toBe('');
  });

  it('marks only completed, exempted and excluded as meeting requirements', () => {
    expect(nyscMet('completed')).toBe(true);
    expect(nyscMet('exempted')).toBe(true);
    expect(nyscMet('excluded')).toBe(true);
    expect(nyscMet('serving')).toBe(false);
    expect(nyscMet('awaiting')).toBe(false);
    expect(nyscMet('')).toBe(false);
  });
});

describe('application tracker', () => {
  it('adds days across month boundaries', () => {
    expect(addDays('2026-01-29', 7)).toBe('2026-02-05');
  });

  it('sets applied date and +7 day follow-up when moving from saved to applied', () => {
    const resume = createSampleResume();
    const job = createJob({ title: 'Analyst', company: 'Paystack', description: 'SQL and Excel' });
    resume.target.jobId = job.id;

    const applied = moveTo(job, 'applied', [resume], [], '2026-03-01');
    expect(applied.status).toBe('applied');
    expect(applied.appliedOn).toBe('2026-03-01');
    expect(applied.followUpOn).toBe('2026-03-08');
    expect(applied.resumeId).toBe(resume.id);

    expect(followUpDue(applied, '2026-03-07')).toBe(false);
    expect(followUpDue(applied, '2026-03-08')).toBe(true);
    expect(dueFollowUps([applied], '2026-03-10')).toHaveLength(1);
  });

  it('clears follow-up when moving to interview, offer, closed, or back to saved', () => {
    const job = createJob({
      title: 'Manager',
      company: 'Acme',
      description: 'Lead team',
      status: 'applied',
      appliedOn: '2026-03-01',
      followUpOn: '2026-03-08',
    });

    expect(moveTo(job, 'interview', [], [], '2026-03-05').followUpOn).toBe('');
    expect(moveTo(job, 'offer', [], [], '2026-03-05').followUpOn).toBe('');
    expect(moveTo(job, 'closed', [], [], '2026-03-05').followUpOn).toBe('');

    const backToSaved = moveTo(job, 'saved', [], [], '2026-03-05');
    expect(backToSaved.appliedOn).toBe('');
    expect(backToSaved.followUpOn).toBe('');
  });

  it('formats job labels with sensible fallback', () => {
    expect(jobLabel({ title: 'Engineer', company: 'Moniepoint' })).toBe('Engineer · Moniepoint');
    expect(jobLabel({ title: '', company: '' })).toBe('Untitled job');
  });
});

describe('achievement coach helpers', () => {
  it('uses present tense for current roles and past tense otherwise', () => {
    expect(coachQuestions(true)[0]!.question).toContain('do you do');
    expect(coachQuestions(false)[0]!.question).toContain('did you do');
  });

  it('splits named tools cleanly', () => {
    expect(namedTools([{ id: 'tools', question: 'Tools?', answer: 'Excel, Salesforce and HubSpot' }], [])).toEqual(
      expect.arrayContaining(['Excel', 'Salesforce', 'HubSpot']),
    );
  });
});

describe('interview prep', () => {
  it('generates common questions referencing the role and company', () => {
    const resume = createSampleResume();
    const job = createJob({
      title: 'Customer Success Manager',
      company: 'Paystream Africa',
      description: 'Need Salesforce, Excel, and customer retention skills.',
    });
    const questions = commonQuestions(resume, job);
    expect(questions.length).toBeGreaterThanOrEqual(3);
    expect(questions.some((q) => q.question.includes('Tell me about yourself'))).toBe(true);
    expect(questions.some((q) => q.question.includes('Paystream Africa'))).toBe(true);
  });
});

describe('OCR page layout', () => {
  it('normalises common misread bullets before capitalised words', () => {
    const { lines } = layoutOcrPage(
      [
        {
          bbox: { x0: 50, y0: 100, x1: 400, y1: 120 },
          words: [
            { text: '¢', confidence: 80, bbox: { x0: 50, y0: 100, x1: 60, y1: 120 } },
            { text: 'Managed', confidence: 95, bbox: { x0: 68, y0: 100, x1: 140, y1: 120 } },
            { text: 'daily', confidence: 95, bbox: { x0: 148, y0: 100, x1: 190, y1: 120 } },
            { text: 'sales', confidence: 95, bbox: { x0: 198, y0: 100, x1: 240, y1: 120 } },
          ],
        },
      ],
      800,
    );
    expect(lines.length).toBe(1);
    expect(lines[0]!.kind).toBe('bullet');
    expect(lines[0]!.text).toBe('Managed daily sales');
  });
});
