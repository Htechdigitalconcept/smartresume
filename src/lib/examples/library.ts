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
  {
    id: 'devops-engineer',
    role: 'DevOps Engineer',
    category: 'Technology',
    templateId: 'technical',
    summary:
      'DevOps engineer with 4 years automating infrastructure and release pipelines for fintech and SaaS products. Cut deployment time from 40 minutes to 6 and lifted uptime to 99.97% across 30+ services.',
    experience: [
      {
        title: 'DevOps Engineer',
        bullets: [
          'Automated CI/CD pipelines for 30+ services, cutting deployment time from 40 minutes to 6 minutes',
          'Migrated production workloads to Kubernetes, reducing infrastructure spend by 24% while improving scaling',
          'Introduced infrastructure-as-code reviews that cut failed changes by 61% over two quarters',
          'Led on-call for a platform serving 1.2M monthly users, holding 99.97% uptime through peak campaigns',
        ],
      },
    ],
    skills: ['Docker & Kubernetes', 'Terraform', 'AWS (ECS, S3, RDS)', 'GitHub Actions', 'Prometheus & Grafana', 'Linux administration', 'CI/CD design'],
  },
  {
    id: 'mobile-app-developer',
    role: 'Mobile App Developer',
    category: 'Technology',
    templateId: 'modern',
    summary:
      'Mobile developer with 4 years shipping React Native and Flutter apps with 500,000+ combined downloads. Rebuilt a banking app onboarding flow that lifted completed registrations by 34%.',
    experience: [
      {
        title: 'Mobile App Developer',
        bullets: [
          'Shipped React Native banking and savings apps totalling 500,000+ downloads across Android and iOS',
          'Lifted completed registrations by 34% by rebuilding onboarding into a 4-step biometric flow',
          'Cut app cold-start time from 4.8s to 1.9s with image optimisation and lazy module loading',
          'Maintain a release train shipping every 2 weeks with crash-free rate held above 99.6%',
        ],
      },
    ],
    skills: ['React Native', 'Flutter & Dart', 'TypeScript', 'REST & GraphQL APIs', 'Push notifications', 'App Store deployment', 'Mobile analytics', 'Offline storage'],
  },
  {
    id: 'cybersecurity-analyst',
    role: 'Cybersecurity Analyst',
    category: 'Technology',
    templateId: 'swiss',
    summary:
      'Cybersecurity analyst with 3 years monitoring threats and hardening systems for a financial services firm. Detected and contained 18 security incidents, and cut phishing click rates from 21% to 6% through training.',
    experience: [
      {
        title: 'Cybersecurity Analyst',
        bullets: [
          'Monitored SIEM alerts for 4,000+ endpoints, investigating 18 confirmed incidents with full root-cause reports',
          'Cut phishing click rates from 21% to 6% by running monthly simulations and targeted coaching',
          'Hardened 60+ servers against CIS benchmarks, closing the audit findings that recurred every quarter',
          'Wrote the incident-response playbook now used by a 6-person security team across three offices',
        ],
      },
    ],
    skills: ['SIEM & threat hunting', 'Incident response', 'Vulnerability assessment', 'Network security', 'Phishing simulations', 'Security awareness training', 'Linux & Windows hardening'],
  },
  {
    id: 'ui-ux-designer',
    role: 'UI/UX Designer',
    category: 'Design',
    templateId: 'creative',
    summary:
      'Product designer with 4 years designing web and mobile experiences for fintech and e-commerce. Led a checkout redesign that lifted conversion by 23% after testing with 60+ users.',
    experience: [
      {
        title: 'UI/UX Designer',
        bullets: [
          'Designed checkout and onboarding flows tested with 60+ users, lifting conversion by 23% and completion by 17%',
          'Built a 120-component design system in Figma that cut design-to-dev handoff queries by half',
          'Ran weekly usability sessions whose findings removed 3 recurring support complaints entirely',
          'Shipped marketing landing pages that lifted trial sign-ups by 31% for a SaaS client',
        ],
      },
    ],
    skills: ['Figma & prototyping', 'User research', 'Interaction design', 'Design systems', 'Journey mapping', 'Usability testing', 'HTML/CSS basics'],
  },
  {
    id: 'ai-ml-engineer',
    role: 'AI/ML Engineer',
    category: 'Technology',
    templateId: 'fresh',
    summary:
      'Machine learning engineer with 4 years building forecasting, fraud and recommendation models for fintech clients. Deployed a fraud model catching 92% of fraudulent transactions at a 1.8% false-positive rate.',
    experience: [
      {
        title: 'AI/ML Engineer',
        bullets: [
          'Deployed a fraud-detection model catching 92% of fraudulent transactions at a 1.8% false-positive rate',
          'Built a demand-forecasting pipeline improving accuracy by 19% for a retail chain with 140 stores',
          'Reduced model retraining time from 2 days to 3 hours with automated feature pipelines and monitoring',
          'Partnered with risk teams to document model decisions for regulator review across 3 audits',
        ],
      },
    ],
    skills: ['Python & scikit-learn', 'TensorFlow/PyTorch basics', 'SQL feature engineering', 'Model evaluation', 'MLOps & monitoring', 'A/B experiment design', 'Data visualisation'],
  },
  {
    id: 'qa-engineer',
    role: 'QA Engineer',
    category: 'Technology',
    templateId: 'compact',
    summary:
      'QA engineer with 4 years testing web and mobile applications for banking and e-commerce teams. Built an automated regression suite of 450+ tests that catches breaking changes before release.',
    experience: [
      {
        title: 'QA Engineer',
        bullets: [
          'Built a 450+ test automated regression suite (Playwright) cutting pre-release manual testing by 60%',
          'Found and tracked 300+ defects, prioritising fixes that saved an estimated 40 hours of rework per release',
          'Introduced contract testing between 8 microservices, eliminating a class of integration failures',
          'Championed accessibility checks (WCAG) across 12 client apps, closing 90% of audited violations',
        ],
      },
    ],
    skills: ['Playwright & Cypress', 'Manual & exploratory testing', 'API testing (Postman)', 'SQL for test data', 'Defect triage', 'CI test reporting', 'Accessibility testing'],
  },
  {
    id: 'medical-doctor',
    role: 'Medical Doctor',
    category: 'Healthcare',
    templateId: 'public',
    summary:
      'Medical doctor with 6 years across internal medicine and emergency care in busy teaching hospitals. Managed acute admissions averaging 25 patients a day, with a sustained audit record for documentation quality.',
    experience: [
      {
        title: 'Medical Doctor',
        bullets: [
          'Managed 25+ acute admissions daily in emergency and medical wards, prioritising by clinical urgency',
          'Led weekly mortality and morbidity reviews whose actions cut 30-day readmissions by 12%',
          'Supervise 6 house officers and medical students, signing off competencies and case discussions',
          'Introduced a structured discharge checklist adopted hospital-wide, reducing incomplete summaries by 70%',
        ],
      },
    ],
    skills: ['Acute & emergency care', 'Clinical assessment', 'Patient safety audits', 'Medical documentation', 'Team supervision', 'Referral coordination', 'Health records systems'],
  },
  {
    id: 'pharmacist',
    role: 'Pharmacist',
    category: 'Healthcare',
    templateId: 'public',
    summary:
      'Registered pharmacist with 5 years in community and hospital pharmacy, dispensing 400+ prescriptions daily. Built a counselling corner service that improved medication adherence for 200+ hypertensive patients.',
    experience: [
      {
        title: 'Pharmacist',
        bullets: [
          'Dispense and clinically check 400+ prescriptions daily, intervening on 15+ potential errors a week',
          'Run a counselling service for 200+ hypertensive patients, improving refill adherence by 26%',
          'Manage controlled-drug registers and stock worth ₦45m with zero audit discrepancies in 2 years',
          'Train 10 pharmacy technicians and interns on dispensing accuracy and customer care standards',
        ],
      },
    ],
    skills: ['Dispensing & clinical checks', 'Patient counselling', 'Controlled-drug management', 'Pharmacy inventory', 'Hypertension clinics', 'Regulatory compliance', 'Team training'],
  },
  {
    id: 'midwife',
    role: 'Midwife',
    category: 'Healthcare',
    templateId: 'warm',
    summary:
      'Registered midwife with 5 years supporting antenatal, labour and postnatal care for 600+ mothers. Achieved a 98% rate of complete birth documentation and zero maternal incidents in the last facility placement.',
    experience: [
      {
        title: 'Registered Midwife',
        bullets: [
          'Supported antenatal care for 600+ mothers, tracking risks and ensuring timely referrals to obstetric care',
          'Conducted deliveries and postnatal checks with 98% complete birth documentation across audits',
          'Led breastfeeding clinics whose attendance rose 40% after introducing mother-to-mother support groups',
          'Mentor 4 student midwives through clinical placements, signing off competencies and reflections',
        ],
      },
    ],
    skills: ['Antenatal & postnatal care', 'Labour support', 'Newborn assessment', 'Breastfeeding support', 'Emergency referrals', 'Health education', 'Clinical documentation'],
  },
  {
    id: 'university-lecturer',
    role: 'University Lecturer',
    category: 'Education',
    templateId: 'academic',
    summary:
      'Lecturer in Computer Science with 7 years teaching undergraduate courses and supervising final-year projects. Raised course pass rates from 68% to 85% after introducing project-based assessment.',
    experience: [
      {
        title: 'Lecturer, Computer Science',
        bullets: [
          'Teach 3 courses a semester to 200+ students, redesigning assessment around team projects',
          'Raised pass rates from 68% to 85% after introducing continuous project milestones and peer review',
          'Supervised 35 final-year projects, 6 of which won internal research showcase awards',
          'Serve as departmental coordinator for accreditation, compiling evidence for a successful re-accreditation',
        ],
      },
    ],
    skills: ['Course design', 'Project-based learning', 'Undergraduate supervision', 'Research & publishing', 'Curriculum development', 'Academic advising', 'LMS delivery'],
  },
  {
    id: 'credit-analyst',
    role: 'Credit Analyst',
    category: 'Finance',
    templateId: 'executive',
    summary:
      'Credit analyst with 4 years assessing SME and retail loan applications for a commercial bank. Managed a portfolio of 300+ accounts with non-performing loans held below the 3% policy ceiling through early-warning monitoring.',
    experience: [
      {
        title: 'Credit Analyst',
        bullets: [
          'Appraised 300+ SME loan files, recommending approvals worth ₦2.4B with default rate held at 2.1%',
          'Built an early-warning scorecard flagging deteriorating accounts 60 days sooner than periodic reviews',
          'Cut average turnaround on small-ticket loans from 9 days to 4 by standardising document checklists',
          'Trained 12 relationship officers on credit documentation standards, reducing query loops by 45%',
        ],
      },
    ],
    skills: ['Credit appraisal', 'Financial statement analysis', 'Risk rating', 'Loan structuring', 'Portfolio monitoring', 'CBN prudential guidelines', 'Excel modelling'],
  },
  {
    id: 'internal-auditor',
    role: 'Internal Auditor',
    category: 'Finance',
    templateId: 'classic',
    summary:
      'Internal auditor with 5 years testing controls across banking operations, procurement and IT. Led a procurement audit that recovered ₦63m in overcharges and closed 92% of findings within agreed timelines.',
    experience: [
      {
        title: 'Internal Auditor',
        bullets: [
          'Planned and executed risk-based audits across 8 branches, covering cash, procurement and loan operations',
          'Recovered ₦63m in supplier overcharges by introducing three-way matching verification',
          'Followed up 140+ audit findings to 92% closure, reporting progress monthly to the audit committee',
          'Drafted the whistle-blowing investigation standard adopted across the group in 2024',
        ],
      },
    ],
    skills: ['Risk-based auditing', 'Internal controls (COSO)', 'Data analytics for audit', 'Procurement audits', 'Report writing', 'Fraud investigation', 'Stakeholder communication'],
  },
  {
    id: 'business-analyst',
    role: 'Business Analyst',
    category: 'Business',
    templateId: 'swiss',
    summary:
      'Business analyst with 4 years translating stakeholder needs into process improvements and system requirements for financial services clients. Led a loan-origination redesign that cut processing time by 38%.',
    experience: [
      {
        title: 'Business Analyst',
        bullets: [
          'Elicited requirements from 25+ stakeholders to redesign loan origination, cutting processing time by 38%',
          'Mapped and simplified 6 core processes, removing 11 redundant approval steps across departments',
          'Wrote user stories and acceptance criteria for a CRM rollout used by 400 staff',
          'Built KPI dashboards that gave leadership weekly visibility of service-level performance for the first time',
        ],
      },
    ],
    skills: ['Requirements elicitation', 'Process mapping (BPMN)', 'User stories & backlog', 'SQL reporting', 'Stakeholder facilitation', 'UAT coordination', 'Tableau/Power BI'],
  },
  {
    id: 'project-manager',
    role: 'Project Manager',
    category: 'Project Management',
    templateId: 'ledger',
    summary:
      'Project manager with 6 years delivering technology and operational change programmes for banks and public agencies. Delivered a 14-month core-system migration on schedule by tightening governance and vendor management.',
    experience: [
      {
        title: 'Project Manager',
        bullets: [
          'Delivered a 14-month core banking migration for 1.8M accounts on schedule, within 3% of budget',
          'Managed vendors and 3 workstreams of 40+ people with weekly risk and milestone reporting',
          'Introduced RAID reviews that surfaced issues 4 weeks earlier, cutting milestone slippage by 70%',
          'Closed projects with benefits tracking showing ₦210m annual savings against the business case',
        ],
      },
    ],
    skills: ['Programme delivery', 'Vendor management', 'Budget & milestone control', 'Risk management (RAID)', 'Agile & waterfall hybrid', 'Stakeholder reporting', 'Benefits realisation'],
  },
  {
    id: 'social-media-manager',
    role: 'Social Media Manager',
    category: 'Sales & Marketing',
    templateId: 'bold',
    summary:
      'Social media manager with 4 years growing brand accounts for fashion, food and fintech clients. Tripled average engagement to 6.8% and grew a lifestyle brand from 18K to 96K followers in 14 months.',
    experience: [
      {
        title: 'Social Media Manager',
        bullets: [
          'Grew a fashion brand community from 18K to 96K followers in 14 months with weekly content series',
          'Lifted average engagement rate to 6.8% (platform benchmark 2.1%) through short-form video and polls',
          'Managed a 5-creator ambassador roster whose posts drove ₦12m in tracked monthly sales',
          'Built a crisis-response playbook used in 3 brand incidents, each resolved publicly within 4 hours',
        ],
      },
    ],
    skills: ['Content strategy', 'Short-form video', 'Community management', 'Paid social (Meta Ads)', 'Influencer partnerships', 'Analytics & reporting', 'Crisis communication'],
  },
  {
    id: 'operations-manager',
    role: 'Operations Manager',
    category: 'Operations',
    templateId: 'modern',
    summary:
      'Operations manager with 7 years running multi-site service operations for a facilities group with 900+ staff. Reduced cost per service ticket by 22% and improved SLA attainment to 97% across 14 client sites.',
    experience: [
      {
        title: 'Operations Manager',
        bullets: [
          'Run daily operations for 900+ staff across 14 client sites with SLA attainment improved to 97%',
          'Cut cost per service ticket by 22% by re-routing technician schedules and parts stocking',
          'Introduced a performance dashboard reviewed weekly with site leads, adopted as the group standard',
          'Negotiated 3 supplier contracts saving ₦38m annually without service-level reductions',
        ],
      },
    ],
    skills: ['Multi-site operations', 'Rostering & dispatch', 'SLA management', 'Vendor negotiation', 'Cost control', 'Team leadership', 'Operations dashboards'],
  },
  {
    id: 'administrative-officer',
    role: 'Administrative Officer',
    category: 'Administration',
    templateId: 'warm',
    summary:
      'Administrative officer with 4 years keeping offices running for professional services firms of 80–200 staff. Rebuilt the document-filing system so retrieval now takes minutes, and supports executives with faultless diary management.',
    experience: [
      {
        title: 'Administrative Officer',
        bullets: [
          'Provide executive support to 4 directors, managing diaries, meeting papers and travel for 120+ trips a year',
          'Rebuilt the filing system (2,400+ documents) so retrieval dropped from hours to under 10 minutes',
          'Run office procurement for supplies and services worth ₦30m a year within approved budgets',
          'Coordinate onboarding logistics for 60+ new hires, ensuring equipment and access ready on day one',
        ],
      },
    ],
    skills: ['Diary & travel management', 'Document control', 'Office procurement', 'Meeting coordination', 'Microsoft Office Suite', 'Records management', 'Front-desk operations'],
  },
  {
    id: 'chef',
    role: 'Chef',
    category: 'Hospitality',
    templateId: 'warm',
    summary:
      'Chef de partie with 6 years in hotel and restaurant kitchens serving 300+ covers a day. Specialised in Nigerian and continental menus, and trained a team of 9 commis chefs on consistency and food safety.',
    experience: [
      {
        title: 'Chef de Partie',
        bullets: [
          'Prepare 300+ covers daily across breakfast, à la carte and banquet services to brand standards',
          'Train and roster 9 commis chefs, lifting audit scores for consistency and plating by 18 points',
          'Control food cost to 28% through yield tests, stock rotation and supplier price checks',
          'Maintain HACCP-compliant hygiene with zero critical findings in the last 3 external audits',
        ],
      },
    ],
    skills: ['Nigerian & continental cuisine', 'Banquet production', 'Food costing', 'HACCP & hygiene', 'Kitchen rostering', 'Menu planning', 'Knife skills & butchery basics'],
  },
  {
    id: 'electrician',
    role: 'Electrician',
    category: 'Trades',
    templateId: 'bold',
    summary:
      'Licensed electrician with 6 years installing and maintaining power systems for homes, estates and small factories. Completed 250+ installations and repairs with zero safety incidents, including a 400KVA generator changeover project.',
    experience: [
      {
        title: 'Electrician',
        bullets: [
          'Completed 250+ domestic and commercial installations, from consumer-unit upgrades to full rewiring',
          'Installed and commissioned a 400KVA generator with automatic changeover for a 60-unit estate',
          'Diagnose faults to root cause, cutting repeat call-backs to under 3% of jobs over 2 years',
          'Supervise 5 apprentices, signing off their wiring work to BS 7671 standards before handover',
        ],
      },
    ],
    skills: ['Consumer-unit & rewiring', 'Generator changeover systems', 'Fault diagnosis', 'Earthing & bonding', 'BS 7671 wiring regulations', 'Solar/inverter installs', 'Apprentice supervision'],
  },
  {
    id: 'legal-associate',
    role: 'Legal Associate',
    category: 'Legal',
    templateId: 'elegant',
    summary:
      'Legal associate with 4 years in commercial litigation and corporate advisory at a Lagos law firm. Drafted contracts worth ₦4B+ and supported a transaction that closed 2 weeks ahead of schedule.',
    experience: [
      {
        title: 'Legal Associate',
        bullets: [
          'Draft and negotiate commercial contracts valued above ₦4B across energy, logistics and technology clients',
          'Conduct legal research and draft court processes for 30+ matters, meeting all filing deadlines',
          'Supported due diligence on a ₦7.5B acquisition, reviewing 400+ documents in the data room',
          'Advise 12 retainer clients on regulatory compliance, cutting contract turnaround from 10 days to 4',
        ],
      },
    ],
    skills: ['Contract drafting & negotiation', 'Legal research', 'Civil litigation process', 'Due diligence', 'Corporate compliance', 'Legal writing', 'Client advisory'],
  },
  {
    id: 'architect',
    role: 'Architect',
    category: 'Design',
    templateId: 'minimalist',
    summary:
      'Architect with 6 years designing residential and mixed-use buildings from concept to construction documents. Led design of a 24-unit apartment scheme that won planning approval at first submission.',
    experience: [
      {
        title: 'Architect',
        bullets: [
          'Lead design of a 24-unit residential scheme approved at first planning submission, 3 months ahead of programme',
          'Produce construction documents for ₦850M of building works with 98% tender accuracy',
          'Coordinate structural, MEP and QS consultants across 4 live projects totalling ₦2.1B',
          'Run client design reviews and site inspections, closing 60+ site queries without redesign delays',
        ],
      },
    ],
    skills: ['AutoCAD & Revit', 'Concept design', 'Planning submissions', 'Construction documents', 'Site supervision', 'Building codes (LASBCA)', 'Client presentation'],
  },
  {
    id: 'journalist',
    role: 'Journalist',
    category: 'Creative & Media',
    templateId: 'editorial',
    summary:
      'Broadcast and digital journalist with 5 years reporting business and technology for national media. Filed 500+ stories including a data-driven investigation series that led to a policy review.',
    experience: [
      {
        title: 'Journalist',
        bullets: [
          'Report and produce 500+ digital and broadcast stories, averaging 40,000 reads/views per major piece',
          'Led a 3-part data investigation into hidden charges that prompted a regulator review and refunds',
          'Built a source network of 80+ contacts across fintech, energy and government for exclusive reporting',
          'Present a weekly business segment watched live by an estimated 250,000 viewers',
        ],
      },
    ],
    skills: ['News reporting', 'Data journalism', 'Interviewing', 'Broadcast presentation', 'Investigative research', 'Fact-checking', 'Social newswriting'],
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

export type ExampleSort = 'featured' | 'az' | 'skills' | 'bullets';

const bulletTotal = (e: ExampleResume) => e.experience.reduce((n, entry) => n + entry.bullets.length, 0);

/** Category names with example counts, alphabetical — drives the gallery filter chips. */
export function exampleCategories(examples: ExampleResume[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const example of examples) counts.set(example.category, (counts.get(example.category) ?? 0) + 1);
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Smart filter for the gallery: every search word must match somewhere in the
 * role, category, skills or summary (so "solidity audit" works), optionally
 * narrowed to one category and sorted. "featured" keeps library order.
 */
export function filterExamples(
  examples: ExampleResume[],
  { query = '', category = 'All', sort = 'featured' }: { query?: string; category?: string; sort?: ExampleSort } = {},
): ExampleResume[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = examples.filter((example) => {
    if (category !== 'All' && example.category !== category) return false;
    if (!tokens.length) return true;
    const haystack = [example.role, example.category, ...example.skills, example.summary].join(' ').toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
  switch (sort) {
    case 'az':
      return [...shown].sort((a, b) => a.role.localeCompare(b.role));
    case 'skills':
      return [...shown].sort((a, b) => b.skills.length - a.skills.length || a.role.localeCompare(b.role));
    case 'bullets':
      return [...shown].sort((a, b) => bulletTotal(b) - bulletTotal(a) || a.role.localeCompare(b.role));
    default:
      return shown;
  }
}
