// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/ai/use-ai', () => ({
  useAiProvider: () => ({ active: { id: 'test' }, loading: false, sentTo: 'a test provider' }),
}));
import { MemoryRouter, Route, Routes } from 'react-router';
import { AiProofreading, type AiProofState } from '@/features/check/ai-proofreading';
import { CheckPage } from '@/features/check/check-page';
import { createResume } from '@/lib/model/factory';
import type { Resume } from '@/lib/model/schema';
import { wipeAllData } from '@/lib/storage/backup';
import { getResume, saveResume, saveVersion } from '@/lib/storage/repo';
import { textFields } from '@/lib/writing/review';

const resumeWithSlip = () =>
  createResume({
    name: 'Slip CV',
    profile: { fullName: 'Jane Doe', headline: 'Accountant', email: 'jane@example.com' },
    sections: [
      {
        id: 'sec-sum',
        type: 'summary',
        title: 'Professional Summary',
        visible: true,
        content: 'experienced  accountant with strong excel skills.',
      },
      {
        id: 'sec-exp',
        type: 'experience',
        title: 'Work Experience',
        visible: true,
        items: [
          {
            id: 'exp-1',
            title: 'Accountant',
            organization: 'Acme',
            location: 'Lagos',
            start: '2021-01',
            end: '',
            current: true,
            bullets: [{ id: 'b-1', text: 'Managed payroll for 40 staff every month' }],
          },
        ],
      },
    ] as Resume['sections'],
  });

// Case-sensitive mini-dictionary, like the real Hunspell worker: correctly
// capitalised proper nouns (Japanese, Tokyo) pass; lowercase unknowns fail.
const MISSPELLED: Record<string, string[]> = {
  writting: ['writing'],
  Writting: ['writing'],
  japanese: ['Japanese'],
  tokyo: ['Tokyo'],
};

class FakeWorker {
  onmessage:
    | ((event: { data: { id: number; results?: { word: string; suggestions: string[] }[]; error?: string } }) => void)
    | null = null;
  onerror: (() => void) | null = null;
  postMessage(message: { id: number; words: string[] }) {
    const results = (message.words ?? [])
      .filter((w) => w in MISSPELLED)
      .map((w) => ({ word: w, suggestions: MISSPELLED[w] }));
    queueMicrotask(() => this.onmessage?.({ data: { id: message.id, results } }));
  }
  terminate() {}
}

beforeEach(async () => {
  await wipeAllData();
  (globalThis as { Worker?: unknown }).Worker = FakeWorker;
});
afterEach(() => cleanup());

describe('proofreading fix buttons', () => {
  it('applying a grammar fix updates the saved resume', async () => {
    const resume = resumeWithSlip();
    await saveResume(resume);
    render(
      createElement(
        MemoryRouter,
        { initialEntries: [`/resumes/${resume.id}/check`] },
        createElement(Routes, null, createElement(Route, { path: '/resumes/:id/check', element: createElement(CheckPage) })),
      ),
    );

    const tab = await screen.findByRole('tab', { name: /Proofreading/ }, { timeout: 8000 });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);

    const apply = await screen.findByRole('button', { name: 'Apply fix' });
    fireEvent.click(apply);

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Apply fix' })).toBeNull(), { timeout: 5000 });
    const saved = await getResume(resume.id);
    const summary = saved?.sections.find((s) => s.type === 'summary');
    expect(summary?.type === 'summary' ? summary.content : '').toBe('Experienced accountant with strong excel skills.');
  });

  it('applying a spelling suggestion replaces the word everywhere', async () => {
    const resume = createResume({
      name: 'Spell CV',
      profile: { fullName: 'Jane Doe', headline: 'Accountant', email: 'jane@example.com' },
      sections: [
        {
          id: 'sec-exp',
          type: 'experience',
          title: 'Work Experience',
          visible: true,
          items: [
            {
              id: 'exp-1',
              title: 'Accountant',
              organization: 'Acme',
              location: 'Lagos',
              start: '2021-01',
              end: '',
              current: true,
              bullets: [{ id: 'b-1', text: 'Writting customer letters every day' }],
            },
          ],
        },
      ] as Resume['sections'],
    });
    await saveResume(resume);
    render(
      createElement(
        MemoryRouter,
        { initialEntries: [`/resumes/${resume.id}/check`] },
        createElement(Routes, null, createElement(Route, { path: '/resumes/:id/check', element: createElement(CheckPage) })),
      ),
    );

    const tab = await screen.findByRole('tab', { name: /Proofreading/ }, { timeout: 8000 });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);

    const suggestion = await screen.findByRole('button', { name: 'writing' }, { timeout: 8000 });
    fireEvent.click(suggestion);

    // Optimistic: the row vanishes instantly, like Ignore, before saving finishes.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'writing' })).toBeNull(), { timeout: 2000 });

    await waitFor(
      async () => {
        const saved = await getResume(resume.id);
        const exp = saved?.sections.find((s) => s.type === 'experience');
        const bullet = exp?.type === 'experience' ? exp.items[0]?.bullets[0]?.text : '';
        expect(bullet).toBe('Writing customer letters every day');
      },
      { timeout: 5000 },
    );

    // Reopening the check page (fresh state, loaded from storage) must not
    // resurrect the word — the fix has to live in the saved resume.
    cleanup();
    render(
      createElement(
        MemoryRouter,
        { initialEntries: [`/resumes/${resume.id}/check`] },
        createElement(Routes, null, createElement(Route, { path: '/resumes/:id/check', element: createElement(CheckPage) })),
      ),
    );
    const reopenedTab = await screen.findByRole('tab', { name: /Proofreading/ }, { timeout: 8000 });
    fireEvent.mouseDown(reopenedTab);
    fireEvent.click(reopenedTab);
    await waitFor(() => expect(screen.queryByText('No spelling mistakes found.')).not.toBeNull(), { timeout: 8000 });
    expect(screen.queryByRole('button', { name: 'writing' })).toBeNull();
  });

  it('does not flag correctly capitalised sentence-start proper nouns', async () => {
    const resume = createResume({
      name: 'Proper CV',
      profile: { fullName: 'Jane Doe', headline: 'Accountant', email: 'jane@example.com' },
      sections: [
        {
          id: 'sec-sum',
          type: 'summary',
          title: 'Professional Summary',
          visible: true,
          content: 'Japanese clients improved every quarter. Tokyo office followed up nicely.',
        },
      ] as Resume['sections'],
    });
    await saveResume(resume);
    render(
      createElement(
        MemoryRouter,
        { initialEntries: [`/resumes/${resume.id}/check`] },
        createElement(Routes, null, createElement(Route, { path: '/resumes/:id/check', element: createElement(CheckPage) })),
      ),
    );

    const tab = await screen.findByRole('tab', { name: /Proofreading/ }, { timeout: 8000 });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);

    // The dictionary knows these words capitalised, so there is no bogus
    // "fix" that would replace the word with itself and never stick.
    await waitFor(() => expect(screen.queryByText('No spelling mistakes found.')).not.toBeNull(), { timeout: 8000 });
    expect(screen.queryByRole('button', { name: 'Japanese' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tokyo' })).toBeNull();
  });

  it('applying a grammar fix on a bullet field updates that bullet', async () => {
    const resume = createResume({
      name: 'Bullet CV',
      profile: { fullName: 'Jane Doe', headline: 'Accountant', email: 'jane@example.com' },
      sections: [
        {
          id: 'sec-exp',
          type: 'experience',
          title: 'Work Experience',
          visible: true,
          items: [
            {
              id: 'exp-1',
              title: 'Accountant',
              organization: 'Acme',
              location: 'Lagos',
              start: '2021-01',
              end: '',
              current: true,
              bullets: [{ id: 'b-1', text: 'managed payroll for 40 staff every month' }],
            },
          ],
        },
      ] as Resume['sections'],
    });
    await saveResume(resume);
    render(
      createElement(
        MemoryRouter,
        { initialEntries: [`/resumes/${resume.id}/check`] },
        createElement(Routes, null, createElement(Route, { path: '/resumes/:id/check', element: createElement(CheckPage) })),
      ),
    );

    const tab = await screen.findByRole('tab', { name: /Proofreading/ }, { timeout: 8000 });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);

    const apply = await screen.findByRole('button', { name: 'Apply fix' }, { timeout: 8000 });
    fireEvent.click(apply);

    await waitFor(
      async () => {
        const saved = await getResume(resume.id);
        const exp = saved?.sections.find((s) => s.type === 'experience');
        const bullet = exp?.type === 'experience' ? exp.items[0]?.bullets[0]?.text : '';
        expect(bullet).toBe('Managed payroll for 40 staff every month');
      },
      { timeout: 5000 },
    );
  });

  it('applying an AI suggestion updates the saved resume', async () => {
    const resume = resumeWithSlip();
    await saveResume(resume);
    const fields = textFields(resume);
    const bulletField = fields.find((f) => f.key === 'b-1');
    expect(bulletField).toBeTruthy();
    const done: AiProofState = {
      status: 'done',
      skipped: 0,
      suggestions: [
        {
          key: 'b-1',
          where: bulletField!.where,
          before: bulletField!.text,
          after: 'Handled payroll for a team of 40 people every month',
          reason: 'Clearer wording',
          caution: '',
        },
      ],
    };
    let currentState: AiProofState = done;
    const change = async (recipe: (draft: Resume) => void) => {
      await saveVersion(resume, 'manual', 'Before proofreading fixes');
      const next = structuredClone(resume);
      recipe(next);
      await saveResume(next);
      return true;
    };
    render(
      createElement(AiProofreading, {
        fields,
        state: currentState,
        onState: (next: AiProofState) => {
          currentState = next;
        },
        change,
      }),
    );

    const apply = await screen.findByRole('button', { name: 'Apply' }, { timeout: 8000 });
    fireEvent.click(apply);

    await waitFor(
      async () => {
        const saved = await getResume(resume.id);
        const exp = saved?.sections.find((s) => s.type === 'experience');
        const bullet = exp?.type === 'experience' ? exp.items[0]?.bullets[0]?.text : '';
        expect(bullet).toBe('Handled payroll for a team of 40 people every month');
      },
      { timeout: 5000 },
    );
  });
});
