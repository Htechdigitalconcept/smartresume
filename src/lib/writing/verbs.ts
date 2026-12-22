/** Action verbs with their forms, for tense correction and rewriting weak openers. */

const REGULAR =
  'accept achieve administer advise allocate analyse analyze answer apply arrange assemble assess assign assist ' +
  'attend audit automate bake balance bathe book budget calculate capture care chair check clean coach code ' +
  'collaborate collate collect communicate compile complete compose conduct configure confirm consolidate ' +
  'construct consult contribute control convert cook coordinate counsel create cultivate debug decrease define ' +
  'delegate deliver demonstrate deploy design determine develop devise direct dispatch dispense distribute ' +
  'document draft edit educate eliminate enable encourage enforce engage engineer enhance enrol enroll ensure ' +
  'enter escalate establish estimate evaluate examine exceed execute expand expedite explain facilitate file ' +
  'finalise finalize fix follow forecast formulate foster gather generate greet guide handle head help hire ' +
  'identify implement improve increase influence inform initiate innovate inspect install instruct integrate ' +
  'interpret interview introduce investigate issue launch lecture liaise load log lower maintain manage map ' +
  'market measure mediate mentor merge migrate mobilise mobilize model modernise modernize monitor mop motivate ' +
  'negotiate observe offload onboard operate optimise optimize orchestrate organise organize originate ' +
  'outperform overhaul own pack paint participate patrol perform persuade pilot pioneer plan prepare present ' +
  'prevent print process procure produce promote propose provide publish purchase qualify quantify raise receive ' +
  'recommend reconcile record recruit redesign reduce refactor refer refill refine register regulate reorganise ' +
  'reorganize repair replace report represent research resolve respond restructure retain revamp review revise ' +
  'save scan schedule screen secure serve sew shape ship simplify solve sort source spearhead specify ' +
  'standardise standardize start steer stock streamline strengthen structure study submit supervise supply ' +
  'support survey sustain tailor test track train transform transition translate troubleshoot tutor type update ' +
  'upgrade use utilise utilize validate verify wash welcome work ' +
  // everyday duties: shop floor, kitchen, cleaning, care, trades and offices
  'accompany bag call carry cater chop clear close count decorate dress drill dust escort fill fold fry grill guard ' +
  'harvest iron label lift mend mix offer open order peel plant polish post rinse scrub shelve stack stir tidy ' +
  'transport usher visit weigh weld wipe wrap';

/** base: [past, gerund] */
const IRREGULAR: Record<string, [string, string]> = {
  begin: ['began', 'beginning'],
  bring: ['brought', 'bringing'],
  build: ['built', 'building'],
  buy: ['bought', 'buying'],
  cut: ['cut', 'cutting'],
  deal: ['dealt', 'dealing'],
  drive: ['drove', 'driving'],
  feed: ['fed', 'feeding'],
  find: ['found', 'finding'],
  give: ['gave', 'giving'],
  grow: ['grew', 'growing'],
  hold: ['held', 'holding'],
  keep: ['kept', 'keeping'],
  lay: ['laid', 'laying'],
  lead: ['led', 'leading'],
  make: ['made', 'making'],
  meet: ['met', 'meeting'],
  oversee: ['oversaw', 'overseeing'],
  pay: ['paid', 'paying'],
  run: ['ran', 'running'],
  sell: ['sold', 'selling'],
  send: ['sent', 'sending'],
  set: ['set', 'setting'],
  speak: ['spoke', 'speaking'],
  sweep: ['swept', 'sweeping'],
  take: ['took', 'taking'],
  teach: ['taught', 'teaching'],
  win: ['won', 'winning'],
  write: ['wrote', 'writing'],
};

const DOUBLES = new Set(['bag', 'chop', 'control', 'debug', 'enrol', 'label', 'log', 'map', 'model', 'mop', 'patrol', 'plan', 'refer', 'scan', 'scrub', 'ship', 'stir', 'submit', 'wrap']);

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
FORMS.set('labeled', FORMS.get('labelled')!);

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
