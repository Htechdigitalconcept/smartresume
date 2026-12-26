// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { TestPrepPage } from '@/features/testprep/test-prep-page';
import {
  buildTest,
  SAMPLE_QUESTION,
  scoreTest,
  TEST_PACK_DEFINITIONS,
  TEST_QUESTION_COUNT,
} from '@/lib/testprep/questions';

const syncState = vi.hoisted(() => ({
  enabled: true,
  ready: true,
  email: null as string | null,
  name: null as string | null,
  avatarUrl: null as string | null,
  createdAt: null as string | null,
  status: 'idle' as const,
  lastSyncedAt: '',
  message: '',
}));
vi.mock('@/hooks/use-sync', () => ({
  useSync: () => syncState,
  useDeletionNote: () => '',
}));

const ATTEMPTS_KEY = 'smartresume:test-sprint-attempts';
const renderPage = () => render(createElement(MemoryRouter, null, createElement(TestPrepPage)));

beforeEach(() => {
  syncState.email = null;
  syncState.enabled = true;
  localStorage.removeItem(ATTEMPTS_KEY);
});

afterEach(() => cleanup());

describe('Test Sprint question packs', () => {
  it('tags every pack Premium and builds valid 12-question mocks', () => {
    expect(TEST_PACK_DEFINITIONS).toHaveLength(3);
    expect(TEST_PACK_DEFINITIONS.every((pack) => pack.premium === true)).toBe(true);

    for (const definition of TEST_PACK_DEFINITIONS) {
      const pack = buildTest(definition);
      expect(pack.questions).toHaveLength(TEST_QUESTION_COUNT);
      expect(pack.durationSeconds).toBe(12 * 60);
      expect(new Set(pack.questions.map((q) => q.id)).size).toBe(pack.questions.length);

      const counts = Object.fromEntries(
        ['Numerical reasoning', 'Verbal reasoning', 'Logic', 'General knowledge'].map((section) => [
          section,
          pack.questions.filter((q) => q.section === section).length,
        ]),
      );
      expect(counts).toEqual({
        'Numerical reasoning': 5,
        'Verbal reasoning': 3,
        Logic: 2,
        'General knowledge': 2,
      });

      for (const question of pack.questions) {
        expect(question.options).toHaveLength(4);
        expect(new Set(question.options).size).toBe(4);
        expect(question.answerIndex).toBeGreaterThanOrEqual(0);
        expect(question.answerIndex).toBeLessThan(question.options.length);
        expect(question.options[question.answerIndex]).toBeTruthy();
        expect(question.explanation.length).toBeGreaterThan(10);
      }
    }
  });

  it('keeps options valid and unique across many generated attempts', () => {
    for (const definition of TEST_PACK_DEFINITIONS) {
      for (let seed = 1; seed <= 120; seed += 1) {
        const pack = buildTest(definition, seed * 97 + definition.seed);
        for (const question of pack.questions) {
          expect(question.options, `${definition.id} seed ${seed}: ${question.prompt}`).toHaveLength(4);
          expect(new Set(question.options).size, `${definition.id} seed ${seed}: ${question.prompt}`).toBe(4);
          expect(question.options[question.answerIndex], `${definition.id} seed ${seed}: ${question.prompt}`).toBeTruthy();
        }
      }
    }
  });

  it('is deterministic for a seed and changes with a fresh attempt seed', () => {
    const definition = TEST_PACK_DEFINITIONS[0]!;
    expect(buildTest(definition, 42).questions).toEqual(buildTest(definition, 42).questions);
    expect(buildTest(definition, 42).questions).not.toEqual(buildTest(definition, 43).questions);
  });

  it('scores a perfect run at 100 and blanks at zero, section by section', () => {
    const pack = buildTest(TEST_PACK_DEFINITIONS[1]!);
    const perfect = scoreTest(pack.questions, pack.questions.map((q) => q.answerIndex));
    expect(perfect).toMatchObject({ correct: 12, total: 12, percent: 100 });
    expect(perfect.sections.every((s) => s.percent === 100)).toBe(true);

    const blank = scoreTest(pack.questions, pack.questions.map(() => null));
    expect(blank).toMatchObject({ correct: 0, percent: 0 });
    expect(blank.sections.find((s) => s.section === 'Numerical reasoning')).toMatchObject({ total: 5, correct: 0 });
  });

  it('keeps the free sample answer honest', () => {
    expect(SAMPLE_QUESTION.options[SAMPLE_QUESTION.answerIndex]).toBe('₦270,000');
  });
});

describe('Test Sprint page', () => {
  it('shows Premium tags, lets signed-out visitors try the sample, and keeps full mocks locked', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: /Test Sprint/ })).toBeTruthy();
    expect(screen.getAllByText('Premium').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(/Premium packs unlock with a free sign-in/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText('₦270,000'));
    fireEvent.click(screen.getByRole('button', { name: 'Check sample answer' }));
    expect(screen.getByText('Correct')).toBeTruthy();
    expect(screen.getByText(/8% of ₦250,000 is ₦20,000/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Start Mock 1/ }));
    expect(screen.queryByText(/Question 1 of 12/)).toBeNull();
  });

  it('runs a full timed mock end to end for a signed-in member and saves the score', async () => {
    syncState.email = 'ada@example.com';
    renderPage();
    expect(await screen.findByText(/Premium is unlocked/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Start Mock 1/ }));
    expect(await screen.findByText(/Question 1 of 12/)).toBeTruthy();
    expect(screen.getByRole('timer')).toBeTruthy();

    for (let i = 0; i < 12; i += 1) {
      fireEvent.click(screen.getAllByRole('radio')[0]!);
      if (i < 11) fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    }
    fireEvent.click(screen.getByRole('button', { name: /Submit mock/ }));

    expect(await screen.findByText(/You scored/)).toBeTruthy();
    expect(screen.getByText('Score by section')).toBeTruthy();
    expect(screen.getByText('Review every question')).toBeTruthy();

    const saved = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? '{}') as Record<string, { percent: number }>;
    expect(saved['banking-graduate-trainee']?.percent).toBeGreaterThanOrEqual(0);
  });
});
