import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Clock3,
  GraduationCap,
  ListChecks,
  Lock,
  MousePointerClick,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, Meter, PageHeader, ScoreRing } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form';
import { BuiltinOffer } from '@/features/ai/builtin-offer';
import { useAiProvider } from '@/features/ai/use-ai';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { useSync } from '@/hooks/use-sync';
import { careerById, CAREERS } from '@/lib/testprep/careers';
import { generatePaper, type Paper, type PaperMode } from '@/lib/testprep/generate';
import { SAMPLE_QUESTION, scoreTest, type TestQuestion, type TestScore } from '@/lib/testprep/questions';
import { seenIdentityFor } from '@/lib/testprep/seen';
import { isLockedPremium } from '@/lib/templates/registry';
import { cn } from '@/lib/utils';

const ATTEMPTS_KEY = 'smartresume:test-sprint-attempts';
const LEVELS = ['Graduate trainee', 'Entry level (0–2 years)', 'Experienced (3–5 years)', 'Senior / specialist'];

interface StoredAttempt {
  careerLabel: string;
  mode: PaperMode;
  percent: number;
  correct: number;
  total: number;
  guessedCorrect: number;
  guessedTotal: number;
  elapsedSeconds: number;
  completedAt: string;
}

interface AttemptResult {
  paper: Paper;
  answers: (number | null)[];
  guesses: Record<number, number>;
  score: TestScore;
  elapsedSeconds: number;
  completedAt: string;
}

const formatClock = (totalSeconds: number) => {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function loadAttempts(): StoredAttempt[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? '[]') as unknown;
    return Array.isArray(parsed) ? (parsed as StoredAttempt[]) : [];
  } catch {
    return [];
  }
}

function PremiumBadge() {
  return (
    <Badge tone="amber">
      <Sparkles className="h-3 w-3" aria-hidden />
      Premium
    </Badge>
  );
}

function SampleQuestion() {
  const q = SAMPLE_QUESTION;
  const [chosen, setChosen] = useState<number | null>(null);
  return (
    <Card>
      <CardHeader title="Try one free — no sign-in needed" action={<Badge tone="green">Free sample</Badge>} />
      <CardBody>
        <p className="text-sm text-slate-500">
          {q.section} · Pick an answer and check yourself instantly.
        </p>
        <p className="mt-3 font-medium">{q.prompt}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {q.options.map((option, i) => {
            const isCorrect = i === q.answerIndex;
            const isPicked = chosen === i;
            return (
              <button
                key={option}
                type="button"
                disabled={chosen !== null}
                onClick={() => setChosen(i)}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
                  chosen === null && 'hover:border-brand-300 hover:bg-brand-50',
                  chosen !== null && isCorrect && 'border-emerald-300 bg-emerald-50 font-medium text-emerald-900',
                  chosen !== null && isPicked && !isCorrect && 'border-rose-300 bg-rose-50 text-rose-900',
                  chosen !== null && !isPicked && !isCorrect && 'border-slate-200 text-slate-500',
                )}
              >
                <span>{option}</span>
                {chosen !== null && isCorrect && <Check className="h-4 w-4 shrink-0" aria-hidden />}
                {chosen !== null && isPicked && !isCorrect && <X className="h-4 w-4 shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>
        {chosen !== null && (
          <p className="mt-3 flex items-start gap-2 text-sm text-slate-600">
            {chosen === q.answerIndex ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden />
            )}
            <span>
              {chosen === q.answerIndex ? 'Correct — ' : 'Not quite — '}
              {q.explanation}
            </span>
          </p>
        )}
      </CardBody>
    </Card>
  );
}

interface RunnerSubmission {
  answers: (number | null)[];
  guesses: Record<number, number>;
  elapsedSeconds: number;
}

function PaperRunner({
  paper,
  onSubmit,
  onExit,
}: {
  paper: Paper;
  onSubmit: (submission: RunnerSubmission) => void;
  onExit: () => void;
}) {
  const timed = paper.mode === 'timed';
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => paper.questions.map(() => null));
  const [guesses, setGuesses] = useState<Record<number, number>>({});
  const [revealed, setRevealed] = useState(false);
  const [remaining, setRemaining] = useState(paper.durationSeconds);
  const answersRef = useRef(answers);
  const guessesRef = useRef(guesses);
  const remainingRef = useRef(remaining);
  const startedRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const question = paper.questions[index]!;
  const isLast = index === paper.questions.length - 1;
  const answeredCount = answers.filter((a) => a !== null).length;

  const finish = useCallback(
    (finalAnswers: (number | null)[], finalGuesses: Record<number, number>) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onSubmit({
        answers: finalAnswers,
        guesses: finalGuesses,
        elapsedSeconds: timed
          ? paper.durationSeconds - remainingRef.current
          : Math.round((Date.now() - (startedRef.current ?? Date.now())) / 1000),
      });
    },
    [onSubmit, paper.durationSeconds, timed],
  );
  const finishRef = useRef(finish);
  useEffect(() => {
    startedRef.current = Date.now();
  }, []);
  useEffect(() => {
    finishRef.current = finish;
  });
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    guessesRef.current = guesses;
  }, [guesses]);
  useEffect(() => {
    remainingRef.current = remaining;
    if (timed && remaining === 0) finishRef.current(answersRef.current, guessesRef.current);
  }, [remaining, timed]);
  useEffect(() => {
    if (!timed) return undefined;
    const timer = setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(timer);
  }, [timed]);

  const choose = (optionIndex: number) => {
    if (!timed && revealed) return;
    setAnswers((prev) => {
      const next = [...prev];
      next[index] = optionIndex;
      return next;
    });
    setGuesses((prev) => (prev[index] === undefined ? { ...prev, [index]: optionIndex } : prev));
    if (!timed) setRevealed(true);
  };

  const advance = () => {
    if (isLast) {
      finish(answersRef.current, guessesRef.current);
      return;
    }
    setIndex((i) => Math.min(paper.questions.length - 1, i + 1));
    setRevealed(false);
  };

  return (
    // One-screen paper: sized to the viewport (mobile shell header + main
    // padding, then the desktop sidebar layout) so a question, its options
    // and the Back/Next controls are always visible without page scrolling.
    // Only the question body scrolls internally, and only on short screens.
    <div className="mx-auto flex h-[calc(100dvh-7.5rem)] w-full max-w-3xl min-h-0 flex-col gap-3 lg:h-[calc(100dvh-3rem)]">
      <div className="shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold tracking-tight sm:text-lg">{paper.title}</h2>
            <p className="mt-0.5 hidden text-sm text-slate-500 sm:block">
              {paper.level ? `${paper.level} · ` : ''}
              {timed ? 'Timed mock — the clock is running.' : 'Practice — guess, check, learn as you go.'}
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={onExit}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Exit
          </Button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <PremiumBadge />
          {timed ? (
            <Badge tone={remaining <= 60 ? 'red' : 'neutral'}>
              <Timer className="h-3 w-3" aria-hidden />
              {formatClock(remaining)}
            </Badge>
          ) : (
            <Badge tone="green">
              <MousePointerClick className="h-3 w-3" aria-hidden />
              Check-as-you-go
            </Badge>
          )}
          <Badge tone={paper.source === 'ai' ? 'brand' : 'neutral'} className="hidden min-[430px]:inline-flex">
            <Sparkles className="h-3 w-3" aria-hidden />
            {paper.source === 'ai' ? 'AI-written paper' : 'Built-in question bank'}
          </Badge>
        </div>
      </div>

      <div className="shrink-0">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Question {index + 1} of {paper.questions.length} · {question.section}
          </span>
          <span>{answeredCount} answered</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={answeredCount} aria-valuemin={0} aria-valuemax={paper.questions.length} aria-label="Questions answered">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(answeredCount / paper.questions.length) * 100}%` }} />
        </div>
      </div>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <CardBody className="min-h-0 flex-1 overflow-y-auto">
          <p className="text-[15px] leading-snug font-medium sm:text-base">{question.prompt}</p>
          <div className="mt-3 grid gap-2 sm:gap-2.5">
            {question.options.map((option, i) => {
              const picked = answers[index] === i;
              const showCorrect = !timed && revealed && i === question.answerIndex;
              const showWrong = !timed && revealed && picked && i !== question.answerIndex;
              return (
                <button
                  key={`${question.id}-${i}`}
                  type="button"
                  aria-pressed={picked}
                  disabled={!timed && revealed}
                  onClick={() => choose(i)}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm leading-snug transition-colors sm:py-3',
                    picked && timed && 'border-brand-400 bg-brand-50 font-medium text-brand-900',
                    !picked && 'border-slate-200 hover:border-brand-300 hover:bg-brand-50',
                    showCorrect && 'border-emerald-300 bg-emerald-50 font-medium text-emerald-900',
                    showWrong && 'border-rose-300 bg-rose-50 text-rose-900',
                  )}
                >
                  <span>
                    <span className="mr-2 font-semibold text-slate-400">{String.fromCharCode(65 + i)}.</span>
                    {option}
                  </span>
                  {showCorrect && <Check className="h-4 w-4 shrink-0" aria-hidden />}
                  {showWrong && <X className="h-4 w-4 shrink-0" aria-hidden />}
                </button>
              );
            })}
          </div>

          {!timed && revealed && (
            <p className="mt-3 flex items-start gap-2 text-sm leading-snug text-slate-600 sm:mt-4" role="status">
              {answers[index] === question.answerIndex ? (
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden />
              )}
              <span>
                {answers[index] === question.answerIndex
                  ? 'Correct first try. '
                  : answers[index] === null
                    ? 'No guess recorded. '
                    : 'Your first guess missed. '}
                {question.explanation}
              </span>
            </p>
          )}

        </CardBody>
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
          <Button
            type="button"
            variant="ghost"
            disabled={index === 0}
            onClick={() => {
              setIndex((i) => Math.max(0, i - 1));
              setRevealed(answers[index - 1] !== null);
            }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back
          </Button>
          {!timed && !revealed ? (
            <p className="hidden flex-1 text-center text-xs text-slate-400 md:block">
              Tap an answer to check it instantly — your first guess is what counts.
            </p>
          ) : (
            <span className="flex-1" />
          )}
          <Button type="button" onClick={advance}>
            {isLast ? 'See my results' : 'Next question'}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </Card>
    </div>
  );
}

function ResultsReview({ result, onAgain, onSetup }: { result: AttemptResult; onAgain: () => void; onSetup: () => void }) {
  const { paper, answers, score } = result;
  const guessEntries = Object.entries(result.guesses).map(([key, value]) => [Number(key), value] as const);
  const guessedCorrect = guessEntries.filter(([i, g]) => paper.questions[i]?.answerIndex === g).length;
  const weakest = useMemo(
    () =>
      [...score.sections]
        .filter((s) => s.total > 0)
        .sort((a, b) => a.percent - b.percent)[0],
    [score.sections],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Results — {paper.title}</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {score.correct} of {score.total} correct · {formatClock(result.elapsedSeconds)} · {paper.source === 'ai' ? 'AI-written paper' : 'Built-in question bank'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={onAgain}>
            <RotateCcw className="h-4 w-4" aria-hidden />
            New paper, same career
          </Button>
          <Button type="button" variant="outline" onClick={onSetup}>
            Change career
          </Button>
        </div>
      </div>

      <Card>
        <CardBody>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <ScoreRing score={score.percent} label="Overall score" />
            <div className="min-w-0 flex-1 space-y-3">
              {score.sections
                .filter((s) => s.total > 0)
                .map((s) => (
                  <div key={s.section}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{s.section}</span>
                      <span className="text-slate-500">
                        {s.correct}/{s.total} · {s.percent}%
                      </span>
                    </div>
                    <div className="mt-1">
                      <Meter value={s.percent} label={`${s.section}: ${s.percent} percent`} />
                    </div>
                  </div>
                ))}
              {weakest && (
                <p className="text-sm text-slate-500">
                  Weakest section: <span className="font-medium text-slate-700">{weakest.section}</span> — your next paper brings
                  fresh questions, and your guesses show where instinct needs sharpening.
                </p>
              )}
              {guessEntries.length > 0 && (
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <MousePointerClick className="h-4 w-4 shrink-0 text-brand-500" aria-hidden />
                  First-guess instinct: <span className="font-medium text-slate-700">{guessedCorrect} of {guessEntries.length} right</span> before checking.
                </p>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Review every question" />
        <CardBody>
          <div className="space-y-6">
            {paper.questions.map((q: TestQuestion, qi) => {
              const picked = answers[qi];
              return (
                <div key={q.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{q.section}</Badge>
                    {picked === q.answerIndex ? (
                      <Badge tone="green">
                        <Check className="h-3 w-3" aria-hidden /> Correct
                      </Badge>
                    ) : picked === null ? (
                      <Badge tone="amber">Skipped</Badge>
                    ) : (
                      <Badge tone="red">
                        <X className="h-3 w-3" aria-hidden /> Wrong
                      </Badge>
                    )}
                  </div>
                  <p className="mt-2 font-medium">
                    {qi + 1}. {q.prompt}
                  </p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {q.options.map((option, oi) => (
                      <li
                        key={`${q.id}-${oi}`}
                        className={cn(
                          'flex items-center gap-2 rounded-md px-2 py-1.5',
                          oi === q.answerIndex && 'bg-emerald-50 font-medium text-emerald-900',
                          oi === picked && oi !== q.answerIndex && 'bg-rose-50 text-rose-900',
                          oi !== q.answerIndex && oi !== picked && 'text-slate-500',
                        )}
                      >
                        {oi === q.answerIndex && <Check className="h-4 w-4 shrink-0" aria-hidden />}
                        {oi === picked && oi !== q.answerIndex && <X className="h-4 w-4 shrink-0" aria-hidden />}
                        <span>
                          {option}
                          {oi === q.answerIndex && <span className="text-emerald-600"> — correct answer</span>}
                          {oi === picked && oi !== q.answerIndex && <span> — your answer</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm text-slate-600">{q.explanation}</p>
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

export function TestPrepPage() {
  useDocumentTitle('Test Sprint · Premium aptitude practice');
  const sync = useSync();
  const gate = usePremiumGate({
    message: 'Full Test Sprint papers are Premium and free with a sign-in — it also backs up and syncs your work across devices.',
  });
  const locked = isLockedPremium(true, sync.enabled, sync.email);
  const { active: provider, sentTo } = useAiProvider();

  const [careerId, setCareerId] = useState('banking');
  const [customCareer, setCustomCareer] = useState('');
  const [level, setLevel] = useState(LEVELS[0]!);
  const [attempts, setAttempts] = useState<StoredAttempt[]>(() => loadAttempts());
  const [paper, setPaper] = useState<Paper | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [busy, setBusy] = useState(false);

  const identity = seenIdentityFor(sync.email);
  const customLabel = customCareer.trim().slice(0, 48);
  const effectiveCareerId = careerId === 'custom' ? 'custom' : careerId;
  const careerLabel =
    careerId === 'custom' ? customLabel || 'Your career' : careerById(careerId)?.label ?? 'General';
  const practiceCount = attempts.filter((a) => a.mode === 'practice').length;
  const timedCount = attempts.filter((a) => a.mode === 'timed').length;
  const nextMode: PaperMode = practiceCount <= timedCount ? 'practice' : 'timed';

  // A paper is a one-screen surface: always enter it from the top, never
  // halfway down wherever the Start button happened to sit on the setup page.
  useEffect(() => {
    if (paper) window.scrollTo({ top: 0 });
  }, [paper]);

  const startPaper = useCallback(async () => {
    if (gate(true)) return;
    if (careerId === 'custom' && !customLabel) return;
    setBusy(true);
    try {
      const next = await generatePaper({
        ai: provider,
        careerId: effectiveCareerId,
        careerLabel,
        level,
        mode: nextMode,
        identity,
        seed: 104729 + attempts.length * 7919 + practiceCount * 131 + timedCount * 17,
      });
      setResult(null);
      setPaper(next);
    } finally {
      setBusy(false);
    }
  }, [attempts.length, careerId, careerLabel, customLabel, effectiveCareerId, gate, identity, level, nextMode, practiceCount, provider, timedCount]);

  const handleSubmit = useCallback(
    (submission: RunnerSubmission) => {
      if (!paper) return;
      const score = scoreTest(paper.questions, submission.answers);
      const guessEntries = Object.entries(submission.guesses).map(([key, value]) => [Number(key), value] as const);
      const guessedCorrect = guessEntries.filter(([i, g]) => paper.questions[i]?.answerIndex === g).length;
      const completed: AttemptResult = {
        paper,
        answers: submission.answers,
        guesses: submission.guesses,
        score,
        elapsedSeconds: submission.elapsedSeconds,
        completedAt: new Date().toISOString(),
      };
      setResult(completed);
      const record: StoredAttempt = {
        careerLabel: paper.careerLabel,
        mode: paper.mode,
        percent: score.percent,
        correct: score.correct,
        total: score.total,
        guessedCorrect,
        guessedTotal: guessEntries.length,
        elapsedSeconds: submission.elapsedSeconds,
        completedAt: completed.completedAt,
      };
      setAttempts((prev) => {
        const nextAttempts = [...prev, record].slice(-24);
        try {
          localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(nextAttempts));
        } catch {
          // Storage unavailable — the result still shows for this visit.
        }
        return nextAttempts;
      });
    },
    [paper],
  );

  if (paper && !result) {
    // No page header here: the runner fills the viewport (see PaperRunner).
    return <PaperRunner paper={paper} onSubmit={handleSubmit} onExit={() => setPaper(null)} />;
  }

  if (paper && result) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Test Sprint"
          description="Marked instantly, with a worked explanation for every question."
          actions={<PremiumBadge />}
        />
        <ResultsReview
          result={result}
          onAgain={() => void startPaper()}
          onSetup={() => {
            setResult(null);
            setPaper(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Test Sprint"
        description="Got a screening test invite? Choose your career and get a fresh 12-question aptitude paper — written by AI for your role when AI is on, instant from the built-in bank when it is not. Papers never repeat questions you have already practised."
        actions={<PremiumBadge />}
      />

      <SampleQuestion />

      <Card>
        <CardHeader title="Step 1 — Choose your career" action={<Briefcase className="h-5 w-5 text-slate-400" aria-hidden />} />
        <CardBody>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Career">
            {CAREERS.map((career) => (
              <button
                key={career.id}
                type="button"
                aria-pressed={careerId === career.id}
                onClick={() => setCareerId(career.id)}
                className={cn(
                  'rounded-xl border px-3 py-3 text-left transition-colors',
                  careerId === career.id
                    ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400'
                    : 'border-slate-200 hover:border-brand-300 hover:bg-brand-50',
                )}
              >
                <span className="block text-sm font-medium">{career.label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{career.blurb}</span>
              </button>
            ))}
            <button
              type="button"
              aria-pressed={careerId === 'custom'}
              onClick={() => setCareerId('custom')}
              className={cn(
                'rounded-xl border px-3 py-3 text-left transition-colors',
                careerId === 'custom'
                  ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400'
                  : 'border-slate-200 hover:border-brand-300 hover:bg-brand-50',
              )}
            >
              <span className="block text-sm font-medium">Something else</span>
              <span className="mt-0.5 block text-xs text-slate-500">Type your own career — AI writes the paper for it.</span>
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {careerId === 'custom' && (
              <div>
                <label htmlFor="testprep-career" className="mb-1 block text-sm font-medium text-slate-700">
                  Your career
                </label>
                <Input
                  id="testprep-career"
                  value={customCareer}
                  onChange={(e) => setCustomCareer(e.target.value)}
                  placeholder="E.g. marine engineer, pharmacist…"
                  maxLength={48}
                />
              </div>
            )}
            <div>
              <label htmlFor="testprep-level" className="mb-1 block text-sm font-medium text-slate-700">
                Level you are applying for
              </label>
              <Select id="testprep-level" value={level} onChange={(e) => setLevel(e.target.value)}>
                {LEVELS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-xs text-slate-400">Papers are pitched at this level.</p>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Step 2 — Pick how to practise" action={<ListChecks className="h-5 w-5 text-slate-400" aria-hidden />} />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2">
            <div
              className={cn(
                'rounded-xl border px-4 py-4',
                nextMode === 'practice' ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400' : 'border-slate-200',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium">
                  <MousePointerClick className="h-4 w-4 text-brand-600" aria-hidden />
                  Guess &amp; check
                </span>
                {nextMode === 'practice' && <Badge tone="brand">Up next</Badge>}
              </div>
              <p className="mt-1.5 text-sm text-slate-500">
                No clock. Tap an answer to see instantly whether your guess was right, with the working explained — build instinct
                question by question.
              </p>
            </div>
            <div
              className={cn(
                'rounded-xl border px-4 py-4',
                nextMode === 'timed' ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-400' : 'border-slate-200',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium">
                  <Timer className="h-4 w-4 text-brand-600" aria-hidden />
                  Timed mock
                </span>
                {nextMode === 'timed' && <Badge tone="brand">Up next</Badge>}
              </div>
              <p className="mt-1.5 text-sm text-slate-500">
                The real thing: 12 questions, 12 minutes, no peeking. Your first instinct on every question is recorded, then marked
                at the end.
              </p>
            </div>
          </div>

          {provider ? (
            <p className="mt-4 flex items-start gap-2 text-sm text-slate-500">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden />
              <span>
                AI is on ({sentTo}), so your {nextMode === 'practice' ? 'practice' : 'mock'} paper will be written fresh for{' '}
                <span className="font-medium text-slate-700">{careerLabel}</span> at {level.toLowerCase()} level — and told which
                questions you have already practised so it never repeats them.
              </span>
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="flex items-start gap-2 text-sm text-slate-500">
                <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <span>
                  AI is off, so your paper is built instantly from the built-in question bank for{' '}
                  <span className="font-medium text-slate-700">{careerLabel}</span>. Turn on free AI and every paper is written fresh
                  for your career instead.
                </span>
              </p>
              <BuiltinOffer onEnabled={() => undefined} />
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="button" size="lg" disabled={busy || (careerId === 'custom' && !customLabel)} onClick={() => void startPaper()}>
              {busy ? (
                <>Setting up your paper…</>
              ) : locked ? (
                <>
                  <Lock className="h-4 w-4" aria-hidden />
                  Sign in free to unlock
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden />
                  Start my {nextMode === 'practice' ? 'practice' : 'timed mock'} — {careerLabel}
                </>
              )}
            </Button>
            {locked && (
              <span className="text-sm text-slate-500">
                Premium papers are free with an account — it also syncs your work across devices.
              </span>
            )}
            {careerId === 'custom' && !customLabel && (
              <span className="text-sm text-slate-500">Type your career above to build your paper.</span>
            )}
          </div>

          {attempts.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <p className="text-sm font-medium">Your recent papers</p>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-500">
                {attempts.slice(-3).reverse().map((attempt, i) => (
                  <li key={`${attempt.completedAt}-${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge tone={attempt.mode === 'timed' ? 'neutral' : 'green'}>
                      {attempt.mode === 'timed' ? 'Timed mock' : 'Guess & check'}
                    </Badge>
                    <span className="font-medium text-slate-700">{attempt.careerLabel}</span>
                    <span>
                      {attempt.percent}% ({attempt.correct}/{attempt.total}) · first guesses {attempt.guessedCorrect}/
                      {attempt.guessedTotal} · {formatClock(attempt.elapsedSeconds)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardBody>
      </Card>

      <Callout tone="info" title="Original practice material">
        <p>
          Every question is original practice written for SmartResume — no leaked papers, no employer questions copied. With AI on,
          your paper is generated for your chosen career; either way we remember the question text on this device (never anything
          personal) so your next paper brings fresh questions instead of repeats.
        </p>
      </Callout>
      <p className="flex items-center gap-2 text-xs text-slate-400">
        <GraduationCap className="h-4 w-4" aria-hidden />
        Part of Premium — free with a free sign-in.
      </p>
    </div>
  );
}

