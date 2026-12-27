import { describe, expect, it } from 'vitest';
import { TEMPLATE_CATEGORIES, TEMPLATE_LIST, TEMPLATES } from '@/lib/templates/registry';
import { RECOMMENDATION_LIMIT, recommendTemplates, type TemplateUse } from '@/lib/templates/recommend';

const use = (templateId: TemplateUse['templateId'], updatedAt = '2026-01-01T00:00:00.000Z'): TemplateUse => ({
  templateId,
  updatedAt,
});

describe('recommendTemplates with no usage history', () => {
  it('returns a balanced starter shortlist of two per category', () => {
    const result = recommendTemplates([]);
    expect(result.personalized).toBe(false);
    expect(result.topCategory).toBeNull();
    expect(result.templates).toHaveLength(RECOMMENDATION_LIMIT);
    for (const category of TEMPLATE_CATEGORIES) {
      expect(result.templates.filter((t) => t.category === category)).toHaveLength(2);
    }
    expect(new Set(result.templates.map((t) => t.id)).size).toBe(RECOMMENDATION_LIMIT);
  });
});

describe('recommendTemplates from resume usage', () => {
  it('puts the templates the user already uses first, most-used first', () => {
    const result = recommendTemplates([
      use('modern'),
      use('binary', '2026-02-01T00:00:00.000Z'),
      use('binary', '2026-03-01T00:00:00.000Z'),
    ]);
    expect(result.personalized).toBe(true);
    expect(result.templates[0].id).toBe('binary');
    expect(result.templates[1].id).toBe('modern');
    expect(result.usedIds.has('binary')).toBe(true);
    expect(result.usedIds.has('modern')).toBe(true);
  });

  it('breaks usage ties by most recent update', () => {
    const result = recommendTemplates([
      use('modern', '2026-01-01T00:00:00.000Z'),
      use('binary', '2026-06-01T00:00:00.000Z'),
    ]);
    expect(result.templates[0].id).toBe('binary');
  });

  it('leans into the top category but still shows a taste of the others', () => {
    const result = recommendTemplates([use('binary')]);
    expect(result.topCategory).toBe('Technical & Dense');
    expect(result.templates).toHaveLength(RECOMMENDATION_LIMIT);
    expect(result.templates[0].id).toBe('binary');
    const technical = result.templates.filter((t) => t.category === 'Technical & Dense');
    expect(technical.length).toBeGreaterThanOrEqual(6);
    expect(technical.length).toBeLessThan(RECOMMENDATION_LIMIT);
    const others = new Set(result.templates.filter((t) => t.category !== 'Technical & Dense').map((t) => t.category));
    expect(others.size).toBeGreaterThanOrEqual(2);
  });

  it('never duplicates and only returns real templates', () => {
    const shuffled = [...TEMPLATE_LIST].filter((_, i) => i % 7 === 0).map((t) => use(t.id));
    const result = recommendTemplates(shuffled);
    expect(result.templates).toHaveLength(RECOMMENDATION_LIMIT);
    expect(new Set(result.templates.map((t) => t.id)).size).toBe(RECOMMENDATION_LIMIT);
    for (const template of result.templates) {
      expect(TEMPLATES[template.id].category).toBe(template.category);
    }
  });

  it('respects a custom limit', () => {
    expect(recommendTemplates([], 4).templates).toHaveLength(4);
    expect(recommendTemplates([use('modern')], 3).templates).toHaveLength(3);
  });
});
