import type { TemplateId } from '@/lib/model/schema';
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_LIST,
  TEMPLATES,
  type TemplateCategory,
  type TemplateDefinition,
} from './registry';

/** One observed use of a template — normally derived from a saved resume. */
export interface TemplateUse {
  templateId: TemplateId;
  /** ISO timestamp of the resume's last update; used only for recency ranking. */
  updatedAt: string;
}

export interface Recommendations {
  templates: TemplateDefinition[];
  /** True when the list was shaped by the user's own resumes. */
  personalized: boolean;
  /** The category the user relies on most, when any usage exists. */
  topCategory: TemplateCategory | null;
  /** Template ids the user already has in their resumes. */
  usedIds: Set<TemplateId>;
}

/** How many cards the default shortlist shows before the user asks for more. */
export const RECOMMENDATION_LIMIT = 12;

/** Per-category fill caps by affinity rank (rank 0 = the user's top category). */
const FILL_CAPS = [8, 3, 3, 3, 3, 3];

const byCategory = (category: TemplateCategory): TemplateDefinition[] =>
  TEMPLATE_LIST.filter((t) => t.category === category);

/**
 * Builds the default gallery shortlist from behaviour:
 * - Templates the user already uses in their resumes come first (most-used,
 *   then most-recent), followed by more designs from the families they rely
 *   on, with a taste of the others for discovery.
 * - With no resumes yet, a balanced starter shortlist: the first designs of
 *   every family, round-robin, so the grid shows the range at a glance.
 * The full library stays one explicit click away ("See all").
 */
export function recommendTemplates(uses: TemplateUse[], limit = RECOMMENDATION_LIMIT): Recommendations {
  const usage = new Map<TemplateId, { count: number; latest: string }>();
  for (const use of uses) {
    if (!TEMPLATES[use.templateId]) continue;
    const entry = usage.get(use.templateId) ?? { count: 0, latest: '' };
    entry.count += 1;
    if (use.updatedAt > entry.latest) entry.latest = use.updatedAt;
    usage.set(use.templateId, entry);
  }
  const usedIds = new Set(usage.keys());

  if (usage.size === 0) {
    // Starter shortlist: round-robin over families in registry order.
    const picked: TemplateDefinition[] = [];
    const queues = TEMPLATE_CATEGORIES.map((category) => [...byCategory(category)]);
    while (picked.length < limit) {
      let progressed = false;
      for (const queue of queues) {
        const next = queue.shift();
        if (next) {
          picked.push(next);
          progressed = true;
          if (picked.length >= limit) break;
        }
      }
      if (!progressed) break;
    }
    return { templates: picked, personalized: false, topCategory: null, usedIds };
  }

  // Templates already in use: most-used first, then most recently updated.
  const used = [...usage.entries()]
    .sort(([idA, a], [idB, b]) => b.count - a.count || b.latest.localeCompare(a.latest) || idA.localeCompare(idB))
    .map(([id]) => TEMPLATES[id])
    .slice(0, limit);

  // Category affinity from usage counts; ties keep the canonical category order.
  const affinity = new Map<TemplateCategory, number>();
  for (const [id, entry] of usage) {
    const category = TEMPLATES[id].category;
    affinity.set(category, (affinity.get(category) ?? 0) + entry.count);
  }
  const ranked = [...TEMPLATE_CATEGORIES].sort(
    (a, b) => (affinity.get(b) ?? 0) - (affinity.get(a) ?? 0),
  );
  const topCategory = (affinity.get(ranked[0]) ?? 0) > 0 ? ranked[0] : null;

  const picked = [...used];
  const pickedIds = new Set(picked.map((t) => t.id));
  const perCategory = new Map<TemplateCategory, number>();
  for (const t of picked) perCategory.set(t.category, (perCategory.get(t.category) ?? 0) + 1);

  ranked.forEach((category, rank) => {
    if (picked.length >= limit) return;
    const cap = FILL_CAPS[rank] ?? 3;
    for (const template of byCategory(category)) {
      if (picked.length >= limit || (perCategory.get(category) ?? 0) >= cap) break;
      if (pickedIds.has(template.id)) continue;
      picked.push(template);
      pickedIds.add(template.id);
      perCategory.set(category, (perCategory.get(category) ?? 0) + 1);
    }
  });

  return { templates: picked, personalized: true, topCategory, usedIds };
}
