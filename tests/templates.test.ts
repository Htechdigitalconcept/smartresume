import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildExampleResume, EXAMPLES } from '@/lib/examples/library';
import { createSampleResume } from '@/lib/model/sample';
import { FONT_IDS, TEMPLATE_IDS, designSchema, resumeSchema } from '@/lib/model/schema';
import { buildDocument } from '@/lib/templates/document';
import { TEMPLATES, TEMPLATE_CATEGORIES, TEMPLATE_LIST, designForTemplate } from '@/lib/templates/registry';

describe('template registry', () => {
  it('every template id has a definition with valid defaults', () => {
    expect(TEMPLATE_LIST).toHaveLength(TEMPLATE_IDS.length);
    for (const id of TEMPLATE_IDS) {
      const template = TEMPLATES[id];
      expect(template.id).toBe(id);
      expect(FONT_IDS).toContain(template.defaults.fontId);
      expect(template.defaults.accentColor).toMatch(/^#[0-9a-f]{6}$/);
      expect(template.sectionOrder.length).toBeGreaterThan(0);
      const design = designForTemplate(id, designSchema.parse({}));
      expect(() => designSchema.parse(design)).not.toThrow();
    }
  });

  it('keeps a free starter set of two templates per category', () => {
    const starters = TEMPLATE_LIST.filter((template) => !template.premium);
    expect(starters).toHaveLength(12);
    expect(starters.every((template) => template.starter === true)).toBe(true);
    expect(TEMPLATE_LIST.filter((template) => template.premium)).toHaveLength(TEMPLATE_LIST.length - 12);
    const perCategory = new Map<string, number>();
    for (const template of starters) {
      perCategory.set(template.category, (perCategory.get(template.category) ?? 0) + 1);
    }
    for (const category of TEMPLATE_CATEGORIES) {
      expect(perCategory.get(category)).toBe(2);
    }
  });

  it('gives every template a distinct design', () => {
    const keys = TEMPLATE_LIST.map((template) =>
      JSON.stringify({ defaults: template.defaults, style: template.style, sectionOrder: template.sectionOrder }),
    );
    expect(new Set(keys).size).toBe(TEMPLATE_LIST.length);
  });

  it('has no visual twins or recolor-only copies', () => {
    // Identical defaults+style (only section order differs) reads as a duplicate in the gallery.
    const visualKeys = TEMPLATE_LIST.map((template) => JSON.stringify({ defaults: template.defaults, style: template.style }));
    expect(new Set(visualKeys).size).toBe(TEMPLATE_LIST.length);
    // Identical everything except accent color is a recolor, not a new design.
    const recolorKeys = TEMPLATE_LIST.map((template) => {
      const { accentColor: _accent, ...rest } = template.defaults;
      return JSON.stringify({ defaults: rest, style: template.style, sectionOrder: template.sectionOrder });
    });
    expect(new Set(recolorKeys).size).toBe(TEMPLATE_LIST.length);
  });

  it('every template sits in exactly one known category', () => {
    expect(TEMPLATE_CATEGORIES).toHaveLength(6);
    const counts = new Map<string, number>();
    for (const template of TEMPLATE_LIST) {
      expect(TEMPLATE_CATEGORIES).toContain(template.category);
      counts.set(template.category, (counts.get(template.category) ?? 0) + 1);
    }
    expect(Object.fromEntries(counts)).toEqual({
      'Classic & Serif': 20,
      'Clean & Modern': 17,
      'Bold & Creative': 16,
      'Soft & Friendly': 15,
      'Quiet & Minimal': 13,
      'Technical & Dense': 19,
    });
  });

  it('every template renders a document and ships a gallery thumbnail', () => {
    for (const id of TEMPLATE_IDS) {
      const resume = createSampleResume(id);
      resume.design = designForTemplate(id, resume.design);
      expect(resumeSchema.parse(resume)).toBeTruthy();
      const document = buildDocument(resume);
      expect(document.blocks[0]?.type).toBe('header');
      const thumb = fileURLToPath(new URL(`../public/templates/${id}.webp`, import.meta.url));
      expect(existsSync(thumb)).toBe(true);
      expect(statSync(thumb).size).toBeGreaterThan(1024);
    }
  });

  it('examples that name a template start from that template', () => {
    for (const example of EXAMPLES) {
      if (!example.templateId) continue;
      expect(buildExampleResume(example).design.templateId).toBe(example.templateId);
    }
    // The six newest templates are each demonstrated by a sample resume.
    const shown = new Set(EXAMPLES.map((e) => e.templateId).filter(Boolean));
    for (const id of ['bold', 'elegant', 'fresh', 'campus', 'warm', 'swiss'] as const) expect(shown.has(id)).toBe(true);
  });
});
