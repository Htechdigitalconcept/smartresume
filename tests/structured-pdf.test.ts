import { beforeAll, describe, expect, it } from 'vitest';
import { exportDocument } from '@/lib/export';
import { embedPdfAttachment, extractStructuredResume, structuredResume, STRUCTURED_SCHEMA } from '@/lib/export/structured-pdf';
import { buildDocument } from '@/lib/templates/document';
import { sampleResume } from './helpers/fixtures';
import { useNodeFonts } from './helpers/fonts';
import { extractPdf } from './helpers/pdf';

beforeAll(useNodeFonts);

describe('structured resume data', () => {
  it('maps the semantic document into person/sections/entries', () => {
    const data = structuredResume(buildDocument(sampleResume()));
    expect(data.$schema).toBe(STRUCTURED_SCHEMA);
    expect(data.person.name).toContain('Adébáyọ̀');
    expect(data.person.headline.toLowerCase()).toContain('software engineer');
    expect(data.person.email).toBe('adebayo@example.com');
    expect(data.person.links.map((l) => l.url).filter(Boolean).join(' ')).toContain('linkedin');

    const experience = data.sections.find((s) => /experience/i.test(s.title));
    expect(experience?.entries?.length).toBeGreaterThan(0);
    const bullets = experience!.entries!.flatMap((e) => e.bullets).join(' ').toLowerCase();
    expect(bullets).toContain('reduced api response time by 40%');
    expect(experience!.entries![0]!.dateRange).toBeTruthy();
  });

  it('embeds into the exported PDF and text extraction still works', async () => {
    const resume = sampleResume();
    const bytes = await exportDocument(buildDocument(resume), resume.design, 'pdf');

    const embedded = extractStructuredResume(bytes);
    expect(embedded).not.toBeNull();
    expect(embedded!.person.email).toBe('adebayo@example.com');
    expect(embedded!.sections.length).toBeGreaterThan(2);

    // The incremental update must not disturb the readable PDF.
    const { text, numPages, info } = await extractPdf(bytes);
    expect(numPages).toBeGreaterThanOrEqual(1);
    expect(text.toLowerCase()).toContain('work experience');
    expect(info.Title).toContain('Adébáyọ̀');
  });

  it('leaves non-PDF input untouched and never throws', () => {
    const junk = new TextEncoder().encode('not a pdf at all');
    const out = embedPdfAttachment(junk, 'resume-data.json', new TextEncoder().encode('{}'));
    expect(out).toEqual(junk);
    expect(extractStructuredResume(junk)).toBeNull();
    expect(extractStructuredResume(new Uint8Array())).toBeNull();
  });

  it('carries non-ASCII names through the attachment intact', async () => {
    const resume = sampleResume();
    const bytes = await exportDocument(buildDocument(resume), resume.design, 'pdf');
    const embedded = extractStructuredResume(bytes);
    expect(embedded!.person.name).toBe('Adébáyọ̀ Olúwaṣeun');
  });
});
