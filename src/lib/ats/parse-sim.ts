/**
 * "Parse Vision": an honest simulation of what each major applicant tracking
 * system would extract from this resume. Our templates are single-column with
 * standard headings, so most systems read everything — the differences below
 * come from each system's known strictness: how it treats renamed section
 * titles, symbols in skills, and year-only dates. It is a simulation based on
 * that behaviour, not a promise: the PDF read-back test shows the real text.
 */
import { allSkills, sectionsOfType } from '@/lib/model/query';
import type { Resume, SectionType } from '@/lib/model/schema';

export interface AtsProfile {
  id: string;
  label: string;
  /** Only canonical section titles are recognised; anything else lands in "Other". */
  strictHeadings: boolean;
  /** Older parsers garble skills containing symbols such as C# or Node.js. */
  symbolSensitive: boolean;
  /** Month-less dates (a bare year) fail to parse into a date range. */
  strictDates: boolean;
}

export const ATS_PROFILES: AtsProfile[] = [
  { id: 'workday', label: 'Workday', strictHeadings: true, symbolSensitive: false, strictDates: true },
  { id: 'greenhouse', label: 'Greenhouse', strictHeadings: false, symbolSensitive: false, strictDates: false },
  { id: 'lever', label: 'Lever', strictHeadings: false, symbolSensitive: false, strictDates: false },
  { id: 'taleo', label: 'Taleo', strictHeadings: true, symbolSensitive: true, strictDates: true },
  { id: 'icims', label: 'iCIMS', strictHeadings: true, symbolSensitive: false, strictDates: false },
];

const CANONICAL: Record<SectionType, string[]> = {
  summary: ['professional summary', 'summary', 'profile', 'about', 'objective'],
  experience: ['work experience', 'experience', 'employment history', 'professional experience', 'work history', 'career history'],
  education: ['education', 'academic background', 'qualifications', 'educational background'],
  skills: ['skills', 'core skills', 'technical skills', 'competencies', 'expertise', 'areas of expertise'],
  projects: ['projects', 'selected projects', 'personal projects'],
  certifications: ['certifications', 'certificates', 'licenses', 'credentials'],
  languages: ['languages', 'language skills'],
  awards: ['awards', 'honors', 'honours', 'achievements'],
  volunteer: ['volunteer experience', 'volunteering', 'volunteer work'],
  publications: ['publications', 'research', 'published work'],
  custom: [],
};

export interface SimulatedSection {
  title: string;
  type: SectionType;
  recognised: boolean;
  itemCount: number;
}

export interface AtsSimulation {
  id: string;
  label: string;
  score: number;
  contact: { name: string; email: string; phone: string; headline: string; location: string };
  sections: SimulatedSection[];
  unrecognisedTitles: string[];
  experienceCount: number;
  skillsCount: number;
  warnings: string[];
}

const yearOnly = (value: string) => /^\d{4}$/.test(value.trim());

export function simulateParsing(resume: Resume): AtsSimulation[] {
  const p = resume.profile;
  const contact = {
    name: p.fullName.trim(),
    email: p.email.trim(),
    phone: p.phone.trim(),
    headline: p.headline.trim(),
    location: p.location.trim(),
  };
  const visible = resume.sections.filter((s) => s.visible);
  const skills = allSkills(resume);
  const symbolSkills = skills.filter((s) => /[#@+]/.test(s));
  const experience = sectionsOfType(resume, 'experience');
  const experienceCount = experience.reduce((n, s) => n + s.items.filter((i) => i.title.trim() || i.organization.trim()).length, 0);
  const bareYearDates = [...experience, ...sectionsOfType(resume, 'education')].flatMap((s) =>
    s.items.flatMap((i) => [yearOnly(i.start) ? i.start : '', i.current ? '' : yearOnly(i.end) ? i.end : '']).filter(Boolean),
  );

  return ATS_PROFILES.map((profile) => {
    const warnings: string[] = [];
    let score = 100;

    const sections = visible.map((s) => {
      const canonical = CANONICAL[s.type].includes(s.title.trim().toLowerCase());
      const recognised = canonical || !profile.strictHeadings;
      const count = s.type === 'summary' ? (s.content.trim() ? 1 : 0) : s.items.length;
      return { title: s.title, type: s.type, recognised, itemCount: count };
    });
    const unrecognisedTitles = sections.filter((s) => !s.recognised).map((s) => s.title);

    for (const title of unrecognisedTitles) {
      warnings.push(`“${title}” is not a heading ${profile.label} recognises, so its content lands in “Other” where recruiters rarely look. Use a standard heading.`);
      score -= 15;
    }
    if (!contact.name) {
      warnings.push('No name could be extracted at the top of the resume.');
      score -= 25;
    }
    if (!contact.email) {
      warnings.push('No email address could be extracted.');
      score -= 20;
    }
    if (!contact.phone) {
      warnings.push('No phone number could be extracted.');
      score -= 10;
    }
    if (!contact.headline) {
      warnings.push('No headline under your name — most systems store it as your current title.');
      score -= 5;
    }
    if (!sections.some((s) => s.type === 'summary' && s.itemCount)) {
      warnings.push('No professional summary was extracted.');
      score -= 10;
    }
    if (profile.symbolSensitive && symbolSkills.length) {
      warnings.push(`Older parsers in ${profile.label} may garble skills with symbols: ${symbolSkills.slice(0, 4).join(', ')}.`);
      score -= 5;
    }
    if (profile.strictDates && bareYearDates.length) {
      warnings.push(`${bareYearDates.length} date${bareYearDates.length === 1 ? '' : 's'} ha${bareYearDates.length === 1 ? 's' : 've'} no month (${[...new Set(bareYearDates)].join(', ')}), so ${profile.label} may fail to build the date range.`);
      score -= 5;
    }

    return {
      id: profile.id,
      label: profile.label,
      score: Math.max(0, Math.min(100, score)),
      contact,
      sections,
      unrecognisedTitles,
      experienceCount,
      skillsCount: skills.length,
      warnings,
    };
  });
}
