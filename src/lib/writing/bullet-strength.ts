/**
 * Bullet strength, judged the way modern screening reads a bullet:
 * a strong action verb up front, a concrete number, and a stated outcome.
 * Deterministic and explainable — every hint says exactly what is missing.
 */
import { identifyVerb } from './verbs';

export type BulletLevel = 'empty' | 'weak' | 'developing' | 'strong';

export interface BulletAssessment {
  level: BulletLevel;
  hasActionVerb: boolean;
  hasMetric: boolean;
  hasOutcome: boolean;
  /** Plain-language reasons the bullet is not yet strong, most important first. */
  issues: string[];
  /** The single most useful next step, for inline hints in the editor. */
  hint?: string;
}

const WEAK_OPENER =
  /^(responsible for|duties included|in charge of|worked on|worked as|helped|tasked with|involved in|assisted in|did)\b/i;

const METRIC =
  /\d|%|₦|\$|£|€|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|dozens?|hundreds?|thousands?|millions?|half|double|tripl\w*)\b/i;

const OUTCOME =
  /\b(by|reducing|reduced|increased|increasing|improv\w+|cut|cutting|sav\w+|rais\w+|lower\w+|deliver\w+|result\w+|ensur\w+|help\w+|allow\w+|from\s+\S+\s+to|per\s+(day|week|month|year)|annually)\b/i;

export const BULLET_LEVEL_LABEL: Record<BulletLevel, string> = {
  empty: 'Empty bullet',
  weak: 'Weak bullet',
  developing: 'Developing bullet',
  strong: 'Strong bullet',
};

export function assessBullet(text: string): BulletAssessment {
  const trimmed = text.trim();
  if (!trimmed) {
    return { level: 'empty', hasActionVerb: false, hasMetric: false, hasOutcome: false, issues: [] };
  }

  const weakOpener = WEAK_OPENER.test(trimmed);
  const firstWord = trimmed.split(/\s+/)[0] ?? '';
  const verb = identifyVerb(firstWord);
  const hasActionVerb = Boolean(verb && verb.form !== 'gerund') && !weakOpener;
  const hasMetric = METRIC.test(trimmed);
  const hasOutcome = OUTCOME.test(trimmed);

  const issues: string[] = [];
  if (weakOpener) issues.push('It starts with a duty phrase — lead with what you actually did.');
  else if (!hasActionVerb) issues.push('Lead with a strong action verb (Built, Led, Reduced…).');
  if (!hasMetric) issues.push('Add a number: how many, how much, how long, or how often.');
  if (!hasOutcome) issues.push('Say what it achieved — faster, cheaper, better, for whom.');

  const level: BulletLevel =
    hasActionVerb && hasMetric && hasOutcome ? 'strong' : hasActionVerb && (hasMetric || hasOutcome) ? 'developing' : 'weak';

  return { level, hasActionVerb, hasMetric, hasOutcome, issues, hint: issues[0] };
}

export interface BulletSummary {
  total: number;
  strong: number;
  developing: number;
  weak: number;
  label: string;
}

export function summarizeBullets(texts: string[]): BulletSummary {
  const assessed = texts.map(assessBullet).filter((a) => a.level !== 'empty');
  const count = (level: BulletLevel) => assessed.filter((a) => a.level === level).length;
  const summary = { total: assessed.length, strong: count('strong'), developing: count('developing'), weak: count('weak') };
  const parts: string[] = [];
  if (summary.strong) parts.push(`${summary.strong} strong`);
  if (summary.developing) parts.push(`${summary.developing} developing`);
  if (summary.weak) parts.push(`${summary.weak} to strengthen`);
  return { ...summary, label: parts.join(' · ') };
}
