/**
 * Builds one Test Sprint paper for the chosen career.
 *
 * With an AI provider active, the paper is written fresh by the `testprep`
 * AI task for that career — told which questions this person has already
 * practised so it does not repeat them. Every AI question is validated
 * (four distinct options, a usable answer key and explanation, not seen
 * before, not duplicated inside the paper); any shortfall is topped up from
 * the on-device question bank. Without AI, the bank builds the whole paper.
 * Either way, the finished paper's questions are recorded as seen, so the
 * next paper never repeats them.
 */
import { aptitudeTask, runTask, type AiPaperQuestion } from '@/lib/ai/tasks';
import type { ActiveProvider } from '@/lib/ai/settings';
import {
  buildLocalQuestions,
  fingerprintOf,
  PAPER_BLUEPRINT,
  TEST_QUESTION_COUNT,
  type TestQuestion,
  type TestSection,
} from './questions';
import { appendSeen, loadSeen } from './seen';

export type PaperMode = 'timed' | 'practice';

export interface Paper {
  id: string;
  title: string;
  careerLabel: string;
  careerId: string;
  level: string;
  mode: PaperMode;
  /** 'ai' when the paper was mostly AI-written for this career; 'bank' when built on-device. */
  source: 'ai' | 'bank';
  questions: TestQuestion[];
  /** 0 in practice mode (no clock). */
  durationSeconds: number;
}

export const PAPER_DURATION_SECONDS = 12 * 60;

/** Filters an AI reply down to usable, unseen, non-duplicated questions. */
export function validateAiQuestions(items: readonly AiPaperQuestion[], seenFingerprints: readonly string[]): TestQuestion[] {
  const seen = new Set(seenFingerprints);
  const used = new Set<string>();
  const out: TestQuestion[] = [];
  for (const item of items) {
    const prompt = item.prompt.trim();
    const explanation = item.explanation.trim();
    const options = item.options.map((o) => o.trim());
    if (prompt.length < 10 || explanation.length < 10) continue;
    if (options.length !== 4 || options.some((o) => !o)) continue;
    if (new Set(options.map((o) => o.toLowerCase())).size !== 4) continue;
    if (!Number.isInteger(item.answerIndex) || item.answerIndex < 0 || item.answerIndex > 3) continue;
    const fp = fingerprintOf(prompt);
    if (seen.has(fp) || used.has(fp)) continue;
    used.add(fp);
    out.push({ id: `ai-${fp}`, section: item.section, prompt, options, answerIndex: item.answerIndex, explanation });
  }
  return out;
}

function deficitCounts(accepted: readonly TestQuestion[]): Record<TestSection, number> {
  const counts = { ...PAPER_BLUEPRINT };
  for (const q of accepted) counts[q.section] = Math.max(0, counts[q.section] - 1);
  return counts;
}

export interface GeneratePaperArgs {
  ai: ActiveProvider | null;
  careerId: string;
  careerLabel: string;
  level?: string;
  mode: PaperMode;
  identity: string;
  seed?: number;
}

export async function generatePaper(args: GeneratePaperArgs): Promise<Paper> {
  const seed = args.seed ?? 1;
  const seen = loadSeen(args.identity);
  const seenFingerprints = seen.map((e) => e.fp);

  let accepted: TestQuestion[] = [];
  let aiCount = 0;
  if (args.ai) {
    try {
      const run = await runTask(
        args.ai,
        aptitudeTask({
          career: args.careerLabel,
          level: args.level ?? '',
          blueprint: {
            numerical: PAPER_BLUEPRINT['Numerical reasoning'],
            verbal: PAPER_BLUEPRINT['Verbal reasoning'],
            logic: PAPER_BLUEPRINT.Logic,
            gk: PAPER_BLUEPRINT['General knowledge'],
            scenarios: PAPER_BLUEPRINT['Career scenarios'],
          },
          avoid: seen.slice(-30).map((e) => e.text),
        }),
      );
      accepted = validateAiQuestions(run.data.questions, seenFingerprints);
      aiCount = accepted.length;
    } catch {
      // No usable AI paper (offline, quota, bad reply): the bank builds it instead.
      accepted = [];
      aiCount = 0;
    }
  }

  if (accepted.length < TEST_QUESTION_COUNT) {
    const exclude = [...seenFingerprints, ...accepted.map((q) => fingerprintOf(q.prompt))];
    const local = buildLocalQuestions({
      careerId: args.careerId,
      seed: seed + 104729,
      seen: exclude,
      counts: deficitCounts(accepted),
    });
    accepted = [...accepted, ...local].slice(0, TEST_QUESTION_COUNT);
  }
  if (accepted.length < TEST_QUESTION_COUNT) {
    const extra = buildLocalQuestions({
      careerId: args.careerId,
      seed: seed + 99991,
      seen: [...seenFingerprints, ...accepted.map((q) => fingerprintOf(q.prompt))],
      counts: { 'Numerical reasoning': TEST_QUESTION_COUNT },
    });
    accepted = [...accepted, ...extra].slice(0, TEST_QUESTION_COUNT);
  }

  appendSeen(
    args.identity,
    accepted.map((q) => ({ fp: fingerprintOf(q.prompt), text: q.prompt })),
  );

  return {
    id: `${args.careerId}-${args.mode}-${seed}`,
    title: `${args.careerLabel} ${args.mode === 'timed' ? 'mock' : 'practice'}`,
    careerLabel: args.careerLabel,
    careerId: args.careerId,
    level: args.level ?? '',
    mode: args.mode,
    source: aiCount >= 9 ? 'ai' : 'bank',
    questions: accepted,
    durationSeconds: args.mode === 'timed' ? PAPER_DURATION_SECONDS : 0,
  };
}
