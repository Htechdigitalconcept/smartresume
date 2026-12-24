/**
 * Compares a resume with a job description. The score is a transparent estimate of
 * keyword and requirement coverage, not a prediction of any employer's system.
 */
import { experienceMonths, experienceItems, resumeToPlainText, sectionsOfType } from '@/lib/model/query';
import type { JobPosting, Resume } from '@/lib/model/schema';
import {
  alternativeGroups,
  containsTerm,
  DEGREE_LABELS,
  DEGREE_LEVELS,
  degreeLevels,
  extractKeywords,
  jobRequirements,
  stemText,
  STOPWORDS,
  tokenize,
  type Keyword,
} from './keywords';
import { findRelatedEvidence, type RelatedEvidence } from './semantic';
import { stemmer } from 'stemmer';
import { nyscMet } from '@/lib/model/nysc';

export interface RequirementCheck {
  label: string;
  met: boolean;
  detail: string;
}

export interface ScorePart {
  label: string;
  score: number;
  weight: number;
  detail: string;
}

export interface MatchResult {
  score: number;
  parts: ScorePart[];
  matched: Keyword[];
  missing: Keyword[];
  /** not shown, but the advert accepts something the resume does show */
  alternatives: { term: string; covered: string }[];
  /** not shown, but related evidence earned partial credit */
  related: (RelatedEvidence & { term: string })[];
  requirements: RequirementCheck[];
}

const SENIORITY = new Set(['senior', 'junior', 'lead', 'principal', 'intern', 'trainee', 'graduate', 'entry', 'mid', 'level', 'i', 'ii', 'iii']);

const titleTerms = (title: string) =>
  [...new Set(tokenize(title.replace(/\(.*?\)/g, ' ')).filter((t) => !STOPWORDS.has(t) || ['officer', 'manager', 'assistant'].includes(t)))].filter(
    (t) => !SENIORITY.has(t) && t.length > 1,
  );

function educationLevel(resume: Resume): number {
  const text = sectionsOfType(resume, 'education')
    .flatMap((s) => s.items.map((e) => `${e.degree} ${e.field} ${e.school}`))
    .join('\n');
  const levels = degreeLevels(text).map((l) => DEGREE_LEVELS.indexOf(l));
  return levels.length ? Math.max(...levels) : -1;
}

export function matchResume(resume: Resume, job: Pick<JobPosting, 'title' | 'description'>, today = new Date()): MatchResult {
  const text = resumeToPlainText(resume);
  const stems = stemText(text);
  const keywords = extractKeywords(job.description, job.title);
  const matched = keywords.filter((k) => containsTerm(text, k.term, stems));
  const shown = new Set(matched.map((k) => k.term));
  const groups = alternativeGroups(job.description, keywords.map((k) => k.term));
  const alternatives = keywords
    .filter((k) => !shown.has(k.term))
    .flatMap((k) => {
      const covered = groups.find((g) => g.includes(k.term) && g.some((t) => shown.has(t)))?.find((t) => shown.has(t));
      return covered ? [{ term: k.term, covered }] : [];
    });
  const excused = new Set(alternatives.map((a) => a.term));
  const missing = keywords.filter((k) => !shown.has(k.term) && !excused.has(k.term));
  const counted = keywords.filter((k) => !excused.has(k.term));
  const total = counted.reduce((sum, k) => sum + k.weight, 0);
  const covered = matched.reduce((sum, k) => sum + k.weight, 0);
  const related = missing.flatMap((k) => {
    const evidence = findRelatedEvidence(k.term, text, stems);
    return evidence ? [{ term: k.term, ...evidence }] : [];
  });
  const relatedCredit = related.reduce((sum, r) => sum + r.credit * (keywords.find((k) => k.term === r.term)?.weight ?? 0), 0);
  const keywordScore = total ? Math.min(100, ((covered + relatedCredit) / total) * 100) : 0;

  const wanted = titleTerms(job.title);
  const titles = stemText(
    [resume.profile.headline, resume.target.role, ...experienceItems(resume).map((i) => i.title)].filter(Boolean).join('\n'),
  );
  const titleHits = wanted.filter((t) => titles.includes(` ${stemmer(t)} `));
  const titleScore = wanted.length ? (titleHits.length / wanted.length) * 100 : null;

  const needs = jobRequirements(job.description);
  const requirements: RequirementCheck[] = [];
  if (needs.minYears !== null) {
    const years = experienceMonths(resume, today) / 12;
    requirements.push({
      label: `${needs.minYears}+ years of experience`,
      met: years + 0.25 >= needs.minYears,
      detail: `Your dated work history adds up to about ${years.toFixed(1)} years.`,
    });
  }
  if (needs.degree) {
    const have = educationLevel(resume);
    requirements.push({
      label: `${DEGREE_LABELS[needs.degree]} or higher`,
      met: have >= DEGREE_LEVELS.indexOf(needs.degree),
      detail: have >= 0 ? `Highest found in your education: ${DEGREE_LABELS[DEGREE_LEVELS[have]!]}.` : 'No qualification was recognised in your education section.',
    });
  }
  if (needs.nysc) {
    // The NYSC field settles it; otherwise look for a mention anywhere.
    const status = resume.profile.nysc;
    const met = status ? nyscMet(status) : /\bnysc\b|youth service|discharge certificate|exemption certificate/i.test(text);
    const detail = status
      ? met
        ? 'Your resume states it.'
        : 'Your resume says you have not finished NYSC yet; this advert asks for it.'
      : met
        ? 'Your resume mentions it.'
        : 'If you have completed NYSC or hold an exemption certificate, add it under Personal details.';
    requirements.push({ label: 'NYSC completion or exemption', met, detail });
  }
  const requirementScore = requirements.length ? (requirements.filter((r) => r.met).length / requirements.length) * 100 : null;

  const parts: ScorePart[] = [
    {
      label: 'Skills and keywords',
      score: keywordScore,
      weight: 70,
      detail: `${matched.length} of ${counted.length} found${related.length ? ` · +${related.length} related` : ''}`,
    },
  ];
  if (titleScore !== null) parts.push({ label: 'Job title', score: titleScore, weight: 15, detail: `${titleHits.length} of ${wanted.length} title words` });
  if (requirementScore !== null) {
    parts.push({ label: 'Stated requirements', score: requirementScore, weight: 15, detail: `${requirements.filter((r) => r.met).length} of ${requirements.length} met` });
  }
  const weight = parts.reduce((sum, p) => sum + p.weight, 0);
  const score = keywords.length ? Math.round(parts.reduce((sum, p) => sum + p.score * p.weight, 0) / weight) : 0;
  return { score, parts, matched, missing, alternatives, related, requirements };
}
