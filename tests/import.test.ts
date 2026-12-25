import { readFile } from 'node:fs/promises';
import { Document, Header, Packer, Paragraph, Table, TableCell, TableRow, HeadingLevel, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import { beforeAll, describe, expect, it } from 'vitest';
import { exportDocument } from '@/lib/export';
import { extractFile, extractPlainText, MAX_IMPORT_BYTES } from '@/lib/import/extract';
import { parseResume } from '@/lib/import/parse';
import { findDates } from '@/lib/import/patterns';
import { parseDate } from '@/lib/model/dates';
import { TEMPLATE_IDS, type Section, type SectionOf, type SectionType } from '@/lib/model/schema';
import { buildDocument } from '@/lib/templates/document';
import { designForTemplate } from '@/lib/templates/registry';
import { sampleResume } from './helpers/fixtures';
import { useNodeFonts } from './helpers/fonts';

beforeAll(useNodeFonts);

const fileFrom = (name: string, bytes: Uint8Array) => ({
  name,
  size: bytes.length,
  arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer,
});

/** Removes generated ids so parsed data can be compared with the original. */
const strip = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(strip)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).filter(([k]) => k !== 'id').map(([k, v]) => [k, strip(v)]))
      : value;

const section = <T extends SectionType>(sections: Section[], type: T) =>
  sections.find((s) => s.type === type) as SectionOf<T> | undefined;

describe('round trip: export then import', () => {
  const cases = (['pdf', 'docx', 'txt'] as const).flatMap((format) => TEMPLATE_IDS.map((t) => [format, t] as const));

  it.each(cases)('%s / %s keeps every field', async (format, templateId) => {
    const original = sampleResume();
    original.design = designForTemplate(templateId, original.design);
    const bytes = await exportDocument(buildDocument(original), original.design, format);
    const { resume, warnings } = parseResume(await extractFile(fileFrom(`r.${format}`, bytes)));

    expect(warnings).toEqual([]);
    expect(resume.profile).toMatchObject({
      fullName: expect.stringMatching(/^adébáyọ̀ olúwaṣeun$/i),
      headline: 'Senior Software Engineer',
      email: 'adebayo@example.com',
      phone: '+234 803 123 4567',
      location: 'Lagos, Nigeria',
      linkedin: 'linkedin.com/in/adebayo-example',
      github: 'github.com/adebayo-example',
    });
    const expected = strip(original.sections) as Section[];
    // Documents show links without "https://", and "2023–2023" prints as "2023".
    Object.assign(section(expected, 'projects')!.items[0]!, { start: '', link: 'github.com/example/owo' });
    const got = strip(resume.sections) as Section[];
    for (const want of expected) {
      const have = section(got, want.type);
      expect(have, want.type).toBeDefined();
      if (want.type === 'summary') expect((have as typeof want).content).toBe(want.content);
      else expect((have as typeof want).items).toEqual(want.items);
    }
  });
});

describe('real-world layouts', () => {
  it('parses a Nigerian-style CV without inventing anything', async () => {
    const text = await readFile('tests/fixtures/cv-nigeria.txt', 'utf8');
    const { resume, warnings } = parseResume(extractPlainText(text));

    expect(resume.profile).toMatchObject({
      fullName: 'Chinedu Okafor',
      email: 'chinedu.okafor@example.com',
      phone: '08031234567, 07012345678',
      location: '14 Adeniyi Jones Avenue, Ikeja, Lagos',
    });
    expect(section(resume.sections, 'experience')!.items).toMatchObject([
      { title: 'Customer Service Officer', organization: 'Zenith Bank Plc', location: 'Lagos', start: '2019-03', current: true },
      { title: 'Accounts Assistant (NYSC)', organization: 'Okafor & Sons Enterprises', start: '2017-11', end: '2018-10' },
    ]);
    expect(section(resume.sections, 'education')!.items).toMatchObject([
      { degree: 'B.Sc', field: 'Accounting', school: 'University of Nigeria', location: 'Nsukka', grade: 'Second Class Lower' },
      { degree: 'Senior Secondary School Certificate', school: 'Federal Government College', location: 'Enugu' },
    ]);
    const personal = resume.sections.find((s) => s.title === 'Personal Information');
    expect(personal?.visible).toBe(false);
    expect(warnings.join(' ')).toMatch(/invite bias/);

    // Every parsed word must come from the source file.
    const source = text.toLowerCase();
    for (const s of resume.sections) {
      if (s.type === 'experience') {
        for (const item of s.items) for (const b of item.bullets) expect(source).toContain(b.text.toLowerCase());
      }
    }
  });

  it('parses "Title at Company" and "Title, Company (dates)" formats', async () => {
    const { resume, warnings } = parseResume(extractPlainText(await readFile('tests/fixtures/cv-us.txt', 'utf8')));
    expect(warnings).toEqual([]);
    expect(resume.profile).toMatchObject({ fullName: 'Jane Doe', headline: 'Product Designer', portfolio: 'dribbble.com/janedoe' });
    expect(section(resume.sections, 'experience')!.items).toMatchObject([
      { title: 'Senior Product Designer', organization: 'Acme Health', start: '2021', current: true },
      { title: 'Product Designer', organization: 'Paylane', start: '2018-01', end: '2020-12' },
    ]);
    expect(section(resume.sections, 'education')!.items[0]).toMatchObject({ degree: 'BFA', field: 'Graphic Design', end: '2017' });
    expect(section(resume.sections, 'certifications')!.items[0]).toMatchObject({ issuer: 'Coursera', date: '2022' });
    expect(section(resume.sections, 'skills')!.items.map((g) => g.name)).toEqual(['Design', 'Research']);
  });

  it('reads a two-column PDF column by column', async () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFontSize(20);
    doc.text('Amina Bello', 40, 60);
    doc.setFontSize(10);
    const left = ['CONTACT', 'amina.bello@example.com', '+234 802 000 1111', 'Abuja, Nigeria', '', 'SKILLS', 'SQL', 'Excel', 'Power BI', 'Python', 'Tableau', '', 'LANGUAGES', 'English', 'Hausa'];
    const right = ['EXPERIENCE', 'Data Analyst', 'Federal Capital Health Board', 'Jan 2021 - Present', '• Built weekly dashboards for 12 clinics', '• Cleaned patient records in SQL', 'Reporting Officer', 'Sahel Foods Limited', 'Feb 2019 - Dec 2020', '• Prepared monthly sales reports', '', 'EDUCATION', 'B.Sc. Statistics', 'Ahmadu Bello University', '2014 - 2018'];
    left.forEach((t, i) => t && doc.text(t, 40, 120 + i * 18));
    right.forEach((t, i) => t && doc.text(t, 250, 120 + i * 18));

    const { resume, warnings } = parseResume(await extractFile(fileFrom('cv.pdf', new Uint8Array(doc.output('arraybuffer')))));
    expect(warnings.join(' ')).toMatch(/two-column/);
    expect(resume.profile).toMatchObject({ fullName: 'Amina Bello', email: 'amina.bello@example.com', location: 'Abuja, Nigeria' });
    expect(section(resume.sections, 'skills')!.items[0]!.skills).toEqual(['SQL', 'Excel', 'Power BI', 'Python', 'Tableau']);
    expect(section(resume.sections, 'experience')!.items.map((i) => i.organization)).toEqual(['Federal Capital Health Board', 'Sahel Foods Limited']);
  });

  it('reads contact details from a Word page header and jobs laid out in a table', async () => {
    const p = (t: string) => new Paragraph({ children: [new TextRun(t)] });
    const cell = (t: string) => new TableCell({ children: [p(t)] });
    const doc = new Document({
      sections: [
        {
          headers: { default: new Header({ children: [p('Tunde Bakare'), p('tunde@example.com | 0803 555 1212 | Lagos')] }) },
          children: [
            new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Experience')] }),
            new Table({ rows: [new TableRow({ children: [cell('Operations Manager, Delta Logistics Ltd'), cell('2020 - Present')] })] }),
            new Paragraph({ text: 'Supervised 14 riders across 3 hubs', bullet: { level: 0 } }),
            new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Education')] }),
            p('HND Business Administration, Yaba College of Technology, 2015'),
          ],
        },
      ],
    });
    const { resume } = parseResume(await extractFile(fileFrom('cv.docx', new Uint8Array(await Packer.toBuffer(doc)))));
    expect(resume.profile).toMatchObject({ fullName: 'Tunde Bakare', email: 'tunde@example.com', phone: '0803 555 1212' });
    expect(section(resume.sections, 'experience')!.items[0]).toMatchObject({
      title: 'Operations Manager',
      organization: 'Delta Logistics Ltd',
      start: '2020',
      current: true,
      bullets: [{ text: 'Supervised 14 riders across 3 hubs' }],
    });
    expect(section(resume.sections, 'education')!.items[0]).toMatchObject({ degree: 'HND', field: 'Business Administration', end: '2015' });
  });
});

describe('file handling', () => {
  it('rejects unsupported, oversized and broken files with a clear message', async () => {
    await expect(extractFile(fileFrom('cv.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])))).rejects.toThrow(/\.docx/);
    await expect(extractFile(fileFrom('photo.jpg', new Uint8Array([0xff, 0xd8])))).rejects.toThrow(/Unsupported/);
    await expect(extractFile({ name: 'cv.pdf', size: MAX_IMPORT_BYTES + 1, arrayBuffer: async () => new ArrayBuffer(0) })).rejects.toThrow(/10 MB/);
    await expect(extractFile(fileFrom('cv.pdf', new TextEncoder().encode('%PDF-1.7 not really')))).rejects.toThrow(/could not be read/);
    await expect(extractFile(fileFrom('cv.docx', new TextEncoder().encode('PK nonsense')))).rejects.toThrow(/could not be read/);
  });

  it('refuses a DOCX zip bomb before inflating it', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file('word/document.xml', 'x'.repeat(26 * 1024 * 1024));
    const bomb = new Uint8Array(await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }));
    expect(bomb.length).toBeLessThan(1024 * 1024); // tiny archive, huge contents
    await expect(extractFile(fileFrom('bomb.docx', bomb))).rejects.toThrow(/expands/);
  });

  it('warns when a PDF has no selectable text', async () => {
    const doc = new jsPDF();
    doc.rect(20, 20, 100, 100);
    const report = parseResume(await extractFile(fileFrom('scan.pdf', new Uint8Array(doc.output('arraybuffer')))));
    expect(report.warnings.join(' ')).toMatch(/scanned image/);
  });
});

describe('dates', () => {
  it.each([
    ['2020-05', { year: 2020, month: 5 }],
    ['05.2020', { year: 2020, month: 5 }],
    ['2020.05', { year: 2020, month: 5 }],
    ['05/2020', { year: 2020, month: 5 }],
    ['Sept. 2020', { year: 2020, month: 9 }],
    ["May '19", { year: 2019, month: 5 }],
    ['2020.', { year: 2020 }],
    ['soon', null],
  ])('parses %s', (input, expected) => {
    expect(parseDate(input)).toEqual(expected);
  });

  it.each([
    ['Jan 2019 - Mar 2021', '2019-01', '2021-03', false],
    ['03.2018 – 11.2019', '2018-03', '2019-11', false],
    ['2019 to date', '2019', '', true],
    ['June - August 2022', '2022-06', '2022-08', false],
    ['Since May 2023', '2023-05', '', true],
  ])('finds the range in "%s"', (text, start, end, current) => {
    expect(findDates(text)).toMatchObject({ start, end, current });
  });
});
