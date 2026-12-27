// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { TestPrepPage } from '@/features/testprep/test-prep-page';
import { aptitudeTask } from '@/lib/ai/tasks';
import { buildPrompt } from '@/lib/ai/prompts';
import { CAREERS, scenariosFor } from '@/lib/testprep/careers';
import { generatePaper, validateAiQuestions } from '@/lib/testprep/generate';
import {
  buildLocalQuestions,
  fingerprintOf,
  PAPER_BLUEPRINT,
  SAMPLE_QUESTION,
  scoreTest,
  TEST_QUESTION_COUNT,
  TEST_SECTIONS,
  type TestSection,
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
vi.mock('@/features/ai/use-ai', () => ({
  useAiProvider: () => ({ loading: false, active: null, label: 'Rule-based assistant', sentTo: 'nobody' }),
  useBuiltinStatus: () => null,
}));

const ATTEMPTS_KEY = 'smartresume:test-sprint-attempts';
const SEEN_PREFIX = 'smartresume:test-sprint-seen:';
const renderPage = () => render(createElement(MemoryRouter, null, createElement(TestPrepPage)));

const sectionCounts = (questions: { section: TestSection }[]) =>
  Object.fromEntries(TEST_SECTIONS.map((section) => [section, questions.filter((q) => q.section === section).length]));

beforeEach(() => {
  syncState.email = null;
  syncState.enabled = true;
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('smartresume:test-sprint-')) localStorage.removeItem(key);
  }
});

afterEach(() => cleanup());

describe('Test Sprint career bank', () => {
  it('gives every listed career a usable scenario bank', () => {
    expect(new Set(CAREERS.map((c) => c.id)).size).toBe(CAREERS.length);
    for (const career of CAREERS) {
      const scenarios = scenariosFor(career.id);
      expect(scenarios.length, career.id).toBeGreaterThanOrEqual(5);
      expect(new Set(scenarios.map((s) => s.prompt)).size).toBe(scenarios.length);
      for (const scenario of scenarios) {
        const options = [scenario.correct, ...scenario.distractors];
        expect(options).toHaveLength(4);
        expect(new Set(options).size).toBe(4);
        expect(scenario.explanation.length).toBeGreaterThan(10);
      }
    }
    expect(scenariosFor('does-not-exist')).toEqual([]);
  });
});

describe('Test Sprint local paper builder', () => {
  it('builds a 12-question paper matching the blueprint for a chosen career', () => {
    const questions = buildLocalQuestions({ careerId: 'banking', seed: 42 });
    expect(questions).toHaveLength(TEST_QUESTION_COUNT);
    expect(sectionCounts(questions)).toEqual(PAPER_BLUEPRINT);
    expect(new Set(questions.map((q) => fingerprintOf(q.prompt))).size).toBe(questions.length);
    for (const question of questions) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.answerIndex).toBeGreaterThanOrEqual(0);
      expect(question.answerIndex).toBeLessThan(4);
      expect(question.options[question.answerIndex]).toBeTruthy();
      expect(question.explanation.length).toBeGreaterThan(10);
    }
  });

  it('keeps every question valid across many seeds and careers', () => {
    for (const careerId of ['banking', 'software', 'data', 'general']) {
      for (let seed = 1; seed <= 30; seed += 1) {
        const questions = buildLocalQuestions({ careerId, seed: seed * 131 });
        expect(questions, `${careerId} seed ${seed}`).toHaveLength(TEST_QUESTION_COUNT);
        for (const question of questions) {
          expect(new Set(question.options).size, `${careerId} seed ${seed}: ${question.prompt}`).toBe(4);
          expect(question.options[question.answerIndex]).toBeTruthy();
        }
      }
    }
  });

  it('is deterministic for a seed and varies with a fresh one', () => {
    const a = buildLocalQuestions({ careerId: 'software', seed: 42 });
    const b = buildLocalQuestions({ careerId: 'software', seed: 42 });
    const c = buildLocalQuestions({ careerId: 'software', seed: 43 });
    expect(a).toEqual(b);
    expect(a.map((q) => q.prompt)).not.toEqual(c.map((q) => q.prompt));
  });

  it('never repeats a question for the same person across papers', () => {
    const seen: string[] = [];
    const papers = [11, 22, 33].map((seed) => {
      const questions = buildLocalQuestions({ careerId: 'banking', seed, seen });
      seen.push(...questions.map((q) => fingerprintOf(q.prompt)));
      return questions;
    });
    const allFingerprints = papers.flatMap((paper) => paper.map((q) => fingerprintOf(q.prompt)));
    expect(new Set(allFingerprints).size).toBe(allFingerprints.length);
    for (const paper of papers) expect(paper).toHaveLength(TEST_QUESTION_COUNT);
  });

  it('still builds a full paper for a custom career with no local bank', () => {
    const questions = buildLocalQuestions({ careerId: 'custom', seed: 7 });
    expect(questions).toHaveLength(TEST_QUESTION_COUNT);
    expect(questions.some((q) => q.section === 'Career scenarios')).toBe(false);
  });

  it('scores a perfect run at 100 and blanks at zero', () => {
    const questions = buildLocalQuestions({ careerId: 'banking', seed: 3 });
    const perfect = scoreTest(questions, questions.map((q) => q.answerIndex));
    expect(perfect).toMatchObject({ correct: 12, total: 12, percent: 100 });
    const blank = scoreTest(questions, questions.map(() => null));
    expect(blank).toMatchObject({ correct: 0, percent: 0 });
    expect(blank.sections.find((s) => s.section === 'Numerical reasoning')).toMatchObject({
      total: PAPER_BLUEPRINT['Numerical reasoning'],
      correct: 0,
    });
  });

  it('keeps the free sample answer honest', () => {
    expect(SAMPLE_QUESTION.options[SAMPLE_QUESTION.answerIndex]).toBe('₦270,000');
  });
});

describe('Test Sprint paper generation', () => {
  it('rejects unusable, duplicate or already-seen AI questions', () => {
    const valid = {
      section: 'Career scenarios' as const,
      prompt: 'A teller notices a customer looks distressed while withdrawing savings. What should happen?',
      options: ['Verify quietly and offer help', 'Shout the balance across the hall', 'Refuse the withdrawal', 'Call security immediately'],
      answerIndex: 0,
      explanation: 'Discreet verification and an offer of help protect the customer without embarrassing them.',
    };
    const accepted = validateAiQuestions(
      [
        valid,
        valid, // duplicate inside the same paper
        { ...valid, prompt: 'A second valid scenario about a queue that keeps growing restless.', options: ['One', 'Two', 'Three', 'Four'] },
        { ...valid, prompt: 'This one has duplicate options in its list sadly.', options: ['Same', 'same', 'Other', 'Fourth'] },
        { ...valid, prompt: 'This one explains almost nothing at all here.', explanation: 'Short.' },
        { ...valid, prompt: 'This one has a broken answer key index set.', answerIndex: 9 },
        { ...valid, prompt: 'Tiny', options: ['A', 'B', 'C', 'D'] },
      ],
      [],
    );
    expect(accepted).toHaveLength(2);
    expect(accepted[0]?.prompt).toBe(valid.prompt);

    const seenFiltered = validateAiQuestions([valid], [fingerprintOf(valid.prompt)]);
    expect(seenFiltered).toHaveLength(0);
  });

  it('builds bank papers with no repeats for the same identity, in both modes', async () => {
    const identity = 'ada@example.com';
    const practice = await generatePaper({
      ai: null,
      careerId: 'banking',
      careerLabel: 'Banking & Finance',
      mode: 'practice',
      identity,
      seed: 5,
    });
    expect(practice.questions).toHaveLength(TEST_QUESTION_COUNT);
    expect(practice.source).toBe('bank');
    expect(practice.durationSeconds).toBe(0);

    const timed = await generatePaper({
      ai: null,
      careerId: 'banking',
      careerLabel: 'Banking & Finance',
      mode: 'timed',
      identity,
      seed: 6,
    });
    expect(timed.durationSeconds).toBe(12 * 60);
    expect(timed.source).toBe('bank');

    const firstSet = new Set(practice.questions.map((q) => fingerprintOf(q.prompt)));
    for (const question of timed.questions) {
      expect(firstSet.has(fingerprintOf(question.prompt))).toBe(false);
    }
  });
});

describe('Test Sprint AI task', () => {
  const blueprint = { numerical: 4, verbal: 2, logic: 2, gk: 1, scenarios: 3 };

  it('refuses to build a paper without a career', () => {
    expect(() => aptitudeTask({ career: '   ', blueprint })).toThrow();
  });

  it('carries the career, blueprint and avoid-list into the prompt', () => {
    const avoid = Array.from({ length: 55 }, (_, i) => `Practised question ${i + 1}`);
    const task = aptitudeTask({ career: 'Banking & Finance', level: 'Graduate trainee', blueprint, avoid });
    expect(task.request.kind).toBe('testprep');
    const input = task.request.input as { career: string; avoid: string[] };
    expect(input.career).toBe('Banking & Finance');
    expect(input.avoid).toHaveLength(40);
    expect(task.prompt).toContain('Banking & Finance');
    expect(task.prompt).toContain('Practised question 1');
  });

  it('instructs the model not to repeat practised questions', () => {
    const prompt = buildPrompt('testprep', {
      career: 'Banking & Finance',
      level: 'Graduate trainee',
      numerical: 4,
      verbal: 2,
      logic: 2,
      gk: 1,
      scenarios: 3,
      avoid: ['A question already practised'],
    });
    const flat = JSON.stringify(prompt);
    expect(flat).toContain('Banking & Finance');
    expect(flat).toContain('A question already practised');
    expect(flat.toLowerCase()).toContain('do not repeat');
  });
});

describe('Test Sprint page', () => {
  it('shows Premium tags, lets signed-out visitors try the sample, and keeps papers locked', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: /Test Sprint/ })).toBeTruthy();
    expect(screen.getAllByRole('img', { name: 'Premium' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Choose your career/).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: '₦270,000' }));
    expect(await screen.findByText(/8% of ₦250,000 is ₦20,000/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Sign in free to unlock/ }));
    expect(screen.queryByText(/Question 1 of 12/)).toBeNull();
  });

  it('runs guess-and-check practice, then a timed mock, never repeating a question', async () => {
    syncState.email = 'ada@example.com';
    renderPage();
    expect(await screen.findByRole('heading', { name: /Test Sprint/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Software Developer/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Start my practice/ }));

    // Practice mode: guess, instant check, explanation.
    expect(await screen.findByText(/Question 1 of 12/)).toBeTruthy();
    expect(screen.getByText(/Check-as-you-go/)).toBeTruthy();
    const pickFirstOption = () => {
      const options = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'));
      fireEvent.click(options[0]!);
    };
    pickFirstOption();
    expect(await screen.findByText(/Correct first try\.|Your first guess missed\./)).toBeTruthy();

    for (let i = 1; i < 12; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Next question/ }));
      pickFirstOption();
    }
    fireEvent.click(screen.getByRole('button', { name: /See my results/ }));

    expect(await screen.findByText(/Results — Software Developer practice/)).toBeTruthy();
    expect(screen.getByText('Review every question')).toBeTruthy();
    expect(screen.getByText(/First-guess instinct/)).toBeTruthy();

    const attempts = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? '[]') as {
      mode: string;
      percent: number;
      guessedTotal: number;
    }[];
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ mode: 'practice', guessedTotal: 12 });
    expect(attempts[0]!.percent).toBeGreaterThanOrEqual(0);

    const seenKey = `${SEEN_PREFIX}ada@example.com`;
    const seenAfterFirst = JSON.parse(localStorage.getItem(seenKey) ?? '[]') as { fp: string }[];
    expect(seenAfterFirst).toHaveLength(12);

    // Timed mock next: fresh paper, no repeats, clock running.
    fireEvent.click(screen.getByRole('button', { name: /New paper, same career/ }));
    expect(await screen.findByText(/Question 1 of 12/)).toBeTruthy();
    expect(screen.getByText(/Timed mock — the clock is running/)).toBeTruthy();

    for (let i = 0; i < 11; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Next question/ }));
    }
    fireEvent.click(screen.getByRole('button', { name: /See my results/ }));
    expect(await screen.findByText(/Results — Software Developer mock/)).toBeTruthy();

    const attemptsAfter = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? '[]') as { mode: string }[];
    expect(attemptsAfter.map((a) => a.mode)).toEqual(['practice', 'timed']);

    const seenFinal = JSON.parse(localStorage.getItem(seenKey) ?? '[]') as { fp: string }[];
    expect(new Set(seenFinal.map((e) => e.fp)).size).toBe(24);
  });
});
