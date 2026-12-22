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

const NOUN_FOLLOWERS = /^(generation|management|development|improvement|analysis|writing|design|planning|time|magnet|support|officer|assistant|engineer)\b/i;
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

/** Turns a leading gerund ("managing accounts") into the role's tense. */
function fromGerund(rest: string, current: boolean): string | null {
  const [word, ...others] = rest.split(/\s+/);
  const found = word ? identifyVerb(word) : undefined;
  if (!found || found.form !== 'gerund') return null;
  return [capitalize(tense(found.verb, current)), ...others].join(' ');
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

  change(text.replace(/^(i|we)\s+(have\s+|had\s+|was\s+|am\s+|were\s+)?/i, ''), 'Removed the personal pronoun');
  change(text.replace(/^my (main )?(role|job|duty|responsibility) (was|is) to\s+/i, ''), 'Removed "my role was to"');

  // Weak openers
  const openers: [RegExp, (rest: string) => string, string][] = [
    [
      /^(?:was |am |being )?(?:responsible|in charge|tasked)\s+(?:for|of|with)\s+/i,
      (rest) => fromGerund(rest, current) ?? `${/\b(team|staff)\b/i.test(rest.slice(0, 40)) ? (current ? 'Manage' : 'Managed') : handle} ${rest}`,
      'Replaced "responsible for" with an action verb',
    ],
    [
      /^(?:(?:my )?(?:duties|responsibilities|tasks|job functions?)\s+(?:included?|involved?|were|are)\s*:?\s*)/i,
      (rest) => fromGerund(rest, current) ?? `${handle} ${rest}`,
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

  const gerund = fromGerund(text, current);
  if (gerund) change(gerund, 'Started with a finished action verb');

  // Tense: past roles use past tense; current roles drop the third-person "-s".
  const [first = '', second = ''] = text.split(' ');
  const found = identifyVerb(first);
  if (found && !NOUN_FOLLOWERS.test(second)) {
    const rest = text.slice(first.length);
    if (!current && (found.form === 'third' || (found.form === 'base' && VERB_OBJECT.test(second)))) {
      change(capitalize(found.verb.past) + rest, 'Used past tense for a past role');
    } else if (current && found.form === 'third') {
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
      [/\b(team|staff|interns?|led|lead|supervis|mentor|train)/i, 'How many people did you lead, train or support?'],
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
