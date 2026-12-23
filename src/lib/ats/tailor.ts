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
  /** set the resume headline to the target job title */
  updateHeadline?: boolean;
  /** tailored professional summary written for the job post */
  summaryOverride?: string;
  /** additional job-aligned bullets appended to an existing experience item (title/company untouched) */
  addExperienceBullets?: { itemId: string; bullets: string[] };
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

  if (options.updateHeadline && job.title.trim()) {
    resume.profile = { ...resume.profile, headline: job.title.trim() };
  }

  if (options.summaryOverride?.trim()) {
    let summary: Section | undefined = resume.sections.find((s) => s.type === 'summary');
    if (!summary) {
      summary = createSection('summary');
      resume.sections.unshift(summary);
    }
    if (summary.type === 'summary') {
      summary.visible = true;
      summary.content = options.summaryOverride.trim();
    }
  }

  if (options.addExperienceBullets?.bullets.length) {
    const { itemId, bullets } = options.addExperienceBullets;
    for (const section of resume.sections) {
      if (section.type !== 'experience') continue;
      const item = section.items.find((x) => x.id === itemId);
      if (item) {
        const existing = new Set(item.bullets.map((b) => b.text.trim().toLowerCase()));
        for (const text of bullets) {
          const clean = text.trim();
          if (clean && !existing.has(clean.toLowerCase())) {
            item.bullets.push({ id: newId(), text: clean });
            existing.add(clean.toLowerCase());
          }
        }
        break;
      }
    }
  }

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
