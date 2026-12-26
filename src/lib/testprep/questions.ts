/**
 * Original aptitude-test practice questions for Test Sprint.
 *
 * Numerical and logic items are generated from templates with a seeded RNG, so
 * every attempt can be fresh while tests stay reproducible. Verbal, general
 * knowledge and career-scenario items are hand-authored stable content —
 * nothing is copied from an employer, leaked paper, or published past-question
 * set. Papers built here respect the seen-question fingerprints passed in, so
 * a person is not handed the same question twice (oldest-seen questions are
 * only reused if a finite pool runs completely dry).
 */
import { scenariosFor, type ScenarioSeed } from './careers';

export type TestSection = 'Numerical reasoning' | 'Verbal reasoning' | 'Logic' | 'General knowledge' | 'Career scenarios';

export const TEST_SECTIONS: TestSection[] = [
  'Numerical reasoning',
  'Verbal reasoning',
  'Logic',
  'General knowledge',
  'Career scenarios',
];

export interface TestQuestion {
  id: string;
  section: TestSection;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

/** How a standard 12-question paper is composed, section by section. */
export const PAPER_BLUEPRINT: Record<TestSection, number> = {
  'Numerical reasoning': 4,
  'Verbal reasoning': 2,
  Logic: 2,
  'General knowledge': 1,
  'Career scenarios': 3,
};

export const TEST_QUESTION_COUNT = 12;

/**
 * A stable fingerprint for a question prompt: normalised text through a small
 * string hash. Seen-question tracking compares fingerprints, so trivial
 * punctuation or spacing changes cannot sneak a repeat past the filter.
 */
export function fingerprintOf(prompt: string): string {
  const normalized = prompt.toLowerCase().replace(/[^a-z0-9₦]+/g, ' ').replace(/\s+/g, ' ').trim();
  let hash = 5381;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash * 33) ^ normalized.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

export const SAMPLE_QUESTION: TestQuestion = {
  id: 'sample-salary-increase',
  section: 'Numerical reasoning',
  prompt: 'A salary of ₦250,000 rises by 8%. What is the new salary?',
  options: ['₦260,000', '₦270,000', '₦275,000', '₦280,000'],
  answerIndex: 1,
  explanation: '8% of ₦250,000 is ₦20,000. ₦250,000 + ₦20,000 = ₦270,000.',
};

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (rng: Rng, min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
const pick = <T,>(rng: Rng, items: readonly T[]): T => items[int(rng, 0, items.length - 1)]!;

function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = int(rng, 0, i);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

const base = (rng: Rng, values: readonly number[]) => pick(rng, values);
const grouped = (value: number) => Math.round(value).toLocaleString('en-US');
const money = (value: number) => `₦${grouped(value)}`;

interface RawQuestion {
  section: TestSection;
  prompt: string;
  correct: string;
  distractors: string[];
  explanation: string;
}

function toQuestion(rng: Rng, id: string, raw: RawQuestion): TestQuestion {
  const options = shuffle(rng, [raw.correct, ...raw.distractors]);
  return {
    id,
    section: raw.section,
    prompt: raw.prompt,
    options,
    answerIndex: options.indexOf(raw.correct),
    explanation: raw.explanation,
  };
}

function numericQuestion(
  rng: Rng,
  prompt: string,
  correct: number,
  explanation: string,
  format: (value: number) => string = grouped,
  deltas: readonly number[] = [1, 2, 5],
): RawQuestion {
  // A non-finite generated answer would make the uniqueness loop below spin forever; fall back safely.
  const answer = Number.isFinite(correct) ? correct : 0;
  const near = [...new Set(deltas.map((d) => Math.max(d, Math.round(Math.abs(answer) * d * 0.02))))];
  const values = [...new Set([answer - near[0]!, answer + near[1]!, answer - near[2]!].filter((value) => value > 0))];
  for (let offset = 3; values.length < 3 && offset < 1000; offset += 1) {
    const candidate = answer + offset;
    if (!values.includes(candidate)) values.push(candidate);
  }
  return { section: 'Numerical reasoning', prompt, correct: format(answer), distractors: shuffle(rng, values).map(format), explanation };
}

const NUMERICAL_GENERATORS: Array<(rng: Rng) => RawQuestion> = [
  (rng) => {
    const salary = base(rng, [180_000, 200_000, 250_000, 300_000, 320_000, 400_000]);
    const pct = pick(rng, [5, 8, 10, 12, 15, 20]);
    const rise = (salary * pct) / 100;
    return numericQuestion(
      rng,
      `A salary of ${money(salary)} rises by ${pct}%. What is the new salary?`,
      salary + rise,
      `${pct}% of ${money(salary)} is ${money(rise)}. Add it: ${money(salary)} + ${money(rise)} = ${money(salary + rise)}.`,
      money,
      [5, 10, 20],
    );
  },
  (rng) => {
    const price = base(rng, [40_000, 75_000, 120_000, 200_000, 250_000]);
    const pct = pick(rng, [10, 15, 20, 25, 35]);
    const off = (price * pct) / 100;
    return numericQuestion(
      rng,
      `A bag costs ${money(price)} before a ${pct}% discount. How much is paid?`,
      price - off,
      `${pct}% of ${money(price)} is ${money(off)}. ${money(price)} − ${money(off)} = ${money(price - off)}.`,
      money,
      [5, 10, 15],
    );
  },
  (rng) => {
    const cost = base(rng, [48_000, 60_000, 85_000, 120_000, 150_000]);
    const pct = pick(rng, [10, 15, 20, 25, 30]);
    const profit = (cost * pct) / 100;
    return numericQuestion(
      rng,
      `A trader buys an item for ${money(cost)} and sells it at a ${pct}% profit. What is the selling price?`,
      cost + profit,
      `${pct}% of ${money(cost)} is ${money(profit)}. Selling price = ${money(cost)} + ${money(profit)} = ${money(cost + profit)}.`,
      money,
      [5, 10, 20],
    );
  },
  (rng) => {
    const [a, b] = pick(rng, [
      [2, 3],
      [3, 5],
      [4, 6],
      [5, 7],
      [3, 4],
    ] as const);
    const unit = base(rng, [10_000, 20_000, 25_000]);
    const total = (a + b) * unit;
    return numericQuestion(
      rng,
      `₦${grouped(total)} is shared between Ada and Bola in the ratio ${a}:${b}. How much does Ada get?`,
      a * unit,
      `The ratio has ${a + b} equal parts of ${money(unit)}. Ada gets ${a} parts: ${a} × ${money(unit)} = ${money(a * unit)}.`,
      money,
      [20, 25, 40],
    );
  },
  (rng) => {
    const first = int(rng, 8, 20);
    const step = int(rng, 4, 9);
    const values = Array.from({ length: 5 }, (_, i) => first + step * i);
    return numericQuestion(
      rng,
      `What is the average of ${values.join(', ')}?`,
      first + step * 2,
      `The middle value of an even ladder like this is the average: ${values[2]}. Check by sum: the five numbers add to ${grouped(values.reduce((s, v) => s + v, 0))}, and ${grouped(values.reduce((s, v) => s + v, 0))} ÷ 5 = ${values[2]}.`,
    );
  },
  (rng) => {
    const principal = base(rng, [100_000, 150_000, 200_000, 250_000, 500_000]);
    const rate = pick(rng, [5, 8, 10, 12]);
    const years = pick(rng, [2, 3, 4, 5]);
    const interest = (principal * rate * years) / 100;
    return numericQuestion(
      rng,
      `How much simple interest does ${money(principal)} earn in ${years} years at ${rate}% per year?`,
      interest,
      `Simple interest = principal × rate × time ÷ 100 = ${grouped(principal)} × ${rate} × ${years} ÷ 100 = ${money(interest)}.`,
      money,
      [10, 20, 25],
    );
  },
  (rng) => {
    const speed = base(rng, [40, 50, 60, 80]);
    const hours = pick(rng, [2, 3, 4, 5]);
    return numericQuestion(
      rng,
      `A bus travels at ${speed} km/h for ${hours} hours. How far does it go?`,
      speed * hours,
      `Distance = speed × time = ${speed} × ${hours} = ${grouped(speed * hours)} km.`,
      (v) => `${grouped(v)} km`,
      [10, 20, 30],
    );
  },
  (rng) => {
    const start = int(rng, 3, 15);
    const diff = int(rng, 2, 9);
    return numericQuestion(
      rng,
      `What is the 6th term of the sequence ${start}, ${start + diff}, ${start + diff * 2}, ${start + diff * 3}, …?`,
      start + diff * 5,
      `Each term rises by ${diff}. The 6th term is ${start} + (5 × ${diff}) = ${start + diff * 5}.`,
    );
  },
  (rng) => {
    const start = pick(rng, [2, 3, 4, 5]);
    const ratio = pick(rng, [2, 3]);
    const values = Array.from({ length: 4 }, (_, i) => start * ratio ** i);
    return numericQuestion(
      rng,
      `What is the next term in ${values.join(', ')}, …?`,
      start * ratio ** 4,
      `Each term is multiplied by ${ratio}. Next: ${values[3]} × ${ratio} = ${grouped(start * ratio ** 4)}.`,
    );
  },
  (rng) => {
    const [num, den] = pick(rng, [
      [3, 4],
      [2, 5],
      [3, 8],
      [7, 10],
      [5, 8],
    ] as const);
    const amount = den * base(rng, [1_000, 2_000, 5_000]);
    const correct = (amount / den) * num;
    return numericQuestion(
      rng,
      `What is ${num}/${den} of ${grouped(amount)}?`,
      correct,
      `Divide first: ${grouped(amount)} ÷ ${den} = ${grouped(amount / den)}. Then multiply by ${num}: ${grouped(amount / den)} × ${num} = ${grouped(correct)}.`,
    );
  },
  (rng) => {
    const capacity = pick(rng, [12, 15, 18, 20]);
    const full = int(rng, 11, 15);
    const extra = int(rng, 1, capacity - 1);
    const people = capacity * full + extra;
    return numericQuestion(
      rng,
      `How many ${capacity}-seat buses are needed to carry ${people} people if every bus must be used and nobody stands?`,
      full + 1,
      `${full} buses carry ${grouped(capacity * full)} people, leaving ${extra} people. One more bus is needed, so ${full + 1} buses in total.`,
      undefined,
      [10, 20, 30],
    );
  },
  (rng) => {
    const gross = base(rng, [200_000, 250_000, 300_000, 400_000, 500_000]);
    const pct = pick(rng, [8, 10]);
    return numericQuestion(
      rng,
      `A worker earns ${money(gross)} per month and contributes ${pct}% to pension. How much pension is deducted in one month?`,
      (gross * pct) / 100,
      `${pct}% of ${money(gross)} is ${money((gross * pct) / 100)}.`,
      money,
      [10, 20, 40],
    );
  },
  (rng) => {
    const pair = pick(rng, [
      [4, 6],
      [6, 8],
      [5, 10],
      [8, 12],
      [15, 20],
    ] as const);
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    const lcm = (pair[0] * pair[1]) / gcd(pair[0], pair[1]);
    return numericQuestion(
      rng,
      `What is the smallest number that both ${pair[0]} and ${pair[1]} divide exactly?`,
      lcm,
      `Multiples of ${pair[0]}: ${pair[0]}, ${pair[0] * 2}, ${pair[0] * 3}, ${pair[0] * 4}, ${pair[0] * 5}, ${pair[0] * 6}… The first one also divisible by ${pair[1]} is ${lcm}.`,
    );
  },
  (rng) => {
    const remainder = int(rng, 1, 6);
    const correct = 7 * int(rng, 8, 15) + remainder;
    return numericQuestion(
      rng,
      `A number divided by 7 leaves a remainder of ${remainder}. Which of these could be the number?`,
      correct,
      `Numbers leaving remainder ${remainder} on division by 7 end in the pattern ${remainder}, ${remainder + 7}, ${remainder + 14}… Only ${correct} fits.`,
    );
  },
];

const letterAt = (index: number) => String.fromCharCode(65 + (((index % 26) + 26) % 26));

const LOGIC_BUILDERS: Array<(rng: Rng) => RawQuestion> = [
  (rng) => {
    const start = int(rng, 0, 18);
    const step = pick(rng, [2, 3]);
    const values = Array.from({ length: 4 }, (_, i) => letterAt(start + step * i));
    const correct = letterAt(start + step * 4);
    return {
      section: 'Logic',
      prompt: `What comes next: ${values.join(', ')}, …?`,
      correct,
      distractors: [letterAt(start + step * 4 - 1), letterAt(start + step * 4 + 1), letterAt(start + step * 4 + 2)],
      explanation: `The letters move forward ${step} places each time. After ${values[3]}, the next letter is ${correct}.`,
    };
  },
  (rng) => {
    const start = int(rng, 3, 9);
    const values = Array.from({ length: 4 }, (_, i) => (start + i) ** 2);
    return numericQuestionLike(
      `What comes next: ${values.join(', ')}, …?`,
      (start + 4) ** 2,
      `These are squares: ${start}², ${start + 1}², ${start + 2}², ${start + 3}². Next is ${start + 4}² = ${(start + 4) ** 2}.`,
    );
  },
  (rng) => {
    const start = int(rng, 2, 12);
    const gap = int(rng, 3, 6);
    const values = Array.from({ length: 4 }, (_, i) => {
      const baseValue = start + i * gap;
      return baseValue + (i * (i - 1)) / 2;
    });
    const next = start + 4 * gap + 6;
    return numericQuestionLike(
      `What is the next number in ${values.join(', ')}, …?`,
      next,
      `The gaps grow: ${values.map((v, i) => (i ? v - values[i - 1]! : 0)).filter(Boolean).join(', ')} — each gap is ${gap}, then ${gap + 1}, ${gap + 2}… so the next gap is ${gap + 3}. ${values[3]} + ${gap + 3} = ${next}.`,
    );
  },
  (rng) => {
    const divisor = pick(rng, [3, 4, 6, 7]);
    const multiplier = int(rng, 3, 9);
    const correct = divisor * multiplier + 1;
    const multiples = [divisor * (multiplier - 1), divisor * (multiplier + 1), divisor * (multiplier + 2)];
    return {
      section: 'Logic',
      prompt: `Which number is NOT a multiple of ${divisor}?`,
      correct: String(correct),
      distractors: multiples.map(String),
      explanation: `Multiples of ${divisor} go by ${divisor}s. ${correct} is one more than ${divisor} × ${multiplier} = ${divisor * multiplier}, so it cannot be a multiple of ${divisor}.`,
    };
  },
  () => ({
    section: 'Logic',
    prompt: 'All candidates who pass the test are invited. Ngozi was invited. What follows for sure?',
    correct: 'Ngozi passed the test.',
    distractors: ['Ngozi scored the highest mark.', 'Ngozi was the first candidate invited.', 'Ngozi will get the job.'],
    explanation: 'Only candidates who pass are invited, so an invited candidate must have passed. Nothing here tells us about rank or the final result.',
  }),
  () => ({
    section: 'Logic',
    prompt: 'A code changes every letter by moving it 2 places forward in the alphabet. BOOK becomes DQQM. What does TEST become?',
    correct: 'VGUV',
    distractors: ['UGVU', 'VGUT', 'TFST'],
    explanation: 'Move each letter 2 forward: T→V, E→G, S→U, T→V. TEST becomes VGUV.',
  }),
  () => ({
    section: 'Logic',
    prompt: 'You face north. You turn right, then right again, then left. Which way do you face now?',
    correct: 'East',
    distractors: ['North', 'South', 'West'],
    explanation: 'North → right to east → right to south → left back to east.',
  }),
];

function numericQuestionLike(prompt: string, correct: number, explanation: string): RawQuestion {
  const options = [...new Set([correct - 2, correct - 1, correct + 1, correct + 2])].filter((v) => v > 0);
  return {
    section: 'Logic',
    prompt,
    correct: String(correct),
    distractors: options.slice(0, 3).map(String),
    explanation,
  };
}

const VERBAL_QUESTIONS: RawQuestion[] = [
  { section: 'Verbal reasoning', prompt: 'Choose the word closest in meaning to ABUNDANT.', correct: 'Plentiful', distractors: ['Scarce', 'Rare', 'Scanty'], explanation: 'Abundant means available in large quantities — plentiful.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word closest in meaning to CANDID.', correct: 'Frank', distractors: ['Evasive', 'Secretive', 'Polite'], explanation: 'Candid means frank and truthful in what you say.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word opposite in meaning to EXPAND.', correct: 'Contract', distractors: ['Enlarge', 'Extend', 'Increase'], explanation: 'To expand is to grow larger; to contract is to shrink.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word opposite in meaning to TEMPORARY.', correct: 'Permanent', distractors: ['Brief', 'Short-lived', 'Momentary'], explanation: 'Temporary means lasting for a limited time; permanent means lasting indefinitely.' },
  { section: 'Verbal reasoning', prompt: 'Book is to READ as Pen is to ____.', correct: 'Write', distractors: ['Draw', 'Eat', 'Throw'], explanation: 'A book is used to read; a pen is used to write. Match each thing with its main use.' },
  { section: 'Verbal reasoning', prompt: 'Doctor is to Hospital as Teacher is to ____.', correct: 'School', distractors: ['Student', 'Book', 'Lesson'], explanation: 'A doctor mainly works in a hospital, just as a teacher mainly works in a school.' },
  { section: 'Verbal reasoning', prompt: 'Neither the teacher nor the students ___ in the hall yet.', correct: 'were', distractors: ['was', 'is', 'has'], explanation: 'With “neither…nor”, the verb agrees with the nearer subject — “students” — so use the plural “were”.' },
  { section: 'Verbal reasoning', prompt: 'She has lived in Lagos ___ 2019.', correct: 'since', distractors: ['for', 'from', 'by'], explanation: 'Use “since” with a starting point in time (2019). “For” is used with a duration, such as “for five years”.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word closest in meaning to DILIGENT.', correct: 'Hardworking', distractors: ['Lazy', 'Careless', 'Slow'], explanation: 'Diligent means careful, steady and hardworking.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word opposite in meaning to ANCIENT.', correct: 'Modern', distractors: ['Old', 'Antique', 'Early'], explanation: 'Ancient means very old; its opposite is modern.' },
  { section: 'Verbal reasoning', prompt: 'The committee ___ its decision tomorrow.', correct: 'will announce', distractors: ['announces yesterday', 'announced tomorrow', 'has announce'], explanation: '“Tomorrow” needs a future form: “will announce”.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word closest in meaning to CONCISE.', correct: 'Brief', distractors: ['Lengthy', 'Detailed', 'Wordy'], explanation: 'Concise means brief but complete — saying everything in few words.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word closest in meaning to RAPID.', correct: 'Swift', distractors: ['Slow', 'Gentle', 'Weak'], explanation: 'Rapid means very fast — swift.' },
  { section: 'Verbal reasoning', prompt: 'Choose the word opposite in meaning to ACCEPT.', correct: 'Reject', distractors: ['Welcome', 'Approve', 'Admit'], explanation: 'To accept is to receive or agree; its opposite is to reject.' },
  { section: 'Verbal reasoning', prompt: 'The children ___ football outside when the rain started.', correct: 'were playing', distractors: ['was playing', 'is playing', 'has playing'], explanation: '“Children” is plural and the action is past (“when the rain started”), so “were playing”.' },
  { section: 'Verbal reasoning', prompt: 'I look forward ___ hearing from you soon.', correct: 'to', distractors: ['at', 'for', 'with'], explanation: 'The fixed phrase is “look forward to” — followed by the -ing form “hearing”.' },
];

const GENERAL_KNOWLEDGE_QUESTIONS: RawQuestion[] = [
  { section: 'General knowledge', prompt: 'What is the capital city of Nigeria?', correct: 'Abuja', distractors: ['Lagos', 'Kano', 'Port Harcourt'], explanation: 'Abuja has been Nigeria’s capital since 1991. Lagos is the largest city and former capital.' },
  { section: 'General knowledge', prompt: 'How many states does Nigeria have?', correct: '36', distractors: ['30', '37', '38'], explanation: 'Nigeria has 36 states plus the Federal Capital Territory (Abuja), which is not counted as a state.' },
  { section: 'General knowledge', prompt: 'Which is the largest river that flows through Nigeria?', correct: 'Niger', distractors: ['Benue', 'Nile', 'Congo'], explanation: 'The River Niger — one of the world’s great rivers — flows through Nigeria before reaching the Atlantic via the Niger Delta.' },
  { section: 'General knowledge', prompt: 'Where is the ECOWAS Commission headquarters?', correct: 'Abuja, Nigeria', distractors: ['Accra, Ghana', 'Lomé, Togo', 'Abidjan, Côte d’Ivoire'], explanation: 'The ECOWAS Commission is headquartered in Abuja, Nigeria.' },
  { section: 'General knowledge', prompt: 'In which year did Nigeria gain independence from Britain?', correct: '1960', distractors: ['1947', '1957', '1963'], explanation: 'Nigeria became independent on 1 October 1960. It became a republic in 1963.' },
  { section: 'General knowledge', prompt: 'Which Nigerian state has the largest land area?', correct: 'Niger State', distractors: ['Kano', 'Lagos', 'Borno'], explanation: 'Niger State is Nigeria’s largest state by land area, at about 76,000 km².' },
  { section: 'General knowledge', prompt: 'Which ocean lies to the south of Nigeria?', correct: 'Atlantic Ocean', distractors: ['Indian Ocean', 'Pacific Ocean', 'Arctic Ocean'], explanation: 'Nigeria’s southern coastline faces the Atlantic Ocean (the Gulf of Guinea).' },
  { section: 'General knowledge', prompt: 'Which Nigerian city is generally regarded as the commercial capital?', correct: 'Lagos', distractors: ['Abuja', 'Kano', 'Enugu'], explanation: 'Lagos is Nigeria’s largest city and its main commercial hub, though Abuja is the political capital.' },
];

const scenarioToRaw = (seed: ScenarioSeed): RawQuestion => ({
  section: 'Career scenarios',
  prompt: seed.prompt,
  correct: seed.correct,
  distractors: seed.distractors,
  explanation: seed.explanation,
});

/** Order a paper so sections alternate instead of arriving in blocks. */
const SECTION_PATTERN: TestSection[] = [
  'Numerical reasoning',
  'Career scenarios',
  'Verbal reasoning',
  'Numerical reasoning',
  'Logic',
  'Numerical reasoning',
  'General knowledge',
  'Career scenarios',
  'Numerical reasoning',
  'Verbal reasoning',
  'Logic',
  'Career scenarios',
];

export interface LocalPaperRequest {
  careerId?: string | null;
  seed?: number;
  /** Fingerprints already shown to this person, oldest first. */
  seen?: readonly string[];
  /** Section counts to build; defaults to PAPER_BLUEPRINT. */
  counts?: Partial<Record<TestSection, number>>;
}

/**
 * Builds a paper entirely on-device: generated numerical/logic items plus the
 * authored verbal, general-knowledge and career-scenario banks. Questions the
 * person has already seen (by fingerprint) are skipped in favour of fresh
 * ones; only when a finite pool is exhausted does the oldest-seen question
 * come back. Deterministic for a given seed.
 */
export function buildLocalQuestions(request: LocalPaperRequest = {}): TestQuestion[] {
  const rng = mulberry32(request.seed ?? 1);
  const seenOrder = request.seen ?? [];
  const seenSet = new Set(seenOrder);
  const used = new Set<string>();
  const counts: Record<TestSection, number> = { ...PAPER_BLUEPRINT, ...(request.counts ?? {}) };

  const scenarios = scenariosFor(request.careerId ?? '');
  if (scenarios.length === 0 && counts['Career scenarios'] > 0) {
    // A custom career with no local bank: give those slots to general knowledge.
    counts['General knowledge'] += counts['Career scenarios'];
    counts['Career scenarios'] = 0;
  }

  const queues: Record<TestSection, TestQuestion[]> = {
    'Numerical reasoning': [],
    'Verbal reasoning': [],
    Logic: [],
    'General knowledge': [],
    'Career scenarios': [],
  };

  const push = (raw: RawQuestion) => {
    const fp = fingerprintOf(raw.prompt);
    used.add(fp);
    queues[raw.section].push(toQuestion(rng, `local-${fp}`, raw));
  };

  let shortfall = 0;
  const takeAuthored = (pool: RawQuestion[], count: number) => {
    const shuffled = shuffle(rng, pool);
    const fresh = shuffled.filter((q) => {
      const fp = fingerprintOf(q.prompt);
      return !seenSet.has(fp) && !used.has(fp);
    });
    for (const raw of fresh.slice(0, count)) push(raw);
    // Finite authored pools run dry eventually; the missing slots are topped
    // up with generated items below so a seen question is never repeated.
    shortfall += Math.max(0, count - Math.min(fresh.length, count));
  };

  const takeGenerated = (generators: Array<(rng: Rng) => RawQuestion>, count: number) => {
    const order = shuffle(rng, generators);
    for (let slot = 0; slot < count; slot += 1) {
      let fallback: RawQuestion | undefined;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const raw = order[(slot + attempt) % order.length]!(rng);
        const fp = fingerprintOf(raw.prompt);
        if (used.has(fp)) continue;
        fallback ??= raw;
        if (!seenSet.has(fp)) {
          push(raw);
          fallback = undefined;
          break;
        }
      }
      if (fallback) push(fallback);
    }
  };

  takeGenerated(NUMERICAL_GENERATORS, counts['Numerical reasoning']);
  takeAuthored(VERBAL_QUESTIONS, counts['Verbal reasoning']);
  takeGenerated(LOGIC_BUILDERS, counts.Logic);
  takeAuthored(GENERAL_KNOWLEDGE_QUESTIONS, counts['General knowledge']);
  takeAuthored(scenarios.map(scenarioToRaw), counts['Career scenarios']);
  if (shortfall > 0) takeGenerated(NUMERICAL_GENERATORS, shortfall);

  // Interleave by section, then append anything beyond the pattern positions.
  const questions: TestQuestion[] = [];
  const cursors: Record<TestSection, number> = {
    'Numerical reasoning': 0,
    'Verbal reasoning': 0,
    Logic: 0,
    'General knowledge': 0,
    'Career scenarios': 0,
  };
  const takeNext = (section: TestSection) => {
    const q = queues[section][cursors[section]];
    if (q) {
      questions.push(q);
      cursors[section] += 1;
    }
  };
  for (const section of SECTION_PATTERN) takeNext(section);
  for (const section of TEST_SECTIONS) {
    while (cursors[section] < queues[section].length) takeNext(section);
  }
  return questions;
}

export interface SectionScore {
  section: TestSection;
  total: number;
  correct: number;
  percent: number;
}

export interface TestScore {
  correct: number;
  total: number;
  percent: number;
  sections: SectionScore[];
}

export function scoreTest(questions: readonly TestQuestion[], answers: readonly (number | null)[]): TestScore {
  const sections = TEST_SECTIONS.map((section) => {
    const items = questions.filter((q) => q.section === section);
    const correct = items.filter((q) => answers[questions.indexOf(q)] === q.answerIndex).length;
    return { section, total: items.length, correct, percent: items.length ? Math.round((correct / items.length) * 100) : 0 };
  });
  const correct = questions.filter((q, i) => answers[i] === q.answerIndex).length;
  return {
    correct,
    total: questions.length,
    percent: questions.length ? Math.round((correct / questions.length) * 100) : 0,
    sections,
  };
}
