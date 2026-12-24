/**
 * Parseability test: generates the real PDF, reads its text back the way an applicant
 * tracking system would, and checks that the important content was recovered.
 */
import { exportDocument } from '@/lib/export';
import { extractStructuredResume } from '@/lib/export/structured-pdf';
import { extractPdfText } from '@/lib/import/pdf';
import { parseResume } from '@/lib/import/parse';
import type { Resume } from '@/lib/model/schema';
import { buildDocument, displayUrl } from '@/lib/templates/document';

export interface ReadbackItem {
  label: string;
  value: string;
  found: boolean;
}

export interface Readback {
  items: ReadbackItem[];
  found: number;
  /** text as extracted from the PDF */
  text: string;
  /** section titles recognised by the importer */
  sections: string[];
  /** summary of the structured data embedded in the PDF, if present */
  structured: { name: string; sections: number; entries: number; bullets: number } | null;
}

const squash = (value: string) => value.normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

export function expectedContent(resume: Resume): { label: string; value: string }[] {
  const model = buildDocument(resume);
  const out: { label: string; value: string }[] = [];
  const add = (label: string, value: string) => value.trim() && out.push({ label, value: value.trim() });
  for (const block of model.blocks) {
    switch (block.type) {
      case 'header':
        add('Name', block.name);
        for (const c of block.contacts) add({ email: 'Email', phone: 'Phone', location: 'Location', link: 'Link', text: 'Detail' }[c.kind], c.kind === 'link' ? displayUrl(c.text) : c.text);
        break;
      case 'heading':
        add('Section heading', block.text);
        break;
      case 'entry':
        add('Entry', block.title);
        add('Entry detail', block.subtitle);
        break;
      case 'bullets':
        for (const b of block.bullets) add('Bullet', b.text);
        break;
      case 'labeled':
        for (const skill of block.text.split(/\s*[,•·|]\s*/)) add('Skill', skill);
        break;
      case 'paragraph':
        add('Text', block.text);
        break;
    }
  }
  return out;
}

export async function verifyPdf(resume: Resume): Promise<Readback> {
  const bytes = await exportDocument(buildDocument(resume), resume.design, 'pdf');
  const doc = await extractPdfText({ data: bytes });
  const haystack = squash(doc.text);
  const items = expectedContent(resume).map((item) => ({ ...item, found: haystack.includes(squash(item.value)) }));
  const parsed = parseResume(doc);
  const embedded = extractStructuredResume(bytes);
  const structured = embedded
    ? {
        name: embedded.person.name,
        sections: embedded.sections.length,
        entries: embedded.sections.reduce((n, s) => n + (s.entries?.length ?? 0), 0),
        bullets: embedded.sections.reduce(
          (n, s) => n + (s.bullets?.length ?? 0) + (s.entries?.reduce((m, e) => m + e.bullets.length, 0) ?? 0),
          0,
        ),
      }
    : null;
  return { items, found: items.filter((i) => i.found).length, text: doc.text, sections: parsed.detected, structured };
}
