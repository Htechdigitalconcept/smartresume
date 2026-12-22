/**
 * Cover letters: a rule-based draft built only from facts in the resume (plus the
 * user's own notes), and the document model used for preview and export.
 */
import { containsTerm, extractKeywords } from '@/lib/ats/keywords';
import { inSentence } from '@/lib/ats/lexicon';
import { allSkills, experienceItems, experienceMonths, resumeToPlainText, sectionsOfType } from '@/lib/model/query';
import type { CoverLetter, JobPosting, Resume } from '@/lib/model/schema';
import { contactItems, type Block, type DocumentModel } from '@/lib/templates/document';
import { article, asClause, experiencePhrase, joinList, rankAchievements, topSkills } from './summary';
import { identifyVerb } from './verbs';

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

/**
 * First-person sentences about the strongest results, each credited to the role or
 * project it actually belongs to.
 */
function achievementParagraph(resume: Resume, current: ReturnType<typeof experienceItems>[number] | undefined, limit: number) {
  const picked = rankAchievements(resume, limit);
  if (!picked.length) return '';
  const roles = experienceItems(resume);
  const projects = sectionsOfType(resume, 'projects').flatMap((s) => s.items);
  const order = [current?.id, ...roles.map((r) => r.id), ...projects.map((p) => p.id)];
  const groups = [...new Set(picked.map((a) => a.itemId))].sort((a, b) => order.indexOf(a) - order.indexOf(b));

  const sentences = groups.flatMap((itemId) => {
    const spoken = picked
      .filter((a) => a.itemId === itemId)
      .map((a) => firstPerson(a.text))
      .filter((s): s is string => Boolean(s));
    if (!spoken.length) return [];
    const role = roles.find((r) => r.id === itemId);
    const project = projects.find((p) => p.id === itemId);
    const where = role?.title ? `${role.title}${role.organization ? ` at ${role.organization}` : ''}` : '';
    const lead = where
      ? role!.id === current?.id
        ? `In my ${role!.current ? 'current' : 'most recent'} role as ${where}, `
        : `Previously, as ${where}, `
      : project?.name
        ? `For ${project.name}, `
        : '';
    const [first, ...rest] = spoken;
    return [`${lead}${first}`, ...rest.map((s, i) => (i === 0 ? s.replace(/^I /, 'I also ') : s))];
  });
  if (sentences.length) return sentences.join(' ');
  return `Highlights of my experience include: ${picked.map((a) => a.text.replace(/[.;]+$/, '')).join('; ')}.`;
}

/** "I hold a B.Sc. in Economics from the University of Lagos, and …" — only what is listed. */
function credentialSentence(resume: Resume, includeEducation: boolean) {
  const education = sectionsOfType(resume, 'education')[0]?.items[0];
  const certificates = sectionsOfType(resume, 'certifications')
    .flatMap((s) => s.items.map((c) => c.name.trim()))
    .filter(Boolean)
    .slice(0, 2);
  const parts: string[] = [];
  if (includeEducation && education?.degree) {
    const degree = [education.degree, education.field].filter(Boolean).join(' in ');
    const school = /^(university|institute|college|school|academy|polytechnic) of\b/i.test(education.school) ? `the ${education.school}` : education.school;
    const from = school ? ` ${education.current ? 'at' : 'from'} ${school}` : '';
    parts.push(`${education.current ? 'I am studying for' : 'I hold'} ${article(degree)} ${degree}${from}`);
  }
  if (certificates.length) parts.push(`my certifications include ${joinList(certificates)}`);
  const text = parts.join(', and ');
  return text ? sentence(text) : '';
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
  const strengths = [...new Set([...relevant.filter((t) => listed.has(t.toLowerCase())), ...relevant, ...skills])].slice(0, 3).map(inSentence);
  const months = experienceMonths(resume);
  const experience = experiencePhrase(months);
  const education = sectionsOfType(resume, 'education')[0]?.items[0];
  const qualification = education ? [education.degree, education.field].filter(Boolean).join(' in ') : '';

  const roleRef = role ? `the ${role} role` : 'this role';
  const atCompany = company ? ` at ${company}` : '';

  // Opening: what connects the person to the role, without a generic first line. Skills
  // are only tied to the current role when its own entry mentions them.
  const currentText = current ? [current.title, ...current.bullets.map((b) => b.text)].join('\n') : '';
  const inCurrent = relevant.filter((t) => containsTerm(currentText, t)).slice(0, 3);
  let opening: string;
  let openingSkills: string[] = [];
  let openingNamesEducation = false;
  if (inCurrent.length >= 2 && current?.title) {
    openingSkills = inCurrent.map(inSentence);
    const where = `${article(current.title)} ${current.title}${current.organization ? ` at ${current.organization}` : ''}`;
    opening = `The ${role || 'advertised'} role${atCompany} calls for ${joinList(openingSkills)} — ${current.current ? 'all part of my work' : 'all of which I worked with'} as ${where}.`;
  } else if ((months < 12 || resume.target.level === 'student' || resume.target.level === 'entry') && qualification) {
    openingSkills = strengths;
    openingNamesEducation = true;
    opening = `As ${article(qualification)} ${qualification} ${education!.current ? 'student' : 'graduate'}${education!.school ? ` of ${education!.school}` : ''}${strengths.length ? ` with skills in ${joinList(strengths)}` : ''}, I am keen to put them to work in ${roleRef}${atCompany}.`;
  } else {
    openingSkills = strengths;
    const target = role ? `the ${role} position${atCompany}` : company ? `a position at ${company}` : 'this position';
    const offer = [experience, strengths.length ? `particular strengths in ${joinList(strengths)}` : ''].filter(Boolean).join(' and ');
    opening = `I am applying for ${target}${offer ? `, bringing ${offer}` : ''}.`;
  }

  const body = achievementParagraph(resume, current, tone === 'concise' ? 2 : 3);

  const extraStrengths = [...new Set([...relevant, ...skills].map(inSentence))]
    .filter((s) => !openingSkills.some((o) => o.toLowerCase() === s.toLowerCase()))
    .slice(0, 3);
  const fit =
    extraStrengths.length >= 2
      ? `I would also bring strengths in ${joinList(extraStrengths)} to your team${tone === 'enthusiastic' ? ', along with real energy for the work' : ''}.`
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
      : [opening, body, [interest, fit, credentialSentence(resume, !openingNamesEducation)].filter(Boolean).join(' '), closing];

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
