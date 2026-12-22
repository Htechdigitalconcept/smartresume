/**
 * Deterministic bullet improvement: removes weak openers and filler, fixes tense and
 * asks questions where a figure would help. It never adds facts, numbers or skills.
 */
import { capitalize, identifyVerb, tense } from './verbs';

export interface BulletSuggestion {
  original: string;
  text: string;
  changes: string[];
  /** things only the user can answer, to make the bullet measurable */
  questions: string[];
}

const NOUN_FOLLOWERS = /^(generation|management|development|improvement|analysis|writing|design|planning|time|magnet|support|officer|assistant|engineer|architect|lead|manager|specialist|analyst|coordinator|consultant|director|supervisor|representative|agent|executive)\b/i;
/** "-ing" words that often name a thing: "onboarding programmes", "accounting software". */
const NOUN_GERUNDS = new Set(
  ('accounting advertising auditing banking billing booking branding budgeting catering cleaning closing coaching coding computing ' +
    'consulting engineering filing hiring learning manufacturing marketing mentoring messaging monitoring networking nursing ' +
    'onboarding opening operating ordering planning pricing printing processing programming purchasing recruiting reporting ' +
    'ironing screening teaching testing trading training washing').split(' '),
);
const THING_AFTER_GERUND = /^(materials?|software|tools?|services?|care|department|unit|strateg(y|ies)|program(me)?s?|process(es)?|procedures?|systems?|manuals?|hours|campaigns?|schemes?|projects?|machines?|boards?)\b/i;
/** A determiner or preposition after an "-ing" word shows it is an action: "cleaning the kitchen". */
const ACTION_CLUE = /^(a|an|the|all|any|each|our|their|his|her|its|them|him|it|new|daily|weekly|monthly|to|for|on|with|in|at|from|into|\d)/i;
/** The commas and "and"s between items of a list. */
const LINK = /(,\s*(?:(?:and|&)\s+)?|\s+(?:and|&)\s+)/i;
const VERB_OBJECT = /^(a|an|the|all|and|over|up|with|to|of|for|on|in|team|teams|staff|new|daily|weekly|monthly|customer|customers|client|clients|our|their|\d)/i;

const PHRASES: [RegExp, string, string][] = [
  [/\bin order to\b/gi, 'to', 'Removed wordy "in order to"'],
  [/\bon a daily basis\b/gi, 'daily', 'Shortened "on a daily basis"'],
  [/\bon a weekly basis\b/gi, 'weekly', 'Shortened "on a weekly basis"'],
  [/\bon a monthly basis\b/gi, 'monthly', 'Shortened "on a monthly basis"'],
  [/\bsuccessfully\s+/gi, '', 'Removed filler "successfully"'],
  [/\butili[sz](e|es|ed|ing)\b/gi, 'us$1', 'Replaced "utilise" with "use"'],
  [/\ba (large )?number of\b/gi, 'several', 'Replaced "a number of"'],
  [/\bdue to the fact that\b/gi, 'because', 'Simplified "due to the fact that"'],
  [/\bwith the (help|aid) of\b/gi, 'with', 'Simplified "with the help of"'],
  [/,?\s*\b(and )?(etc\.?|and so on|and more)(?![\p{L}])/giu, '', 'Removed "etc." — name the important items instead'],
];

/** "… and was responsible for preparing reports" repeats a weak opener mid-sentence. */
const SECOND_OPENER = /\band\s+(?:i\s+)?(?:(?:was|am|were)\s+)?(?:also\s+)?(?:responsible|in charge|tasked)\s+(?:for|of|with)\s+(\S+)/gi;

/**
 * Puts "managing accounts, preparing reports and filing" into the role's tense.
 * Returns null when the text does not start with a known verb, or names a thing
 * ("training and mentoring of new staff"), which is better left as written.
 */
function fromGerunds(text: string, current: boolean): string | null {
  // Items sit at even positions, the links between them at odd ones.
  const parts = text.split(LINK);
  const list = parts.some((p, i) => i % 2 === 1 && p.includes(','));
  let previous: string | null = null; // what followed the last "-ing" word, or the last other item
  let hasObject = false;
  for (let i = 0; i < parts.length; i += 2) {
    const [, word = '', tail = ''] = /^([a-z]*)(.*)$/is.exec(parts[i]!) ?? [];
    const after = tail.trim().replace(/[.;]$/, '');
    const found = identifyVerb(word);
    const gerund = found?.form === 'gerund' ? found : null;
    // "mentoring of new staff", "coordination of events"
    if (/^of\b/i.test(after) && (gerund || /(tion|sion|ment|ance|ence)$/i.test(word))) return null;
    if (!gerund) {
      // "scheduling and staff rotas" mixes an action with a thing.
      if (i === 0 || previous === '') return null;
      previous = parts[i]!;
      hasObject = true;
      continue;
    }
    const noun = NOUN_GERUNDS.has(word.toLowerCase());
    // "Training materials", "Engineering manager"
    if (i === 0 && noun && (THING_AFTER_GERUND.test(after) || NOUN_FOLLOWERS.test(after))) return null;
    const pairOfThings = noun && previous !== null && NOUN_GERUNDS.has(previous.toLowerCase());
    if (i === 0 || (!pairOfThings && (ACTION_CLUE.test(after) || list || previous === '' || !noun))) {
      parts[i] = tense(gerund.verb, current) + tail;
    }
    previous = after;
    hasObject ||= after !== '';
  }
  // "accounting and reporting" on its own names the work.
  return hasObject ? capitalize(parts.join('')) : null;
}

export function improveBullet(input: string, { current = false }: { current?: boolean } = {}): BulletSuggestion {
  const original = input.trim();
  const changes: string[] = [];
  let text = original.replace(/\s+/g, ' ').replace(/^[•\-–*·▪]\s*/, '');
  const change = (next: string, why: string) => {
    if (next !== text) {
      text = next;
      changes.push(why);
    }
  };
  const handle = current ? 'Handle' : 'Handled';
  const otherwise = (rest: string) => `${/\b(team|staff)\b/i.test(rest.slice(0, 40)) ? (current ? 'Manage' : 'Managed') : handle} ${rest}`;

  change(text.replace(/^(i|we)\s+(have\s+|had\s+|was\s+|am\s+|were\s+)?/i, ''), 'Removed the personal pronoun');
  change(text.replace(/^my (main )?(role|job|duty|responsibility) (was|is) to\s+/i, ''), 'Removed "my role was to"');

  // Weak openers
  const openers: [RegExp, (rest: string) => string, string][] = [
    [
      /^(?:was |am |being )?(?:responsible|in charge|tasked)\s+(?:for|of|with)\s+/i,
      (rest) => fromGerunds(rest, current) ?? otherwise(rest),
      'Replaced "responsible for" with an action verb',
    ],
    [
      /^(?:(?:my )?(?:duties|responsibilities|tasks|job functions?)\s+(?:included?|involved?|were|are)\s*:?\s*)/i,
      (rest) => fromGerunds(rest, current) ?? `${handle} ${rest}`,
      'Replaced "duties included"',
    ],
    [/^(?:was |am )?involved in\s+/i, (rest) => `${current ? 'Contribute' : 'Contributed'} to ${rest}`, 'Replaced "involved in" with "contributed to"'],
    [/^worked on\s+/i, (rest) => `${current ? 'Contribute' : 'Contributed'} to ${rest}`, 'Replaced vague "worked on"'],
    [/^work(?:ed)? with\s+/i, (rest) => `${current ? 'Collaborate' : 'Collaborated'} with ${rest}`, 'Replaced "worked with" with "collaborated with"'],
    [/^help(?:ed|s)? with\s+/i, (rest) => `${current ? 'Support' : 'Supported'} ${rest}`, 'Replaced "helped with"'],
    [/^help(?:ed|s)? (?:to )?(?=customers|clients|students|patients|staff|users|guests)/i, (rest) => `${current ? 'Assist' : 'Assisted'} ${rest}`, 'Replaced "helped"'],
  ];
  for (const [pattern, build, why] of openers) {
    const m = pattern.exec(text);
    if (m) {
      change(capitalize(build(text.slice(m[0].length))), why);
      break;
    }
  }

  const finished = fromGerunds(text, current);
  if (finished) change(finished, 'Started with a finished action verb');

  // Keep a second verb in step with the first one.
  change(
    text.replace(SECOND_OPENER, (_, word: string) => {
      const found = identifyVerb(word);
      if (found?.form === 'gerund') return `and ${tense(found.verb, current)}`;
      const verb = /^(the|a|an)?\s*(team|staff)\b/i.test(word) ? (current ? 'manage' : 'managed') : handle.toLowerCase();
      return `and ${verb} ${word}`;
    }),
    'Matched the second verb to the first',
  );
  // Tense: past roles use past tense; current roles drop the third-person "-s".
  const [first = '', second = '', third = ''] = text.split(' ');
  const found = identifyVerb(first);
  // "Design and develop …" is a pair of verbs; "Design and development of …" is not.
  const pair = /^(and|&)$/i.test(second) ? identifyVerb(third) : undefined;
  const nounPhrase = NOUN_FOLLOWERS.test(second) || /^of$/i.test(second) || (/^(and|&)$/i.test(second) && pair?.form !== found?.form);
  if (found && !nounPhrase) {
    let rest = text.slice(first.length);
    if (!current && (found.form === 'third' || (found.form === 'base' && VERB_OBJECT.test(second)))) {
      if (pair) rest = rest.replace(third, pair.verb.past);
      change(capitalize(found.verb.past) + rest, 'Used past tense for a past role');
    } else if (current && found.form === 'third') {
      if (pair) rest = rest.replace(third, pair.verb.base);
      change(capitalize(found.verb.base) + rest, 'Used present tense for your current role');
    }
  }

  for (const [pattern, replacement, why] of PHRASES) change(text.replace(pattern, replacement), why);

  change(text.replace(/\s+([,.;:])/g, '$1').replace(/\s{2,}/g, ' ').replace(/[;,]+$/, '').trim(), 'Tidied punctuation');
  change(capitalize(text), 'Capitalised the first letter');

  return { original, text, changes, questions: metricQuestions(text) };
}

/** Questions that would turn a duty into a measurable achievement. */
export function metricQuestions(text: string): string[] {
  const questions: string[] = [];
  const hasNumber = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?)\b/i.test(text);
  if (!hasNumber) {
    const rules: [RegExp, string][] = [
      [/\b(teams?\b|staff\b|interns?\b|led\b|lead(s|ing)?\b|supervis|mentor|train)/i, 'How many people did you lead, train or support?'],
      [/\b(customer|client|enquir|complaint|patient|student|user|visitor)/i, 'Roughly how many people did you serve per day or week?'],
      [/\b(sale|revenue|fund|budget|invoice|payment|account|transaction)/i, 'What value or volume was involved (amount, transactions per month)?'],
      [/\b(improv|reduc|optimi|automat|streamlin|faster|efficien)/i, 'By how much did time, cost or errors change?'],
      [/\b(report|record|dashboard|document|analys)/i, 'How often, and who used the results?'],
      [/\b(build|built|develop|design|launch|creat|deploy|implement)/i, 'Who used it and how many? What changed because of it?'],
    ];
    const match = rules.find(([pattern]) => pattern.test(text));
    questions.push(match?.[1] ?? 'Can you add a number: how many, how often, how much or how fast?');
  }
  if (/\b(various|several|some|many|different|multiple)\b/i.test(text)) questions.push('Which ones? Naming them (or giving a count) is stronger than "various".');
  if (!/\b(to|by|which|resulting|cutting|saving|increasing|reducing|improving|so that)\b/i.test(text) && text.split(/\s+/).length < 14) {
    questions.push('What was the result or purpose?');
  }
  return questions.slice(0, 2);
}
