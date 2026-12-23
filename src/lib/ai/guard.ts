/**
 * Fabrication check: figures, tools and names that appear in AI output but nowhere in
 * the user's own material are flagged before anything can be applied.
 */
import { findSkills } from '@/lib/ats/lexicon';

export interface FactCheck {
  newNumbers: string[];
  newTerms: string[];
}

const UNITS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const SCALES: Record<string, number> = { hundred: 100, thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, billion: 1e9, bn: 1e9 };

/** What a figure measures: "40 staff" is no support for "40%". */
type Measure = 'count' | 'percent' | 'money' | 'time' | 'times';

interface Figure {
  raw: string;
  value: number;
  measure: Measure;
}

const wordValue = (word: string): number => {
  const [first = '', second = ''] = word.split(/[\s-]+/);
  if (first === 'half') return 50;
  if (first === 'dozen') return 12;
  if (first in SCALES) return SCALES[first]!;
  if (TENS.includes(first)) return (TENS.indexOf(first) + 2) * 10 + (second ? UNITS.indexOf(second) : 0);
  return UNITS.indexOf(first);
};

const WORDS = `(?:${TENS.join('|')})(?:[\\s-](?:${UNITS.slice(1, 10).join('|')}))?|${UNITS.slice(1).join('|')}|half|dozen|hundred|thousand|million`;
const CURRENCY = 'us\\$|\\$|£|€|₦|₵|₹|\\b(?:ngn|usd|gbp|eur|ghs|kes|zar|inr)\\s?|\\bn(?=\\d)';
const FIGURE = new RegExp(
  `(?<money>${CURRENCY})?\\s?(?:(?<![\\p{L}\\d])(?<word>${WORDS})\\b|(?<digits>\\d[\\d,]*(?:\\.\\d+)?))` +
    `(?:[\\s-]?(?<scale>k|m|bn|hundred|thousand|million|billion)\\b)?\\+?` +
    `(?:(?<range>\\s?(?:-|–|—|to)\\s?\\d[\\d,.]*\\s?)?(?<percent>\\s?%|[\\s-]per\\s?cent)` +
    `|\\s?(?<times>x\\b|×|-?fold\\b|times\\b)` +
    `|[\\s-](?<time>(?:year|yr|month|week|day|hour|hr|minute|min)s?\\b)` +
    `|\\s(?<moneyAfter>naira|dollars?|pounds?|euros?|cedis?|shillings?|rand|rupees?)\\b)?`,
  'giu',
);

function figuresIn(text: string): Figure[] {
  const found: Figure[] = [];
  FIGURE.lastIndex = 0;
  for (let m = FIGURE.exec(text); m; m = FIGURE.exec(text)) {
    const g = m.groups!;
    // "30-40%" is two percentages: go back for the second.
    if (g.range) FIGURE.lastIndex = m.index + m[0].length - g.range.length - g.percent!.length;
    const word = g.word?.toLowerCase();
    const number = word ? wordValue(word) : Number(g.digits!.replace(/,/g, ''));
    const measure: Measure =
      g.percent || word === 'half' ? 'percent' : g.times ? 'times' : g.money || g.moneyAfter ? 'money' : g.time ? 'time' : 'count';
    found.push({ raw: m[0].trim(), value: number * (SCALES[g.scale?.toLowerCase() ?? ''] ?? 1), measure });
  }
  return found;
}

export function newNumbers(source: string, output: string): string[] {
  const known = new Set(figuresIn(source).map((f) => `${f.measure}:${f.value}`));
  const supported = ({ measure, value }: Figure) =>
    known.has(`${measure}:${value}`) ||
    // "₦5 million" may be repeated as "5 million", but not the other way round.
    (measure === 'count' && known.has(`money:${value}`));
  const invented = figuresIn(output).filter((f) => !supported(f) && !/^one$/i.test(f.raw));
  return [...new Set(invented.map((f) => f.raw))];
}

const COMMON_CAPITALS = new Set(
  'I A An The This That These With Without For From In On At To Of And Or But As By Led Managed Built Developed Created Designed Improved Reduced Increased Delivered Launched Skilled Experienced Professional Seeking Results Strong Proven Dear Hiring Manager Team Kind Regards Sincerely Yours Faithfully Thank Thanks Monday Tuesday Wednesday Thursday Friday January February March April May June July August September October November December'.split(
    ' ',
  ),
);

export function newTerms(source: string, output: string): string[] {
  const known = source.toLowerCase();
  const knownSkills = new Set(findSkills(source).map((h) => h.entry.name));
  const flagged = new Set<string>();
  for (const hit of findSkills(output)) {
    if (hit.entry.kind === 'hard' && !knownSkills.has(hit.entry.name)) flagged.add(hit.entry.name);
  }
  // Proper nouns and acronyms that are not at the start of a sentence.
  for (const m of output.matchAll(/(?<![.!?:]\s|^|\n)(?<![\p{L}])(\p{Lu}[\p{L}\p{N}.&+-]*\p{L}|\p{Lu}{2,})/gu)) {
    const term = m[1]!.replace(/\.+$/, '');
    if (COMMON_CAPITALS.has(term) || term.length < 2) continue;
    if (!known.includes(term.toLowerCase()) && ![...flagged].some((f) => f.toLowerCase() === term.toLowerCase())) flagged.add(term);
  }
  return [...flagged];
}

export function factCheck(source: string, output: string): FactCheck {
  return { newNumbers: newNumbers(source, output), newTerms: newTerms(source, output) };
}

export const hasConcerns = (check: FactCheck) => check.newNumbers.length > 0 || check.newTerms.length > 0;
