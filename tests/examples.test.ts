import { describe, expect, it } from 'vitest';
import { buildExampleResume, EXAMPLES } from '@/lib/examples/library';
import { resumeSchema } from '@/lib/model/schema';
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

  it('builds a complete editable draft with the role sections', () => {
    const resume = buildExampleResume(EXAMPLES[0]!);
    expect(resume.name).toContain('example');
    expect(resume.profile.headline).toBe(EXAMPLES[0]!.role);
    const types = resume.sections.map((s) => s.type);
    expect(types).toEqual(['summary', 'experience', 'education', 'skills', 'certifications', 'volunteer', 'languages']);
    const experience = resume.sections.find((s) => s.type === 'experience');
    if (experience?.type === 'experience') {
      expect(experience.items[0]!.title).toBe(EXAMPLES[0]!.experience[0]!.title);
      expect(experience.items[0]!.bullets.map((b) => b.text)).toEqual(EXAMPLES[0]!.experience[0]!.bullets);
    }
  });

  it('gives every example the sections its role needs, without fabricated credentials', () => {
    for (const example of EXAMPLES) {
      const resume = buildExampleResume(example);
      // The whole draft must satisfy the resume model.
      expect(() => resumeSchema.parse(resume)).not.toThrow();
      const types = resume.sections.map((s) => s.type);
      // Every role CV carries education and languages.
      expect(types, example.id).toContain('education');
      expect(types, example.id).toContain('languages');
      const education = resume.sections.find((s) => s.type === 'education');
      if (education?.type === 'education') {
        expect(education.items.length, example.id).toBeGreaterThanOrEqual(1);
        for (const item of education.items) expect(item.school, example.id).not.toBe('');
      }
      // Optional sections appear exactly when the library defines them.
      if (example.projects?.length) expect(types, example.id).toContain('projects');
      if (example.publications?.length) expect(types, example.id).toContain('publications');
      if (example.certifications?.length) expect(types, example.id).toContain('certifications');
      if (example.awards?.length) expect(types, example.id).toContain('awards');
      if (example.volunteer?.length) expect(types, example.id).toContain('volunteer');
      if (example.customSections?.length) expect(types, example.id).toContain('custom');
      // Illustrations only: no invented credential numbers ever.
      for (const section of resume.sections) {
        if (section.type === 'certifications') {
          for (const cert of section.items) expect(cert.credentialId, example.id).toBe('');
        }
      }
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
