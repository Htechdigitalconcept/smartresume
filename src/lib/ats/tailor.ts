/**
 * Creates a copy of a resume tailored to a job by reordering what is already there.
 * Only skills the user explicitly confirms are added; nothing is invented.
 */
import { createSection, duplicateResume } from '@/lib/model/factory';
import { newId } from '@/lib/model/ids';
import type { JobPosting, Resume, Section } from '@/lib/model/schema';
import { capitalize } from '@/lib/writing/verbs';
import { containsTerm, stemText, type Keyword } from './keywords';

export interface TailorOptions {
  /** skills the user confirmed they have */
  addSkills: string[];
  reorderBullets: boolean;
  reorderSkills: boolean;
}

/** Wording the user reviewed and accepted for a tailored copy. */
export interface ReviewedWording {
  headline?: string;
  summary?: string;
  /** new text by bullet id */
  bullets?: ReadonlyMap<string, string>;
}

export function relevance(text: string, keywords: Keyword[]): number {
  const stems = stemText(text);
  return keywords.reduce((sum, k) => (containsTerm(text, k.term, stems) ? sum + k.weight : sum), 0);
}

/** Sorts by score (highest first), keeping the original order for ties. */
const byRelevance = <T>(list: T[], score: (item: T) => number): T[] =>
  list
    .map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((x) => x.item);

export function tailorResume(source: Resume, job: JobPosting, keywords: Keyword[], options: TailorOptions): Resume {
  const suffix = [job.title, job.company].filter(Boolean).join(' at ');
  const resume = duplicateResume(source, suffix ? `${source.name} – ${suffix}` : `${source.name} – tailored`);
  resume.target = { ...resume.target, jobId: job.id, role: job.title || resume.target.role };

  if (options.addSkills.length) {
    let section: Section | undefined = resume.sections.find((s) => s.type === 'skills');
    if (!section) {
      section = createSection('skills');
      resume.sections.push(section);
    }
    if (section.type === 'skills') {
      section.visible = true;
      const last = section.items.at(-1);
      const added = options.addSkills.map(capitalize);
      if (last) last.skills.push(...added);
      else section.items.push({ id: newId(), name: '', skills: added });
    }
  }

  for (const section of resume.sections) {
    if (section.type === 'skills' && options.reorderSkills) {
      for (const group of section.items) group.skills = byRelevance(group.skills, (s) => relevance(s, keywords));
      section.items = byRelevance(section.items, (g) => relevance(g.skills.join(', '), keywords));
    }
    if (options.reorderBullets && (section.type === 'experience' || section.type === 'projects' || section.type === 'volunteer')) {
      for (const item of section.items) item.bullets = byRelevance(item.bullets, (b) => relevance(b.text, keywords));
    }
  }
  return resume;
}

/** Puts reviewed wording into a tailored copy, replacing what was there. */
export function applyWording(copy: Resume, { headline, summary, bullets }: ReviewedWording): Resume {
  const resume = structuredClone(copy);
  if (headline?.trim()) resume.profile.headline = headline.trim();
  if (summary?.trim()) {
    let section: Section | undefined = resume.sections.find((s) => s.type === 'summary');
    if (!section) {
      section = createSection('summary');
      resume.sections.unshift(section);
    }
    if (section.type === 'summary') {
      section.visible = true;
      section.content = summary.trim();
    }
  }
  for (const section of resume.sections) {
    if (!bullets?.size || section.type === 'summary') continue;
    for (const item of section.items) {
      if ('bullets' in item) for (const b of item.bullets) b.text = bullets.get(b.id)?.trim() || b.text;
    }
  }
  return resume;
}
