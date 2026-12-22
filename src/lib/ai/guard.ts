/**
 * Fabrication check: figures, tools and names that appear in AI output but nowhere in
 * the user's own material are flagged before anything can be applied.
 */
import { findSkills } from '@/lib/ats/lexicon';

export interface FactCheck {
  newNumbers: string[];
  newTerms: string[];
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, dozen: 12, hundred: 100, thousand: 1000, million: 1e6, half: 50,
};

function numbersIn(text: string): Map<string, number> {
  const found = new Map<string, number>();
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k\b|m\b|bn\b|million\b|thousand\b|billion\b)?/gi)) {
    const scale = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 }[m[2]?.toLowerCase() ?? ''] ?? 1;
    found.set(m[0].trim(), Number(m[1]!.replace(/,/g, '')) * scale);
  }
  return found;
}

export function newNumbers(source: string, output: string): string[] {
  const known = new Set(numbersIn(source).values());
  for (const word of source.toLowerCase().match(/\b[a-z]+\b/g) ?? []) if (word in WORD_NUMBERS) known.add(WORD_NUMBERS[word]!);
  return [...numbersIn(output)].filter(([, value]) => !known.has(value)).map(([raw]) => raw);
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
