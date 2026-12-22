/** Read-only helpers over the resume model, shared by analysis, ATS, writing and export code. */
import { totalMonths } from './dates';
import type { Bullet, Resume, Section, SectionOf, SectionType } from './schema';
import { nyscLine } from './nysc';

export function sectionsOfType<T extends SectionType>(resume: Resume, type: T, visibleOnly = true): SectionOf<T>[] {
  return resume.sections.filter((s): s is SectionOf<T> => s.type === type && (!visibleOnly || s.visible));
}

export function summaryText(resume: Resume): string {
  return sectionsOfType(resume, 'summary')
    .map((s) => s.content.trim())
    .filter(Boolean)
    .join('\n');
}

export function allSkills(resume: Resume): string[] {
  return sectionsOfType(resume, 'skills').flatMap((s) => s.items.flatMap((g) => g.skills.map((x) => x.trim()).filter(Boolean)));
}

export function experienceItems(resume: Resume) {
  return sectionsOfType(resume, 'experience').flatMap((s) => s.items);
}

export interface BulletRef {
  sectionId: string;
  sectionType: SectionType;
  sectionTitle: string;
  itemId: string;
  /** e.g. "Software Engineer · Acme" */
  context: string;
  current: boolean;
  bullet: Bullet;
}

/** Every non-empty bullet in visible sections, with enough context to edit it in place. */
export function allBullets(resume: Resume): BulletRef[] {
  const refs: BulletRef[] = [];
  for (const section of resume.sections) {
    if (!section.visible || section.type === 'summary') continue;
    for (const item of section.items) {
      if (!('bullets' in item)) continue;
      let context = '';
      let current = false;
      if ('organization' in item) context = [item.title, item.organization].filter(Boolean).join(' · ');
      else if ('school' in item) context = [item.degree, item.school].filter(Boolean).join(' · ');
      else if ('technologies' in item) context = item.name;
      else if ('heading' in item) context = item.heading;
      if ('current' in item) current = item.current;
      for (const b of item.bullets) {
        if (!b.text.trim()) continue;
        refs.push({
          sectionId: section.id,
          sectionType: section.type,
          sectionTitle: section.title,
          itemId: item.id,
          context,
          current,
          bullet: b,
        });
      }
    }
  }
  return refs;
}

export function experienceMonths(resume: Resume, today?: Date): number {
  return totalMonths(experienceItems(resume), today);
}

/** Plain text of everything the user wrote, used for matching and fact checking. */
export function resumeToPlainText(resume: Resume, options: { includeContact?: boolean } = {}): string {
  const out: string[] = [];
  const p = resume.profile;
  if (options.includeContact) {
    out.push([p.fullName, p.headline, p.email, p.phone, p.location, p.website, p.linkedin, p.github, p.portfolio].filter(Boolean).join('\n'));
  } else {
    out.push(p.headline);
  }
  out.push(nyscLine(p), p.workAuthorization, p.availability, p.timezone, ...p.extras.map((e) => `${e.label}: ${e.value}`));
  for (const section of resume.sections) {
    if (!section.visible) continue;
    out.push(section.title);
    out.push(sectionText(section));
  }
  return out.filter((x) => x && x.trim()).join('\n');
}

export function sectionText(section: Section): string {
  if (section.type === 'summary') return section.content;
  return section.items
    .map((item) => {
      const parts: string[] = [];
      for (const [key, value] of Object.entries(item)) {
        if (key === 'id' || key === 'start' || key === 'end' || key === 'current') continue;
        if (typeof value === 'string') parts.push(value);
        else if (Array.isArray(value)) {
          for (const v of value) parts.push(typeof v === 'string' ? v : v.text);
        }
      }
      if ('start' in item) parts.push(`${item.start} ${item.current ? 'Present' : item.end}`);
      return parts.filter(Boolean).join('\n');
    })
    .join('\n');
}

export function isResumeEmpty(resume: Resume): boolean {
  return !resume.profile.fullName.trim() && resumeToPlainText(resume).replace(/\s/g, '').length < 80;
}
