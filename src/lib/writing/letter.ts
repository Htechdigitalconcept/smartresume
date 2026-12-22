/**
 * Cover letters: a rule-based draft built only from facts in the resume (plus the
 * user's own notes), and the document model used for preview and export.
 */
import { containsTerm, extractKeywords } from '@/lib/ats/keywords';
import { allSkills, experienceItems, experienceMonths, resumeToPlainText, sectionsOfType } from '@/lib/model/query';
import type { CoverLetter, JobPosting, Resume } from '@/lib/model/schema';
import { contactItems, type Block, type DocumentModel } from '@/lib/templates/document';
import { asClause, bestAchievements, experiencePhrase, joinList, topSkills } from './summary';
import { identifyVerb } from './verbs';

const article = (word: string) => (/^[aeiou]|^hr\b|^mba\b/i.test(word) ? 'an' : 'a');
const sentence = (s: string) => {
  const text = s.trim().replace(/[.!?]+$/, '');
  return text ? `${text[0]!.toUpperCase()}${text.slice(1)}.` : '';
};

/** "Reduced costs by 10%." → "I reduced costs by 10%." Returns null when the line cannot be turned safely. */
export function firstPerson(bullet: string): string | null {
  const clause = asClause(bullet);
  if (!clause) return null;
  const verb = identifyVerb(clause.split(' ')[0]!);
  if (!verb || verb.form === 'third') return null;
  return sentence(`I ${clause}`);
}

export interface LetterInput {
  resume: Resume;
  job?: Pick<JobPosting, 'title' | 'description' | 'company'> | null;
  company: string;
  role: string;
  hiringManager: string;
  companyNotes: string;
  tone: CoverLetter['tone'];
}

export interface LetterDraft {
  greeting: string;
  paragraphs: string[];
  signOff: string;
}

export function greetingFor(manager: string) {
  return manager.trim() ? `Dear ${manager.trim()},` : 'Dear Hiring Manager,';
}

export function signOffFor(tone: CoverLetter['tone'], manager: string) {
  if (tone === 'formal') return manager.trim() ? 'Yours sincerely,' : 'Yours faithfully,';
  return 'Kind regards,';
}

export function draftLetter(input: LetterInput): LetterDraft {
  const { resume, tone } = input;
  const role = input.role.trim() || input.job?.title.trim() || resume.target.role.trim();
  const company = input.company.trim() || input.job?.company.trim() || '';
  const current = experienceItems(resume).find((i) => i.current) ?? experienceItems(resume)[0];
  const skills = topSkills(resume, 6);
  const keywords = input.job?.description ? extractKeywords(input.job.description, input.job.title) : [];
  const text = resumeToPlainText(resume);
  const relevant = keywords.filter((k) => k.kind === 'skill' && containsTerm(text, k.term)).map((k) => k.term);
  const listed = new Set(allSkills(resume).map((s) => s.toLowerCase()));
  const strengths = [...new Set([...relevant.filter((t) => listed.has(t.toLowerCase())), ...relevant, ...skills])].slice(0, 3);
  const months = experienceMonths(resume);
  const experience = experiencePhrase(months);
  const education = sectionsOfType(resume, 'education')[0]?.items[0];
  const qualification = education ? [education.degree, education.field].filter(Boolean).join(' in ') : '';

  const roleRef = role ? `the ${role} role` : 'this role';
  const atCompany = company ? ` at ${company}` : '';

  // Opening: what connects the person to the role, without a generic first line.
  let opening: string;
  if (relevant.length >= 2 && current?.title) {
    opening = `The ${role || 'advertised'} role${atCompany} asks for ${joinList(relevant.slice(0, 3))} — work I ${current.current ? 'do' : 'have done'} as ${article(current.title)} ${current.title}${current.organization ? ` at ${current.organization}` : ''}.`;
  } else if ((months < 12 || resume.target.level === 'student' || resume.target.level === 'entry') && qualification) {
    opening = `As ${article(qualification)} ${qualification} ${education!.current ? 'student' : 'graduate'}${education!.school ? ` of ${education!.school}` : ''}${strengths.length ? ` with skills in ${joinList(strengths)}` : ''}, I am keen to put them to work in ${roleRef}${atCompany}.`;
  } else {
    const position = company ? `${company}’s ${role || 'open'} position` : `The ${role || 'open'} position`;
    opening = `${position} is a strong match for my ${experience || 'background'}${strengths.length ? `, particularly in ${joinList(strengths)}` : ''}.`;
  }

  const achievements = bestAchievements(resume, tone === 'concise' ? 2 : 3);
  const sentences = achievements.map(firstPerson);
  let body = '';
  if (achievements.length) {
    const spoken = sentences.filter((s): s is string => Boolean(s));
    const lead = current?.title ? `In my ${current.current ? 'current' : 'recent'} role as ${current.title}${current.organization ? ` at ${current.organization}` : ''}, ` : '';
    if (spoken.length) {
      const [first, ...rest] = spoken;
      // "In my current role as X, I …" followed by further sentences.
      body = `${lead}${first} ${rest.map((s, i) => (i === 0 ? s.replace(/^I /, 'I also ') : s)).join(' ')}`.trim();
    } else {
      body = `Highlights of my experience include: ${achievements.map((a) => a.replace(/[.;]+$/, '')).join('; ')}.`;
    }
  }

  const fit = strengths.length
    ? `I would bring ${joinList(strengths)} to your team${tone === 'enthusiastic' ? ', along with real energy for the work' : ''}.`
    : '';
  const notes = input.companyNotes.trim();
  const interest = notes ? sentence(notes) : '';

  const closing =
    tone === 'enthusiastic'
      ? `I would love to talk about how I can contribute${company ? ` to ${company}` : ''}. Thank you for your time — I look forward to hearing from you.`
      : tone === 'formal'
        ? `I would welcome the opportunity to discuss my application further. Thank you for your consideration.`
        : `I would welcome the chance to discuss how I can contribute${company ? ` to ${company}` : ''}. Thank you for your time and consideration.`;

  const paragraphs =
    tone === 'concise'
      ? [opening, [body, interest].filter(Boolean).join(' '), closing]
      : [opening, body, [interest, fit].filter(Boolean).join(' '), closing];

  return {
    greeting: greetingFor(input.hiringManager),
    paragraphs: paragraphs.map((p) => p.trim()).filter(Boolean),
    signOff: signOffFor(tone, input.hiringManager),
  };
}

export function letterDate(date = new Date(), locale: 'en-GB' | 'en-US' = 'en-GB') {
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
}

export function buildLetterDocument(letter: CoverLetter, resume: Resume | null, date: string): DocumentModel {
  const profile = resume?.profile;
  const name = profile?.fullName.trim() ?? '';
  const blocks: Block[] = [];
  if (profile) {
    blocks.push({ type: 'header', name, headline: profile.headline.trim(), contacts: contactItems(profile), details: [] });
  }
  const paragraph = (text: string, spaceAfter: number) => blocks.push({ type: 'paragraph', sectionId: 'letter', text, spaceAfter });
  paragraph(date, 0.9);
  const recipient = [letter.hiringManager, letter.company, ...letter.companyAddress.split('\n')].map((l) => l.trim()).filter(Boolean);
  recipient.forEach((line, i) => paragraph(line, i === recipient.length - 1 ? 0.9 : 0));
  if (letter.greeting.trim()) paragraph(letter.greeting.trim(), 0.7);
  for (const p of letter.paragraphs) if (p.trim()) paragraph(p.trim(), 0.7);
  if (letter.signOff.trim()) paragraph(letter.signOff.trim(), 2);
  if (name) paragraph(name, 0);
  const title = [name, 'Cover letter', letter.company].filter(Boolean).join(' — ');
  return { title, author: name, blocks };
}
