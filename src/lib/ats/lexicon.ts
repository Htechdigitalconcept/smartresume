/**
 * Curated skills and keyword lexicon with common aliases. Used to find skills in job
 * descriptions and resumes, to organise skills, and to flag invented tools in AI output.
 * Each entry is "Canonical|alias|alias".
 */
export type SkillKind = 'hard' | 'soft';

const CATEGORIES: [string, SkillKind, string][] = [
  [
    'Programming languages',
    'hard',
    'JavaScript|js|ecmascript|es6; TypeScript; Python; Java; C#|c sharp|csharp; C++|cpp; Golang|go programming|go lang; Rust; PHP; Ruby; Swift; Kotlin; Dart; Scala; R programming|r studio|rstudio; MATLAB; SQL; HTML|html5; CSS|css3; Bash|shell scripting|shell script; PowerShell; Solidity; VBA; Objective-C',
  ],
  [
    'Web & frameworks',
    'hard',
    'React|react.js|reactjs; Next.js|nextjs; Vue.js|vue|vuejs; Angular|angularjs; Svelte; Node.js|nodejs|node js; Express|express.js|expressjs; NestJS|nest.js; Django; Flask; FastAPI; Spring Boot|spring framework; Laravel; Ruby on Rails|rails; ASP.NET|.net core|.net|dotnet; Tailwind CSS|tailwind; Bootstrap; Sass|scss; Redux; GraphQL; REST APIs|rest api|restful|restful apis|api development|apis; Webpack; Vite; WordPress; Shopify; jQuery; microservices|microservice architecture; web development|web applications; responsive design',
  ],
  [
    'Mobile',
    'hard',
    'React Native; Flutter; Android development|android; iOS development|ios; mobile development|mobile apps|mobile applications; Expo',
  ],
  [
    'Databases',
    'hard',
    'PostgreSQL|postgres; MySQL; MongoDB|mongo; Redis; SQLite; Oracle Database|oracle db|pl/sql; Microsoft SQL Server|sql server|mssql; Firebase; Supabase; DynamoDB; Elasticsearch; database design|data modelling|data modeling; database administration',
  ],
  [
    'Cloud & DevOps',
    'hard',
    'AWS|amazon web services; Microsoft Azure|azure; Google Cloud|gcp|google cloud platform; Docker|containerisation|containerization; Kubernetes|k8s; Terraform; CI/CD|continuous integration|continuous delivery|continuous deployment; GitHub Actions; Jenkins; GitLab CI; Git|version control; Linux; Nginx; Serverless; DevOps; monitoring|observability; Ansible; Cloudflare; Vercel; Netlify',
  ],
  [
    'Data & analytics',
    'hard',
    'data analysis|data analytics|analysing data|analyzing data; data visualisation|data visualization; machine learning; deep learning; artificial intelligence|ai tools; natural language processing|nlp; computer vision; Power BI|powerbi; Tableau; Looker|looker studio|google data studio; Excel|microsoft excel|ms excel|advanced excel; pandas; NumPy; scikit-learn|sklearn; TensorFlow; PyTorch; statistics|statistical analysis; SPSS; Stata; ETL|data pipelines; data warehousing|data warehouse; Apache Spark|spark; Airflow; dbt; A/B testing|ab testing; forecasting; reporting; dashboards|dashboard; large language models|llm|llms; prompt engineering',
  ],
  [
    'Software practice',
    'hard',
    'unit testing|unit tests; test automation|automated testing; Jest; Playwright; Cypress; Selenium; quality assurance|qa; code review|code reviews; system design|software architecture; agile|agile methodology|agile methodologies; Scrum; Kanban; Jira; Confluence; debugging; performance optimisation|performance optimization|optimisation|optimization; cybersecurity|information security|cyber security; penetration testing; networking; technical documentation|documentation; accessibility|wcag; SEO|search engine optimisation|search engine optimization; API integration|integrations; object-oriented programming|oop; data structures; algorithms',
  ],
  [
    'Design & media',
    'hard',
    'Figma; Adobe XD; Sketch; Photoshop|adobe photoshop; Illustrator|adobe illustrator; InDesign; Canva; Premiere Pro|adobe premiere; After Effects; CorelDRAW|corel draw; UI design|user interface design; UX design|user experience design|ux; user research|user interviews; usability testing; wireframing|wireframes; prototyping|prototypes; design systems|design system; graphic design; branding|brand identity; motion graphics; video editing; photography; copywriting; content creation|content writing; storytelling',
  ],
  [
    'Marketing & sales',
    'hard',
    'digital marketing; social media marketing|social media management|social media; content marketing; email marketing; Google Ads|adwords|google adwords; Meta Ads|facebook ads; Google Analytics|ga4; HubSpot; Salesforce; CRM|customer relationship management; lead generation; market research; marketing strategy; campaign management|campaigns; brand management; public relations; sales|selling; business development; account management; negotiation; cold calling; B2B; B2C; e-commerce|ecommerce; merchandising; influencer marketing',
  ],
  [
    'Finance & accounting',
    'hard',
    'accounting; bookkeeping; financial reporting|financial statements; financial analysis; financial modelling|financial modeling; budgeting; auditing|audit|internal audit; taxation|tax; reconciliation|reconciliations|bank reconciliation; accounts payable; accounts receivable; payroll; IFRS; GAAP; QuickBooks; Sage; Xero; SAP; Oracle ERP; Tally|tally erp; ERP; risk management; credit analysis; loan processing; KYC|know your customer; AML|anti-money laundering; treasury; cash management; investment analysis; banking operations',
  ],
  [
    'Operations & supply chain',
    'hard',
    'operations management; supply chain management|supply chain; logistics; procurement|purchasing; inventory management|stock control; vendor management|supplier management; warehouse management; fleet management; quality control; process improvement|process optimisation|process optimization; Lean; Six Sigma; project management; programme management|program management; stakeholder management; business analysis; requirements gathering; event planning|event management; facility management; health and safety|hse; compliance|regulatory compliance; data entry; record keeping|records management; scheduling',
  ],
  [
    'People & service',
    'hard',
    'recruitment|recruiting|talent acquisition; onboarding; employee relations; performance management; training and development|staff training; compensation and benefits; HR policies|human resources|hr; customer service|customer support|client service|customer care; call centre|call center; complaint resolution|complaints handling; teaching; lesson planning; curriculum development; classroom management; patient care; clinical; first aid; nursing; pharmacy; counselling|counseling; customer success|client success; customer retention|retention|client retention; churn|customer churn|churn reduction|churn analysis; customer satisfaction|CSAT; NPS|net promoter score; escalation management|escalations|escalation|escalation handling; community outreach; fundraising; research; report writing; administration|administrative support; calendar management; translation',
  ],
  [
    'Engineering',
    'hard',
    'AutoCAD; SolidWorks; Revit; civil engineering; mechanical engineering; electrical engineering; maintenance; preventive maintenance; PLC; SCADA; project scheduling; site supervision; quantity surveying; structural analysis; HVAC; instrumentation; solar installation; GIS|arcgis; renewable energy',
  ],
  [
    'Office tools',
    'hard',
    'Microsoft Office|ms office|microsoft office suite; Microsoft Word|ms word; PowerPoint|microsoft powerpoint; Outlook; Google Workspace|g suite; Google Sheets; Slack; Microsoft Teams; Zoom; Trello; Asana; Notion; Zendesk; Freshdesk',
  ],
  [
    'Professional strengths',
    'soft',
    'communication|communication skills|communicate effectively; teamwork|team player|collaboration|collaborative; leadership|team leadership|leading teams; problem solving|problem-solving; critical thinking; time management; attention to detail|detail oriented|detail-oriented; adaptability|flexibility; creativity; organisation|organisational skills|organizational skills; interpersonal skills; presentation skills|public speaking|presentations; decision making|decision-making; analytical skills|analytical thinking; emotional intelligence; conflict resolution; mentoring|mentorship|coaching; multitasking; self-motivated|self-starter; work ethic; customer focus|customer-centric; numeracy; initiative; resilience; remote collaboration|remote work|distributed teams',
  ],
];

export interface SkillEntry {
  name: string;
  category: string;
  kind: SkillKind;
  aliases: string[];
}

export const LEXICON: SkillEntry[] = CATEGORIES.flatMap(([category, kind, list]) =>
  list.split(';').map((entry) => {
    const [name, ...aliases] = entry.trim().split('|');
    return { name: name!, category, kind, aliases };
  }),
);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Word-boundary pattern that treats +, # and . as part of words and hyphens as optional. */
function buildTermPattern(term: string): RegExp {
  const body = escape(term.toLowerCase()).replace(/(\\\.|-| )+/g, (m) => (m.includes('\\.') ? m : '[\\s-]?'));
  return new RegExp(`(?<![\\p{L}\\p{N}+#]|[\\p{L}\\p{N}]\\.)${body}(?![\\p{L}\\p{N}+#]|\\.[\\p{L}\\p{N}])`, 'giu');
}

const patternCache = new Map<string, RegExp>();

/**
 * Cached: compiling a Unicode regex is the expensive part of matching, and
 * the same few hundred terms are tested thousands of times per match. The
 * shared pattern is global, so callers must reset `lastIndex` around use —
 * `testTerm` below does that for `.test()` checks.
 */
export function termPattern(term: string): RegExp {
  const key = term.toLowerCase();
  let pattern = patternCache.get(key);
  if (!pattern) {
    pattern = buildTermPattern(key);
    patternCache.set(key, pattern);
  }
  return pattern;
}

/** `.test()` against a cached term pattern, with the shared `lastIndex` reset. */
export function testTerm(term: string, text: string): boolean {
  const pattern = termPattern(term);
  pattern.lastIndex = 0;
  const found = pattern.test(text);
  pattern.lastIndex = 0;
  return found;
}

const compiled = LEXICON.map((entry) => ({ entry, patterns: [entry.name, ...entry.aliases].map(termPattern) }));

export interface SkillHit {
  entry: SkillEntry;
  count: number;
}

/** Every lexicon skill mentioned in `text`, with how often it appears. */
export function findSkills(text: string): SkillHit[] {
  const lower = text.toLowerCase();
  const hits: SkillHit[] = [];
  for (const { entry, patterns } of compiled) {
    const spans: [number, number][] = [];
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      for (const m of lower.matchAll(pattern)) {
        const start = m.index;
        const end = start + m[0].length;
        if (!spans.some(([s, e]) => start < e && end > s)) spans.push([start, end]);
      }
    }
    if (spans.length) hits.push({ entry, count: spans.length });
  }
  return hits;
}

const byAlias = new Map(LEXICON.flatMap((e) => [e.name, ...e.aliases].map((a) => [a.toLowerCase(), e] as const)));

/** The lexicon entry for a skill as the user typed it ("reactjs" → React). */
export const lookupSkill = (value: string): SkillEntry | undefined => byAlias.get(value.trim().toLowerCase().replace(/[.,;]+$/, ''));

/** A skill as written mid-sentence: "process improvement", but "Excel" and "SQL". */
export function inSentence(skill: string): string {
  const name = lookupSkill(skill)?.name;
  return name && name === name.toLowerCase() && /^\p{Lu}[^\p{Lu}]*$/u.test(skill) ? skill.toLowerCase() : skill;
}

const variantsCache = new Map<string, string[]>();

/** All spellings that count as the same skill. */
export function variantsOf(term: string): string[] {
  let variants = variantsCache.get(term);
  if (!variants) {
    const entry = lookupSkill(term);
    variants = entry ? [entry.name, ...entry.aliases] : [term];
    variantsCache.set(term, variants);
  }
  return variants;
}
