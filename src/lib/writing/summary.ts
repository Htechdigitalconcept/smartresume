/** Builds professional summaries strictly from facts already in the resume. */
import { findSkills, inSentence } from '@/lib/ats/lexicon';
import { allBullets, allSkills, experienceItems, experienceMonths, sectionsOfType } from '@/lib/model/query';
import type { Resume, SectionType } from '@/lib/model/schema';
import { identifyVerb } from './verbs';

/** How well a skill or achievement fits the job applied for; higher is better. */
export type Relevance = (text: string) => number;
const anyJob: Relevance = () => 0;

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

/** Skills listed by the user: those the job wants first, then those backed by their experience. */
export function topSkills(resume: Resume, limit = 4, relevance = anyJob): string[] {
  const evidence = allBullets(resume)
    .map((b) => b.bullet.text.toLowerCase())
    .join('\n');
  const listed = allSkills(resume);
  const score = (s: string) => (evidence.includes(s.toLowerCase()) ? 1 : 0);
  const ranked = [...listed].sort((a, b) => relevance(b) - relevance(a) || score(b) - score(a));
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

export interface Achievement {
  text: string;
  itemId: string;
  sectionType: SectionType;
}

/** The strongest achievements: prefers figures, recent roles and concise wording. */
export function rankAchievements(resume: Resume, limit = 2, relevance = anyJob): Achievement[] {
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
      return { text, score, fit: relevance(text), itemId: b.itemId, sectionType: b.sectionType };
    })
    .sort((a, b) => b.fit - a.fit || b.score - a.score)
    .slice(0, limit)
    .map(({ text, itemId, sectionType }) => ({ text, itemId, sectionType }));
}

export const bestAchievements = (resume: Resume, limit = 2, relevance = anyJob): string[] => rankAchievements(resume, limit, relevance).map((a) => a.text);

/** What the person is. The role they are aiming for doesn't count: they may not hold it yet. */
const headlineFor = (resume: Resume): string => resume.profile.headline.trim() || experienceItems(resume)[0]?.title.trim() || 'Professional';

function educationPhrase(resume: Resume): string {
  const education = sectionsOfType(resume, 'education')[0]?.items[0];
  if (!education) return '';
  const qualification = [education.degree, education.field].filter(Boolean).join(' ');
  if (!qualification) return '';
  const status = education.current ? 'student' : 'graduate';
  return `${qualification} ${status}${education.school ? ` of ${education.school}` : ''}`;
}

const sentence = (s: string) => (s ? `${s.trim().replace(/[.]+$/, '')}.` : '');
/** "a B.Sc.", "an M.Sc.", "an HND", "an Accountant", "a UX Designer". */
export function article(word: string): 'a' | 'an' {
  const first = word.trim().split(/\s+/)[0] ?? '';
  // Initialisms are read letter by letter: "an HR Manager".
  if (/^(?:[A-Z]\.?){2,}(?![a-z])|^[A-Z]\./.test(first)) return /^[AEFHILMNORSX]/.test(first) ? 'an' : 'a';
  return /^(hour|honou?r|honest)/i.test(first) || (/^[aeiou]/i.test(first) && !/^(uni(?!nsur|mag)|use|usa|eu)/i.test(first)) ? 'an' : 'a';
}

export function buildSummaries(resume: Resume, relevance = anyJob): string[] {
  const { level } = resume.target;
  const industry = resume.target.industry.trim();
  const role = resume.target.role.trim();
  const headline = headlineFor(resume);
  const months = experienceMonths(resume);
  const experience = experiencePhrase(months);
  const skills = topSkills(resume, 4, relevance).map(inSentence);
  const [first, second] = bestAchievements(resume, 2, relevance);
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
