/** Skills organisation and evidence-backed suggestions. */
import { findSkills, lookupSkill } from '@/lib/ats/lexicon';
import { allSkills, resumeToPlainText } from '@/lib/model/query';
import { newId } from '@/lib/model/ids';
import type { Resume, SkillGroup } from '@/lib/model/schema';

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
      if (!listed.has(key) && !found.has(key)) found.set(key, { skill: hit.entry.name, evidence: source.where });
    }
  }
  return [...found.values()].slice(0, limit);
}

/** Groups listed skills by category with consistent capitalisation and no duplicates. */
export function organiseSkills(skills: string[]): SkillGroup[] {
  const groups = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const raw of skills) {
    const entry = lookupSkill(raw);
    const name = entry ? entry.name.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : raw.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const category = entry?.category ?? 'Other';
    groups.set(category, [...(groups.get(category) ?? []), name]);
  }
  // Very small categories are merged so the section stays compact.
  const merged: SkillGroup[] = [];
  const small: string[] = [];
  for (const [name, list] of groups) {
    if (list.length >= 2 || groups.size <= 3) merged.push({ id: newId(), name, skills: list });
    else small.push(...list);
  }
  if (small.length) merged.push({ id: newId(), name: merged.length ? 'Other' : '', skills: small });
  return merged;
}

export const skillsAlreadyListed = (resume: Resume, skill: string) => {
  const target = (lookupSkill(skill)?.name ?? skill).toLowerCase();
  return allSkills(resume).some((s) => (lookupSkill(s)?.name ?? s).toLowerCase() === target);
};

export const mentionsSkill = (resume: Resume, skill: string) =>
  findSkills(resumeToPlainText(resume)).some((h) => h.entry.name.toLowerCase() === (lookupSkill(skill)?.name ?? skill).toLowerCase());
