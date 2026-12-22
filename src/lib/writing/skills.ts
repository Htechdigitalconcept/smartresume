/** Skills organisation and evidence-backed suggestions. */
import { findSkills, lookupSkill } from '@/lib/ats/lexicon';
import { allSkills, resumeToPlainText } from '@/lib/model/query';
import { newId } from '@/lib/model/ids';
import type { Resume, SkillGroup } from '@/lib/model/schema';
import { capitalize } from './verbs';

export interface SkillSuggestion {
  skill: string;
  /** where in the resume it was mentioned */
  evidence: string;
}

/** Skills the user has described using but not listed. */
export function suggestSkills(resume: Resume, limit = 12): SkillSuggestion[] {
  const listed = new Set(allSkills(resume).map((s) => (lookupSkill(s)?.name ?? s).toLowerCase()));
  const sources: { where: string; text: string }[] = [];
  for (const section of resume.sections) {
    if (!section.visible || section.type === 'skills' || section.type === 'summary') continue;
    for (const item of section.items) {
      const where = 'organization' in item ? item.title || item.organization : 'name' in item ? item.name : section.title;
      const bullets = 'bullets' in item ? item.bullets.map((b) => b.text).join('\n') : '';
      const technologies = 'technologies' in item ? item.technologies.join(', ') : '';
      sources.push({ where: where || section.title, text: `${bullets}\n${technologies}\n${'name' in item ? item.name : ''}` });
    }
  }
  const found = new Map<string, SkillSuggestion>();
  for (const source of sources) {
    for (const hit of findSkills(source.text)) {
      const key = hit.entry.name.toLowerCase();
      if (!listed.has(key) && !found.has(key)) found.set(key, { skill: capitalize(hit.entry.name), evidence: source.where });
    }
  }
  return [...found.values()].slice(0, limit);
}

const squash = (s: string) => s.toLowerCase().replace(/[\s.-]/g, '');
/** Short forms that are only another spelling of the same thing. */
const SPELLINGS = new Set(['js', 'ecmascript', 'csharp', 'cpp', 'golang', 'postgres', 'k8s', 'sklearn']);

/**
 * The user's own wording, tidied: only spelling variants ("reactjs" → React) are renamed,
 * never a different phrase that happens to mean something similar.
 */
function tidySkill(raw: string): string {
  const value = raw.trim();
  const name = lookupSkill(value)?.name;
  if (!name) return capitalize(value);
  if (squash(value) === squash(name) || squash(value) === `${squash(name)}js` || SPELLINGS.has(squash(value))) return capitalize(name);
  // The user's phrase with the product name spelt properly: "ms excel" → "MS Excel".
  const product = name.replace(/^Microsoft /, '');
  const phrase =
    product !== product.toLowerCase() && value.toLowerCase().endsWith(product.toLowerCase()) ? value.slice(0, -product.length) + product : value;
  return capitalize(phrase.replace(/^ms(?=\s)/i, 'MS').replace(/\b(microsoft|adobe)(?=\s)/gi, capitalize));
}

/** Groups listed skills by category with consistent capitalisation and no duplicates. */
export function organiseSkills(skills: string[]): SkillGroup[] {
  const groups = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const raw of skills) {
    const entry = lookupSkill(raw);
    const name = tidySkill(raw);
    const key = (entry?.name ?? name).toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const category = entry?.category ?? 'Other';
    groups.set(category, [...(groups.get(category) ?? []), name]);
  }
  // Very small categories are merged so the section stays compact. A single leftover
  // keeps its own heading, which says more than "Other".
  const merged: SkillGroup[] = [];
  const small: [string, string[]][] = [];
  for (const [name, list] of groups) {
    if (list.length >= 2 || groups.size <= 3) merged.push({ id: newId(), name, skills: list });
    else small.push([name, list]);
  }
  if (small.length) {
    const leftovers = small.flatMap(([, list]) => list);
    const other = merged.find((g) => g.name === 'Other');
    if (small.length === 1) merged.push({ id: newId(), name: small[0]![0], skills: leftovers });
    else if (other) other.skills.push(...leftovers);
    else merged.push({ id: newId(), name: merged.length ? 'Other' : '', skills: leftovers });
  }
  return merged.sort((a, b) => Number(a.name === 'Other') - Number(b.name === 'Other'));
}

export const skillsAlreadyListed = (resume: Resume, skill: string) => {
  const target = (lookupSkill(skill)?.name ?? skill).toLowerCase();
  return allSkills(resume).some((s) => (lookupSkill(s)?.name ?? s).toLowerCase() === target);
};

export const mentionsSkill = (resume: Resume, skill: string) =>
  findSkills(resumeToPlainText(resume)).some((h) => h.entry.name.toLowerCase() === (lookupSkill(skill)?.name ?? skill).toLowerCase());
