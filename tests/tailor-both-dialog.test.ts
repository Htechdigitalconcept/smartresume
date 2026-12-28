// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { createJob, createResume } from '@/lib/model/factory';

const mocks = vi.hoisted(() => ({
  saveResume: vi.fn(async (r: unknown) => r),
  saveLetter: vi.fn(async (l: unknown) => l),
  saveJob: vi.fn(async (j: unknown) => j),
  saveVersion: vi.fn(async () => undefined),
  logActivity: vi.fn(async () => undefined),
  tailorApplication: vi.fn(),
}));

vi.mock('@/lib/storage/repo', async (importOriginal) => {
  const actual = await importOriginal<typeof Repo>();
  return {
    ...actual,
    saveResume: mocks.saveResume,
    saveLetter: mocks.saveLetter,
    saveJob: mocks.saveJob,
    saveVersion: mocks.saveVersion,
    logActivity: mocks.logActivity,
  };
});

vi.mock('@/features/ai/tailor-application', () => ({ tailorApplication: mocks.tailorApplication }));

vi.mock('@/features/ai/use-ai', () => ({
  useAiProvider: () => ({
    loading: false,
    active: { id: 'builtin', config: { apiKey: '', model: '', baseUrl: '' } },
    builtinLocked: false,
    label: 'Built-in AI',
    sentTo: 'Google’s Gemini AI',
  }),
  useBuiltinStatus: () => ({ service: 'gemini', remaining: 8, limit: 500, resetsAt: '2030-01-01T00:00:00.000Z', plan: 'premium', credits: 8 }),
}));

vi.mock('@/hooks/use-premium-gate', () => ({ usePremiumGate: () => () => false }));

import type * as Repo from '@/lib/storage/repo';
import { TailorBothDialog } from '@/features/applications/tailor-both-dialog';

afterEach(() => cleanup());

describe('one-click tailor dialog', () => {
  it('saves the tailored CV and letter, links them to the job, and shows both', async () => {
    const original = createResume({ name: 'Adaeze CV' });
    const tailored = createResume({ name: 'Adaeze CV – Accountant at Acme Ltd' });
    mocks.tailorApplication.mockResolvedValue({
      resume: tailored,
      letter: { greeting: 'Dear Hiring Manager,', paragraphs: ['I would love to join Acme Ltd.'], signOff: 'Kind regards', source: 'ai' },
      errors: [],
    });
    const job = createJob({ title: 'Accountant', company: 'Acme Ltd', description: 'Acme needs an accountant.', resumeId: original.id });

    render(createElement(MemoryRouter, null, createElement(TailorBothDialog, { job, resumes: [original], onClose: () => undefined })));

    expect(screen.getByText(/8 credits left this month/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tailor both/ }));

    expect(await screen.findByText('Your tailored application is ready.')).toBeTruthy();
    expect(mocks.saveResume).toHaveBeenCalledWith(tailored);
    expect(mocks.saveLetter).toHaveBeenCalledOnce();
    const letterArg = mocks.saveLetter.mock.calls[0]![0] as { resumeId: string; jobId: string; paragraphs: string[] };
    expect(letterArg.resumeId).toBe(tailored.id);
    expect(letterArg.jobId).toBe(job.id);
    expect(letterArg.paragraphs).toEqual(['I would love to join Acme Ltd.']);
    expect(mocks.saveJob).toHaveBeenCalledWith(expect.objectContaining({ id: job.id, resumeId: tailored.id }));
    const cvLink = screen.getByRole('link', { name: 'Open tailored CV' });
    expect(cvLink.getAttribute('href')).toBe(`/resumes/${tailored.id}`);
    expect(screen.getByRole('link', { name: 'Open cover letter' }).getAttribute('href')).toMatch(/^\/letters\//);
    await waitFor(() => expect(mocks.logActivity).toHaveBeenCalled());
  });
});
