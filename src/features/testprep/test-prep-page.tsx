import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  GraduationCap,
  ListChecks,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge, Callout, Card, CardBody, CardHeader, Meter, PageHeader, ScoreRing } from '@/components/ui/card';
import { useAuthDialog } from '@/features/auth/auth-dialog';
import { useDocumentTitle } from '@/hooks/use-media-query';
import { usePremiumGate } from '@/hooks/use-premium-gate';
import { useSync } from '@/hooks/use-sync';
import { cn } from '@/lib/utils';
import {
  buildTest,
  SAMPLE_QUESTION,
  scoreTest,
  TEST_PACK_DEFINITIONS,
  TEST_QUESTION_COUNT,
  type TestPack,
  type TestPackDefinition,
  type TestScore,
} from '@/lib/testprep/questions';

const ATTEMPTS_KEY = 'smartresume:test-sprint-attempts';

interface StoredAttempt {
  packId: string;
  percent: number;
  correct: number;
  total: number;
  completedAt: string;
}

type Attempts = Record<string, StoredAttempt>;

interface AttemptResult {
  pack: TestPack;
  answers: (number | null)[];
  score: TestScore;
  elapsedSeconds: number;
  completedAt: string;
}

const formatClock = (totalSeconds: number) => {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function loadAttempts(): Attempts {
  try {
    const parsed = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) ?? '{}') as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Attempts) : {};
  } catch {
    return {};
  }
}

function PremiumBadge() {
  return (
    <Badge tone="amber">
      <Sparkles className="size-3" aria-hidden /> Premium
    </Badge>
  );
}

/**
 * Test Sprint: timed, original aptitude-screening practice packs. The full
 * mocks are a Premium feature — locked behind the same free-sign-in rule as
 * premium templates, with one honest sample question free to try.
 */
export function TestPrepPage() {
  useDocumentTitle('Test Sprint · Premium aptitude practice');
  const sync = useSync();
  const navigate = useNavigate();
  const auth = useAuthDialog();
  const premiumGate = usePremiumGate({
    message: 'Test Sprint packs are Premium — sign in free to unlock all three timed mocks. It also backs up and syncs your work.',
  });
  const locked = sync.enabled && !sync.email;
  const [activePack, setActivePack] = useState<TestPack | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [attempts, setAttempts] = useState<Attempts>(loadAttempts);
  const [attemptNumber, setAttemptNumber] = useState(1);

  const signIn = () => (auth ? auth.openAuth('signup') : navigate('/settings#sync'));

  const start = (definition: TestPackDefinition) => {
    if (premiumGate(definition.premium)) return;
    setResult(null);
    setAttemptNumber((n) => n + 1);
    setActivePack(buildTest(definition, definition.seed + attemptNumber * 7919));
  };

  const finish = (pack: TestPack, answers: (number | null)[], elapsedSeconds: number) => {
    const score = scoreTest(pack.questions, answers);
    const completedAt = new Date().toISOString();
    const stored: StoredAttempt = {
      packId: pack.id,
      percent: score.percent,
      correct: score.correct,
      total: score.total,
      completedAt,
    };
    const next = { ...attempts, [pack.id]: stored };
    setAttempts(next);
    try {
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
    } catch {
      // Private mode: the result still shows for this visit.
    }
    setResult({ pack, answers, score, elapsedSeconds, completedAt });
    setActivePack(null);
  };

  if (activePack) {
    return (
      <QuizRunner
        key={activePack.questions[0]?.id}
        pack={activePack}
        onFinish={finish}
        onExit={() => setActivePack(null)}
      />
    );
  }

  if (result) {
    return (
      <Results
        result={result}
        onRetry={() => start(result.pack)}
        onBack={() => setResult(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            Test Sprint <PremiumBadge />
          </span>
        }
        description="Timed aptitude practice for bank, telco and graduate-trainee screenings: numerical reasoning, verbal reasoning, logic and general knowledge — with instant marking and explanations."
      />

      <SampleQuestion locked={locked} onUnlock={signIn} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {TEST_PACK_DEFINITIONS.map((definition) => (
          <PackCard
            key={definition.id}
            definition={definition}
            locked={locked}
            attempt={attempts[definition.id]}
            onStart={() => start(definition)}
          />
        ))}
      </div>

      {locked ? (
        <Callout
          tone="warning"
          title="Premium packs unlock with a free sign-in"
          action={
            <Button size="sm" variant="primary" onClick={signIn}>
              <Lock /> Sign in free
            </Button>
          }
        >
          The three full timed mocks are Premium. A free account unlocks them and also backs up your resumes, letters
          and tracker across phone and laptop. The sample question above stays free.
        </Callout>
      ) : (
        <Callout tone="success" title="Premium is unlocked">
          All three Test Sprint packs are open. Good luck — practise under the clock, then read every explanation.
        </Callout>
      )}

      <Callout tone="info" title="Original practice questions">
        These are SmartResume’s own questions, modelled on common screening formats. They are not leaked employer
        papers, no employer endorses them, and no practice tool can promise that you will pass.
      </Callout>
    </div>
  );
}

function SampleQuestion({ locked, onUnlock }: { locked: boolean; onUnlock: () => void }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const correct = choice === SAMPLE_QUESTION.answerIndex;

  return (
    <Card>
      <CardHeader
        icon={GraduationCap}
        title="Try one free sample question"
        description="No timer. This is the style of the Premium mocks — check your answer before you decide."
        action={<Badge tone="green">Free sample</Badge>}
      />
      <CardBody className="space-y-4">
        <p className="text-[15px] font-medium text-slate-900">{SAMPLE_QUESTION.prompt}</p>
        <fieldset>
          <legend className="sr-only">Sample question answers</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SAMPLE_QUESTION.options.map((option, index) => (
              <label
                key={option}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                  choice === index ? 'border-brand-500 bg-brand-50 text-slate-900' : 'border-slate-200 bg-white hover:border-brand-300',
                )}
              >
                <input
                  type="radio"
                  name="sample-answer"
                  className="size-4 accent-brand-600"
                  checked={choice === index}
                  onChange={() => {
                    setChoice(index);
                    setChecked(false);
                  }}
                />
                {option}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={choice === null} onClick={() => setChecked(true)}>
            <Check /> Check sample answer
          </Button>
          {checked && (
            <Button variant="ghost" size="sm" onClick={() => {
              setChoice(null);
              setChecked(false);
            }}>
              Try again
            </Button>
          )}
          <span className="ml-auto">
            {locked ? (
              <Button variant="secondary" size="sm" onClick={onUnlock}>
                <Sparkles /> Unlock Premium packs
              </Button>
            ) : (
              <Badge tone="green">Premium packs unlocked</Badge>
            )}
          </span>
        </div>
        {checked && choice !== null && (
          <Callout tone={correct ? 'success' : 'error'} title={correct ? 'Correct' : `Not quite — the answer is ${SAMPLE_QUESTION.options[SAMPLE_QUESTION.answerIndex]}`}>
            {SAMPLE_QUESTION.explanation}
          </Callout>
        )}
      </CardBody>
    </Card>
  );
}

function PackCard({
  definition,
  locked,
  attempt,
  onStart,
}: {
  definition: TestPackDefinition;
  locked: boolean;
  attempt?: StoredAttempt;
  onStart: () => void;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader icon={Timer} title={definition.title} action={<PremiumBadge />} />
      <CardBody className="flex flex-1 flex-col gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">{definition.focus}</p>
          <p className="mt-1 text-sm text-slate-500">{definition.description}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge>{TEST_QUESTION_COUNT} questions</Badge>
          <Badge>{formatClock(definition.durationSeconds)} minutes</Badge>
          <Badge>4 sections</Badge>
          <Badge tone="brand">Instant marking</Badge>
        </div>
        {attempt && (
          <p className="text-xs text-slate-500">
            Last score on this device: <span className="font-semibold text-slate-700">{attempt.percent}%</span> ({attempt.correct}/
            {attempt.total})
          </p>
        )}
        <Button variant={locked ? 'secondary' : 'primary'} className="mt-auto w-full" aria-label={`Start ${definition.title}`} onClick={onStart}>
          {locked ? <Lock /> : <Play />}
          {locked ? 'Start Premium mock' : 'Start timed mock'}
        </Button>
      </CardBody>
    </Card>
  );
}

function QuizRunner({
  pack,
  onFinish,
  onExit,
}: {
  pack: TestPack;
  onFinish: (pack: TestPack, answers: (number | null)[], elapsedSeconds: number) => void;
  onExit: () => void;
}) {
  useDocumentTitle(`${pack.title} · Test Sprint`);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => Array(pack.questions.length).fill(null));
  const [secondsLeft, setSecondsLeft] = useState(pack.durationSeconds);
  const answersRef = useRef(answers);
  const secondsLeftRef = useRef(pack.durationSeconds);
  const finishedRef = useRef(false);
  const finishRef = useRef<() => void>(() => undefined);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish(pack, answersRef.current, Math.max(0, pack.durationSeconds - secondsLeftRef.current));
  }, [onFinish, pack]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      secondsLeftRef.current = Math.max(0, secondsLeftRef.current - 1);
      setSecondsLeft(secondsLeftRef.current);
      if (secondsLeftRef.current === 0) finishRef.current();
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const question = pack.questions[index]!;
  const answered = answers.filter((answer) => answer !== null).length;
  const unanswered = pack.questions.length - answered;
  const last = index === pack.questions.length - 1;

  const choose = (option: number) =>
    setAnswers((current) => current.map((answer, i) => (i === index ? option : answer)));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight text-slate-900">
            {pack.title} <PremiumBadge />
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Question {index + 1} of {pack.questions.length} · {answered} answered
          </p>
        </div>
        <div
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums',
            secondsLeft <= 60 ? 'bg-rose-50 text-rose-700' : 'bg-brand-50 text-brand-700',
          )}
          role="timer"
          aria-label={`${formatClock(secondsLeft)} left`}
        >
          <Clock3 className="size-4" aria-hidden /> {formatClock(secondsLeft)}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Leave this mock" onClick={onExit}>
          <X />
        </Button>
      </div>

      <Meter value={((index + 1) / pack.questions.length) * 100} label={`Question ${index + 1} of ${pack.questions.length}`} />

      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">{question.section}</Badge>
            <span className="text-xs text-slate-500">Choose one answer. You can change it before you submit.</span>
          </div>
          <h2 className="text-base font-semibold text-slate-900">{question.prompt}</h2>
          <fieldset>
            <legend className="sr-only">Answers for question {index + 1}</legend>
            <div className="space-y-2">
              {question.options.map((option, optionIndex) => (
                <label
                  key={option}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                    answers[index] === optionIndex
                      ? 'border-brand-500 bg-brand-50 text-slate-900'
                      : 'border-slate-200 bg-white hover:border-brand-300',
                  )}
                >
                  <input
                    type="radio"
                    name={`test-question-${index}`}
                    className="size-4 shrink-0 accent-brand-600"
                    checked={answers[index] === optionIndex}
                    onChange={() => choose(optionIndex)}
                  />
                  <span className="min-w-0">{option}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center gap-2" aria-label="Question navigation">
        <div className="flex flex-wrap gap-1">
          {pack.questions.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Go to question ${i + 1}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => setIndex(i)}
              className={cn(
                'size-8 rounded-lg text-[13px] font-semibold transition-colors',
                i === index
                  ? 'bg-brand-600 text-white'
                  : answers[i] !== null
                    ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300',
              )}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))}>
            <ArrowLeft /> Previous
          </Button>
          {!last ? (
            <Button variant="primary" onClick={() => setIndex((i) => Math.min(pack.questions.length - 1, i + 1))}>
              Next <ArrowRight />
            </Button>
          ) : (
            <Button variant="primary" onClick={finish}>
              <Check /> Submit mock
            </Button>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-500">
        {unanswered > 0
          ? `${unanswered} ${unanswered === 1 ? 'question still has' : 'questions still have'} no answer — unanswered questions score zero.`
          : 'Every question has an answer. Submit when you are ready.'}{' '}
        The mock submits itself when the clock reaches zero.
      </p>
    </div>
  );
}

function Results({
  result,
  onRetry,
  onBack,
}: {
  result: AttemptResult;
  onRetry: () => void;
  onBack: () => void;
}) {
  useDocumentTitle('Test Sprint results');
  const { pack, answers, score, elapsedSeconds } = result;
  const weakest = [...score.sections].filter((s) => s.total > 0).sort((a, b) => a.percent - b.percent || a.correct - b.correct)[0];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Test Sprint results"
        description={`${pack.title} · Premium mock complete`}
        actions={
          <>
            <Button variant="secondary" onClick={onRetry}>
              <RotateCcw /> Retry this mock
            </Button>
            <Button variant="primary" onClick={onBack}>
              <ListChecks /> Choose another mock
            </Button>
          </>
        }
      />

      <Card>
        <CardBody>
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <ScoreRing score={score.percent} label="Your score" size={112} />
            <div className="min-w-0 flex-1">
              <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
                You scored {score.percent}% <PremiumBadge />
              </h2>
              <dl className="mt-3 grid grid-cols-1 gap-2 text-sm min-[420px]:grid-cols-3">
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <dt className="text-xs text-slate-500">Correct</dt>
                  <dd className="font-semibold text-slate-900">
                    {score.correct} of {score.total}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <dt className="text-xs text-slate-500">Time used</dt>
                  <dd className="font-semibold text-slate-900">{formatClock(elapsedSeconds)}</dd>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <dt className="text-xs text-slate-500">Finished</dt>
                  <dd className="font-semibold text-slate-900">
                    {new Date(result.completedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </dd>
                </div>
              </dl>
              {weakest && weakest.percent < 100 && (
                <p className="mt-3 text-sm text-slate-600">
                  Focus next on <strong className="text-slate-900">{weakest.section}</strong> ({weakest.correct} of{' '}
                  {weakest.total} correct). Read the explanations below, then retry the mock.
                </p>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Score by section" description="Where the marks went — and where to practise next." />
        <CardBody className="space-y-3">
          {score.sections.map((section) => (
            <div key={section.section}>
              <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-slate-800">{section.section}</span>
                <span className="text-slate-500">
                  {section.correct} of {section.total} · {section.percent}%
                </span>
              </div>
              <Meter value={section.percent} label={`${section.section}: ${section.percent} percent`} />
            </div>
          ))}
        </CardBody>
      </Card>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Review every question</h2>
        <ol className="space-y-3">
          {pack.questions.map((question, i) => {
            const chosen = answers[i];
            const correct = chosen === question.answerIndex;
            return (
              <li key={question.id}>
                <Card>
                  <CardBody className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {i + 1}. {question.prompt}
                      </h3>
                      {correct ? (
                        <Badge tone="green">
                          <Check className="size-3" aria-hidden /> Correct
                        </Badge>
                      ) : (
                        <Badge tone="red">
                          <XCircle className="size-3" aria-hidden /> {chosen === null || chosen === undefined ? 'No answer' : 'Wrong'}
                        </Badge>
                      )}
                      <Badge tone="brand">{question.section}</Badge>
                    </div>
                    <p className="text-[13px] text-slate-600">
                      Your answer: <span className="font-medium text-slate-800">{chosen === null || chosen === undefined ? 'No answer' : question.options[chosen]}</span>
                      {!correct && (
                        <>
                          {' · '}Correct answer: <span className="font-medium text-slate-800">{question.options[question.answerIndex]}</span>
                        </>
                      )}
                    </p>
                    <p className="text-[13px] leading-relaxed text-slate-600">{question.explanation}</p>
                  </CardBody>
                </Card>
              </li>
              );
            })}
        </ol>
      </div>
    </div>
  );
}
