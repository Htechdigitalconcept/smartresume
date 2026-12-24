/**
 * Resume health check: common problems that confuse applicant tracking systems or
 * weaken a resume. Deterministic and explainable — every point lost has a reason.
 */
import { parseDate } from '@/lib/model/dates';
import { SECTION_LABELS } from '@/lib/model/factory';
import { allBullets, allSkills, experienceMonths, sectionsOfType, summaryText, type BulletRef } from '@/lib/model/query';
import type { Resume } from '@/lib/model/schema';
import { analyzeStuffing } from './stuffing';
import { grammarIssues } from '@/lib/writing/review';
import { identifyVerb } from '@/lib/writing/verbs';

export type CheckStatus = 'pass' | 'warn' | 'fail';
export const CATEGORY_LABELS = {
  contact: 'Contact details',
  structure: 'Structure',
  keywords: 'Keywords',
  content: 'Achievements',
  writing: 'Writing',
  format: 'Layout and dates',
} as const;
export type CheckCategory = keyof typeof CATEGORY_LABELS;

export interface Check {
  id: string;
  category: CheckCategory;
  status: CheckStatus;
  title: string;
  detail?: string;
  weight: number;
  /** where to fix it: a section id, or "profile" / "design" */
  target?: string;
  /** offending lines, for quick reference */
  examples?: string[];
}

export interface Analysis {
  score: number;
  categories: { id: CheckCategory; label: string; score: number }[];
  checks: Check[];
  stats: { words: number; bullets: number; quantified: number; actionVerbs: number };
}

export interface LayoutInfo {
  pages: number;
  missingGlyphs: string[];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CLICHES =
  /\b(team player|hard[- ]?working|go[- ]?getter|self[- ]?motivated|detail[- ]oriented|results[- ]driven|passionate|dynamic|synergy|think outside the box|fast learner|people person)\b/i;
const WEAK = /^(responsible for|duties included|in charge of|worked on|helped|tasked with|involved in|assisted in)\b/i;
const PRONOUNS = /\b(I|me|my|we|our)\b/;

const HEADING_WORDS =
  /summary|profile|objective|about|experience|employment|history|career|work|education|qualification|academic|training|skill|competenc|expertise|tools|project|certification|certificate|licen|language|award|achievement|honou?r|volunteer|community|publication|research|reference|interest|hobbies|membership|affiliation|additional/i;

const quantified = (text: string) => /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?|millions?|half|double|tripl)\w*\b/i.test(text);

const startsWithAction = (text: string) => {
  const verb = identifyVerb(text.trim().split(/\s+/)[0] ?? '');
  return Boolean(verb && verb.form !== 'gerund');
};

const ratio = (part: number, whole: number) => (whole ? part / whole : 0);
const grade = (value: number, pass: number, warn: number): CheckStatus => (value >= pass ? 'pass' : value >= warn ? 'warn' : 'fail');
const examples = (refs: BulletRef[]) => refs.slice(0, 3).map((r) => r.bullet.text.trim());
const firstSection = (refs: BulletRef[]) => refs[0]?.sectionId;

export function analyzeResume(resume: Resume, layout?: LayoutInfo): Analysis {
  const checks: Check[] = [];
  const add = (check: Check) => checks.push(check);
  const p = resume.profile;
  const section = (type: Resume['sections'][number]['type']) => resume.sections.find((s) => s.type === type && s.visible)?.id;

  // ── Contact ──
  add({ id: 'name', category: 'contact', weight: 5, target: 'profile', status: p.fullName.trim() ? 'pass' : 'fail', title: 'Full name' });
  const emailOk = EMAIL.test(p.email.trim());
  add({
    id: 'email',
    category: 'contact',
    weight: 5,
    target: 'profile',
    status: emailOk ? 'pass' : 'fail',
    title: p.email.trim() && !emailOk ? 'The email address looks wrong' : 'Email address',
    detail: emailOk && /\d{4,}|sexy|babe|cute|boy|girl|love|king|queen/i.test(p.email.split('@')[0]!) ? 'A simple address based on your name looks more professional.' : undefined,
  });
  add({ id: 'phone', category: 'contact', weight: 4, target: 'profile', status: p.phone.replace(/\D/g, '').length >= 7 ? 'pass' : 'fail', title: 'Phone number' });
  add({
    id: 'location',
    category: 'contact',
    weight: 2,
    target: 'profile',
    status: p.location.trim() ? 'pass' : 'warn',
    title: 'Location',
    detail: p.location.trim() ? undefined : 'City and country are enough; a street address is not needed.',
  });
  add({
    id: 'links',
    category: 'contact',
    weight: 1,
    target: 'profile',
    status: p.linkedin.trim() || p.portfolio.trim() || p.github.trim() || p.website.trim() ? 'pass' : 'warn',
    title: 'LinkedIn or portfolio link',
  });

  // ── Structure ──
  const roles = sectionsOfType(resume, 'experience').flatMap((s) => s.items.filter((i) => i.title.trim() || i.organization.trim()));
  const education = sectionsOfType(resume, 'education').flatMap((s) => s.items.filter((i) => i.school.trim() || i.degree.trim()));
  const projects = sectionsOfType(resume, 'projects').flatMap((s) => s.items.filter((i) => i.name.trim()));
  const volunteering = sectionsOfType(resume, 'volunteer').flatMap((s) => s.items.filter((i) => i.title.trim()));
  const early = resume.target.level === 'student' || resume.target.level === 'entry' || experienceMonths(resume) < 12;

  add({
    id: 'experience',
    category: 'structure',
    weight: 8,
    target: section('experience'),
    status: roles.length ? 'pass' : early && (projects.length || volunteering.length) ? 'warn' : 'fail',
    title: roles.length ? 'Work experience' : 'No work experience listed',
    detail: roles.length ? undefined : 'Internships, industrial training (SIWES), volunteering and projects all count.',
  });
  add({
    id: 'education',
    category: 'structure',
    weight: 4,
    target: section('education'),
    status: education.length ? 'pass' : early ? 'fail' : 'warn',
    title: 'Education',
  });
  const skills = allSkills(resume);
  add({
    id: 'skills',
    category: 'structure',
    weight: 5,
    target: section('skills'),
    status: grade(skills.length, 6, 3),
    title: skills.length ? `${skills.length} skills listed` : 'No skills listed',
    detail: skills.length < 6 ? 'List at least 6 relevant skills, using the words employers use.' : undefined,
  });
  const stuffing = analyzeStuffing(resume);
  add({
    id: 'stuffing',
    category: 'keywords',
    weight: 4,
    target: stuffing.issues[0]?.target,
    status: stuffing.risk === 'low' ? 'pass' : stuffing.risk === 'moderate' ? 'warn' : 'fail',
    title: stuffing.risk === 'low' ? 'No keyword stuffing detected' : `Keyword stuffing risk (${stuffing.risk})`,
    detail: stuffing.issues[0]?.detail,
    examples: stuffing.issues.flatMap((i) => i.examples).slice(0, 3),
  });
  const summaryWords = summaryText(resume).split(/\s+/).filter(Boolean).length;
  add({
    id: 'summary',
    category: 'structure',
    weight: 4,
    target: section('summary'),
    status: summaryWords === 0 ? 'fail' : summaryWords >= 25 && summaryWords <= 90 ? 'pass' : 'warn',
    title: summaryWords ? `Professional summary (${summaryWords} words)` : 'No professional summary',
    detail: summaryWords && (summaryWords < 25 || summaryWords > 90) ? 'Aim for 30–90 words.' : undefined,
  });
  const unusual = resume.sections.filter((s) => s.visible && s.type !== 'custom' && !HEADING_WORDS.test(s.title));
  add({
    id: 'headings',
    category: 'structure',
    weight: 3,
    target: unusual[0]?.id,
    status: unusual.length ? 'warn' : 'pass',
    title: unusual.length ? 'Unusual section titles' : 'Standard section titles',
    detail: unusual.length
      ? `Screening software looks for familiar headings. Consider: ${unusual.map((s) => `“${s.title}” → “${SECTION_LABELS[s.type]}”`).join(', ')}.`
      : undefined,
  });

  // ── Content ──
  const bullets = allBullets(resume).filter((b) => b.sectionType === 'experience' || b.sectionType === 'projects' || b.sectionType === 'volunteer');
  const withoutBullets = roles.filter((r) => r.bullets.filter((b) => b.text.trim()).length < 2);
  add({
    id: 'bullets',
    category: 'content',
    weight: 8,
    target: section('experience'),
    status: !bullets.length ? 'fail' : withoutBullets.length ? 'warn' : 'pass',
    title: !bullets.length ? 'No achievement bullet points' : withoutBullets.length ? 'Some roles have fewer than 2 bullet points' : 'Every role has bullet points',
    examples: withoutBullets.slice(0, 3).map((r) => [r.title, r.organization].filter(Boolean).join(' · ')),
  });
  const actions = bullets.filter((b) => startsWithAction(b.bullet.text));
  const noAction = bullets.filter((b) => !actions.includes(b));
  add({
    id: 'verbs',
    category: 'content',
    weight: 8,
    target: firstSection(noAction),
    status: bullets.length ? grade(ratio(actions.length, bullets.length), 0.75, 0.45) : 'fail',
    title: `${actions.length} of ${bullets.length} bullets start with an action verb`,
    detail: noAction.length ? 'Start with verbs such as Led, Built, Reduced, Served or Managed.' : undefined,
    examples: examples(noAction),
  });
  const numbers = bullets.filter((b) => quantified(b.bullet.text));
  add({
    id: 'metrics',
    category: 'content',
    weight: 8,
    target: firstSection(bullets.filter((b) => !numbers.includes(b))),
    status: bullets.length ? grade(ratio(numbers.length, bullets.length), 0.3, 0.1) : 'fail',
    title: `${numbers.length} of ${bullets.length} bullets include a figure`,
    detail: ratio(numbers.length, bullets.length) < 0.3 ? 'Add real numbers where you know them: how many, how often, how much or how fast.' : undefined,
  });
  const weak = bullets.filter((b) => WEAK.test(b.bullet.text.trim()));
  add({
    id: 'weak',
    category: 'content',
    weight: 4,
    target: firstSection(weak),
    status: weak.length === 0 ? 'pass' : weak.length <= 2 ? 'warn' : 'fail',
    title: weak.length ? `${weak.length} bullets begin with weak phrases` : 'No weak openers',
    detail: weak.length ? 'Replace “Responsible for…” and similar with what you actually did.' : undefined,
    examples: examples(weak),
  });
  const long = bullets.filter((b) => b.bullet.text.trim().split(/\s+/).length > 35);
  add({
    id: 'long',
    category: 'content',
    weight: 3,
    target: firstSection(long),
    status: long.length === 0 ? 'pass' : long.length <= 2 ? 'warn' : 'fail',
    title: long.length ? `${long.length} bullets are very long` : 'Bullet points are concise',
    detail: long.length ? 'Keep each bullet to one or two lines (about 25 words).' : undefined,
    examples: examples(long),
  });

  // ── Writing ──
  const prose = [summaryText(resume), ...bullets.map((b) => b.bullet.text)];
  const pronounLines = prose.filter((t) => PRONOUNS.test(t));
  add({
    id: 'pronouns',
    category: 'writing',
    weight: 4,
    target: PRONOUNS.test(summaryText(resume)) ? section('summary') : section('experience'),
    status: pronounLines.length === 0 ? 'pass' : pronounLines.length <= 1 ? 'warn' : 'fail',
    title: pronounLines.length ? 'First-person words (I, my, we)' : 'No first-person pronouns',
    examples: pronounLines.slice(0, 2),
  });
  const cliches = prose.map((t) => CLICHES.exec(t)?.[0]).filter((x): x is string => Boolean(x));
  add({
    id: 'cliches',
    category: 'writing',
    weight: 4,
    target: CLICHES.test(summaryText(resume)) ? section('summary') : section('experience'),
    status: cliches.length === 0 ? 'pass' : cliches.length <= 2 ? 'warn' : 'fail',
    title: cliches.length ? `Clichés: ${[...new Set(cliches.map((c) => c.toLowerCase()))].join(', ')}` : 'No common clichés',
    detail: cliches.length ? 'Show these qualities through achievements instead.' : undefined,
  });

  const slips = grammarIssues(resume);
  add({
    id: 'slips',
    category: 'writing',
    weight: 4,
    target: slips[0]?.field.sectionId,
    status: slips.length === 0 ? 'pass' : slips.length <= 2 ? 'warn' : 'fail',
    title: slips.length ? `${slips.length} ${slips.length === 1 ? 'line has' : 'lines have'} spelling or grammar slips` : 'No common spelling or grammar slips',
    detail: slips.length ? 'The Proofreading tab shows a fix for each.' : undefined,
    examples: slips.slice(0, 2).map((s) => s.field.text),
  });

  // ── Layout and dates ──
  const dated = [...roles, ...education];
  const undated = dated.filter((i) => !parseDate(i.start) && !parseDate(i.end) && !i.current);
  add({
    id: 'dates',
    category: 'format',
    weight: 6,
    target: undated.length ? section(undated[0] && 'school' in undated[0] ? 'education' : 'experience') : undefined,
    status: undated.length === 0 ? 'pass' : undated.length === 1 ? 'warn' : 'fail',
    title: undated.length ? `${undated.length} entries have no dates` : 'Roles and education are dated',
  });
  add({
    id: 'font-size',
    category: 'format',
    weight: 2,
    target: 'design',
    status: resume.design.fontSize >= 9.5 ? 'pass' : 'warn',
    title: resume.design.fontSize >= 9.5 ? 'Readable text size' : 'Very small text',
  });
  add({
    id: 'margins',
    category: 'format',
    weight: 1,
    target: 'design',
    status: resume.design.marginMm >= 11 ? 'pass' : 'warn',
    title: resume.design.marginMm >= 11 ? 'Comfortable margins' : 'Narrow margins may be cut off when printed',
  });
  if (layout) {
    const limit = early ? 1 : 2;
    add({
      id: 'length',
      category: 'format',
      weight: 4,
      target: 'design',
      status: layout.pages <= limit ? 'pass' : layout.pages === limit + 1 ? 'warn' : 'fail',
      title: `${layout.pages} ${layout.pages === 1 ? 'page' : 'pages'}`,
      detail: layout.pages > limit ? `${early ? 'Early-career resumes' : 'Most resumes'} work best at ${limit} ${limit === 1 ? 'page' : 'pages'}.` : undefined,
    });
    if (layout.missingGlyphs.length) {
      add({
        id: 'glyphs',
        category: 'format',
        weight: 4,
        target: 'design',
        status: 'fail',
        title: 'Some characters cannot be displayed',
        detail: `Not supported by this font: ${layout.missingGlyphs.slice(0, 10).join(' ')}`,
      });
    }
  }

  const factor = { pass: 1, warn: 0.5, fail: 0 };
  const scoreOf = (list: Check[]) => {
    const total = list.reduce((sum, c) => sum + c.weight, 0);
    return total ? Math.round((list.reduce((sum, c) => sum + c.weight * factor[c.status], 0) / total) * 100) : 0;
  };
  const categories = (Object.keys(CATEGORY_LABELS) as CheckCategory[]).map((id) => ({
    id,
    label: CATEGORY_LABELS[id],
    score: scoreOf(checks.filter((c) => c.category === id)),
  }));
  const words = [p.headline, summaryText(resume), ...allBullets(resume).map((b) => b.bullet.text), skills.join(' ')]
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

  return {
    score: scoreOf(checks),
    categories,
    checks,
    stats: { words, bullets: bullets.length, quantified: numbers.length, actionVerbs: actions.length },
  };
}
