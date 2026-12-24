/**
 * Example resumes that teach form, not facts to copy blindly: every entry
 * shows strong bullets (action verb + number + outcome) and a usable skills
 * list. "Start from example" creates an editable draft the person rewrites
 * with their own real details — the illustrations (numbers, scopes) are
 * examples to replace, never submit as written.
 */
import { bullet, createItem, createResume, createSection } from '@/lib/model/factory';
import type { Resume } from '@/lib/model/schema';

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

  return createResume({
    name: `${example.role} example`,
    profile: { headline: example.role },
    sections,
  });
}
