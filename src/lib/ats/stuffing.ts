/**
 * Anti-stuffing guard. Older screening software rewarded raw keyword counts;
 * modern semantic systems penalise repetition, keyword walls and claimed-but-
 * unevidenced skills — stuffed resumes rank *lower* than honest ones. This
 * checker flags the patterns that look like stuffing, with the evidence shown,
 * so each skill is mentioned once in the skills list and once as proof.
 */
import { stemmer } from 'stemmer';
import { allBullets, allSkills, sectionsOfType, summaryText } from '@/lib/model/query';
import type { Resume } from '@/lib/model/schema';
import { containsTerm, stemText, tokenize } from './keywords';
import { findSkills, lookupSkill } from './lexicon';

export type StuffingSeverity = 'warn' | 'high';

export interface StuffingIssue {
  id: string;
  severity: StuffingSeverity;
  title: string;
  detail: string;
  examples: string[];
  /** section id to jump to in the editor */
  target?: string;
}

export interface StuffingReport {
  risk: 'low' | 'moderate' | 'high';
  issues: StuffingIssue[];
  stats: {
    skillsListed: number;
    duplicateSkills: string[];
    repeatedTerms: { term: string; count: number }[];
    unevidencedSkills: string[];
  };
}

const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
const canonical = (skill: string) => (lookupSkill(skill)?.name ?? skill).trim().toLowerCase();

export function analyzeStuffing(resume: Resume): StuffingReport {
  const skillsSection = sectionsOfType(resume, 'skills')[0]?.id;
  const experienceSection = sectionsOfType(resume, 'experience')[0]?.id;
  const bullets = allBullets(resume);
  const bulletTexts = bullets.map((b) => b.bullet.text.trim()).filter(Boolean);
  const prose = [resume.profile.headline, summaryText(resume), ...bulletTexts].filter(Boolean).join('\n');
  const listed = allSkills(resume);
  const issues: StuffingIssue[] = [];

  // ── Same skill listed twice (including aliases: "JS" and "JavaScript") ──
  const byCanonical = new Map<string, string[]>();
  for (const skill of listed) {
    const key = canonical(skill);
    byCanonical.set(key, [...(byCanonical.get(key) ?? []), skill]);
  }
  const duplicateSkills = [...byCanonical.entries()].filter(([, group]) => group.length > 1).map(([key]) => key);
  if (duplicateSkills.length) {
    issues.push({
      id: 'duplicate-skills',
      severity: 'warn',
      target: skillsSection,
      title: `${duplicateSkills.length} skill${duplicateSkills.length === 1 ? ' is' : 's are'} listed more than once`,
      detail: 'Repeating a skill — or listing the same tool under two names — reads as padding. Keep one entry per skill.',
      examples: duplicateSkills.slice(0, 4).map((key) => byCanonical.get(key)!.join(' + ')),
    });
  }

  // ── Bloated skills list ──
  if (listed.length > 28) {
    issues.push({
      id: 'skills-bloat',
      severity: listed.length > 40 ? 'high' : 'warn',
      target: skillsSection,
      title: `${listed.length} skills listed`,
      detail: 'Very long skills lists dilute your strongest matches. Keep roughly 15–25 skills and be ready to evidence each one.',
      examples: [listed.slice(0, 6).join(', ')],
    });
  }

  // ── A keyword repeated through the prose until it stops meaning anything ──
  const repeatedTerms = findSkills(prose)
    .filter((hit) => hit.count >= 4)
    .map((hit) => ({ term: hit.entry.name, count: hit.count }))
    .sort((a, b) => b.count - a.count);
  if (repeatedTerms.length) {
    const worst = repeatedTerms[0]!;
    issues.push({
      id: 'repeated-terms',
      severity: worst.count >= 7 ? 'high' : 'warn',
      target: experienceSection,
      title: `${repeatedTerms.length} keyword${repeatedTerms.length === 1 ? '' : 's'} repeated heavily`,
      detail: 'Modern screening down-ranks keywords that are stuffed through every bullet. Say it once in your skills and once as evidence, then move on.',
      examples: repeatedTerms.slice(0, 4).map((r) => `“${r.term}” ×${r.count}`),
    });
  }

  // ── Keyword wall hidden inside a sentence ──
  const walls = [
    ...(summaryText(resume).trim() ? [{ text: summaryText(resume).trim(), sectionId: sectionsOfType(resume, 'summary')[0]?.id }] : []),
    ...bullets.map((b) => ({ text: b.bullet.text.trim(), sectionId: b.sectionId })),
  ].filter((line) => (line.text.match(/,/g)?.length ?? 0) >= 6 && line.text.split(/\s+/).filter(Boolean).length >= 12);
  if (walls.length) {
    issues.push({
      id: 'keyword-wall',
      severity: 'warn',
      target: walls[0]!.sectionId,
      title: `${walls.length} line${walls.length === 1 ? '' : 's'} read like a keyword list`,
      detail: 'Long comma-packed lines look like stuffing to people and software alike. Turn the strongest items into bullets with results instead.',
      examples: walls.slice(0, 3).map((w) => w.text.slice(0, 140)),
    });
  }

  // ── Copy-pasted bullets and repeated phrases ──
  const byText = new Map<string, number>();
  for (const text of bulletTexts) byText.set(normalize(text), (byText.get(normalize(text)) ?? 0) + 1);
  const duplicated = [...byText.values()].filter((n) => n > 1).length;
  const shingleBullets = new Map<string, Set<number>>();
  const shingleText = new Map<string, string>();
  bulletTexts.forEach((text, index) => {
    const tokens = tokenize(text);
    const stems = tokens.map((t) => stemmer(t));
    for (let i = 0; i + 4 <= stems.length; i++) {
      const key = stems.slice(i, i + 4).join(' ');
      if (!shingleBullets.has(key)) shingleBullets.set(key, new Set());
      shingleBullets.get(key)!.add(index);
      if (!shingleText.has(key)) shingleText.set(key, tokens.slice(i, i + 4).join(' '));
    }
  });
  const repeatedPhrases = [...shingleBullets.entries()]
    .filter(([, where]) => where.size >= 3)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 3)
    .map(([key, where]) => ({ phrase: shingleText.get(key) ?? key, bullets: where.size }));
  if (duplicated || repeatedPhrases.length) {
    issues.push({
      id: 'repeated-phrases',
      severity: duplicated ? 'high' : 'warn',
      target: experienceSection,
      title: duplicated ? 'Some bullets are duplicated word for word' : 'The same phrases repeat across bullets',
      detail: duplicated
        ? 'Identical bullets under different roles look copy-pasted. Tailor each one to what actually happened in that role.'
        : 'Recycled phrasing makes achievements blur together. Vary each bullet around its own result.',
      examples: [
        ...(duplicated ? [`${duplicated} bullet${duplicated === 1 ? '' : 's'} appear${duplicated === 1 ? 's' : ''} more than once`] : []),
        ...repeatedPhrases.map((p) => `“${p.phrase}…” in ${p.bullets} bullets`),
      ],
    });
  }

  // ── Claimed skills with no evidence anywhere ──
  const proseStems = stemText(prose);
  const unevidencedSkills = [...new Set(listed.map((s) => s.trim()).filter(Boolean))]
    .filter((skill) => byCanonical.get(canonical(skill))!.length >= 1)
    .filter((skill, i, all) => all.findIndex((s) => canonical(s) === canonical(skill)) === i)
    .filter((skill) => !containsTerm(prose, skill, proseStems));
  if (listed.length >= 10 && unevidencedSkills.length >= 8 && unevidencedSkills.length / Math.max(1, new Set(listed.map(canonical)).size) >= 0.6) {
    issues.push({
      id: 'unevidenced-skills',
      severity: 'warn',
      target: skillsSection,
      title: `${unevidencedSkills.length} listed skills have no supporting evidence`,
      detail: 'Skills that appear only in the list carry little weight with semantic screening. Add one bullet proving each key skill — or drop the ones you cannot back up.',
      examples: unevidencedSkills.slice(0, 6),
    });
  }

  const highCount = issues.filter((i) => i.severity === 'high').length;
  const risk: StuffingReport['risk'] = highCount > 0 || issues.length >= 3 ? 'high' : issues.length > 0 ? 'moderate' : 'low';
  return {
    risk,
    issues,
    stats: { skillsListed: listed.length, duplicateSkills, repeatedTerms, unevidencedSkills },
  };
}
