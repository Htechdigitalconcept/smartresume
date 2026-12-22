/** Collects the free text in a resume for proofreading, and applies fixes in place. */
import type { Resume } from '@/lib/model/schema';
import { proofread } from './proofread';

export interface TextField {
  key: string;
  sectionId: string;
  where: string;
  text: string;
  apply: (draft: Resume, text: string) => void;
}

export function textFields(resume: Resume): TextField[] {
  const fields: TextField[] = [];
  if (resume.profile.headline.trim()) {
    fields.push({
      key: 'headline',
      sectionId: 'profile',
      where: 'Professional title',
      text: resume.profile.headline,
      apply: (d, text) => void (d.profile.headline = text),
    });
  }
  for (const section of resume.sections) {
    if (!section.visible) continue;
    if (section.type === 'summary') {
      if (section.content.trim()) {
        fields.push({
          key: section.id,
          sectionId: section.id,
          where: section.title,
          text: section.content,
          apply: (d, text) => {
            const target = d.sections.find((s) => s.id === section.id);
            if (target?.type === 'summary') target.content = text;
          },
        });
      }
      continue;
    }
    for (const item of section.items) {
      const label = 'title' in item ? item.title : 'school' in item ? item.school : 'name' in item ? item.name : '';
      const where = [section.title, label].filter(Boolean).join(' › ');
      const find = (d: Resume) => {
        const target = d.sections.find((s) => s.id === section.id);
        return target && target.type !== 'summary' ? (target.items as { id: string }[]).find((i) => i.id === item.id) : undefined;
      };
      if ('bullets' in item) {
        for (const bullet of item.bullets) {
          if (!bullet.text.trim()) continue;
          fields.push({
            key: bullet.id,
            sectionId: section.id,
            where,
            text: bullet.text,
            apply: (d, text) => {
              const found = find(d) as { bullets: { id: string; text: string }[] } | undefined;
              const target = found?.bullets.find((b) => b.id === bullet.id);
              if (target) target.text = text;
            },
          });
        }
      }
      if ('description' in item && item.description.trim()) {
        fields.push({
          key: `${item.id}:description`,
          sectionId: section.id,
          where,
          text: item.description,
          apply: (d, text) => {
            const found = find(d) as { description: string } | undefined;
            if (found) found.description = text;
          },
        });
      }
    }
  }
  return fields;
}

export interface GrammarIssue {
  field: TextField;
  corrected: string;
  reasons: string[];
}

export function grammarIssues(resume: Resume): GrammarIssue[] {
  return textFields(resume).flatMap((field) => {
    const result = proofread(field.text);
    // Headlines are fragments, not sentences.
    const reasons = field.key === 'headline' ? result.reasons.filter((r) => !r.startsWith('Capitalised the start')) : result.reasons;
    return reasons.length && result.text !== field.text ? [{ field, corrected: result.text, reasons }] : [];
  });
}
