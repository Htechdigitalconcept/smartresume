import { describe, expect, it } from 'vitest';
import { buildExampleResume, EXAMPLES } from '@/lib/examples/library';
import { preferencesSchema } from '@/lib/storage/settings';

describe('example resume library', () => {
  it('has at least eight distinct roles with complete content', () => {
    expect(EXAMPLES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
    expect(new Set(EXAMPLES.map((e) => e.role)).size).toBe(EXAMPLES.length);
    for (const example of EXAMPLES) {
      expect(example.summary.length).toBeGreaterThan(80);
      expect(example.skills.length).toBeGreaterThanOrEqual(5);
      expect(example.experience.length).toBeGreaterThanOrEqual(1);
      for (const entry of example.experience) {
        expect(entry.bullets.length).toBeGreaterThanOrEqual(3);
        for (const bullet of entry.bullets) {
          expect(bullet.length).toBeGreaterThan(30);
          expect(bullet.toLowerCase()).not.toContain('lorem');
        }
      }
    }
  });

  it('builds an editable draft with summary, experience and skills', () => {
    const resume = buildExampleResume(EXAMPLES[0]!);
    expect(resume.name).toContain('example');
    expect(resume.profile.headline).toBe(EXAMPLES[0]!.role);
    const types = resume.sections.map((s) => s.type);
    expect(types).toEqual(['summary', 'experience', 'skills']);
    const experience = resume.sections.find((s) => s.type === 'experience');
    if (experience?.type === 'experience') {
      expect(experience.items[0]!.title).toBe(EXAMPLES[0]!.experience[0]!.title);
      expect(experience.items[0]!.bullets.map((b) => b.text)).toEqual(EXAMPLES[0]!.experience[0]!.bullets);
    }
  });

  it('gives every draft fresh ids', () => {
    const a = buildExampleResume(EXAMPLES[0]!);
    const b = buildExampleResume(EXAMPLES[0]!);
    expect(a.id).not.toBe(b.id);
    expect(a.sections[0]!.id).not.toBe(b.sections[0]!.id);
  });
});

describe('application answers preferences', () => {
  it('defaults to an empty list for existing stored preferences', () => {
    expect(preferencesSchema.parse({}).applicationAnswers).toEqual([]);
  });

  it('round-trips saved answers', () => {
    const parsed = preferencesSchema.parse({
      applicationAnswers: [{ id: '1', question: 'Notice period', answer: 'One month' }],
    });
    expect(parsed.applicationAnswers).toEqual([{ id: '1', question: 'Notice period', answer: 'One month' }]);
  });
});
