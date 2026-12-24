/**
 * Structured-data PDFs. Alongside the human-readable (and already real-text)
 * pages, the resume's semantic structure — person, contact details, sections,
 * entries and bullets, in reading order — is embedded into the PDF as a
 * standard file attachment (`resume-data.json`, declared in the catalog's
 * /AF and /EmbeddedFiles name tree). Any tool that reads PDF attachments gets
 * every field exactly, and text extraction keeps working as before.
 *
 * The attachment is added with an incremental update (new objects appended,
 * new xref/trailer pointing back via /Prev), so the original jsPDF output is
 * untouched. If anything about the file looks unexpected, the original bytes
 * are returned unchanged — embedding must never break an export.
 */
import type { DocumentModel } from '@/lib/templates/document';

export const STRUCTURED_SCHEMA = 'smartresume/resume-pdf/v1';
export const STRUCTURED_FILENAME = 'resume-data.json';

export interface StructuredPerson {
  name: string;
  headline: string;
  email?: string;
  phone?: string;
  location?: string;
  links: { text: string; url?: string }[];
  details: string[];
}

export interface StructuredEntry {
  title?: string;
  subtitle?: string;
  dateRange?: string;
  bullets: string[];
}

export interface StructuredSection {
  title: string;
  entries?: StructuredEntry[];
  lines?: string[];
  bullets?: string[];
}

export interface StructuredResume {
  $schema: typeof STRUCTURED_SCHEMA;
  format: string;
  version: 1;
  generatedBy: string;
  person: StructuredPerson;
  sections: StructuredSection[];
}

/** The semantic resume, as JSON, taken from the same document model that is printed. */
export function structuredResume(model: DocumentModel): StructuredResume {
  const person: StructuredPerson = { name: '', headline: '', links: [], details: [] };
  const sections: StructuredSection[] = [];
  let current: Required<StructuredSection> = { title: '', entries: [], lines: [], bullets: [] };
  const flush = () => {
    if (current.title || current.entries.length || current.lines.length || current.bullets.length) {
      sections.push({
        title: current.title || 'General',
        ...(current.entries.length && {
          entries: current.entries.map((e) => ({
            ...(e.title && { title: e.title }),
            ...(e.subtitle && { subtitle: e.subtitle }),
            ...(e.dateRange && { dateRange: e.dateRange }),
            bullets: e.bullets,
          })),
        }),
        ...(current.lines.length && { lines: current.lines }),
        ...(current.bullets.length && { bullets: current.bullets }),
      });
    }
    current = { title: '', entries: [], lines: [], bullets: [] };
  };

  for (const block of model.blocks) {
    switch (block.type) {
      case 'header': {
        person.name = block.name;
        person.headline = block.headline;
        for (const c of block.contacts) {
          if (c.kind === 'email') person.email = c.text;
          else if (c.kind === 'phone') person.phone = c.text;
          else if (c.kind === 'location') person.location = c.text;
          else person.links.push({ text: c.text, ...(c.href && { url: c.href }) });
        }
        person.details = block.details.map((d) => d.text);
        break;
      }
      case 'heading':
        flush();
        current.title = block.text;
        break;
      case 'entry': {
        current.entries.push({
          title: block.title,
          subtitle: [block.subtitle, block.subtitleRight].filter(Boolean).join(' · '),
          dateRange: block.titleRight,
          bullets: [],
        });
        break;
      }
      case 'bullets': {
        const entry = current.entries.at(-1);
        if (entry) entry.bullets.push(...block.bullets.map((b) => b.text));
        else current.bullets.push(...block.bullets.map((b) => b.text));
        break;
      }
      case 'paragraph':
        current.lines.push(block.text);
        break;
      case 'labeled':
        current.lines.push(`${block.label}: ${block.text}`);
        break;
    }
  }
  flush();

  return {
    $schema: STRUCTURED_SCHEMA,
    format: 'SmartResume structured resume data, embedded in this PDF',
    version: 1,
    generatedBy: 'SmartResume',
    person,
    sections,
  };
}

const toLatin1 = (bytes: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return out;
};

const fromLatin1 = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0) & 0xff);

const pad10 = (n: number) => String(n).padStart(10, '0');

/**
 * Appends an embedded-file attachment to a jsPDF-generated PDF via an
 * incremental update. Returns the original bytes if the file structure is
 * not what jsPDF produces (the caller gets a valid PDF either way).
 */
export function embedPdfAttachment(pdf: Uint8Array, filename: string, data: Uint8Array): Uint8Array {
  try {
    const text = toLatin1(pdf);
    const prevXref = Number(/startxref\s*(\d+)\s*%%EOF\s*$/.exec(text)?.[1] ?? NaN);
    const trailerAt = text.lastIndexOf('trailer');
    if (!Number.isFinite(prevXref) || trailerAt < 0) return pdf;
    const trailer = text.slice(trailerAt, trailerAt + 600);
    const root = Number(/\/Root\s+(\d+)\s+\d+\s+R/.exec(trailer)?.[1] ?? NaN);
    const size = Number(/\/Size\s+(\d+)/.exec(trailer)?.[1] ?? NaN);
    const info = /\/Info\s+(\d+\s+\d+\s+R)/.exec(trailer)?.[1];
    if (!Number.isFinite(root) || !Number.isFinite(size) || size < 1) return pdf;

    const objAt = text.indexOf(`\n${root} 0 obj`);
    const endAt = objAt >= 0 ? text.indexOf('endobj', objAt) : -1;
    if (objAt < 0 || endAt < 0) return pdf;
    const body = text.slice(objAt, endAt);
    const dictClose = body.lastIndexOf('>>');
    if (dictClose < 0) return pdf;

    const filespecNo = size;
    const streamNo = size + 1;
    const additions = [
      !/\/AF\s*[[(]/.test(body) && `/AF [${filespecNo} 0 R]`,
      !/\/Names\s*<</.test(body) && `/Names << /EmbeddedFiles << /Names [(${filename}) ${filespecNo} 0 R] >> >>`,
    ]
      .filter(Boolean)
      .join(' ');
    const newBody = `${body.slice(0, dictClose)}${additions ? ` ${additions} ` : ''}${body.slice(dictClose)}`;

    const chunks: Uint8Array[] = [pdf];
    const offsets = new Map<number, number>();
    let length = pdf.length;
    const pushText = (value: string) => {
      const bytes = fromLatin1(value);
      chunks.push(bytes);
      length += bytes.length;
    };

    offsets.set(root, length);
    pushText(`${newBody.trimEnd()}\nendobj\n`);

    offsets.set(filespecNo, length);
    pushText(
      `${filespecNo} 0 obj\n<< /Type /Filespec /F (${filename}) /UF (${filename}) /Desc (Structured resume data (JSON) embedded by SmartResume) /AFRelationship /Supplement /EF << /F ${streamNo} 0 R >> >>\nendobj\n`,
    );

    offsets.set(streamNo, length);
    pushText(`${streamNo} 0 obj\n<< /Type /EmbeddedFile /Subtype /text#2Fjson /Params << /Size ${data.length} >> /Length ${data.length} >>\nstream\n`);
    chunks.push(data);
    length += data.length;
    pushText('\nendstream\nendobj\n');

    const xrefOffset = length;
    const entry = (no: number) => `${pad10(offsets.get(no) ?? 0)} 00000 n \n`;
    pushText(
      `xref\n${root} 1\n${entry(root)}${filespecNo} 2\n${entry(filespecNo)}${entry(streamNo)}trailer\n<< /Size ${size + 2} /Root ${root} 0 R${info ? ` /Info ${info}` : ''} /Prev ${prevXref} >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
    );

    const out = new Uint8Array(length);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  } catch {
    return pdf;
  }
}

/** Reads back our structured attachment, for verification and tests. Null if absent/invalid. */
export function extractStructuredResume(pdf: Uint8Array): StructuredResume | null {
  try {
    const text = toLatin1(pdf);
    const marker = text.indexOf('/EmbeddedFile');
    if (marker < 0) return null;
    const streamAt = text.indexOf('stream', marker);
    const declared = Number(/\/Length\s+(\d+)/.exec(text.slice(marker, streamAt))?.[1] ?? NaN);
    if (streamAt < 0 || !Number.isFinite(declared)) return null;
    let start = streamAt + 'stream'.length;
    if (text[start] === '\r') start++;
    if (text[start] === '\n') start++;
    const parsed: unknown = JSON.parse(new TextDecoder().decode(pdf.subarray(start, start + declared)));
    if (!parsed || typeof parsed !== 'object' || (parsed as StructuredResume).$schema !== STRUCTURED_SCHEMA) return null;
    return parsed as StructuredResume;
  } catch {
    return null;
  }
}

/** Convenience: structured JSON for a document, embedded into its PDF bytes. */
export function embedStructuredResume(pdf: Uint8Array, model: DocumentModel): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(structuredResume(model)));
  return embedPdfAttachment(pdf, STRUCTURED_FILENAME, json);
}
