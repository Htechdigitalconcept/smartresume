/** Finds the skills, qualifications and requirements a job description asks for. */
import { stemmer } from 'stemmer';
import { findSkills, termPattern, testTerm, variantsOf } from './lexicon';

export type KeywordKind = 'skill' | 'soft' | 'term';

export interface Keyword {
  term: string;
  kind: KeywordKind;
  weight: number;
  /** mentions in the job description */
  count: number;
  /** only ever mentioned as "nice to have" / "an advantage" */
  optional?: boolean;
}

export const STOPWORDS = new Set(
  `a an and or but nor of to in on for with at by from as is are was were be been being am this that these those we you your our their they them it its he she his her
  will shall can could should would may might must have has had do does did not no yes if then than so such other any all each every more most some many few own same very
  also well just only into over under again further once here there when where why how what which who whom both between through during before after above below up down out off
  about per via etc job jobs role roles position company organisation organization candidate candidates applicant applicants apply application responsibilities responsibility
  requirements requirement qualifications qualification experience experienced skills skill ability able work working works team teams environment years year minimum least
  strong good excellent great knowledge understanding including include includes required preferred plus advantage successful looking seeking join opportunity opportunities
  day daily new ensure ensuring provide providing support supporting manage managing within across related relevant various need needs needed ideal key main using use used
  make making take help level high quality best duties duty tasks task activities activity office full time part based location salary benefits email send cv resume interview
  applications deadline date male female age degree bsc hnd ond ssce waec msc mba phd university polytechnic school graduate proven demonstrated attention detail
  self motivated oriented written verbal fluent english language languages must-have nice-to-have responsible reporting report reports manager officer assistant staff`
    .split(/\s+/)
    .filter(Boolean),
);

const ACRONYM_NOISE = new Set(
  'CV JD NB PLS HQ LTD PLC INC LLC UK US USA UAE EU NG NGN USD GBP AM PM THE AND OR NOT MUST NOTE APPLY JOB WHO WE YOU ARE OUR ALL NEW HOW TO OF IN ON AT BY FOR WITH IS BE AS IF NYSC SSCE WAEC NECO OND HND BSC MSC MBA PHD KEY ETC'.split(
    ' ',
  ),
);

export const tokenize = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}+#]+(?:[.'’-][\p{L}\p{N}+#]+)*/gu) ?? [];

/** Space-padded stems, so phrases can be found regardless of word endings. */
export const stemText = (text: string) => ` ${tokenize(text).map((t) => stemmer(t)).join(' ')} `;

/** True if the resume text mentions the keyword (any alias or word ending). */
export function containsTerm(text: string, term: string, stems = stemText(text)): boolean {
  const lower = text.toLowerCase();
  if (variantsOf(term).some((v) => testTerm(v, lower))) return true;
  const needle = tokenize(term).map((t) => stemmer(t));
  return needle.length > 0 && stems.includes(` ${needle.join(' ')} `);
}

const OPTIONAL = /\b(advantage|a plus|is a plus|preferred|preferably|desirable|nice[- ]to[- ]have|an asset|bonus)\b/i;
const OPTIONAL_HEADING = /^\W*(nice[- ]to[- ]haves?|preferred( (qualifications|skills))?|desirable( skills)?|bonus( points)?|added advantages?)\s*:?\s*$/i;

const clausesOf = (text: string) => text.split(/\n|;|•|(?<=[^\s])[.!?](?=\s|$)/);

/** Splits the advert into clauses the employer requires and ones they merely prefer. */
function splitByPriority(description: string) {
  const required: string[] = [];
  const preferred: string[] = [];
  let inPreferredList = false;
  for (const line of description.split('\n')) {
    if (OPTIONAL_HEADING.test(line)) {
      inPreferredList = true;
      continue;
    }
    // A blank line or another heading ends a "nice to have" list.
    if (!line.trim() || /:\s*$/.test(line)) inPreferredList = false;
    for (const clause of clausesOf(line)) (inPreferredList || OPTIONAL.test(clause) ? preferred : required).push(clause);
  }
  return { required: required.join('\n'), preferred: preferred.join('\n') };
}

/**
 * Terms the advert offers as alternatives ("Excel, Sage or QuickBooks"), so that
 * showing one of them is enough.
 */
export function alternativeGroups(description: string, terms: string[]): string[][] {
  const groups: string[][] = [];
  // Patterns resolved once per call, not once per clause.
  const termPatterns = terms.map((term) => ({ term, patterns: variantsOf(term).map((v) => termPattern(v)) }));
  for (const clause of clausesOf(description)) {
    const lower = clause.toLowerCase();
    const spans = termPatterns
      .flatMap(({ term, patterns }) =>
        patterns.flatMap((pattern) => {
          pattern.lastIndex = 0;
          const hits = [...lower.matchAll(pattern)].map((m) => ({ term, start: m.index, end: m.index + m[0].length }));
          pattern.lastIndex = 0;
          return hits;
        }),
      )
      .sort((a, b) => a.start - b.start || b.end - a.end)
      .filter((span, i, all) => !all.slice(0, i).some((other) => span.start < other.end && span.end > other.start));
    let chain: string[] = [];
    let either = false;
    const close = () => {
      if (either && new Set(chain).size > 1) groups.push([...new Set(chain)]);
    };
    spans.forEach((span, i) => {
      const gap = i > 0 ? lower.slice(spans[i - 1]!.end, span.start).trim() : null;
      if (gap !== null && /^(,|or|,\s*or|\/|and\/or)$/.test(gap)) {
        chain.push(span.term);
        either ||= gap !== ',';
      } else {
        close();
        chain = [span.term];
        either = false;
      }
    });
    close();
  }
  return groups;
}

export function extractKeywords(description: string, title = '', limit = 30): Keyword[] {
  const text = `${title}\n${description}`;
  const found = new Map<string, Keyword>();
  const { required, preferred } = splitByPriority(description);
  const requiredText = `${title}\n${required}`;
  const add = (term: string, kind: KeywordKind, base: number, count: number) => {
    const key = term.toLowerCase();
    if (found.has(key)) return;
    const inTitle = title && containsTerm(title, term) ? 2 : 0;
    const repeat = Math.min(3, Math.max(0, count - 1)) * 0.5;
    const optional = !containsTerm(requiredText, term) && containsTerm(preferred, term);
    found.set(key, { term, kind, count, weight: (base + repeat + inTitle) * (optional ? 0.5 : 1), ...(optional && { optional }) });
  };

  const skills = findSkills(text);
  for (const hit of skills) add(hit.entry.name, hit.entry.kind === 'hard' ? 'skill' : 'soft', hit.entry.kind === 'hard' ? 3 : 1, hit.count);
  // A candidate that contains a known skill, or is a word of one ("success"), adds nothing.
  const covered = (term: string) =>
    skills.some((h) => variantsOf(h.entry.name).some((v) => testTerm(v, term.toLowerCase()) || testTerm(term, v.toLowerCase())));

  // Acronyms (IFRS, SLA, POS…), ignoring lines written entirely in capitals.
  const acronyms = new Map<string, number>();
  for (const line of text.split('\n')) {
    if (line === line.toUpperCase()) continue;
    for (const m of line.matchAll(/\b[A-Z][A-Z0-9&]{1,5}\b/g)) {
      const term = m[0];
      if (!ACRONYM_NOISE.has(term) && !/^\d/.test(term)) acronyms.set(term, (acronyms.get(term) ?? 0) + 1);
    }
  }
  for (const [term, count] of acronyms) if (!covered(term)) add(term, 'term', 2, count);

  // Repeated two-word phrases, then repeated single words.
  const phrases = new Map<string, { term: string; count: number }>();
  const words = new Map<string, { term: string; count: number }>();
  for (const line of text.split(/[\n.,;:!?()•|/]+/)) {
    const tokens = tokenize(line);
    tokens.forEach((token, i) => {
      if (STOPWORDS.has(token) || token.length < 3 || /^\d/.test(token)) return;
      const stem = stemmer(token);
      const word = words.get(stem);
      if (word) word.count++;
      else words.set(stem, { term: token, count: 1 });
      const next = tokens[i + 1];
      if (next && !STOPWORDS.has(next) && next.length > 2) {
        const key = `${stem} ${stemmer(next)}`;
        const phrase = phrases.get(key);
        if (phrase) phrase.count++;
        else phrases.set(key, { term: `${token} ${next}`, count: 1 });
      }
    });
  }
  const usedStems = new Set<string>();
  for (const { term, count } of phrases.values()) {
    if (count < 2 || covered(term)) continue;
    add(term, 'term', 1.5, count);
    for (const t of tokenize(term)) usedStems.add(stemmer(t));
  }
  for (const [stem, { term, count }] of words) {
    if (count >= 3 && term.length >= 4 && !usedStems.has(stem) && !covered(term)) add(term, 'term', 1, count);
  }

  return [...found.values()].sort((a, b) => b.weight - a.weight || b.count - a.count).slice(0, limit);
}

export const DEGREE_LEVELS = ['ssce', 'ond', 'hnd', 'bachelor', 'masters', 'phd'] as const;
export type DegreeLevel = (typeof DEGREE_LEVELS)[number];

export const DEGREE_LABELS: Record<DegreeLevel, string> = {
  ssce: 'Secondary school certificate',
  ond: 'OND / diploma',
  hnd: 'HND',
  bachelor: 'Bachelor’s degree',
  masters: 'Master’s degree',
  phd: 'Doctorate',
};

const DEGREE_PATTERNS: [DegreeLevel, RegExp][] = [
  ['phd', /\b(ph\.?\s?d|doctorate|doctoral)\b/i],
  ['masters', /\b(master['’]?s?\s+(degree|of)|m\.?sc|mba|m\.?eng|m\.?a\.?\s+in|postgraduate degree)\b/i],
  ['bachelor', /\b(bachelor['’]?s?|b\.?sc\.?|b\.?a\.?(?=\s+(in|degree))|b\.?eng\.?|b\.?tech\.?|b\.?ed\.?|ll\.?b|mbbs|first degree|university degree|degree in)\b/i],
  ['hnd', /\bhnd\b|higher national diploma/i],
  ['ond', /\bond\b|ordinary national diploma|national diploma|\bnce\b|associate['’]?s? degree/i],
  ['ssce', /\b(ssce|waec|neco|gce|o['’]?\s?levels?|secondary school|high school)\b/i],
];

export function degreeLevels(text: string): DegreeLevel[] {
  return DEGREE_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([level]) => level);
}

export interface JobRequirements {
  minYears: number | null;
  /** lowest qualification the description accepts */
  degree: DegreeLevel | null;
  nysc: boolean;
}

export function jobRequirements(description: string): JobRequirements {
  let minYears: number | null = null;
  const years =
    /(?:(?:minimum|at least|min\.?)\s+(?:of\s+)?)?(\d{1,2})\s*(?:\(\w+\)\s*)?(?:\+|plus|or more)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*)?years?['’]?\s*(?:of\s+)?(?:[\p{L}-]+\s+){0,4}?experience/iu.exec(
      description,
    ) ?? /experience\s*(?:of\s+)?(?:at least\s+)?(\d{1,2})\s*\+?\s*years?/i.exec(description);
  if (years) minYears = Number(years[1]);

  // Sentences that only call a qualification "an advantage" do not set the minimum.
  const required = description
    .split(/(?<=[.!?\n;])/)
    .filter((s) => !/\b(advantage|added advantage|a plus|preferred|desirable|nice to have)\b/i.test(s))
    .join('');
  const degree = DEGREE_LEVELS.find((level) => degreeLevels(required).includes(level)) ?? null;
  return { minYears: minYears !== null && minYears <= 30 ? minYears : null, degree, nysc: /\bnysc\b|youth service/i.test(description) };
}
