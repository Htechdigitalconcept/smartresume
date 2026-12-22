import mammoth from 'mammoth';
import { beforeAll, describe, expect, it } from 'vitest';
import { exportDocument, exportFileName, loadDocumentFonts } from '@/lib/export';
import { layoutWithBook } from '@/lib/layout/engine';
import { TEMPLATE_IDS } from '@/lib/model/schema';
import { buildDocument } from '@/lib/templates/document';
import { designForTemplate } from '@/lib/templates/registry';
import { sampleResume } from './helpers/fixtures';
import { useNodeFonts } from './helpers/fonts';
import { extractPdf } from './helpers/pdf';

beforeAll(useNodeFonts);

const squash = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').toLowerCase();

describe('PDF export', () => {
  it.each(TEMPLATE_IDS)('%s: all content is extractable, in reading order', async (templateId) => {
    const resume = sampleResume();
    resume.design = designForTemplate(templateId, resume.design);
    const bytes = await exportDocument(buildDocument(resume), resume.design, 'pdf');
    const { text, numPages, links, info } = await extractPdf(bytes);
    const flat = squash(text);

    expect(numPages).toBeLessThanOrEqual(2);
    for (const expected of [
      'adébáyọ̀ olúwaṣeun',
      'senior software engineer',
      'adebayo@example.com',
      '+234 803 123 4567',
      'work experience',
      'education',
      'skills',
      'kọ́là payments',
      'reduced api response time by 40%',
      'university of lagos',
      'typescript',
      '₦',
      'aws certified developer',
    ]) {
      expect(flat, `${templateId}: missing "${expected}"`).toContain(squash(expected));
    }
    // Headings must not be split into letters by tracking.
    expect(flat).not.toMatch(/e x p e r i e n c e/);
    expect(flat.indexOf('adébáyọ̀')).toBeLessThan(flat.indexOf('work experience'));
    expect(links).toContain('mailto:adebayo@example.com');
    expect(links).toContain('https://www.linkedin.com/in/adebayo-example');
    expect(info.Title).toContain('Adébáyọ̀');
  });

  it('paginates long resumes without orphaned headings', async () => {
    const resume = sampleResume();
    const experience = resume.sections.find((s) => s.type === 'experience')!;
    if (experience.type !== 'experience') throw new Error('fixture');
    const base = experience.items[0]!;
    experience.items = Array.from({ length: 9 }, (_, i) => ({
      ...base,
      id: `x${i}`,
      title: `Engineer ${i}`,
      current: false,
      end: '2024-01',
      bullets: base.bullets.map((b, j) => ({ id: `b${i}-${j}`, text: `${b.text} (role ${i})` })),
    }));
    const model = buildDocument(resume);
    const book = await loadDocumentFonts(model, resume.design);
    const layout = layoutWithBook(model, resume.design, book);
    expect(layout.pages.length).toBeGreaterThan(1);

    const bottom = layout.pageHeight - (resume.design.marginMm * 72) / 25.4 + 1;
    const headingTexts = new Set(['WORK EXPERIENCE', 'EDUCATION', 'SKILLS', 'PROJECTS', 'CERTIFICATIONS', 'LANGUAGES']);
    for (const page of layout.pages) {
      const texts = page.ops.filter((op) => op.type === 'text');
      for (const op of texts) expect(op.y).toBeLessThanOrEqual(bottom);
      const last = texts.at(-1);
      expect(headingTexts.has(last?.text ?? '')).toBe(false);
    }
  });

  it('draws combining tone marks as positioned glyphs for any font', async () => {
    for (const fontId of ['inter', 'carlito', 'garamond'] as const) {
      const resume = sampleResume();
      resume.design.fontId = fontId;
      const model = buildDocument(resume);
      const book = await loadDocumentFonts(model, resume.design);
      const layout = layoutWithBook(model, resume.design, book);
      expect(layout.missingGlyphs).toEqual([]);
      const marks = layout.pages[0]!.ops.filter((op) => op.type === 'text' && op.mark);
      expect(marks.length, fontId).toBeGreaterThan(0);
      const { text } = await extractPdf(await exportDocument(model, resume.design, 'pdf'));
      expect(squash(text)).toContain(squash('Adébáyọ̀ Olúwaṣeun'));
    }
  });

  it('reports characters no bundled font can draw', async () => {
    const resume = sampleResume({ profile: { fullName: 'Li 王' } });
    const model = buildDocument(resume);
    const book = await loadDocumentFonts(model, resume.design);
    expect(layoutWithBook(model, resume.design, book).missingGlyphs).toContain('王');
  });
});

describe('DOCX and text export', () => {
  it('produces a Word file with real headings and all content', async () => {
    const resume = sampleResume();
    const bytes = await exportDocument(buildDocument(resume), resume.design, 'docx');
    expect(String.fromCharCode(bytes[0]!, bytes[1]!)).toBe('PK');
    const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
    expect(html).toContain('<h1>Work Experience</h1>');
    expect(html).toContain('<li>Reduced API response time by 40%');
    expect(squash(html)).toContain(squash('Adébáyọ̀ Olúwaṣeun'));
    expect(html).toContain('href="mailto:adebayo@example.com"');
  });

  it('produces readable plain text', async () => {
    const resume = sampleResume();
    const text = new TextDecoder().decode(await exportDocument(buildDocument(resume), resume.design, 'txt'));
    expect(text).toContain('WORK EXPERIENCE');
    expect(text).toContain('- Built responsive React interfaces for 12 client websites');
  });

  it('builds safe file names that keep non-ASCII letters', () => {
    expect(exportFileName('Adébáyọ̀ Olúwaṣeun', 'Resume', 'pdf')).toBe('Adébáyọ̀_Olúwaṣeun_Resume.pdf');
    expect(exportFileName('', '', 'docx')).toBe('Resume.docx');
  });
});
