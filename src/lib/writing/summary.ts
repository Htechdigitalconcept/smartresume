/** Builds professional summaries strictly from facts already in the resume. */
import { findSkills } from '@/lib/ats/lexicon';
import { allBullets, allSkills, experienceItems, experienceMonths, sectionsOfType } from '@/lib/model/query';
import type { CareerLevel, Resume } from '@/lib/model/schema';
import { identifyVerb } from './verbs';

export interface SummaryContext {
  role?: string;
  industry?: string;
  level?: CareerLevel | '';
}

export function experiencePhrase(months: number): string {
  if (months >= 24) return `${Math.floor(months / 12)}+ years of experience`;
  if (months >= 12) return 'over a year of experience';
  if (months >= 3) return `${months} months of experience`;
  return '';
}

export function joinList(items: string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** Skills listed by the user, those backed by their experience first. */
export function topSkills(resume: Resume, limit = 4): string[] {
  const evidence = allBullets(resume)
    .map((b) => b.bullet.text.toLowerCase())
    .join('\n');
  const listed = allSkills(resume);
  const score = (s: string) => (evidence.includes(s.toLowerCase()) ? 1 : 0);
  const ranked = [...listed].sort((a, b) => score(b) - score(a));
  if (ranked.length) return ranked.slice(0, limit);
  return findSkills(evidence)
    .filter((h) => h.entry.kind === 'hard')
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((h) => h.entry.name);
}

/** A bullet reshaped to follow "who …" or "where I …" (lower-case, past or present verb). */
export function asClause(bullet: string): string | null {
  const text = bullet.trim().replace(/[.;]+$/, '');
  const [first = ''] = text.split(' ');
  const verb = identifyVerb(first);
  if (!verb || verb.form === 'gerund') return null;
  return first.toLowerCase() + text.slice(first.length);
}

/** The strongest achievement: prefers figures, recent roles and concise wording. */
export function bestAchievements(resume: Resume, limit = 2): string[] {
  const roleOrder = experienceItems(resume).map((i) => i.id);
  return allBullets(resume)
    .filter((b) => b.sectionType === 'experience' || b.sectionType === 'projects')
    .map((b) => {
      const text = b.bullet.text.trim();
      const words = text.split(/\s+/).length;
      let score = /\d/.test(text) ? 5 : 0;
      if (/\b(reduced|increased|improved|grew|saved|cut|launched|delivered|built|led)\b/i.test(text)) score += 2;
      if (words > 28) score -= 2;
      if (words < 5) score -= 3;
      const position = roleOrder.indexOf(b.itemId);
      score += position === 0 ? 2 : position === 1 ? 1 : 0;
      return { text, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.text);
}

export function headlineFor(resume: Resume, context: SummaryContext = {}): string {
  return (
    resume.profile.headline.trim() ||
    experienceItems(resume)[0]?.title.trim() ||
    context.role?.trim() ||
    resume.target.role.trim() ||
    ''
  );
}

function educationPhrase(resume: Resume): string {
  const education = sectionsOfType(resume, 'education')[0]?.items[0];
  if (!education) return '';
  const qualification = [education.degree, education.field].filter(Boolean).join(' ');
  if (!qualification) return '';
  const status = education.current ? 'student' : 'graduate';
  return `${qualification} ${status}${education.school ? ` of ${education.school}` : ''}`;
}

const sentence = (s: string) => (s ? `${s.trim().replace(/[.]+$/, '')}.` : '');
const article = (word: string) => (/^[aeiou]|^hr\b|^mba\b/i.test(word) ? 'an' : 'a');

export function buildSummaries(resume: Resume, context: SummaryContext = {}): string[] {
  const level = context.level || resume.target.level;
  const industry = (context.industry || resume.target.industry).trim();
  const role = (context.role || resume.target.role).trim();
  const headline = headlineFor(resume, context) || 'Professional';
  const months = experienceMonths(resume);
  const experience = experiencePhrase(months);
  const skills = topSkills(resume);
  const [first, second] = bestAchievements(resume);
  const clause = first ? asClause(first) : null;
  const education = educationPhrase(resume);
  const early = level === 'student' || level === 'entry' || months < 12;

  const variants: string[] = [];

  if (early && education) {
    variants.push(
      [
        sentence(`${education}${skills.length ? ` with skills in ${joinList(skills)}` : ''}`),
        first ? sentence(clause ? `Has ${experience ? `${experience} and ` : ''}${clause.replace(/^(\w+)/, (v) => identifyVerb(v)?.verb.past ?? v)}` : first) : '',
        role ? sentence(`Seeking to contribute as ${article(role)} ${role}${industry ? ` in ${industry}` : ''}`) : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  variants.push(
    [
      sentence(
        `${headline}${experience ? ` with ${experience}` : ''}${industry ? ` in ${industry}` : ''}`,
      ),
      skills.length ? sentence(`Skilled in ${joinList(skills)}`) : '',
      first ? sentence(first) : '',
    ]
      .filter(Boolean)
      .join(' '),
  );

  if (clause) {
    const past = clause.replace(/^(\w+)/, (v) => identifyVerb(v)?.verb.past ?? v);
    variants.push(
      [
        sentence(`${headline} who ${past}`),
        second ? sentence(second) : '',
        experience || skills.length
          ? sentence(`Brings ${[experience, skills.length ? `strengths in ${joinList(skills.slice(0, 3))}` : ''].filter(Boolean).join(' and ')}`)
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  return [...new Set(variants.filter((v) => v.split(' ').length >= 4))];
}
