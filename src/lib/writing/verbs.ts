/** Action verbs with their forms, for tense correction and rewriting weak openers. */

const REGULAR =
  'achieve administer advise analyse analyze answer arrange assemble assess assign assist attend audit automate balance book budget calculate capture chair check clean coach code collaborate collate collect communicate compile complete compose conduct configure consolidate construct consult contribute control convert coordinate counsel create cultivate debug decrease define delegate deliver demonstrate deploy design determine develop devise direct distribute document draft edit educate eliminate enable encourage engage engineer enhance ensure establish estimate evaluate examine exceed execute expand expedite facilitate file finalise finalize forecast formulate foster gather generate guide handle head help hire identify implement improve increase influence inform initiate innovate inspect install instruct integrate interpret interview introduce investigate launch lecture liaise log lower maintain manage map market mediate mentor merge migrate mobilise mobilize model modernise modernize monitor motivate negotiate onboard operate optimise optimize orchestrate organise organize originate outperform overhaul own participate perform persuade pilot pioneer plan prepare present prevent process procure produce promote propose provide publish purchase qualify quantify raise recommend reconcile record recruit redesign reduce refactor refine register regulate reorganise reorganize repair replace report represent research resolve respond restructure retain review revamp revise save schedule screen secure serve shape ship simplify solve source spearhead specify standardise standardize start steer streamline strengthen structure study supervise supply support survey sustain tailor test track train transform translate transition troubleshoot tutor update upgrade use utilise utilize validate verify work';

/** base: [past, gerund] */
const IRREGULAR: Record<string, [string, string]> = {
  begin: ['began', 'beginning'],
  bring: ['brought', 'bringing'],
  build: ['built', 'building'],
  buy: ['bought', 'buying'],
  cut: ['cut', 'cutting'],
  drive: ['drove', 'driving'],
  find: ['found', 'finding'],
  give: ['gave', 'giving'],
  grow: ['grew', 'growing'],
  hold: ['held', 'holding'],
  keep: ['kept', 'keeping'],
  lead: ['led', 'leading'],
  make: ['made', 'making'],
  meet: ['met', 'meeting'],
  oversee: ['oversaw', 'overseeing'],
  run: ['ran', 'running'],
  sell: ['sold', 'selling'],
  send: ['sent', 'sending'],
  set: ['set', 'setting'],
  speak: ['spoke', 'speaking'],
  take: ['took', 'taking'],
  teach: ['taught', 'teaching'],
  win: ['won', 'winning'],
  write: ['wrote', 'writing'],
};

const DOUBLES = new Set(['control', 'debug', 'log', 'map', 'model', 'plan', 'ship']);

function inflect(base: string): [string, string] {
  if (IRREGULAR[base]) return IRREGULAR[base];
  if (DOUBLES.has(base)) {
    const doubled = base + base.at(-1);
    return [`${doubled}ed`, `${doubled}ing`];
  }
  if (base.endsWith('e')) return [`${base}d`, base.endsWith('ee') ? `${base}ing` : `${base.slice(0, -1)}ing`];
  if (/[^aeiou]y$/.test(base)) return [`${base.slice(0, -1)}ied`, `${base}ing`];
  return [`${base}ed`, `${base}ing`];
}

export interface Verb {
  base: string;
  past: string;
  gerund: string;
}

export type VerbForm = 'base' | 'third' | 'past' | 'gerund';

const third = (base: string) => (/(s|sh|ch|x|z|o)$/.test(base) ? `${base}es` : /[^aeiou]y$/.test(base) ? `${base.slice(0, -1)}ies` : `${base}s`);

const FORMS = new Map<string, { verb: Verb; form: VerbForm }>();
for (const base of [...REGULAR.split(' '), ...Object.keys(IRREGULAR)]) {
  const [past, gerund] = inflect(base);
  const verb = { base, past, gerund };
  // Base forms win over past forms that happen to be spelled the same (e.g. "cut").
  for (const [word, form] of [
    [past, 'past'],
    [gerund, 'gerund'],
    [third(base), 'third'],
    [base, 'base'],
  ] as const) {
    FORMS.set(word, { verb, form });
  }
}
// "modelled"/"labelled" style doubling is British; accept the American spelling too.
FORMS.set('modeled', FORMS.get('modelled')!);

export const identifyVerb = (word: string) => FORMS.get(word.toLowerCase().replace(/[^a-z]/g, ''));

/** Verb in the tense a resume bullet should use for this role. */
export const tense = (verb: Verb, current: boolean) => (current ? verb.base : verb.past);

export const capitalize = (s: string) => (s ? s[0]!.toLocaleUpperCase() + s.slice(1) : s);

export const ACTION_VERBS: Record<string, string[]> = {
  Leadership: ['Led', 'Directed', 'Supervised', 'Coordinated', 'Mentored', 'Spearheaded'],
  Delivery: ['Delivered', 'Launched', 'Built', 'Implemented', 'Shipped', 'Executed'],
  Improvement: ['Improved', 'Reduced', 'Increased', 'Streamlined', 'Automated', 'Simplified'],
  Analysis: ['Analysed', 'Assessed', 'Audited', 'Forecast', 'Investigated', 'Evaluated'],
  Communication: ['Presented', 'Negotiated', 'Trained', 'Advised', 'Documented', 'Facilitated'],
  Service: ['Resolved', 'Served', 'Supported', 'Processed', 'Maintained', 'Handled'],
};
