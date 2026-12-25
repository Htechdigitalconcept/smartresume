/**
 * Example resumes that teach form, not facts to copy blindly: every entry
 * shows strong bullets (action verb + number + outcome) and a usable skills
 * list. "Start from example" creates an editable draft the person rewrites
 * with their own real details — the illustrations (numbers, scopes) are
 * examples to replace, never submit as written.
 */
import { bullet, createItem, createResume, createSection } from '@/lib/model/factory';
import type { Resume, TemplateId } from '@/lib/model/schema';
import { designForTemplate } from '@/lib/templates/registry';

export interface ExampleExperience {
  title: string;
  bullets: string[];
}

export interface ExampleResume {
  id: string;
  role: string;
  category: string;
  summary: string;
  experience: ExampleExperience[];
  skills: string[];
  /** Template applied when starting from this example, so the gallery shows it in use. */
  templateId?: TemplateId;
}

export const EXAMPLES: ExampleResume[] = [
  {
    id: 'accountant',
    role: 'Accountant',
    category: 'Finance',
    summary:
      'Detail-driven accountant with 4 years of experience in payables, receivables and monthly reporting for service businesses. Reconciled over 200 supplier accounts monthly and cut month-end close from 9 days to 5 by automating recurring journals.',
    experience: [
      {
        title: 'Accounts Officer',
        bullets: [
          'Reconciled 200+ supplier accounts monthly, resolving discrepancies worth ₦18m before they affected payments',
          'Cut month-end close from 9 working days to 5 by automating recurring journals and bank reconciliations in Sage',
          'Prepared VAT and PAYE filings for 3 entities, submitting all 36 returns on time with no penalties',
          'Reduced duplicate supplier payments by introducing a three-way match check, saving an estimated ₦4.6m annually',
        ],
      },
    ],
    skills: ['Sage 50', 'QuickBooks', 'Microsoft Excel (VLOOKUP, PivotTables)', 'VAT & PAYE', 'Bank reconciliations', 'Payroll', 'Financial reporting'],
  },
  {
    id: 'software-developer',
    role: 'Software Developer',
    category: 'Technology',
    summary:
      'Full-stack developer with 3 years building web applications in TypeScript and Python, shipping features used by 40,000+ monthly users. Shipped a checkout redesign that lifted conversion by 11% and cut page load time by 38%.',
    experience: [
      {
        title: 'Software Developer',
        bullets: [
          'Built a redesigned checkout flow used by 40,000 monthly customers, lifting completed purchases by 11%',
          'Cut average page load time from 3.1s to 1.9s by lazy-loading routes and optimising database queries',
          'Wrote automated tests covering 85% of the payments module, reducing production defects by a third',
          'Migrated a legacy PHP service to Node.js, cutting response times by 45% and hosting costs by 20%',
        ],
      },
    ],
    skills: ['TypeScript', 'React', 'Node.js', 'Python', 'PostgreSQL', 'REST APIs', 'Git & CI/CD', 'Automated testing'],
  },
  {
    id: 'data-analyst',
    role: 'Data Analyst',
    category: 'Technology',
    summary:
      'Data analyst with 3 years turning raw operational data into decisions for finance and operations teams. Built dashboards tracking 60+ KPIs that 120 managers use weekly, and found ₦31m in recurring billing errors.',
    experience: [
      {
        title: 'Data Analyst',
        bullets: [
          'Built dashboards tracking 60+ KPIs used weekly by 120 managers, replacing 6 hours of manual reporting per week',
          'Identified ₦31m in recurring billing errors by analysing 18 months of transaction data, leading to refunds and process fixes',
          'Automated a monthly sales report in SQL and Python, cutting preparation time from 2 days to 3 hours',
          'Presented churn findings to leadership that led to a retention campaign lifting renewals by 7%',
        ],
      },
    ],
    skills: ['SQL', 'Python (pandas)', 'Power BI', 'Microsoft Excel', 'Data cleaning', 'A/B testing', 'Stakeholder reporting'],
  },
  {
    id: 'nurse',
    role: 'Nurse',
    category: 'Healthcare',
    summary:
      'Registered nurse with 5 years across medical ward and outpatient care, caring for 20–30 patients per shift. Recognised for calm, accurate handover and patient education that reduced repeat visits for chronic-care patients.',
    experience: [
      {
        title: 'Staff Nurse',
        bullets: [
          'Cared for 20–30 patients per shift on a medical ward, administering medication and monitoring vital signs',
          'Delivered structured patient education to 300+ chronic-care patients, cutting avoidable return visits by 15%',
          'Led handover for a 12-bed unit, reducing missed-care incidents by introducing a written checklist',
          'Trained 8 new nursing assistants on ward procedures and documentation standards',
        ],
      },
    ],
    skills: ['Patient assessment', 'Medication administration', 'Care planning', 'Clinical documentation', 'Infection control', 'Patient education'],
  },
  {
    id: 'teacher',
    role: 'Teacher',
    category: 'Education',
    summary:
      'Secondary school teacher with 6 years teaching Mathematics and Further Mathematics to classes of 35–50 students. Raised school-wide WAEC mathematics pass rates from 61% to 83% over three years through targeted revision groups.',
    experience: [
      {
        title: 'Mathematics Teacher',
        bullets: [
          'Taught classes of 35–50 students to WAEC standard, raising the school pass rate from 61% to 83% over 3 years',
          'Introduced weekly formative quizzes that identified gaps early, lifting average test scores by 12 points',
          'Mentored 15 final-year students through university entrance preparation, 11 of whom gained admission',
          'Designed schemes of work and low-cost teaching aids used by 4 other teachers in the department',
        ],
      },
    ],
    skills: ['Lesson planning', 'Classroom management', 'WAEC/NECO preparation', 'Continuous assessment', 'Differentiated instruction', 'Parent communication'],
  },
  {
    id: 'sales-executive',
    role: 'Sales Executive',
    category: 'Sales & Marketing',
    summary:
      'B2B sales executive with 4 years selling software and services to SMEs, consistently exceeding quarterly targets. Closed ₦86m in new contracts in 2025, the top result in a team of 9, by building a 3-month pipeline discipline.',
    experience: [
      {
        title: 'Sales Executive',
        bullets: [
          'Closed ₦86m in new B2B contracts in one year, ranking first of 9 executives and exceeding target by 128%',
          'Built a qualified pipeline of 120 prospects, converting 28% into paying customers',
          'Grew 14 key accounts by 35% year-on-year through quarterly reviews and bundled renewals',
          'Cut average sales cycle from 47 to 31 days by preparing decision-maker-ready proposals up front',
        ],
      },
    ],
    skills: ['B2B prospecting', 'CRM (HubSpot)', 'Negotiation', 'Pipeline management', 'Proposal writing', 'Key account management'],
  },
  {
    id: 'hr-officer',
    role: 'HR Officer',
    category: 'Human Resources',
    summary:
      'HR officer with 4 years supporting recruitment, onboarding and employee records for organisations of 150–400 staff. Reduced time-to-hire from 41 to 26 days and lifted new-hire retention at 90 days to 94%.',
    experience: [
      {
        title: 'HR Officer',
        bullets: [
          'Reduced average time-to-hire from 41 to 26 days by running structured screening sprints for 60+ roles a year',
          'Redesigned onboarding, lifting 90-day new-hire retention to 94% and cutting manager admin by 5 hours a week',
          'Maintained accurate records for 350 staff, completing a payroll-input audit with zero discrepancies',
          'Coordinated training for 120 staff across compliance, customer service and digital skills programmes',
        ],
      },
    ],
    skills: ['Recruitment & screening', 'Onboarding', 'HRIS records', 'Payroll inputs', 'Training coordination', 'Employment law basics'],
  },
  {
    id: 'customer-support',
    role: 'Customer Support Representative',
    category: 'Customer Support',
    summary:
      'Customer support representative with 3 years resolving queries by phone, email and chat for a service business handling 90+ contacts a day. Maintained 96% first-contact resolution and a 4.8/5 average satisfaction score.',
    experience: [
      {
        title: 'Customer Support Representative',
        bullets: [
          'Resolved 90+ customer contacts daily by phone, email and chat with a 96% first-contact resolution rate',
          'Held a 4.8/5 average satisfaction score across 1,200+ rated interactions',
          'Cut repeat contacts by 22% by documenting the 10 most common issues and drafting self-help answers',
          'Trained 6 new representatives, bringing each to full productivity within 3 weeks',
        ],
      },
    ],
    skills: ['Phone & email support', 'Live chat', 'CRM ticketing', 'De-escalation', 'Order & billing queries', 'Written communication'],
  },
  {
    id: 'marketing-manager',
    role: 'Marketing Manager',
    category: 'Sales & Marketing',
    templateId: 'bold',
    summary:
      'Marketing manager with 5 years running demand-generation and brand programmes for consumer and SME markets. Grew qualified leads by 64% year-on-year while cutting cost per lead by a third through channel testing and landing-page optimisation.',
    experience: [
      {
        title: 'Marketing Manager',
        bullets: [
          'Grew qualified marketing leads by 64% year-on-year (from 380 to 620 per quarter) by testing 3 new acquisition channels',
          'Cut average cost per lead by 32% by reallocating spend from underperforming ads to SEO and partnerships',
          'Ran a 6-week product launch campaign that delivered 14,000 sign-ups against a 10,000 target',
          'Built a weekly dashboard tracking conversion by channel, adopted by the sales team for pipeline reviews',
        ],
      },
    ],
    skills: ['Digital campaign planning', 'SEO & content strategy', 'Google Ads & Meta Ads', 'Marketing analytics (GA4)', 'Email marketing', 'Budget ownership', 'A/B testing'],
  },
  {
    id: 'product-manager',
    role: 'Product Manager',
    category: 'Product',
    templateId: 'swiss',
    summary:
      'Product manager with 4 years shipping B2B SaaS features used by 25,000+ accounts. Led a billing revamp that lifted trial-to-paid conversion by 9 points and reduced churn-related tickets by 40%.',
    experience: [
      {
        title: 'Product Manager',
        bullets: [
          'Shipped a self-serve billing revamp used by 25,000+ accounts, lifting trial-to-paid conversion by 9 percentage points',
          'Cut churn-related support tickets by 40% by fixing the top 5 failure points found in usability testing',
          'Ran a 30-interview discovery sprint that reshaped the roadmap and removed 3 low-value features',
          'Defined activation metrics and event tracking adopted across 4 product squads',
        ],
      },
    ],
    skills: ['Roadmapping', 'User research', 'SQL & funnels', 'A/B testing', 'Stakeholder management', 'Agile delivery', 'Pricing experiments'],
  },
  {
    id: 'it-support',
    role: 'IT Support Specialist',
    category: 'Technology',
    templateId: 'fresh',
    summary:
      'Former teacher turned IT support specialist with 2 years resolving hardware, account and software issues for a 600-person organisation. Known for patient explanations and clear documentation, with an 88% first-contact fix rate.',
    experience: [
      {
        title: 'IT Support Specialist',
        bullets: [
          'Resolve 40–60 tickets daily (88% first-contact fix rate) across hardware, accounts and office applications',
          'Rebuilt the onboarding checklist for 120 new joiners a year, cutting setup time from 2 days to half a day',
          'Documented the 25 most common issues in a self-help knowledge base used by 600 staff',
          'Bring 5 years of teaching experience to staff training sessions rated 4.9/5 by attendees',
        ],
      },
    ],
    skills: ['Microsoft 365', 'Windows & macOS support', 'Ticketing (Zendesk)', 'Account provisioning', 'Hardware troubleshooting', 'Technical writing', 'Staff training'],
  },
  {
    id: 'nysc-graduate',
    role: 'NYSC Corps Member',
    category: 'Early Career',
    templateId: 'campus',
    summary:
      'Recent B.Sc. Computer Science graduate (Second Class Upper) serving as a Mathematics and ICT teacher under NYSC. Built a computer-lab timetable used daily and taught 120 students to type and use spreadsheets confidently.',
    experience: [
      {
        title: 'Mathematics & ICT Teacher (NYSC)',
        bullets: [
          'Teach Mathematics and ICT to 120 junior secondary students, maintaining an average class score of 74%',
          'Set up a computer-lab schedule and 30-seat practical rotation so every student gets hands-on time weekly',
          'Created free past-question revision packs used by 3 classes during terminal examinations',
          'Volunteer-run coding club for 25 students, 8 of whom presented projects at the school open day',
        ],
      },
    ],
    skills: ['Classroom teaching', 'Microsoft Office', 'Basic Python', 'Lesson notes & marking', 'Student mentoring', 'Computer lab setup'],
  },
  {
    id: 'content-writer',
    role: 'Content Writer',
    category: 'Creative & Media',
    templateId: 'elegant',
    summary:
      'Content writer with 4 years producing articles, web copy and email campaigns for fintech and education brands. Published 300+ pieces averaging 4,200 monthly readers, with 3 articles ranking on page one for competitive keywords.',
    experience: [
      {
        title: 'Content Writer',
        bullets: [
          'Published 300+ articles and landing pages averaging 4,200 monthly readers across client sites',
          'Ranked 3 articles on page one for competitive keywords, lifting organic traffic by 38%',
          'Wrote a 12-email onboarding series that improved day-7 activation by 14%',
          'Interviewed 40+ subject-matter experts to produce accurate, quotable long-form guides',
        ],
      },
    ],
    skills: ['SEO writing', 'Long-form reporting', 'Email copywriting', 'WordPress', 'Editorial calendars', 'Interviewing', 'Proofreading'],
  },
  {
    id: 'retail-sales-associate',
    role: 'Retail Sales Associate',
    category: 'Sales & Marketing',
    templateId: 'warm',
    summary:
      'Retail sales associate with 3 years in high-footfall Lagos stores, consistently in the top quartile for conversion and basket size. Recognised twice as staff of the month for customer compliments and accurate stock handling.',
    experience: [
      {
        title: 'Senior Sales Associate',
        bullets: [
          'Convert footfall at 31% against a store average of 24%, greeting and qualifying every customer within a minute',
          'Grow average basket by 18% through confident add-on suggestions across 3,000+ transactions',
          'Handle returns and complaints to resolution, keeping escalations below 2% of transactions',
          'Train 6 new associates on product knowledge and the till system; all passed probation first time',
        ],
      },
    ],
    skills: ['Customer service', 'POS & cash handling', 'Product knowledge', 'Upselling', 'Stock counts', 'Complaint handling', 'Team training'],
  },
  {
    id: 'civil-engineer',
    role: 'Civil Engineer',
    category: 'Engineering',
    templateId: 'classic',
    summary:
      'Civil/structural engineer with 5 years on road, drainage and building projects from design to site supervision. Delivered a 2.4km drainage upgrade ₦18m under budget by value-engineering materials without compromising specifications.',
    experience: [
      {
        title: 'Civil Engineer',
        bullets: [
          'Supervised site works for a 2.4km drainage upgrade completed 3 weeks early and ₦18m under budget',
          'Checked structural drawings for 3 residential blocks, catching 14 specification clashes before construction',
          'Managed 18 site staff and 6 subcontractors with zero lost-time injuries across 11 months',
          'Introduced weekly progress reporting that cut client query response times from 5 days to 1',
        ],
      },
    ],
    skills: ['AutoCAD & Civil 3D', 'Structural calculations', 'Site supervision', 'Bill of quantities', 'Quantity surveying basics', 'HSE compliance', 'Project reporting'],
  },
  {
    id: 'graphic-designer',
    role: 'Graphic Designer',
    category: 'Design',
    templateId: 'creative',
    summary:
      'Graphic designer with 4 years crafting brand identities, marketing collateral and social templates for SMEs and agencies. Designed a rebrand associated with a 27% lift in weekend footfall for a retail client.',
    experience: [
      {
        title: 'Graphic Designer',
        bullets: [
          'Designed 3 complete brand identities (logo, palette, guidelines) adopted by growing SMEs',
          'Produced 200+ social and print assets a year to tight deadlines with a first-proof approval rate of 92%',
          'Rebranded a retail client whose weekend footfall rose 27% in the quarter after launch',
          'Built reusable template kits that cut routine design turnaround from 2 days to 4 hours',
        ],
      },
    ],
    skills: ['Adobe Photoshop & Illustrator', 'Brand identity', 'Print preparation', 'Social media design', 'Typography', 'Template systems', 'Client presentation'],
  },
  {
    id: 'web3-smart-contract-developer',
    role: 'Smart Contract Developer',
    category: 'Web3',
    templateId: 'technical',
    summary:
      'Smart contract developer with 3 years building and auditing Solidity contracts for DeFi and NFT protocols holding $40M+ in TVL. Shipped a staking vault serving 18,000 users and reduced gas costs by 35% through storage optimisation.',
    experience: [
      {
        title: 'Smart Contract Developer',
        bullets: [
          'Built and deployed a staking vault holding $12M TVL and serving 18,000 users, with zero security incidents over 14 months',
          'Cut average gas cost per deposit by 35% by redesigning storage layouts and batching transfers',
          'Wrote Foundry test suites covering 96% of contract code, including fork tests against mainnet state',
          'Resolved a critical reentrancy vulnerability found in pre-launch audit before any user funds were at risk',
        ],
      },
    ],
    skills: ['Solidity', 'Foundry & Hardhat', 'Ethers.js / viem', 'OpenZeppelin contracts', 'Unit & fuzz testing', 'Gas optimisation', 'Ethereum & L2s', 'Git'],
  },
  {
    id: 'web3-frontend-developer',
    role: 'Web3 Frontend Developer',
    category: 'Web3',
    templateId: 'modern',
    summary:
      'Frontend developer with 3 years building dApps in React and TypeScript, connecting 200,000+ wallet users to swaps, staking and NFT minting flows. Cut wallet-connection drop-off by 28% by rebuilding onboarding around smart wallets.',
    experience: [
      {
        title: 'Web3 Frontend Developer',
        bullets: [
          'Built swap and staking interfaces used by 200,000+ wallet-connected users across web and mobile',
          'Cut wallet-connection drop-off by 28% by rebuilding onboarding around smart wallets and session keys',
          'Integrated 6 chain RPC providers with automatic failover, lifting app uptime to 99.98%',
          'Shipped an NFT minting flow that sold out 5,000 pieces in 11 minutes with zero failed transactions for users',
        ],
      },
    ],
    skills: ['React & TypeScript', 'wagmi & viem', 'WalletConnect', 'Tailwind CSS', 'The Graph (subgraphs)', 'IPFS', 'E2E testing', 'Performance optimisation'],
  },
  {
    id: 'smart-contract-auditor',
    role: 'Smart Contract Auditor',
    category: 'Web3',
    templateId: 'classic',
    summary:
      'Smart contract security researcher with 2 years auditing DeFi, lending and cross-chain bridge protocols. Found 6 critical vulnerabilities across 40+ audits, including a bridge flaw that could have drained $3M before deployment.',
    experience: [
      {
        title: 'Smart Contract Security Researcher',
        bullets: [
          'Audited 40+ protocols (lending, DEXs, bridges), delivering severity-rated reports with repair guidance',
          'Identified a cross-chain bridge vulnerability that would have allowed a $3M drain; verified the fix with fork tests',
          'Wrote exploit proofs-of-concept for 12 high-severity findings, adopted by teams as regression tests',
          'Contributed fixes upstream: 4 merged PRs to open-source audit tooling used by other researchers',
        ],
      },
    ],
    skills: ['Solidity code review', 'Threat modelling', 'Foundry fuzzing', 'Slither & Mythril', 'EVM internals', 'DeFi protocol design', 'Report writing', 'Proof-of-concept exploits'],
  },
  {
    id: 'web3-community-manager',
    role: 'Community Manager',
    category: 'Web3',
    templateId: 'warm',
    summary:
      'Community manager with 3 years growing Discord and Telegram communities for NFT and DeFi projects from 2,000 to 85,000 members. Ran ambassador programmes credited with 30% of new wallet activations.',
    experience: [
      {
        title: 'Community Manager',
        bullets: [
          'Grew a Discord community from 2,000 to 85,000 members over 18 months through AMAs, quests and transparent moderation',
          'Launched a 120-member ambassador programme whose referrals drove 30% of new wallet activations',
          'Cut scam-link incidents by 80% with verification layers, slow-mode playbooks and training for 14 volunteer moderators',
          'Produced a weekly community digest read by 40,000 subscribers, lifting event attendance by 45%',
        ],
      },
    ],
    skills: ['Discord & Telegram operations', 'Ambassador programmes', 'Community events & AMAs', 'Crisis communication', 'Moderation tooling', 'Content calendars', 'Analytics & reporting'],
  },
  {
    id: 'tokenomics-analyst',
    role: 'Tokenomics Analyst',
    category: 'Web3',
    templateId: 'fresh',
    summary:
      'Tokenomics analyst with 3 years modelling incentive designs, emissions schedules and treasury policies for exchanges and DAOs. Redesigned a staking emission curve that extended runway from 14 to 26 months.',
    experience: [
      {
        title: 'Tokenomics Analyst',
        bullets: [
          'Modelled emissions and buyback scenarios for a $60M market-cap token, informing a governance-approved schedule',
          'Extended treasury runway from 14 to 26 months by redesigning staking emissions and vesting cliffs',
          'Built a public dashboard tracking supply, staking ratio and burn rate used by 30,000 monthly viewers',
          'Stress-tested incentive attacks (sybil farming, mercenary liquidity) and recommended 5 mitigations adopted by governance',
        ],
      },
    ],
    skills: ['Token economic modelling', 'Excel & Python (pandas)', 'On-chain analytics (Dune, Nansen)', 'Governance proposals', 'Vesting design', 'Market & protocol research', 'Data visualisation'],
  },
];

export function buildExampleResume(example: ExampleResume): Resume {
  const sections = [];
  const summary = createSection('summary');
  if (summary.type === 'summary') summary.content = example.summary;
  sections.push(summary);

  const experience = createSection('experience');
  if (experience.type === 'experience') {
    experience.items = example.experience.map((entry) => ({
      ...createItem('experience'),
      title: entry.title,
      bullets: entry.bullets.map((t) => bullet(t)),
    }));
  }
  sections.push(experience);

  const skills = createSection('skills');
  if (skills.type === 'skills') {
    skills.items = [{ ...createItem('skills'), skills: [...example.skills] }];
  }
  sections.push(skills);

  const resume = createResume({
    name: `${example.role} example`,
    profile: { headline: example.role },
    sections,
  });
  if (example.templateId) resume.design = designForTemplate(example.templateId, resume.design);
  return resume;
}
